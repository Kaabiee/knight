import { describe, expect, it } from 'vitest';
import type { EventoJuego } from '../../src/core/eventos.ts';
import type { ModoAsistencia } from '../../src/combat/datos.ts';
import { ASISTENCIA } from '../../src/combat/datos.ts';
import { acercar, mirando, nuevoDuelo } from './ayuda.ts';
import type { Direccion } from '../../src/core/comandos.ts';

/**
 * A ataca desde la derecha. B empieza a bloquear `antes` pasos antes del impacto previsto,
 * con la dirección `dirB`. Devuelve el primer evento de contacto.
 */
async function escena(asistB: ModoAsistencia, bloqueaDesdeTick: number | null, dirB: Direccion = 'izquierda') {
  const d = await nuevoDuelo(7, ['clasico', asistB]);
  acercar(d, 1.5);
  const eventos: EventoJuego[] = [];
  d.bus.onTodos((e) => eventos.push(e));
  const inicio = d.tick;
  for (let i = 0; i < 90; i++) {
    const t = d.tick - inicio;
    const bloquea = bloqueaDesdeTick !== null && t >= bloqueaDesdeTick;
    d.paso([mirando(d, 0, { atacar: t === 0, dir: 'derecha' }), mirando(d, 1, { bloquear: bloquea, dir: dirB })]);
    if (eventos.some((e) => e.tipo === 'golpe' || e.tipo === 'bloqueo' || e.tipo === 'parada')) break;
  }
  const contacto = eventos.find((e) => e.tipo === 'golpe' || e.tipo === 'bloqueo' || e.tipo === 'parada');
  return { d, contacto, impactoTick: d.tick - inicio };
}

describe('defensa (sección 10.4) y ventanas de parada (10.5)', () => {
  it('sin defensa, el golpe entra', async () => {
    const { contacto } = await escena('clasico', null);
    expect(contacto?.tipo).toBe('golpe');
  });

  it('bloquear con tiempo de sobra es un bloqueo normal', async () => {
    const { contacto, d } = await escena('clasico', 0);
    expect(contacto?.tipo).toBe('bloqueo');
    expect(d.luchadores[0]!.estado).toBe('rebote');
  });

  it('bloquear justo antes del impacto es una parada y aturde al atacante', async () => {
    const ref = await escena('clasico', null);
    const impacto = ref.impactoTick;
    const { contacto, d } = await escena('clasico', impacto - 3);
    expect(contacto?.tipo).toBe('parada');
    // Aturdido o, si la parada le arrancó el arma, tambaleándose y desarmado.
    const at = d.luchadores[0]!;
    expect(at.estado === 'aturdido' || (at.estado === 'tambaleo' && at.activa === 'punos')).toBe(true);
    expect(d.luchadores[1]!.contraHasta).toBeGreaterThan(d.tick);
  });

  it('la ventana de parada es más amplia en Asistido que en Maestro', async () => {
    expect(ASISTENCIA.asistido.ventanaParadaTicks).toBeGreaterThan(ASISTENCIA.clasico.ventanaParadaTicks);
    expect(ASISTENCIA.clasico.ventanaParadaTicks).toBeGreaterThan(ASISTENCIA.maestro.ventanaParadaTicks);
    const ref = await escena('clasico', null);
    const antes = ASISTENCIA.clasico.ventanaParadaTicks + 2; // fuera de la ventana de Clásico...
    const asistido = await escena('asistido', ref.impactoTick - antes);
    const clasico = await escena('clasico', ref.impactoTick - antes);
    expect(asistido.contacto?.tipo).toBe('parada'); // ...pero dentro de la de Asistido
    expect(clasico.contacto?.tipo).toBe('bloqueo');
  });

  it('en Maestro hay que bloquear en la dirección correcta', async () => {
    const mal = await escena('maestro', 0, 'derecha');
    expect(mal.contacto?.tipo).toBe('golpe');
    const bien = await escena('maestro', 0, 'izquierda');
    expect(bien.contacto?.tipo).toBe('bloqueo');
  });

  it('la finta cancela el ataque durante la preparación', async () => {
    const d = await nuevoDuelo(3);
    acercar(d, 1.5);
    let finta = false;
    d.bus.on('finta', () => (finta = true));
    d.paso([mirando(d, 0, { atacar: true }), mirando(d, 1)]);
    d.paso([mirando(d, 0), mirando(d, 1)]);
    d.paso([mirando(d, 0, { finta: true }), mirando(d, 1)]);
    expect(finta).toBe(true);
    expect(d.luchadores[0]!.estado).toBe('libre');
  });

  it('la patada rompe la guardia de quien bloquea', async () => {
    const d = await nuevoDuelo(4);
    acercar(d, 1.1);
    let rota = false;
    d.bus.on('guardiaRota', (e) => (rota = e.luchador === 1 && e.motivo === 'patada'));
    d.paso([mirando(d, 0, { patada: true }), mirando(d, 1, { bloquear: true })]);
    for (let i = 0; i < 20; i++) d.paso([mirando(d, 0), mirando(d, 1, { bloquear: true })]);
    expect(rota).toBe(true);
  });

  it('bloquear sin estamina rompe la guardia', async () => {
    const d = await nuevoDuelo(5);
    acercar(d, 1.5);
    d.luchadores[1]!.estamina = 2;
    let rota = false;
    d.bus.on('guardiaRota', (e) => (rota = e.luchador === 1 && e.motivo === 'estamina'));
    d.paso([mirando(d, 0, { atacar: true }), mirando(d, 1, { bloquear: true })]);
    for (let i = 0; i < 60 && !rota; i++) d.paso([mirando(d, 0), mirando(d, 1, { bloquear: true })]);
    expect(rota).toBe(true);
  });
});
