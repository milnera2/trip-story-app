import type * as T from 'three';
import { build } from './characterImage.web';
import type { CharacterId } from './characters';
import { getSettings } from './settings';

// Animated 3D characters for the map: they stand and breathe, walk, run, drive a little car or fly
// a little plane, and turn to face the way they are going. One WebGL renderer draws every character
// into its own small canvas, so the map never holds more than one extra graphics context.

export type Motion = 'idle' | 'walk' | 'run' | 'drive' | 'fly';

// Speed in metres per second to a way of moving. Cars rarely pass 200 km/h, planes rarely go slower.
export function motionFor(speed: number | null | undefined): Motion {
  if (speed == null || !Number.isFinite(speed) || speed < 0.6) return 'idle';
  if (speed < 2.6) return 'walk';
  if (speed < 6) return 'run';
  if (speed < 60) return 'drive';
  return 'fly';
}

export const MOTION_WORDS: Record<Motion, string> = { idle: 'Standing', walk: 'Walking', run: 'Running', drive: 'Driving', fly: 'Flying' };

const SIZE = 192;
// Seconds of standing still before the character sits down.
const SIT_AFTER = 5;
type Stage = { three: typeof T; renderer: T.WebGLRenderer; scene: T.Scene; camera: T.PerspectiveCamera };
let stage: Promise<Stage> | null = null;
const getStage = () =>
  (stage ??= import('three').then((three) => {
    const renderer = new three.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE, false);
    renderer.setClearColor(0x000000, 0);
    const scene = new three.Scene();
    scene.add(new three.HemisphereLight(0xffffff, 0x8a96a8, 1.5));
    const key = new three.DirectionalLight(0xffffff, 2.4);
    key.position.set(3, 6, 6);
    const rim = new three.DirectionalLight(0xbfe0ff, 0.9);
    rim.position.set(-4, 2, -3);
    scene.add(key, rim);
    return { three, renderer, scene, camera: new three.PerspectiveCamera(30, 1, 0.1, 100) };
  }));

type Parts = {
  root: T.Group;
  rig: T.Group;
  car: T.Group;
  wheels: T.Mesh[];
  plane: T.Group;
  ledge: T.Group;
  prop: T.Mesh;
  arms: T.Object3D[];
  feet: T.Object3D[];
  base: Map<T.Object3D, { p: T.Vector3; r: T.Euler }>;
};

function mat(three: typeof T, c: string | T.Color, rough = 0.5) {
  return new three.MeshStandardMaterial({ color: c, roughness: rough, metalness: 0 });
}

function vehicles(three: typeof T, color: string) {
  const accent = new three.Color(color);
  const body = new three.Color('#F4EEE4');
  const dark = new three.Color('#2A2A33');
  const glow = new three.Color('#FFE08A');
  const mesh = (geo: T.BufferGeometry, c: T.Color, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0]) => {
    const m = new three.Mesh(geo, mat(three, c));
    m.position.set(...pos);
    m.rotation.set(...rot);
    return m;
  };

  // A little open-top car: the character sits in it with only the head and arms showing.
  const car = new three.Group();
  car.add(mesh(new three.BoxGeometry(2.6, 0.9, 4.2), body, [0, -1.55, 0.1]));
  car.add(mesh(new three.BoxGeometry(2.62, 0.22, 4.22), accent, [0, -1.25, 0.1]));
  car.add(mesh(new three.BoxGeometry(2.2, 0.55, 1.1), accent, [0, -0.95, 1.55]));
  car.add(mesh(new three.BoxGeometry(2.0, 0.6, 0.08), new three.Color('#BFE6F5'), [0, -0.55, 1.0], [-0.35, 0, 0]));
  ([-1, 1] as const).forEach((s) => car.add(mesh(new three.SphereGeometry(0.16, 16, 12), glow, [s * 0.85, -1.4, 2.22])));
  const wheels: T.Mesh[] = [];
  for (const [x, z] of [[-1.35, 1.35], [1.35, 1.35], [-1.35, -1.15], [1.35, -1.15]]) {
    const w = mesh(new three.CylinderGeometry(0.55, 0.55, 0.4, 20), dark, [x, -2.0, z], [0, 0, Math.PI / 2]);
    w.add(mesh(new three.CylinderGeometry(0.25, 0.25, 0.42, 12), body, [0, 0, 0]));
    wheels.push(w);
    car.add(w);
  }

  // A little propeller plane with the character in the cockpit.
  const plane = new three.Group();
  plane.add(mesh(new three.CapsuleGeometry(0.85, 3.4, 8, 20), body, [0, -1.5, 0], [Math.PI / 2, 0, 0]));
  plane.add(mesh(new three.BoxGeometry(7.2, 0.16, 1.3), body, [0, -1.55, 0.2]));
  ([-1, 1] as const).forEach((s) => plane.add(mesh(new three.BoxGeometry(1.1, 0.18, 1.32), accent, [s * 3.1, -1.55, 0.2])));
  plane.add(mesh(new three.BoxGeometry(2.6, 0.12, 0.8), body, [0, -1.25, -2.3]));
  plane.add(mesh(new three.BoxGeometry(0.14, 1.2, 0.9), accent, [0, -0.7, -2.3]));
  plane.add(mesh(new three.ConeGeometry(0.4, 0.6, 16), accent, [0, -1.5, 2.75], [Math.PI / 2, 0, 0]));
  const prop = mesh(new three.BoxGeometry(2.4, 0.18, 0.06), dark, [0, -1.5, 3.08]);
  plane.add(prop);

  // A bit of rooftop to sit on when you are standing on a building: wall, windows and a tiled edge.
  const ledge = new three.Group();
  ledge.add(mesh(new three.BoxGeometry(3.4, 1.8, 1.8), new three.Color('#E9D8C4'), [0, -2.95, -0.65]));
  ledge.add(mesh(new three.BoxGeometry(3.7, 0.22, 2.0), new three.Color('#C8643E'), [0, -1.95, -0.65]));
  ([-1, 1] as const).forEach((s) => ledge.add(mesh(new three.BoxGeometry(0.55, 0.65, 0.05), new three.Color('#3B5A73'), [s * 0.85, -2.75, 0.26])));
  return { car, wheels, plane, prop, ledge };
}

function makeParts(three: typeof T, id: CharacterId, color: string): Parts {
  const model = build(three, id, color);
  model.rotation.y = 0;
  const rig = new three.Group();
  rig.add(model);
  const { car, wheels, plane, prop, ledge } = vehicles(three, color);
  const root = new three.Group();
  root.add(rig, car, plane, ledge);
  const arms = ['armL', 'armR'].map((n) => model.getObjectByName(n)).filter(Boolean) as T.Object3D[];
  const feet = ['footL', 'footR'].map((n) => model.getObjectByName(n)).filter(Boolean) as T.Object3D[];
  const base = new Map<T.Object3D, { p: T.Vector3; r: T.Euler }>();
  [...arms, ...feet, rig, root].forEach((o) => base.set(o, { p: o.position.clone(), r: o.rotation.clone() }));
  return { root, rig, car, wheels, plane, prop, ledge, arms, feet, base };
}

const actors = new Set<LiveCharacter>();
let raf = 0;
let lastDraw = 0;

function loop(now: number) {
  raf = actors.size ? requestAnimationFrame(loop) : 0;
  // 30 frames a second is plenty for a marker, and nothing is drawn while the tab is hidden.
  if (now - lastDraw < 33 || document.hidden) return;
  const dt = Math.min(0.1, (now - lastDraw) / 1000);
  lastDraw = now;
  getStage().then((s) => actors.forEach((a) => a.draw(s, now / 1000, dt)));
}

export class LiveCharacter {
  motion: Motion = 'idle';
  // Compass direction the character faces on screen, in degrees (0 = up), or null to face the viewer.
  facing: number | null = null;
  // Where it sits down after standing still for a while: on the ground, or on the edge of a roof.
  perch: 'ground' | 'roof' = 'ground';
  private idleSince = 0;
  private lastMotion: Motion | null = null;
  private parts: Parts | null = null;
  private yaw = 0;
  private zoom = 11;
  private ctx: CanvasRenderingContext2D | null;
  private key = '';

  constructor(private canvas: HTMLCanvasElement, id: CharacterId, color: string) {
    canvas.width = SIZE;
    canvas.height = SIZE;
    this.ctx = canvas.getContext('2d');
    this.set(id, color);
    actors.add(this);
    if (!raf) raf = requestAnimationFrame(loop);
  }

  // A new colour or character from the profile swaps the model in place.
  set(id: CharacterId, color: string) {
    const key = `${id}:${color}`;
    if (key === this.key) return;
    this.key = key;
    getStage().then(({ three }) => {
      if (this.key !== key || !actors.has(this)) return;
      this.dispose3d();
      this.parts = makeParts(three, id, color);
    });
  }

  draw({ renderer, scene, camera }: Stage, t: number, dt: number) {
    const p = this.parts;
    if (!p || !this.ctx) return;
    const still = getSettings().reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const time = still ? 0 : t;
    const m = this.motion;
    const reset = (o: T.Object3D) => {
      const b = p.base.get(o);
      if (b) {
        o.position.copy(b.p);
        o.rotation.copy(b.r);
      }
    };
    [...p.arms, ...p.feet, p.rig, p.root].forEach(reset);
    p.rig.scale.setScalar(1);
    p.car.position.y = 0;
    p.car.visible = m === 'drive';
    p.plane.visible = m === 'fly';
    p.ledge.visible = false;
    p.feet.forEach((f) => (f.visible = m !== 'drive' && m !== 'fly'));

    if (m === 'walk' || m === 'run') {
      const run = m === 'run';
      const phase = time * (run ? 13 : 8);
      p.feet.forEach((f, i) => {
        const s = Math.sin(phase + i * Math.PI);
        f.position.z += s * (run ? 0.45 : 0.32);
        f.position.y += Math.max(0, Math.cos(phase + i * Math.PI)) * (run ? 0.3 : 0.18);
      });
      p.arms.forEach((a, i) => (a.rotation.x = Math.sin(phase + (i + 1) * Math.PI) * (run ? 0.9 : 0.55)));
      p.rig.position.y += Math.abs(Math.sin(phase)) * (run ? 0.2 : 0.1);
      p.rig.rotation.z = Math.sin(phase) * 0.05;
      p.rig.rotation.x = run ? 0.18 : 0.05;
    } else if (m === 'drive') {
      p.rig.scale.setScalar(0.78);
      p.rig.position.y += 0.05 + Math.sin(time * 17) * 0.03;
      p.rig.position.z -= 0.35;
      p.arms.forEach((a) => (a.rotation.x = -1.1));
      p.car.position.y = Math.sin(time * 17) * 0.025;
      if (!still) p.wheels.forEach((w) => (w.rotation.x += dt * 14));
    } else if (m === 'fly') {
      p.rig.position.y += 0.35;
      p.rig.position.z += 0.35;
      p.rig.scale.setScalar(0.7);
      p.arms.forEach((a) => (a.rotation.x = -0.7));
      if (!still) p.prop.rotation.z += dt * 40;
      p.root.rotation.z = Math.sin(time * 0.9) * 0.14;
      p.root.position.y = Math.sin(time * 1.3) * 0.15;
    } else {
      // Standing: breathe and glance around. After a few seconds it sits down and swings its legs.
      if (this.lastMotion !== 'idle') this.idleSince = t;
      const raw = still ? 1 : Math.min(1, Math.max(0, (t - this.idleSince - SIT_AFTER) / 0.7));
      const sit = raw * raw * (3 - 2 * raw);
      const breathe = Math.sin(time * 2.2);
      p.rig.position.y += breathe * 0.04 * (1 - sit);
      p.rig.scale.set(1, 1 + breathe * 0.015, 1);
      p.rig.rotation.y = Math.sin(time * 0.45) * 0.4 * (1 - sit);
      p.arms.forEach((a) => (a.rotation.x = breathe * 0.06 * (1 - sit)));
      if (sit > 0) {
        const swing = (i: number) => Math.sin(time * (this.perch === 'roof' ? 2.6 : 2) + i * Math.PI);
        if (this.perch === 'roof') {
          // Settled on the tiled edge, feet hanging over the front and swinging.
          p.ledge.visible = sit > 0.25;
          p.rig.position.y -= 0.15 * sit;
          p.feet.forEach((f, i) => {
            f.position.z += (0.55 + swing(i) * 0.3) * sit;
            f.position.y -= (0.45 - Math.max(0, swing(i)) * 0.2) * sit;
          });
          p.arms.forEach((a) => {
            a.position.z -= 0.25 * sit;
            a.rotation.x += 0.35 * sit;
          });
        } else {
          // On the ground, legs out in front, kicking gently.
          p.rig.position.y -= 0.75 * sit;
          p.feet.forEach((f, i) => {
            f.position.y += (0.6 + Math.max(0, swing(i)) * 0.2) * sit;
            f.position.z += 0.7 * sit;
          });
          p.arms.forEach((a) => {
            a.position.z -= 0.35 * sit;
            a.position.y -= 0.2 * sit;
            a.rotation.x += 0.6 * sit;
          });
        }
        p.rig.rotation.z = Math.sin(time * 1.1) * 0.04 * sit;
      }
    }
    this.lastMotion = m;

    // The model looks along +z; on screen north is away from the camera (-z) and east is +x.
    const want = this.facing === null ? -0.4 : Math.PI - (this.facing * Math.PI) / 180;
    const diff = ((((want - this.yaw) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    this.yaw += diff * Math.min(1, dt * 6);
    p.root.rotation.y = this.yaw;

    // Pull the camera back for the wider car and plane.
    const onRoof = p.ledge.visible;
    const zoomTo = m === 'fly' ? 21 : m === 'drive' ? 15 : onRoof ? 13 : 11;
    this.zoom += (zoomTo - this.zoom) * Math.min(1, dt * 4);
    camera.position.set(0, this.zoom * 0.42, this.zoom);
    camera.lookAt(0, m === 'drive' ? -1 : m === 'fly' ? -1.1 : onRoof ? -1.1 : -0.25, 0);

    scene.add(p.root);
    renderer.render(scene, camera);
    scene.remove(p.root);
    this.ctx.clearRect(0, 0, SIZE, SIZE);
    this.ctx.drawImage(renderer.domElement, 0, 0);
  }

  private dispose3d() {
    this.parts?.root.traverse((o) => {
      const mesh = o as T.Mesh;
      if (mesh.isMesh) {
        mesh.geometry.dispose();
        (mesh.material as T.Material).dispose();
      }
    });
    this.parts = null;
  }

  dispose() {
    actors.delete(this);
    this.dispose3d();
  }
}
