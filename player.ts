import * as THREE from 'three';

export interface PlayerLimbs {
  body:   THREE.Object3D;
  head:   THREE.Object3D;
  eyeL:   THREE.Object3D; eyeR:   THREE.Object3D;
  armL:   THREE.Object3D; armR:   THREE.Object3D;
  elbowL: THREE.Object3D; elbowR: THREE.Object3D;  // forearm pivot
  legL:   { upper: THREE.Object3D; lower: THREE.Object3D; foot: THREE.Object3D };
  legR:   { upper: THREE.Object3D; lower: THREE.Object3D; foot: THREE.Object3D };
  baseY:    number;
  baseHeadY: number;
  _landImpact: number; // landing squash counter (0..1)
  _blinkT: number;     // seconds until next blink
  _blinkPhase: number; // 0 = open, 1 = mid-blink
}

export interface HorseData {
  legs: Array<{ upper: THREE.Object3D; lower: THREE.Object3D }>;
  head:      THREE.Object3D;
  tail:      THREE.Object3D;
  neck:      THREE.Object3D;
  maneSegs:  THREE.Object3D[];  // 4 independent mane segments for wave
  earL:      THREE.Object3D;
  earR:      THREE.Object3D;
}

const SKIN_COLORS  = [0xF5C5A3, 0xD4956A, 0xA0694A, 0x7A4A30, 0xC0926A];
const SHIRT_COLORS = [0x2266AA, 0xAA3322, 0x226633, 0x885522, 0x553388];
const PANT_COLORS  = [0x334455, 0x443322, 0x224433, 0x554433, 0x333355];

export function makePlayerMesh(colorSeed: number): { group: THREE.Group; limbs: PlayerLimbs } {
  const group = new THREE.Group();
  const rng = mulberry32(colorSeed);

  const skinMat  = pbr(SKIN_COLORS [Math.floor(rng() * SKIN_COLORS.length)],  0.8,  0.0);
  const shirtMat = pbr(SHIRT_COLORS[Math.floor(rng() * SHIRT_COLORS.length)], 0.85, 0.0);
  const pantMat  = pbr(PANT_COLORS [Math.floor(rng() * PANT_COLORS.length)],  0.9,  0.0);
  const bootMat  = pbr(0x2A1A0A, 0.9, 0.0);
  const hairMat  = pbr(0x1A0A00, 0.9, 0.0);

  // Body (torso pivot — everything hangs from here)
  const body = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.6, 4, 8), shirtMat);
  torso.position.y = 0.3;
  body.add(torso);

  // Head + hair
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), skinMat);
  skull.scale.y = 1.15;
  head.add(skull);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), hairMat);
  hair.scale.set(1.02, 0.6, 1.02);
  hair.position.y = 0.08;
  head.add(hair);
  // Ear stubs for head detail
  const earGeo = new THREE.SphereGeometry(0.055, 5, 4);
  const earL = new THREE.Mesh(earGeo, skinMat); earL.position.set(-0.21, 0.05, 0);
  const earR = new THREE.Mesh(earGeo, skinMat); earR.position.set( 0.21, 0.05, 0);
  head.add(earL, earR);
  // Eyes — small dark spheres, flattened so blinking (scale.y → ~0) reads as
  // eyelids closing rather than the eyeball shrinking
  const eyeMat = pbr(0x1A1208, 0.6, 0.1);
  const eyeGeo = new THREE.SphereGeometry(0.032, 8, 6);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.08, 0.03, 0.165);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set( 0.08, 0.03, 0.165);
  head.add(eyeL, eyeR);
  head.position.y = 0.78;

  // Arms — shoulder pivot → elbow pivot → forearm + hand
  function makeArm(side: number) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.32, 0.52, 0);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.32, 3, 6), shirtMat);
    upper.position.y = -0.16;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.36;            // elbow joint location in shoulder-space
    shoulder.add(elbow);

    const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.28, 3, 6), skinMat);
    lower.position.y = -0.14;            // forearm hangs below elbow pivot
    elbow.add(lower);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), skinMat);
    hand.position.y = -0.32;
    elbow.add(hand);

    return { shoulder, elbow };
  }

  // Legs — hip pivot (upper) → knee pivot (lower) → ankle pivot (foot)
  function makeLeg(side: number) {
    const legGroup = new THREE.Group();

    const upper = new THREE.Group();
    const ub = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.34, 3, 6), pantMat);
    ub.position.y = -0.17;
    upper.add(ub);
    upper.position.set(side * 0.13, -0.1, 0);
    legGroup.add(upper);

    const lower = new THREE.Group();
    const lb = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.30, 3, 6), pantMat);
    lb.position.y = -0.15;
    lower.add(lb);
    lower.position.y = -0.38;
    upper.add(lower);

    const foot = new THREE.Group();
    const fb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.3), bootMat);
    fb.position.set(0, -0.06, 0.06);
    foot.add(fb);
    foot.position.y = -0.32;
    lower.add(foot);

    return { upperGroup: legGroup, upper, lower, foot };
  }

  const armLData = makeArm(-1);
  const armRData = makeArm( 1);
  const legL = makeLeg(-1);
  const legR = makeLeg( 1);

  body.add(head, armLData.shoulder, armRData.shoulder, legL.upperGroup, legR.upperGroup);
  group.add(body);

  group.traverse(o => {
    if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });

  const baseBodyY = 1.05;
  body.position.y = baseBodyY;

  return {
    group,
    limbs: {
      body, head,
      eyeL, eyeR,
      armL: armLData.shoulder, armR: armRData.shoulder,
      elbowL: armLData.elbow,  elbowR: armRData.elbow,
      legL: { upper: legL.upper, lower: legL.lower, foot: legL.foot },
      legR: { upper: legR.upper, lower: legR.lower, foot: legR.foot },
      baseY: baseBodyY,
      baseHeadY: 0.78,
      _landImpact: 0,
      _blinkT: 2 + Math.random() * 3,
      _blinkPhase: 0,
    }
  };
}

export function makeHorseMesh(): { group: THREE.Group; data: HorseData } {
  const group = new THREE.Group();
  const mat       = pbr(0x8B6914, 0.85, 0.0);
  const darkMat   = pbr(0x1A0A00, 0.90, 0.0);
  const saddleMat = pbr(0x3A1A08, 0.60, 0.1);

  // Body capsule (horizontal)
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.75, 2.2, 5, 10), mat);
  body.rotation.z = Math.PI / 2;
  body.position.y = 1.7;
  group.add(body);

  // Neck group (rotates for nod + speed extension)
  const neckGroup = new THREE.Group();
  neckGroup.position.set(1.3, 2.1, 0);
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.4, 9), mat);
  neckMesh.rotation.z = -0.4;          // slight angle from neckGroup origin
  neckMesh.position.y = 0.5;
  neckGroup.add(neckMesh);
  group.add(neckGroup);

  // Head pivots from neckGroup tip
  const head = new THREE.Group();
  const hb = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.65, 0.55), mat);
  head.add(hb);
  const nostrilMat = pbr(0x2A1A0A, 0.95, 0);
  const n1 = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), nostrilMat);
  n1.position.set(0.48, -0.12,  0.18); head.add(n1);
  const n2 = n1.clone(); n2.position.z = -0.18; head.add(n2);
  head.position.set(1.05, 0.85, 0);   // relative to neckGroup
  neckGroup.add(head);

  // Ears (pivot for flick animation)
  const earMesh = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.25, 6), mat);
  const earL = new THREE.Group(); earL.add(earMesh.clone());
  earL.position.set(0.8, 1.1,  0.19); earL.rotation.x = -0.3; neckGroup.add(earL);
  const earR = new THREE.Group(); earR.add(earMesh.clone());
  earR.position.set(0.8, 1.1, -0.19); earR.rotation.x =  0.3; neckGroup.add(earR);

  // Mane — 4 segments as separate pivots along the neck crest
  const maneMat = pbr(0x0A0500, 0.9, 0);
  const maneSegs: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Group();
    const segMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18 - i * 0.02, 0.45 - i * 0.04, 0.08),
      maneMat
    );
    segMesh.position.y = -(0.22 - i * 0.02); // hangs downward
    seg.add(segMesh);
    // Position along the neck crest
    seg.position.set(0.55 - i * 0.22, 1.15 - i * 0.12, 0.26);
    neckGroup.add(seg);
    maneSegs.push(seg);
  }

  // Tail with segments for flowing motion
  const tailGroup = new THREE.Group();
  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.4, 7), darkMat);
  tailCone.position.y = -0.7;
  tailGroup.add(tailCone);
  tailGroup.position.set(-1.6, 1.9, 0);
  tailGroup.rotation.z = -Math.PI / 3;
  group.add(tailGroup);

  // Saddle
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 1.0), saddleMat);
  saddle.position.set(0, 2.25, 0);
  group.add(saddle);

  // Legs with hooves
  const legGeo      = new THREE.CapsuleGeometry(0.18, 0.85, 4, 8);
  const lowerLegGeo = new THREE.CapsuleGeometry(0.13, 0.70, 4, 8);
  const legs: HorseData['legs'] = [];
  const legOffsets: [number, number][] = [
    [ 1.0, -0.6], [ 1.0, 0.6],
    [-0.8, -0.6], [-0.8, 0.6],
  ];
  for (const [lx, lz] of legOffsets) {
    const upper = new THREE.Mesh(legGeo, mat);
    upper.position.set(lx, 0.95, lz);
    const lower = new THREE.Mesh(lowerLegGeo, mat);
    lower.position.y = -0.85;
    upper.add(lower);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.2, 8), darkMat);
    hoof.position.y = -0.52;
    lower.add(hoof);
    group.add(upper);
    legs.push({ upper, lower });
  }

  group.traverse(o => {
    if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; }
  });

  return { group, data: { legs, head, tail: tailGroup, neck: neckGroup, maneSegs, earL, earR } };
}

// ─── Player animation ───────────────────────────────────────────────────────

export function animatePlayer(
  limbs: PlayerLimbs,
  now: number, dt: number,
  moving: number, running: boolean,
  onHorse: boolean
) {
  if (onHorse) { animateRider(limbs, now, dt, moving, running); return; }

  const L = limbs;
  const lp = lerp;
  const k = Math.min(1, dt * 14);
  const kSlow = Math.min(1, dt * 5);
  const isMoving = moving > 0.05;

  // ── Blink — runs regardless of idle/moving so the character never stares ──
  L._blinkT -= dt;
  if (L._blinkT <= 0 && L._blinkPhase === 0) {
    L._blinkPhase = 1; // start closing
  }
  if (L._blinkPhase > 0) {
    // Fast close, fast open — a real blink is ~120-150ms total
    L._blinkPhase += dt * 9;
    const closeAmt = L._blinkPhase <= 1
      ? L._blinkPhase          // closing (0→1)
      : Math.max(0, 2 - L._blinkPhase); // opening (1→0)
    const eyeScaleY = lp(1, 0.05, Math.min(1, closeAmt));
    L.eyeL.scale.y = eyeScaleY;
    L.eyeR.scale.y = eyeScaleY;
    if (L._blinkPhase >= 2) {
      L._blinkPhase = 0;
      L._blinkT = 2.5 + Math.random() * 4; // next blink in 2.5-6.5s
      L.eyeL.scale.y = 1;
      L.eyeR.scale.y = 1;
    }
  }

  if (isMoving) {
    // ── LOCOMOTION ────────────────────────────────────────────────────────────
    const strideHz = running ? 3.4 : 2.1;
    const sT = now * 0.001 * strideHz * Math.PI * 2;
    const amp = moving;

    // Leg phases: L leads by π
    const phL = sT + Math.PI, phR = sT;

    // Hip swing (femur)
    const hipMax  = running ? 0.82 : 0.52;
    const hipL = Math.sin(phL) * hipMax * amp;
    const hipR = Math.sin(phR) * hipMax * amp;
    L.legL.upper.rotation.x = lp(L.legL.upper.rotation.x, hipL, k);
    L.legR.upper.rotation.x = lp(L.legR.upper.rotation.x, hipR, k);

    // Knee — only bends during swing phase (positive hip angle = swing)
    const kneeMax = running ? 1.05 : 0.62;
    const kneeL = Math.max(0, Math.sin(phL + 0.55)) * kneeMax * amp;
    const kneeR = Math.max(0, Math.sin(phR + 0.55)) * kneeMax * amp;
    L.legL.lower.rotation.x = lp(L.legL.lower.rotation.x, kneeL, k);
    L.legR.lower.rotation.x = lp(L.legR.lower.rotation.x, kneeR, k);

    // Ankle / foot dorsiflexion: heel-strike (hipAngle<0) → flat foot;
    //                             toe-off    (hipAngle>0) → flex up
    const ankleL = hipL > 0 ? Math.sin(phL) * (running ? 0.42 : 0.28) * amp : -0.08;
    const ankleR = hipR > 0 ? Math.sin(phR) * (running ? 0.42 : 0.28) * amp : -0.08;
    L.legL.foot.rotation.x = lp(L.legL.foot.rotation.x, -ankleL, k);
    L.legR.foot.rotation.x = lp(L.legR.foot.rotation.x, -ankleR, k);
    // Foot pronation roll: slight inward/outward tilt through stance phase,
    // offset between feet since they're half a cycle apart
    const rollL = Math.sin(phL * 2) * 0.05 * amp;
    const rollR = Math.sin(phR * 2) * 0.05 * amp;
    L.legL.foot.rotation.z = lp(L.legL.foot.rotation.z ?? 0,  rollL, k);
    L.legR.foot.rotation.z = lp(L.legR.foot.rotation.z ?? 0, -rollR, k);

    // ── Arms ─────────────────────────────────────────────────────────────────
    const armMax = running ? 1.15 : 0.70;
    const armLx  = Math.sin(phR) * armMax * amp;   // opposite leg
    const armRx  = Math.sin(phL) * armMax * amp;
    L.armL.rotation.x = lp(L.armL.rotation.x, armLx, k);
    L.armR.rotation.x = lp(L.armR.rotation.x, armRx, k);
    // Elbow: bends during backswing (negative arm angle), extends on forward swing
    const elbowBendL = Math.max(0, -armLx) * (running ? 1.0 : 0.55);
    const elbowBendR = Math.max(0, -armRx) * (running ? 1.0 : 0.55);
    L.elbowL.rotation.x = lp(L.elbowL.rotation.x, -elbowBendL * 1.1, k);
    L.elbowR.rotation.x = lp(L.elbowR.rotation.x, -elbowBendR * 1.1, k);
    // Natural splay at shoulder
    L.armL.rotation.z = lp(L.armL.rotation.z, 0.12 + elbowBendL * 0.18, k);
    L.armR.rotation.z = lp(L.armR.rotation.z, -0.12 - elbowBendR * 0.18, k);

    // ── Body ─────────────────────────────────────────────────────────────────
    const bodBob    = Math.abs(Math.sin(sT)) * (running ? 0.19 : 0.11) * amp;
    // Hip lateral sway: body shifts over stance leg (opposite phase to leg swing)
    const hipSway   = Math.sin(sT + Math.PI * 0.5) * (running ? 0.055 : 0.035) * amp;
    const torsoTwist = Math.sin(sT) * (running ? 0.13 : 0.075) * amp;
    const fwdLean   = amp * (running ? -0.22 : -0.07);

    L.body.position.y    = lp(L.body.position.y,  L.baseY + bodBob, k);
    // @ts-ignore — position.z exists
    L.body.position.z    = lp(L.body.position.z ?? 0, hipSway, k);
    L.body.rotation.x    = lp(L.body.rotation.x, fwdLean, k);
    L.body.rotation.y    = lp(L.body.rotation.y, torsoTwist, k);
    // Lateral body tilt: lean slightly over stance leg
    L.body.rotation.z    = lp(L.body.rotation.z ?? 0, -hipSway * 1.8, k);

    // ── Head ─────────────────────────────────────────────────────────────────
    // Head counter-bobs: when body rises, head nods forward and dips relative
    const headCounterBob = -bodBob * 0.5 + Math.abs(Math.sin(sT * 0.5)) * 0.03 * amp;
    L.head.position.y = lp(L.head.position.y, L.baseHeadY + headCounterBob, Math.min(1, dt * 8));
    // Head faces direction of travel (slight look-ahead)
    L.head.rotation.y = lp(L.head.rotation.y, 0, kSlow);
    L.head.rotation.x = lp(L.head.rotation.x, running ? -0.08 : 0, kSlow);
    // Head counter-rolls opposite the hip sway — the same balance reflex
    // that keeps your eyeline level while your hips rock side to side
    L.head.rotation.z = lp(L.head.rotation.z ?? 0, -hipSway * 1.4, kSlow);

    // ── Landing squash decay ──────────────────────────────────────────────────
    L._landImpact = Math.max(0, L._landImpact - dt * 8);

  } else {
    // ── IDLE ─────────────────────────────────────────────────────────────────
    const br   = now * 0.0017;
    const breath = Math.sin(br) * 0.032;
    // Slow weight-shift: rock slightly side to side every ~5s
    const shift = Math.sin(now * 0.00038) * 0.018;
    // Occasional head glance (very slow)
    const glance = Math.sin(now * 0.00062) * 0.22;

    L.body.position.y = lp(L.body.position.y, L.baseY + breath * 0.5, kSlow);
    // @ts-ignore
    L.body.position.z = lp(L.body.position.z ?? 0, shift, kSlow);
    L.body.rotation.x = lp(L.body.rotation.x, 0, kSlow);
    L.body.rotation.y = lp(L.body.rotation.y, 0, kSlow);
    L.body.rotation.z = lp(L.body.rotation.z ?? 0, -shift * 2, kSlow);

    // Reset all joints smoothly
    L.legL.upper.rotation.x = lp(L.legL.upper.rotation.x, 0, kSlow);
    L.legR.upper.rotation.x = lp(L.legR.upper.rotation.x, 0, kSlow);
    L.legL.lower.rotation.x = lp(L.legL.lower.rotation.x, 0, kSlow);
    L.legR.lower.rotation.x = lp(L.legR.lower.rotation.x, 0, kSlow);
    L.legL.foot.rotation.x  = lp(L.legL.foot.rotation.x,  0, kSlow);
    L.legR.foot.rotation.x  = lp(L.legR.foot.rotation.x,  0, kSlow);
    L.armL.rotation.x = lp(L.armL.rotation.x, 0.08,  kSlow);
    L.armR.rotation.x = lp(L.armR.rotation.x, 0.08,  kSlow);
    L.armL.rotation.z = lp(L.armL.rotation.z, 0.14,  kSlow);
    L.armR.rotation.z = lp(L.armR.rotation.z, -0.14, kSlow);
    L.elbowL.rotation.x = lp(L.elbowL.rotation.x, -0.06, kSlow);
    L.elbowR.rotation.x = lp(L.elbowR.rotation.x, -0.06, kSlow);

    L.head.position.y = lp(L.head.position.y, L.baseHeadY + breath * 0.4, kSlow);
    L.head.rotation.x = lp(L.head.rotation.x, 0, kSlow);
    L.head.rotation.y = lp(L.head.rotation.y, glance, kSlow);
    L.head.rotation.z = lp(L.head.rotation.z ?? 0, 0, kSlow);
  }

  // ── Breathing — chest rises/falls continuously, faster & deeper under
  // exertion, so the character never looks like it's holding its breath ──────
  const breathHz  = isMoving ? (running ? 2.3 : 1.5) : 0.27;
  const breathAmp = isMoving ? (running ? 0.045 : 0.026) : 0.018;
  const chestBreath = Math.sin(now * 0.001 * breathHz * Math.PI * 2) * breathAmp;

  // ── Landing squash applied globally ───────────────────────────────────────
  const squash = L._landImpact * 0.12;
  L.body.scale.y = lp(L.body.scale.y, 1 - squash + chestBreath, Math.min(1, dt * 10));
  L.body.scale.x = lp(L.body.scale.x, 1 + squash * 0.5, Math.min(1, dt * 10));
}

/** Call this from engine on player landing to trigger squash */
export function triggerLandingSquash(limbs: PlayerLimbs) {
  limbs._landImpact = 1;
}

function animateRider(limbs: PlayerLimbs, now: number, dt: number, moving: number, running: boolean) {
  const L = limbs;
  const k = Math.min(1, dt * 12);
  const cycHz = moving < 0.05 ? 0 : running ? 3.0 : 1.8;
  const cT = now * 0.001 * cycHz * Math.PI * 2;

  const bounce    = Math.abs(Math.sin(cT)) * moving * (running ? 0.13 : 0.08);
  const lateralSway = Math.sin(cT) * moving * (running ? 0.04 : 0.025);

  L.body.position.y = lerp(L.body.position.y, L.baseY + bounce, k);
  L.body.rotation.x = lerp(L.body.rotation.x, moving * (running ? 0.07 : 0.03), k);
  L.body.rotation.z = lerp(L.body.rotation.z ?? 0, lateralSway, k);

  // Arms grip reins — elbows out and forward
  L.armL.rotation.x = lerp(L.armL.rotation.x, 0.45, k);
  L.armR.rotation.x = lerp(L.armR.rotation.x, 0.45, k);
  L.armL.rotation.z = lerp(L.armL.rotation.z, 0.22, k);
  L.armR.rotation.z = lerp(L.armR.rotation.z, -0.22, k);
  L.elbowL.rotation.x = lerp(L.elbowL.rotation.x, -0.35, k);
  L.elbowR.rotation.x = lerp(L.elbowR.rotation.x, -0.35, k);

  // Legs grip saddle
  L.legL.upper.rotation.z = lerp(L.legL.upper.rotation.z ?? 0,  0.55, k);
  L.legR.upper.rotation.z = lerp(L.legR.upper.rotation.z ?? 0, -0.55, k);
  L.legL.lower.rotation.z = lerp(L.legL.lower.rotation.z ?? 0,  0.15, k);
  L.legR.lower.rotation.z = lerp(L.legR.lower.rotation.z ?? 0, -0.15, k);
}

// ─── Horse animation ────────────────────────────────────────────────────────

export function animateHorse(
  horseData: HorseData, horseGroup: THREE.Group,
  now: number, dt: number, moving: number, running: boolean
) {
  const k   = Math.min(1, dt * 16);
  const amp = Math.min(1, moving * 2.5);
  const isTrot = !running;
  const cycHz  = moving < 0.05 ? 0 : isTrot ? 1.8 : 3.2;
  const cT     = now * 0.001 * cycHz * Math.PI * 2;

  // ── Legs (correct diagonal trot / rotary gallop) ─────────────────────────
  // FR=0, FL=1, BR=2, BL=3
  // Trot: (FR+BL) & (FL+BR) are diagonal pairs
  // Gallop: sequential rotary pattern
  const phases = isTrot
    ? [0, Math.PI, Math.PI, 0]                            // diagonal pairs
    : [0, Math.PI * 0.45, Math.PI * 1.05, Math.PI * 1.6]; // rotary gallop

  for (let i = 0; i < 4; i++) {
    const leg   = horseData.legs[i];
    const ph    = cT + phases[i];
    const isBack = i >= 2;
    const hipMax  = isBack ? (isTrot ? 0.80 : 1.10) : (isTrot ? 0.65 : 0.85);
    const kneeMax = isBack ? (isTrot ? 0.90 : 1.45) : (isTrot ? 0.70 : 1.00);
    leg.upper.rotation.z = lerp(leg.upper.rotation.z, Math.sin(ph) * hipMax * amp, k);
    if (leg.lower) leg.lower.rotation.z = lerp(
      leg.lower.rotation.z,
      Math.max(0, Math.sin(ph + (isBack ? 0.65 : 0.45))) * kneeMax * amp,
      k
    );
  }

  // ── Body pitch & suspension bob ──────────────────────────────────────────
  horseGroup.rotation.x = lerp(horseGroup.rotation.x, Math.sin(cT) * amp * (isTrot ? 0.04 : 0.09), k);
  const suspBob = (1 - Math.abs(Math.sin(cT))) * (isTrot ? 0.10 : 0.22) * amp;
  horseGroup.userData._suspOffset = lerp(horseGroup.userData._suspOffset ?? 0, suspBob, k);

  // ── Neck — extends forward at speed ──────────────────────────────────────
  const neckExtend = running ? lerp(
    horseData.neck.rotation.z ?? 0,
    -0.55 - amp * 0.18 + Math.sin(cT) * amp * 0.06,
    k
  ) : lerp(horseData.neck.rotation.z ?? 0, -0.4 + Math.sin(cT) * 0.04 * amp, k);
  horseData.neck.rotation.z = neckExtend;

  // Head nod — amplitude increases with speed
  const nod = Math.sin(cT) * amp * (isTrot ? 0.13 : 0.24);
  horseData.head.rotation.z = lerp(horseData.head.rotation.z ?? 0, nod, k);

  // ── Tail flow ─────────────────────────────────────────────────────────────
  const tailFlare = amp * (isTrot ? 0.15 : 0.38);
  horseData.tail.rotation.z = lerp(
    horseData.tail.rotation.z,
    -Math.PI / 3 - tailFlare + Math.sin(cT * 0.85) * 0.25 * amp,
    k
  );
  horseData.tail.rotation.x = lerp(horseData.tail.rotation.x ?? 0, Math.sin(cT) * amp * 0.20, k);

  // ── Mane wave — each segment lags the previous ────────────────────────────
  for (let mi = 0; mi < horseData.maneSegs.length; mi++) {
    const seg    = horseData.maneSegs[mi];
    const lag    = mi * 0.18;
    const waveT  = now * 0.002 + lag;
    const speedWave = amp * (running ? 0.45 : 0.22);
    seg.rotation.z = lerp(seg.rotation.z ?? 0, Math.sin(waveT) * speedWave + Math.sin(waveT * 1.7) * speedWave * 0.4, k * 0.6);
    seg.rotation.x = lerp(seg.rotation.x ?? 0, Math.cos(waveT * 0.8) * speedWave * 0.3, k * 0.6);
  }

  // ── Ear flick (random + speed-triggered) ──────────────────────────────────
  const earFlick = Math.sin(now * 0.003) * 0.12 + (running ? Math.sin(cT * 2) * 0.08 : 0);
  horseData.earL.rotation.z = lerp(horseData.earL.rotation.z ?? 0,  earFlick, k * 0.4);
  horseData.earR.rotation.z = lerp(horseData.earR.rotation.z ?? 0, -earFlick, k * 0.4);

  // Idle breathing
  if (moving < 0.05) {
    const br = Math.sin(now * 0.0018) * 0.025;
    horseData.neck.position.y = lerp(horseData.neck.position.y ?? 0, br, Math.min(1, dt * 3));
    horseGroup.userData._suspOffset = lerp(horseGroup.userData._suspOffset ?? 0, br * 0.5, Math.min(1, dt * 2));
  }
}

// ─── Utilities ──────────────────────────────────────────────────────────────

function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }

function pbr(color: number, roughness: number, metalness: number) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function mulberry32(seed: number) {
  return function() {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
