import * as THREE from 'three';
import { type AnimalSpecies } from './biomes.js';
import { heightAt } from './world.js';
import { spawnBurst } from './particles.js';

interface AnimalLeg { upper: THREE.Object3D; lower: THREE.Object3D | null; }

export interface AnimalData {
  cfg:    AnimalSpecies & { id: number };
  state:  'wander' | 'rest' | 'flee' | 'hunt';
  stateT: number;
  dir:    number;
  speed:  number;
  t:      number;
  home:   THREE.Vector3;
  legs:   AnimalLeg[];
  body:   THREE.Object3D;
  head:   THREE.Object3D;
  tail:   THREE.Object3D;
  neck:   THREE.Object3D | null;
  w1:     THREE.Object3D | null;  // wing left (birds)
  w2:     THREE.Object3D | null;  // wing right (birds)
  // Animation extras
  headYaw:     number;   // current head yaw (smoothed)
  grazingT:    number;   // grazing phase timer
  fleeScramble: number;  // panic scramble factor (0..1, decays)
  // Predator/prey
  huntTarget:   number;  // (predators only) index into the animals array, -1 = none
  huntCooldown: number;  // (predators only) seconds until next hunt allowed
  huntImmunity: number;  // (prey only) seconds of safety after a narrow escape/catch
}

export const MAX_ANIMALS = 350;
let animalIdCounter = 0;

// Species names that use the "pacing" gait (same-side legs together)
// Includes giraffes, camels and their relatives
const PACING_SPECIES = new Set([
  'Giraffe', 'Camel', 'Llama', 'Alpaca',
]);

// Feline species — back-heavy power burst on flee, low crouch
const FELINE_SPECIES = new Set([
  'Lion', 'Tiger', 'Cheetah', 'Leopard', 'Jaguar', 'Ocelot', 'Snow Leopard',
]);

// Canid / wolf-like species — energetic wag, light trot
const CANID_SPECIES = new Set([
  'Grey Wolf', 'Arctic Wolf', 'Dingo', 'Hyena', 'Jackal',
]);

// Predator/prey simulation ---------------------------------------------------
// Predators actively stalk and chase the nearest valid prey within range.
// Anything not listed here (and not in SAFE_FROM_HUNT) is fair game as prey.
const PREDATOR_SPECIES = new Set([
  'Lion', 'Cheetah', 'Tiger', 'Jaguar', 'Snow Leopard', 'Ocelot', 'Lynx',
  'Grey Wolf', 'Arctic Wolf', 'Dingo', 'Hyena',
  'Polar Bear', 'Brown Bear', 'Himalayan Bear',
  'Saltwater Croc', 'Anaconda', 'Tasmanian Devil', 'Golden Eagle',
]);
// Too large/tough to be realistic prey, even though they're herbivores
const SAFE_FROM_HUNT = new Set([
  'Elephant', 'Giraffe', 'Cape Buffalo', 'Musk Ox', 'Yak', 'Walrus',
]);
const HUNT_DETECT_RANGE = 45;   // predator: how far it can notice prey
const HUNT_GIVEUP_RANGE = 65;   // predator: distance at which it breaks off
const HUNT_STRIKE_RANGE = 2.6;  // predator: distance to "catch" prey
const PREY_AWARE_RANGE  = 32;   // prey: how far it can notice a predator

function isPredator(name: string) { return PREDATOR_SPECIES.has(name); }
function isHuntable(name: string) { return !PREDATOR_SPECIES.has(name) && !SAFE_FROM_HUNT.has(name); }

export function makeAnimal(spec: AnimalSpecies): { group: THREE.Group; ud: AnimalData } {
  const group = new THREE.Group();
  const cfg   = { ...spec, id: animalIdCounter++ };
  const mat     = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.88, metalness: 0 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.95 });

  let body:  THREE.Object3D;
  let head:  THREE.Object3D;
  let tail:  THREE.Object3D;
  let neck:  THREE.Object3D | null = null;
  let w1:    THREE.Object3D | null = null;
  let w2:    THREE.Object3D | null = null;
  const legs: AnimalLeg[] = [];

  const s = cfg.scale, bl = cfg.bodyLen, bh = cfg.bodyH, ll = cfg.legLen;

  // ── Bird ───────────────────────────────────────────────────────────────────
  if (cfg.kind === 'bird') {
    body = new THREE.Mesh(new THREE.CapsuleGeometry(bh * s * 0.4, bl * s * 0.5, 3, 8), mat);
    (body as THREE.Mesh).rotation.x = Math.PI / 2;
    body.position.y = ll * s + bh * s * 0.4;
    group.add(body);

    head = new THREE.Group();
    const skulll = new THREE.Mesh(new THREE.SphereGeometry(bh * s * 0.35, 8, 6), mat);
    (head as THREE.Group).add(skulll);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(bh * s * 0.08, bh * s * 0.35, 5), darkMat);
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(bh * s * 0.37, 0, 0);
    (head as THREE.Group).add(beak);
    head.position.set(bl * s * 0.4, ll * s + bh * s * 0.8, 0);
    group.add(head);

    // Wing groups with pivot at body attachment
    const makeWing = (side: number) => {
      const wGroup = new THREE.Group();
      wGroup.position.set(0, ll * s + bh * s * 0.5, side * bh * s * 0.45);
      const wMesh = new THREE.Mesh(
        new THREE.BoxGeometry(bl * s * 0.55, 0.05, bh * s * 0.4),
        mat
      );
      wMesh.position.set(0, 0, side * bh * s * 0.2);
      wGroup.add(wMesh);
      return wGroup;
    };
    w1 = makeWing( 1); group.add(w1);
    w2 = makeWing(-1); group.add(w2);

    tail = new THREE.Mesh(new THREE.ConeGeometry(bh * s * 0.12, bh * s * 0.4, 5), mat);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(-bl * s * 0.35, ll * s + bh * s * 0.3, 0);
    group.add(tail);

    // Stubby legs
    for (let i = 0; i < 2; i++) {
      const upper = new THREE.Mesh(
        new THREE.CylinderGeometry(bh * s * 0.05, bh * s * 0.04, ll * s * 0.5, 5), mat
      );
      upper.position.set(0, ll * s * 0.25, (i === 0 ? 0.15 : -0.15) * s);
      group.add(upper);
      legs.push({ upper, lower: null });
    }

  // ── Reptile ─────────────────────────────────────────────────────────────────
  } else if (cfg.kind === 'reptile') {
    body = new THREE.Mesh(new THREE.CapsuleGeometry(bh * s * 0.45, bl * s * 0.8, 4, 8), mat);
    (body as THREE.Mesh).rotation.z = Math.PI / 2;
    body.position.y = bh * s * 0.3;
    group.add(body);

    head = new THREE.Group();
    const hm = new THREE.Mesh(new THREE.BoxGeometry(bl * s * 0.3, bh * s * 0.25, bh * s * 0.4), mat);
    (head as THREE.Group).add(hm);
    head.position.set(bl * s * 0.6, bh * s * 0.35, 0);
    group.add(head);

    tail = new THREE.Mesh(new THREE.ConeGeometry(bh * s * 0.1, bl * s * 0.6, 6), mat);
    tail.rotation.z = Math.PI / 2;
    tail.position.set(-bl * s * 0.65, bh * s * 0.25, 0);
    group.add(tail);

    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const fwd  = i < 2 ? 1 : -1;
      const upper = new THREE.Mesh(
        new THREE.CylinderGeometry(bh * s * 0.06, bh * s * 0.05, ll * s * 0.55, 5), mat
      );
      upper.rotation.z = Math.PI / 2 * side;
      upper.position.set(fwd * bl * s * 0.25, bh * s * 0.25, side * bh * s * 0.55);
      group.add(upper);
      legs.push({ upper, lower: null });
    }

  // ── Quadruped ────────────────────────────────────────────────────────────────
  } else {
    body = new THREE.Mesh(new THREE.CapsuleGeometry(bh * s * 0.5, bl * s * 0.8, 4, 10), mat);
    (body as THREE.Mesh).rotation.z = Math.PI / 2;
    body.position.y = (ll + bh * 0.5) * s;
    group.add(body);

    neck = new THREE.Mesh(
      new THREE.CylinderGeometry(bh * s * 0.28, bh * s * 0.32, bh * s * 0.8, 7), mat
    );
    neck.position.set(bl * s * 0.4, (ll + bh * 0.65) * s, 0);
    neck.rotation.z = -Math.PI / 4;
    group.add(neck);

    head = new THREE.Group();
    const skull = new THREE.Mesh(
      new THREE.BoxGeometry(bl * s * 0.28, bh * s * 0.32, bh * s * 0.38), mat
    );
    (head as THREE.Group).add(skull);
    const snout = new THREE.Mesh(
      new THREE.BoxGeometry(bl * s * 0.18, bh * s * 0.22, bh * s * 0.28), mat
    );
    snout.position.set(bl * s * 0.21, -bh * s * 0.05, 0);
    (head as THREE.Group).add(snout);
    const eye1 = new THREE.Mesh(new THREE.SphereGeometry(bh * s * 0.045, 6, 5), darkMat);
    eye1.position.set(bl * s * 0.11, bh * s * 0.08,  bh * s * 0.19);
    const eye2 = eye1.clone(); eye2.position.z = -bh * s * 0.19;
    (head as THREE.Group).add(eye1, eye2);
    head.position.set(bl * s * 0.7, (ll + bh * 0.95) * s, 0);
    group.add(head);

    tail = new THREE.Group();
    const tailMesh = new THREE.Mesh(
      new THREE.ConeGeometry(bh * s * 0.12, bl * s * 0.4, 6), mat
    );
    tailMesh.position.y = -bl * s * 0.2;
    (tail as THREE.Group).add(tailMesh);
    tail.position.set(-bl * s * 0.52, (ll + bh * 0.4) * s, 0);
    tail.rotation.z = Math.PI / 3 * (1 + cfg.tailUp);
    group.add(tail);

    // Four legs with lower segment
    const legGeo      = new THREE.CylinderGeometry(bh * s * 0.11, bh * s * 0.09, ll * s * 0.5, 6);
    const lowerGeo    = new THREE.CylinderGeometry(bh * s * 0.08, bh * s * 0.07, ll * s * 0.45, 6);
    const legOffsets  = [
      [ bl * s * 0.3, 0,  bh * s * 0.38],
      [ bl * s * 0.3, 0, -bh * s * 0.38],
      [-bl * s * 0.3, 0,  bh * s * 0.38],
      [-bl * s * 0.3, 0, -bh * s * 0.38],
    ];
    for (const [lx, , lz] of legOffsets) {
      const upper = new THREE.Mesh(legGeo, mat);
      upper.position.set(lx, ll * s * 0.75, lz);
      const lower = new THREE.Mesh(lowerGeo, mat);
      lower.position.y = -ll * s * 0.48;
      upper.add(lower);
      const hoof = new THREE.Mesh(
        new THREE.CylinderGeometry(bh * s * 0.09, bh * s * 0.08, bh * s * 0.12, 6), darkMat
      );
      hoof.position.y = -ll * s * 0.25;
      lower.add(hoof);
      group.add(upper);
      legs.push({ upper, lower });
    }
  }

  group.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });

  const ud: AnimalData = {
    cfg,
    state: 'wander',
    stateT: 2 + Math.random() * 6,
    dir:    Math.random() * Math.PI * 2,
    speed:  cfg.speed,
    t:      Math.random() * 10,
    home:   new THREE.Vector3(),
    legs, body, head, tail, neck, w1, w2,
    headYaw: 0,
    grazingT: Math.random() * 8,
    fleeScramble: 0,
    huntTarget: -1,
    huntCooldown: Math.random() * 6, // stagger so predators don't all pounce at once
    huntImmunity: 0,
  };

  return { group, ud };
}

// ─── Tick ────────────────────────────────────────────────────────────────────

export function tickAnimals(
  animals: Array<{ group: THREE.Group; ud: AnimalData }>,
  playerPos: THREE.Vector3,
  playerRunning: boolean,
  dt: number, now: number,
  frame: number
) {
  const px = playerPos.x, pz = playerPos.z;
  const viewSq  = 400 * 400;
  const nearSq  = 100 * 100;
  const midSq   = 250 * 250;

  for (let i = 0; i < animals.length; i++) {
    const { group: a, ud } = animals[i];
    const dx = a.position.x - px, dz = a.position.z - pz;
    const dsq = dx * dx + dz * dz;

    if (dsq > viewSq) { a.visible = false; continue; }
    a.visible = true;

    const lodMid = dsq > nearSq;
    const lodFar  = dsq > midSq;
    // Far-range animals used to fully freeze (skip AI + movement) and only
    // "wake up" once the player got within 250 units, causing a visible pop.
    // Now they still get a cheap position/AI tick, just far less often.
    if (lodFar && frame % 6 !== 0) continue;
    if (lodMid && !lodFar && frame % 2 !== 0) continue;

    // Effective dt accounts for skipped frames so timers/movement stay
    // correct in wall-clock time regardless of update throttling.
    const edt = dt * (lodFar ? 6 : lodMid ? 2 : 1);
    ud.t += edt;

    // ── AI ────────────────────────────────────────────────────────────────────
    ud.stateT -= edt;
    ud.huntCooldown = Math.max(0, ud.huntCooldown - edt);
    ud.huntImmunity = Math.max(0, ud.huntImmunity - edt);

    if (ud.stateT <= 0 && ud.state !== 'hunt') {
      ud.state  = Math.random() < 0.3 ? 'rest' : 'wander';
      ud.stateT = 2 + Math.random() * 7;
    }
    const pDist = Math.sqrt(dsq);
    if (pDist < (playerRunning ? 18 : 8)) {
      ud.state  = 'flee';
      ud.dir    = Math.atan2(-dz, -dx);
      ud.stateT = 3 + Math.random() * 2;
      ud.fleeScramble = 1; // burst of panic
      ud.huntTarget = -1;  // player scared it off whatever it was doing
    }
    ud.fleeScramble = Math.max(0, ud.fleeScramble - edt * 1.5);

    // Prey: notice nearby predators and bolt (skipped while already fleeing
    // the player, and skipped at far range to keep this an O(n) scan on
    // only the near/mid-range animals actually worth the cost)
    if (!lodFar && ud.state !== 'flee' && ud.huntImmunity <= 0 && isHuntable(ud.cfg.name)) {
      let bestJ = -1, bestDsq = PREY_AWARE_RANGE * PREY_AWARE_RANGE;
      for (let j = 0; j < animals.length; j++) {
        if (j === i) continue;
        const pu = animals[j].ud;
        if (!isPredator(pu.cfg.name) || pu.state === 'flee') continue;
        const pdx = animals[j].group.position.x - a.position.x;
        const pdz = animals[j].group.position.z - a.position.z;
        const pdsq = pdx * pdx + pdz * pdz;
        if (pdsq < bestDsq) { bestDsq = pdsq; bestJ = j; }
      }
      if (bestJ !== -1) {
        const tp = animals[bestJ].group.position;
        ud.state  = 'flee';
        ud.dir    = Math.atan2(a.position.z - tp.z, a.position.x - tp.x);
        ud.stateT = 2 + Math.random() * 2;
        ud.fleeScramble = 1;
      }
    }

    // Predator: acquire, chase, and (rarely) catch prey
    if (!lodFar && isPredator(ud.cfg.name) && ud.state !== 'flee') {
      if (ud.huntTarget === -1 && ud.huntCooldown <= 0) {
        let bestJ = -1, bestDsq = HUNT_DETECT_RANGE * HUNT_DETECT_RANGE;
        for (let j = 0; j < animals.length; j++) {
          if (j === i) continue;
          const tu = animals[j].ud;
          if (!isHuntable(tu.cfg.name) || tu.huntImmunity > 0) continue;
          const tdx = animals[j].group.position.x - a.position.x;
          const tdz = animals[j].group.position.z - a.position.z;
          const tdsq = tdx * tdx + tdz * tdz;
          if (tdsq < bestDsq) { bestDsq = tdsq; bestJ = j; }
        }
        if (bestJ !== -1) { ud.huntTarget = bestJ; ud.state = 'hunt'; }
      }

      if (ud.huntTarget !== -1) {
        const target = animals[ud.huntTarget];
        const tdx = target.group.position.x - a.position.x;
        const tdz = target.group.position.z - a.position.z;
        const tdsq = tdx * tdx + tdz * tdz;

        if (tdsq > HUNT_GIVEUP_RANGE * HUNT_GIVEUP_RANGE || target.ud.huntImmunity > 0) {
          // Lost it — breathe, then try again later
          ud.huntTarget = -1;
          ud.huntCooldown = 3 + Math.random() * 4;
          ud.state = 'wander';
        } else if (tdsq < HUNT_STRIKE_RANGE * HUNT_STRIKE_RANGE) {
          // Caught — the prey scatters to safety near its home ground and
          // gets brief immunity; nothing graphic, just a puff and a reset
          spawnBurst(target.group.position.x, target.group.position.y + 0.3, target.group.position.z,
            10, target.ud.cfg.color, 1.5, 4, 0.7);
          const esc = Math.random() * Math.PI * 2;
          target.group.position.x = target.ud.home.x + Math.cos(esc) * 15;
          target.group.position.z = target.ud.home.z + Math.sin(esc) * 15;
          target.group.position.y = Math.max(0.5, heightAt(target.group.position.x, target.group.position.z));
          target.ud.state = 'rest';
          target.ud.stateT = 3 + Math.random() * 3;
          target.ud.huntImmunity = 10 + Math.random() * 5;

          ud.huntTarget = -1;
          ud.huntCooldown = 14 + Math.random() * 10; // well fed, won't hunt again right away
          ud.state = 'rest';
          ud.stateT = 5 + Math.random() * 4;
        } else {
          ud.dir = Math.atan2(tdz, tdx);
        }
      }
    }

    const baseSpd = ud.cfg.speed;
    const spd =
      ud.state === 'rest'  ? 0 :
      ud.state === 'flee'  ? baseSpd * (2.6 + ud.fleeScramble * 0.8) :
      ud.state === 'hunt'  ? baseSpd * 2.05 :
      baseSpd * 0.55;

    // Wander direction drift + flee scramble noise (hunting predators hold
    // their line toward the target instead of drifting)
    if (ud.state !== 'hunt' && Math.random() < 0.003 + ud.fleeScramble * 0.02) {
      ud.dir += (Math.random() - 0.5) * (1.2 + ud.fleeScramble * 2);
    }

    if (spd > 0) {
      const nx = a.position.x + Math.cos(ud.dir) * spd * edt;
      const nz = a.position.z + Math.sin(ud.dir) * spd * edt;
      // Wander/rest still keep animals near home; hunting and fleeing
      // are allowed to leave that leash since the chase matters more
      if (ud.state !== 'hunt' && ud.state !== 'flee' &&
          Math.hypot(nx - ud.home.x, nz - ud.home.z) > 90) ud.dir += Math.PI;
      a.position.x = nx; a.position.z = nz;
      a.position.y = Math.max(0.5, heightAt(nx, nz));
      a.rotation.y = -ud.dir + Math.PI / 2;
    }

    if (lodMid) continue; // skip detail animation at range

    animateAnimal(ud, a, dt, now, spd, pDist, dx, dz);
  }
}

// ─── Per-animal animation ────────────────────────────────────────────────────

function animateAnimal(
  ud: AnimalData, a: THREE.Object3D,
  dt: number, now: number,
  spd: number, pDist: number, dx: number, dz: number
) {
  const lp     = lerp;
  const isFlee = ud.state === 'flee';
  const isHunt = ud.state === 'hunt';
  const isSprint = isFlee || isHunt; // both move fast; only flee is "panicked"
  const isRest = ud.state === 'rest';
  const k      = Math.min(1, dt * 16);
  const kSlow  = Math.min(1, dt *  4);

  // ── BIRD ──────────────────────────────────────────────────────────────────
  if (ud.cfg.kind === 'bird') {
    const flapHz  = isSprint ? 14 : 8;
    const flapAmp = isSprint ? 1.3 : 0.9;
    const flapT   = ud.t * flapHz;
    // Figure-8 wing motion: main flap + forward sweep on downstroke
    const mainFlap  = Math.sin(flapT) * flapAmp;
    const fwdSweep  = Math.cos(flapT) * flapAmp * 0.35;
    const rollSweep = Math.sin(flapT * 2) * 0.15;
    if (ud.w1) {
      ud.w1.rotation.x = lp(ud.w1.rotation.x,  mainFlap, k);
      ud.w1.rotation.z = lp(ud.w1.rotation.z ?? 0, fwdSweep + rollSweep, k);
    }
    if (ud.w2) {
      ud.w2.rotation.x = lp(ud.w2.rotation.x, -mainFlap, k);
      ud.w2.rotation.z = lp(ud.w2.rotation.z ?? 0, -(fwdSweep + rollSweep), k);
    }
    // Head bobs on each downstroke
    const headBob = Math.abs(Math.sin(flapT)) * 0.06;
    ud.head.position.y = lp(
      ud.head.position.y ?? (ud.cfg.legLen * ud.cfg.scale + ud.cfg.bodyH * ud.cfg.scale * 0.8),
      (ud.cfg.legLen * ud.cfg.scale + ud.cfg.bodyH * ud.cfg.scale * 0.8) + headBob,
      k
    );
    return;
  }

  // ── REPTILE undulation ────────────────────────────────────────────────────
  if (ud.cfg.kind === 'reptile') {
    if (spd > 0.1) {
      const waveHz  = isSprint ? 4 : 2.5;
      const waveAmp = isSprint ? 0.30 : 0.18;
      const cT = ud.t * waveHz * Math.PI * 2;
      ud.body.rotation.y  = lp(ud.body.rotation.y  ?? 0, Math.sin(cT) * waveAmp, k);
      ud.head.rotation.y  = lp(ud.head.rotation.y  ?? 0, Math.sin(cT + 1.2) * waveAmp * 0.6, k);
      ud.tail.rotation.y  = lp(ud.tail.rotation.y  ?? 0, Math.sin(cT + 2.4) * waveAmp * 1.3, k);
      // Legs (sprawled outward) push alternately
      for (let li = 0; li < ud.legs.length; li++) {
        const ph = cT + (li % 2 === 0 ? 0 : Math.PI);
        ud.legs[li].upper.rotation.y = lp(
          ud.legs[li].upper.rotation.y ?? 0,
          Math.sin(ph) * 0.45, k
        );
      }
    }
    return;
  }

  // ── QUADRUPED ─────────────────────────────────────────────────────────────
  const isPacing = PACING_SPECIES.has(ud.cfg.name);
  const isFeline = FELINE_SPECIES.has(ud.cfg.name);
  const isCanid  = CANID_SPECIES .has(ud.cfg.name);

  const cycHz  = isSprint ? (isFeline ? 5.2 : 4.5) : spd > 0.1 ? 2.8 : 0;
  const cT     = ud.t * cycHz * Math.PI * 2;
  const legAmp = isSprint ? (isFeline ? 1.35 : 1.15) : spd > 0.1 ? 0.90 : 0;

  // Gait phases
  // [FR, FL, BR, BL] — note: legs[0]=FR, [1]=FL, [2]=BR, [3]=BL
  let phases: [number, number, number, number];
  if (isSprint) {
    // Gallop: back legs launch together then front lands
    phases = isFeline
      ? [0, Math.PI * 0.30, Math.PI * 1.10, Math.PI * 1.45] // feline bound
      : [0, Math.PI * 0.45, Math.PI * 1.05, Math.PI * 1.55]; // general gallop
  } else if (isPacing) {
    // Pacing (lateral): same-side legs together (FR+BR, FL+BL)
    phases = [0, Math.PI, 0.05, Math.PI + 0.05];
  } else {
    // Diagonal trot (default): FR+BL together, FL+BR together
    phases = [0, Math.PI, Math.PI, 0];
  }

  for (let li = 0; li < 4 && li < ud.legs.length; li++) {
    const leg    = ud.legs[li];
    const isBack = li >= 2;
    const ph     = cT + phases[li];
    const hipMax = isBack
      ? (isSprint ? (isFeline ? 1.50 : 1.20) : 1.00)
      : (isSprint ? (isFeline ? 1.00 : 0.85) : 0.75);
    const kneeMax = isBack
      ? (isSprint ? (isFeline ? 1.80 : 1.55) : 1.20)
      : (isSprint ? (isFeline ? 1.20 : 1.10) : 0.85);
    leg.upper.rotation.z = lp(leg.upper.rotation.z, Math.sin(ph) * hipMax  * legAmp, k);
    if (leg.lower) leg.lower.rotation.z = lp(
      leg.lower.rotation.z,
      Math.max(0, Math.sin(ph + (isBack ? 0.65 : 0.45))) * kneeMax * legAmp,
      k
    );
  }

  // Body COM bob
  const bodyBaseY = (0.9 + 0.4 * ud.cfg.legLen) * ud.cfg.scale;
  const comBob    = Math.abs(Math.sin(cT)) * (isSprint ? 0.22 : 0.13) * legAmp * ud.cfg.scale;
  ud.body.position.y = lp(ud.body.position.y, bodyBaseY + comBob, k);
  ud.body.rotation.x = lp(ud.body.rotation.x ?? 0, Math.sin(cT) * (isSprint ? 0.13 : 0.07) * legAmp, k);

  // Neck sway
  if (ud.neck) {
    const neckBob = Math.sin(cT) * (isSprint ? 0.18 : 0.09) * legAmp;
    const neckForward = isSprint ? 0.22 * legAmp : 0;
    ud.neck.rotation.z = lp(ud.neck.rotation.z ?? (-Math.PI / 4), -Math.PI / 4 + neckBob - neckForward, k);
  }

  // ── Head tracking ──────────────────────────────────────────────────────────
  if (!isFlee && pDist < 22) {
    // Compute angle from animal's facing direction to player
    const worldAngle = Math.atan2(dz, dx);
    const localAngle = worldAngle - a.rotation.y - Math.PI / 2;
    const clamped    = Math.max(-0.7, Math.min(0.7, localAngle));
    ud.headYaw = lp(ud.headYaw, clamped, kSlow);
  } else {
    // Return to neutral while fleeing, or after player leaves
    ud.headYaw = lp(ud.headYaw, 0, kSlow * 0.4);
  }
  ud.head.rotation.y = ud.headYaw;
  ud.head.rotation.x = lp(ud.head.rotation.x ?? 0, Math.sin(cT) * (isSprint ? 0.09 : 0.05) * legAmp, k);

  // ── Grazing (rest state) ────────────────────────────────────────────────────
  if (isRest && ud.neck) {
    ud.grazingT += dt * 0.5;
    // Head slowly lowers toward ground (~3s down, 3s up cycle)
    const grazeCycle = Math.sin(ud.grazingT * 0.8) * 0.5 + 0.5; // 0..1 smoothly
    const grazeAngle = 0.9 * grazeCycle;  // neck pitches forward
    ud.neck.rotation.z = lp(ud.neck.rotation.z ?? (-Math.PI / 4), -Math.PI / 4 - grazeAngle, kSlow * 0.3);
    ud.head.rotation.x = lp(ud.head.rotation.x ?? 0, grazeAngle * 0.4, kSlow * 0.3);
  }

  // ── Tail personality ──────────────────────────────────────────────────────
  const tailBaseZ = Math.PI / 3 * (1 + ud.cfg.tailUp);

  if (isFlee) {
    // All species raise tail when fleeing
    ud.tail.rotation.z = lp(ud.tail.rotation.z ?? tailBaseZ, tailBaseZ + 0.5 + Math.sin(cT * 0.6) * 0.3, k);
    ud.tail.rotation.y = lp(ud.tail.rotation.y ?? 0, Math.sin(ud.t * 6) * 0.5, k);
  } else if (isCanid) {
    // Energetic wag
    const wagFreq = spd > 0.5 ? 8 : 5;
    ud.tail.rotation.y = lp(ud.tail.rotation.y ?? 0, Math.sin(ud.t * wagFreq) * 0.8, k);
    ud.tail.rotation.z = lp(ud.tail.rotation.z ?? tailBaseZ, tailBaseZ + 0.35, k);
  } else if (isFeline) {
    // Slow, deliberate sway — upright with curl
    ud.tail.rotation.y = lp(ud.tail.rotation.y ?? 0, Math.sin(ud.t * 1.5) * 0.45, k * 0.5);
    ud.tail.rotation.z = lp(ud.tail.rotation.z ?? tailBaseZ, tailBaseZ + 0.3, k * 0.4);
  } else {
    // Default: gentle sway + speed-based flare
    ud.tail.rotation.z = lp(ud.tail.rotation.z ?? tailBaseZ, tailBaseZ + legAmp * 0.25 + Math.sin(cT * 0.5) * 0.22, k);
    ud.tail.rotation.y = lp(ud.tail.rotation.y ?? 0, Math.sin(ud.t * 3.8) * 0.48 * (spd > 0.1 ? 1 : 0.3), k);
  }

  // ── Idle breathing ─────────────────────────────────────────────────────────
  if (isRest) {
    const br    = now * 0.0014 + ud.cfg.id * 0.7;
    const breath = Math.sin(br) * 0.038;
    ud.body.scale.y = lp(ud.body.scale.y, 1 + breath, kSlow);
    ud.body.scale.x = lp(ud.body.scale.x, 1 + Math.sin(br + Math.PI) * 0.016, kSlow);
    ud.body.position.y = lp(ud.body.position.y, bodyBaseY + Math.sin(br) * 0.03, kSlow);
    // Idle micro-twitch — a little life so resting animals aren't statues:
    // occasional ear/head flick, on top of the slow breathing motion
    const twitch = Math.sin(now * 0.006 + ud.cfg.id * 3.1);
    if (twitch > 0.985) {
      ud.head.rotation.z = lp(ud.head.rotation.z ?? 0, (twitch - 0.985) * 8, k);
    } else {
      ud.head.rotation.z = lp(ud.head.rotation.z ?? 0, 0, kSlow);
    }
  } else {
    // Breathing continues at a faster, shallower rate while moving instead
    // of cutting out entirely — matches the exertion of walking/fleeing
    const br     = now * (isSprint ? 0.006 : 0.0028) + ud.cfg.id * 0.7;
    const breath = Math.sin(br) * (isSprint ? 0.02 : 0.014);
    ud.body.scale.y = lp(ud.body.scale.y, 1 + breath, Math.min(1, dt * 6));
    ud.body.scale.x = lp(ud.body.scale.x, 1, Math.min(1, dt * 6));
    ud.head.rotation.z = lp(ud.head.rotation.z ?? 0, 0, kSlow);
  }
}

function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }
