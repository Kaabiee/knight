import { describe, expect, it } from 'vitest';
import { IADuelo } from '../../src/ai/duelo-ia.ts';
import { comandoVacio } from '../../src/core/comandos.ts';
import { Duelo, iniciarFisica, type ConfigLuchador } from '../../src/modes/duelo.ts';
import { RIVALES, simularCombate, sortearCuadro } from '../../src/modes/torneo.ts';
import { Tutorial } from '../../src/modes/entrenamiento.ts';
import { mirando } from './ayuda.ts';

const caballero = (nombre: string, equipo: number, arma = 'espada_larga'): ConfigLuchador => ({ nombre, arma, armadura: 'maniqui_gambeson', asistencia: 'clasico', equipo });

function jugar(d: Duelo, ias: IADuelo[], max = 60 * 60 * 8): void {
  for (let t = 0; t < max && d.fase !== 'fin'; t++) d.paso(ias.map((ia) => ia.decidir(d)));
}

describe('modos de juego (F7)', () => {
  it('2 contra 2: termina con un equipo ganador y es determinista', async () => {
    await iniciarFisica();
    const config = { semilla: 11, luchadores: [caballero('A', 0), caballero('B', 0, 'maza'), caballero('C', 1, 'lanza'), caballero('D', 1, 'hacha_armas')], reglas: { asaltos: 1 } };
    const huellas: string[] = [];
    for (let k = 0; k < 2; k++) {
      const d = new Duelo(structuredClone(config));
      const ias = d.luchadores.map((l) => new IADuelo(l.id, 'caballero', 11 + l.id));
      jugar(d, ias);
      expect(d.fase).toBe('fin');
      expect([0, 1]).toContain(d.ganador);
      expect(d.numEquipos).toBe(2);
      huellas.push(d.huella());
      d.liberar();
    }
    expect(huellas[0]).toBe(huellas[1]);
  });

  it('todos contra todos con 4 en el campo de la arena', async () => {
    await iniciarFisica();
    const d = new Duelo({ semilla: 4, campo: 'arena', reglas: { asaltos: 1 }, luchadores: [caballero('A', 0), caballero('B', 1, 'maza'), caballero('C', 2, 'daga_rondel'), caballero('D', 3, 'martillo')] });
    expect(d.numEquipos).toBe(4);
    expect(d.dimCampo.semiEjeX).toBeGreaterThan(20);
    jugar(d, d.luchadores.map((l) => new IADuelo(l.id, 'caballero', 4 + l.id)));
    expect(d.fase).toBe('fin');
    expect(d.ganador).toBeGreaterThanOrEqual(0);
  });

  it('el límite de tiempo cierra el asalto a favor de quien tiene más vida', async () => {
    await iniciarFisica();
    const d = new Duelo({ semilla: 2, reglas: { asaltos: 1, tiempoAsaltoSeg: 2 }, luchadores: [caballero('A', 0), caballero('B', 1)] });
    const tiempo: number[] = [];
    d.bus.on('tiempo', (e) => tiempo.push(e.asalto));
    d.luchadores[1]!.vida -= 10;
    for (let i = 0; i < 60 * 8 && d.fase !== 'fin'; i++) d.paso([mirando(d, 0), mirando(d, 1)]);
    expect(tiempo).toEqual([1]);
    expect(d.ganador).toBe(0);
  });

  it('rendición: con poca vida se rinde; el vencedor remata o perdona', async () => {
    await iniciarFisica();
    const d = new Duelo({ semilla: 9, reglas: { asaltos: 1, victoria: 'rendicion' }, luchadores: [caballero('A', 0), caballero('B', 1)] });
    const ev: string[] = [];
    d.bus.onTodos((e) => { if (['rendido', 'remate', 'perdon', 'combateFin'].includes(e.tipo)) ev.push(e.tipo); });
    for (let i = 0; i < 200; i++) d.paso([mirando(d, 0), mirando(d, 1)]);
    d.luchadores[1]!.vida = 5;
    d.paso([mirando(d, 0), mirando(d, 1)]);
    expect(d.luchadores[1]!.estado).toBe('rendido');
    // El vencedor perdona con el gesto (G) cuando lo tiene delante.
    for (let i = 0; i < 600 && d.fase !== 'fin'; i++) {
      const cerca = d.rendidoCerca(d.luchadores[0]!);
      d.paso([mirando(d, 0, { mz: cerca ? 0 : 1, gesto: !!cerca }), mirando(d, 1)]);
    }
    expect(ev).toContain('rendido');
    expect(ev).toContain('perdon');
    expect(d.ganador).toBe(0);
  });

  it('primera sangre: el primer golpe que sangra gana el asalto', async () => {
    await iniciarFisica();
    const d = new Duelo({ semilla: 6, reglas: { asaltos: 1, victoria: 'primeraSangre' }, luchadores: [{ ...caballero('A', 0), armadura: 'sin_armadura' }, { ...caballero('B', 1), armadura: 'sin_armadura' }] });
    let sangre = -1, fin = -1;
    d.bus.on('golpe', (e) => { if (e.sangre && sangre < 0) sangre = d.tick; });
    d.bus.on('asaltoFin', () => { if (fin < 0) fin = d.tick; });
    jugar(d, d.luchadores.map((l) => new IADuelo(l.id, 'caballero', 6 + l.id)));
    expect(sangre).toBeGreaterThan(0);
    expect(fin - sangre).toBeLessThan(400);
  });
});

describe('IA (F7)', () => {
  it('cuenta las direcciones del rival y obedece órdenes', async () => {
    await iniciarFisica();
    const d = new Duelo({ semilla: 8, luchadores: [caballero('A', 0), caballero('B', 1)] });
    const ia = new IADuelo(1, 'campeon', 8);
    for (let i = 0; i < 60 * 40 && d.fase === 'combate'; i++) {
      const a = d.luchadores[0]!, b = d.luchadores[1]!;
      const cerca = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 2;
      d.paso([mirando(d, 0, { mz: cerca ? 0 : 1, atacar: cerca && a.estado === 'libre', dir: 'derecha' }), ia.decidir(d)]);
    }
    const uso = ia.pensamiento.usoDirecciones;
    expect(uso.derecha).toBeGreaterThan(uso.arriba + uso.abajo + uso.izquierda);
    ia.ordenar('defender', 0);
    expect(ia.orden).toBe('defender');
  });
});

describe('torneo y entrenamiento (F7)', () => {
  it('el cuadro tiene 8 puestos: el jugador, seis rivales sorteados y el campeón en la otra mitad', () => {
    const c = sortearCuadro(123);
    expect(c.length).toBe(8);
    expect(c[0]).toBeNull();
    expect(c[7]!.final).toBe(true);
    expect(new Set(c.slice(1).map((r) => r!.id)).size).toBe(7);
    expect(sortearCuadro(123).map((r) => r?.id)).toEqual(c.map((r) => r?.id));
  });

  it('un combate del torneo entre la IA se simula hasta el final', async () => {
    await iniciarFisica();
    const r = simularCombate(RIVALES[0]!, RIVALES[1]!, 77);
    expect([0, 1]).toContain(r.ganador);
    expect(r.marcador).toMatch(/^\d–\d$/);
  });

  it('el tutorial avanza cuando se cumple el paso', async () => {
    await iniciarFisica();
    const d = new Duelo({ semilla: 1, luchadores: [caballero('A', 0), { ...caballero('M', 1), inmortal: true }] });
    const t = new Tutorial();
    expect(t.comprobar(d, [])).toBe(false);
    for (let i = 0; i < 120; i++) d.paso([{ ...comandoVacio(0), mx: 1 }, mirando(d, 1)]);
    expect(t.comprobar(d, d.eventosPaso)).toBe(true);
    t.avanzar(d);
    expect(t.paso).toBe(1);
  });
});
