import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  attribute, positionLocal, normalLocal, uniform, vec3, float, sin, cos, abs, mix, clamp, smoothstep, step, hash, instanceIndex, time,
  transformNormalToView, select,
} from 'three/tsl';
import { Rng } from '../core/rng.ts';
import { ARENA, GRADAS, enSector, normalElipse, puntoElipse, angulosEquidistantes } from './elipse.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Nodo = any;

/** Figura sentada de pocos triángulos. Atributos: `parte` (0 cuerpo, 1 cabeza, 2 brazo, 3 piernas) y `lado` (±1 en los brazos). */
function figura(): THREE.BufferGeometry {
  const piezas: { g: THREE.BufferGeometry; parte: number; lado: number }[] = [];
  const add = (g: THREE.BufferGeometry, parte: number, lado = 0) => piezas.push({ g: g.toNonIndexed(), parte, lado });
  const muslos = new THREE.BoxGeometry(0.36, 0.14, 0.42);
  muslos.translate(0, 0.07, 0.14);
  add(muslos, 3);
  const piernas = new THREE.BoxGeometry(0.3, 0.44, 0.13);
  piernas.translate(0, -0.15, 0.34);
  add(piernas, 3);
  const torso = new THREE.CylinderGeometry(0.165, 0.15, 0.56, 7, 1);
  torso.scale(1, 1, 0.68);
  torso.translate(0, 0.42, 0.02);
  add(torso, 0);
  const cabeza = new THREE.SphereGeometry(0.1, 8, 6);
  cabeza.scale(0.92, 1.08, 1);
  cabeza.translate(0, 0.83, 0.03);
  add(cabeza, 1);
  for (const lado of [-1, 1]) {
    const brazo = new THREE.BoxGeometry(0.085, 0.5, 0.09);
    brazo.translate(lado * 0.205, 0.42, 0.04);
    add(brazo, 2, lado);
  }
  const todo = mergeGeometries(piezas.map(({ g, parte, lado }) => {
    const n = g.getAttribute('position').count;
    g.setAttribute('parte', new THREE.BufferAttribute(new Float32Array(n).fill(parte), 1));
    g.setAttribute('lado', new THREE.BufferAttribute(new Float32Array(n).fill(lado), 1));
    g.deleteAttribute('uv');
    return g;
  }))!;
  return todo;
}

const rotY = (v: Nodo, a: Nodo) => vec3(v.x.mul(cos(a)).add(v.z.mul(sin(a))), v.y, v.z.mul(cos(a)).sub(v.x.mul(sin(a))));

/**
 * Público de la Gran Liza (F4, sección 6): unas 6 000 personas en una sola llamada de dibujo.
 * Cambio respecto al plan: en vez de texturas de animación (VAT) horneadas y tres niveles de detalle,
 * cada figura se anima en la GPU con el sombreador de vértices (sentarse, levantarse, alzar los
 * brazos, botar); con unos 130 triángulos por persona no hacen falta impostores.
 *
 * `emocion` (0–1) sube con los golpes fuertes, las paradas y las caídas, y baja sola.
 */
export class Publico {
  readonly grupo = new THREE.Group();
  readonly cuantos: number;
  private readonly emocion = uniform(0.1);
  private objetivo = 0.1;
  private valor = 0.1;
  /** Murmullo de fondo (0–1) para el audio. */
  get animo(): number { return this.valor; }

  constructor(op: { semilla: number; densidad: number }) {
    const rng = new Rng(op.semilla * 31 + 5);
    const asientos: { p: THREE.Vector3; giro: number }[] = [];
    const sentar = (d: number, h: number, paso: number, densidad: number, saltar: (th: number) => boolean) => {
      for (const th of angulosEquidistantes(d, paso, rng.siguiente())) {
        if (saltar(th) || !rng.prob(densidad)) continue;
        const thj = th + (rng.siguiente() - 0.5) * 0.004;
        const p = puntoElipse(thj, d + rng.rango(-0.04, 0.06), h);
        const n = normalElipse(thj, d);
        // La figura mira hacia +Z local: se gira para mirar al ruedo, con un poco de variación.
        const giro = Math.atan2(-n.x, -n.z) + rng.rango(-0.25, 0.25);
        asientos.push({ p, giro });
      }
    };
    const g = GRADAS;
    for (let k = 0; k < g.filas; k++) {
      const d = g.d0 + k * g.huella + 0.34, h = g.h0 + k * g.contrahuella;
      sentar(d, h, 0.56, op.densidad * (k < 2 ? 0.95 : 1), (th) => (enSector(th, 'palco', 0.01) && d < 5) || (k >= 4 && enSector(th, 'derrumbe')));
      // En las tablas nuevas del sector derrumbado se sienta menos gente.
      if (k >= 4) sentar(d, h + 0.04, 0.56, op.densidad * 0.5, (th) => !enSector(th, 'derrumbe', -0.01));
    }
    const m = g.madera;
    for (let j = 0; j < m.filas; j++) {
      const d = m.d0 + j * m.huella + 0.45, h = m.h0 + (j + 1) * m.contrahuella;
      sentar(d, h, 0.55, op.densidad * 0.92, (th) => enSector(th, 'derrumbe', 0.03));
    }
    this.cuantos = asientos.length;

    const base = figura();
    const geo = new THREE.InstancedBufferGeometry();
    for (const n of ['position', 'normal', 'parte', 'lado']) geo.setAttribute(n, base.getAttribute(n));
    const ofs = new Float32Array(this.cuantos * 3), giro = new Float32Array(this.cuantos);
    asientos.forEach((a, i) => { ofs.set([a.p.x, a.p.y, a.p.z], i * 3); giro[i] = a.giro; });
    geo.setAttribute('ofs', new THREE.InstancedBufferAttribute(ofs, 3));
    geo.setAttribute('giro', new THREE.InstancedBufferAttribute(giro, 1));
    geo.instanceCount = this.cuantos;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), ARENA.A + 20);

    const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 });
    const parte = attribute<'float'>('parte', 'float');
    const lado = attribute<'float'>('lado', 'float');
    const ofsN = attribute<'vec3'>('ofs', 'vec3');
    const giroN = attribute<'float'>('giro', 'float');
    const h1 = hash(instanceIndex), h2 = hash(instanceIndex.add(7919)), h3 = hash(instanceIndex.add(15485)), h4 = hash(instanceIndex.add(3571));
    const E = this.emocion;
    const esBrazo = step(1.5, parte).mul(step(parte, 2.5));
    const esPierna = step(2.5, parte);
    // Levantarse: los más exaltados primero.
    const levantar = smoothstep(float(0.35), float(0.8), E.mul(h2.mul(0.9).add(0.45)));
    // Brazos: alzarlos y agitarlos.
    const brazos = clamp(E.mul(1.7).sub(h3.mul(0.95)), 0, 1).mul(sin(time.mul(7).add(h1.mul(40))).mul(0.25).add(0.75));
    const hombro = vec3(lado.mul(0.205), float(0.66), float(0.04));
    const rel = positionLocal.sub(hombro);
    const a = brazos.mul(-2.6).mul(esBrazo);
    const relRot = vec3(rel.x.add(lado.mul(brazos).mul(0.05)), rel.y.mul(cos(a)).sub(rel.z.mul(sin(a))), rel.y.mul(sin(a)).add(rel.z.mul(cos(a))));
    let p: Nodo = select(esBrazo.greaterThan(0.5), hombro.add(relRot), positionLocal);
    // De pie: el cuerpo sube y las piernas se estiran (bajan respecto al cuerpo).
    const bote = abs(sin(time.mul(8).add(h1.mul(13)))).mul(0.05).mul(E).mul(h4);
    const vaiven = sin(time.mul(0.6).add(h1.mul(30))).mul(0.012);
    p = p.add(vec3(vaiven, levantar.mul(0.34).mul(float(1).sub(esPierna.mul(0.6))).add(bote), 0));
    mat.positionNode = rotY(p, giroN).add(ofsN);
    mat.normalNode = transformNormalToView(rotY(normalLocal, giroN)).normalize();

    // Ropa de lana y lino con tintes de la época; piel, pelo y gorros.
    // Tintes de la época, apagados por el uso: la mayoría viste lana parda sin teñir.
    const lana = mix(vec3(0.16, 0.12, 0.08), vec3(0.24, 0.07, 0.045), step(0.62, h1));
    const conGlasto = mix(lana, vec3(0.08, 0.1, 0.17), step(0.84, h2));
    const conLino = mix(conGlasto, vec3(0.36, 0.33, 0.26), step(0.82, h3));
    const conGualda = mix(conLino, vec3(0.32, 0.26, 0.1), step(0.95, h4));
    const ropa = conGualda.mul(h4.mul(0.45).add(0.65));
    const calzas = mix(vec3(0.08, 0.065, 0.05), vec3(0.22, 0.17, 0.11), h2);
    const piel = mix(vec3(0.58, 0.39, 0.29), vec3(0.3, 0.18, 0.12), h3.mul(h3));
    const pelo = mix(vec3(0.06, 0.04, 0.03), vec3(0.4, 0.28, 0.14), step(0.8, h1));
    const gorro = mix(vec3(0.3, 0.06, 0.04), vec3(0.15, 0.12, 0.09), step(0.5, h2));
    const yCabeza = positionLocal.y.sub(0.83);
    const cabeza = mix(piel, mix(pelo, gorro, step(0.7, h4)), step(0.035, yCabeza).mul(step(0.25, h3)));
    const col: Nodo = select(parte.lessThan(0.5), ropa, select(parte.lessThan(1.5), cabeza, select(parte.lessThan(2.5), ropa.mul(0.9), calzas)));
    mat.colorNode = col;

    const malla = new THREE.Mesh(geo, mat);
    malla.frustumCulled = false;
    malla.receiveShadow = true;
    malla.castShadow = false;
    this.grupo.add(malla);
    this.grupo.add(this.construirPalco());
  }

  /** El rey y los nobles en el palco: figuras propias con ropas ricas y coronas. */
  private construirPalco(): THREE.Group {
    const g = new THREE.Group();
    const base = figura();
    const ricos: [number, THREE.Color, boolean][] = [
      [0, new THREE.Color(0.25, 0.05, 0.22), true],
      [-1.6, new THREE.Color(0.06, 0.1, 0.3), true],
      [1.6, new THREE.Color(0.4, 0.06, 0.04), false],
      [-3.2, new THREE.Color(0.08, 0.2, 0.08), false],
      [3.2, new THREE.Color(0.32, 0.25, 0.06), false],
    ];
    const oro = new THREE.MeshStandardNodeMaterial({ color: 0xd4a640, metalness: 1, roughness: 0.3 });
    for (const [x, c, corona] of ricos) {
      const mat = new THREE.MeshPhysicalNodeMaterial({ roughness: 0.6, sheen: 1, sheenColor: c.clone().multiplyScalar(2.5) });
      const parte = attribute<'float'>('parte', 'float');
      mat.colorNode = select(parte.lessThan(0.5), vec3(c.r, c.g, c.b), select(parte.lessThan(1.5), vec3(0.55, 0.37, 0.28), select(parte.lessThan(2.5), vec3(c.r, c.g, c.b).mul(0.85), vec3(0.05, 0.04, 0.04))));
      const m = new THREE.Mesh(base, mat);
      const s = x === 0 ? 1.08 : 1;
      m.scale.setScalar(s);
      m.position.set(x, 4.27, ARENA.B + 2.55);
      m.rotation.y = Math.PI;
      m.castShadow = true;
      g.add(m);
      if (corona) {
        const k = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.095, x === 0 ? 0.09 : 0.05, 10, 1, true), oro);
        k.position.set(x, 4.27 + (0.92 + 0.02) * s, ARENA.B + 2.55 - 0.03);
        g.add(k);
      }
    }
    return g;
  }

  /** Reacción a un suceso del combate (0–1): golpe fuerte ~0.5, parada ~0.6, caída 1. */
  reaccionar(fuerza: number): void {
    this.objetivo = Math.min(1, Math.max(this.objetivo, this.valor + fuerza * 0.6, fuerza));
  }

  actualizar(dt: number): void {
    // Sube deprisa y baja despacio hasta el murmullo de fondo.
    const k = this.objetivo > this.valor ? 1 - Math.exp(-dt * 6) : 1 - Math.exp(-dt * 0.7);
    this.valor += (this.objetivo - this.valor) * k;
    this.objetivo += (0.1 - this.objetivo) * (1 - Math.exp(-dt * 0.5));
    this.emocion.value = this.valor;
  }
}
