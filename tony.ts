import * as THREE from 'three';

/** Builds a stylised Iron Man (Tony Stark) NPC mesh. */
export function makeTonyMesh(): THREE.Group {
  const g = new THREE.Group();

  const red    = new THREE.MeshStandardMaterial({ color: 0xCC1111, metalness: 0.95, roughness: 0.15 });
  const gold   = new THREE.MeshStandardMaterial({ color: 0xFFAA00, metalness: 0.95, roughness: 0.1 });
  const arc    = new THREE.MeshStandardMaterial({ color: 0x88EEFF, emissive: 0x44CCFF, emissiveIntensity: 3.5, roughness: 0.05 });
  const visor  = new THREE.MeshStandardMaterial({ color: 0xFFCC00, emissive: 0xFFAA00, emissiveIntensity: 2.0, roughness: 0.1 });
  const dark   = new THREE.MeshStandardMaterial({ color: 0x220000, metalness: 0.9, roughness: 0.3 });

  // ── Torso ──────────────────────────────────────────────────────────────────
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 0.55), red);
  torso.position.y = 1.7;
  g.add(torso);

  // Chest gold panel
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.08), gold);
  chest.position.set(0, 1.85, 0.3);
  g.add(chest);

  // Arc reactor
  const reactor = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 16), arc);
  reactor.rotation.x = Math.PI / 2;
  reactor.position.set(0, 1.85, 0.35);
  g.add(reactor);

  // Waist gold band
  const waistL = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.18, 0.56), gold);
  waistL.position.y = 1.05;
  g.add(waistL);

  // ── Head ──────────────────────────────────────────────────────────────────
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), red);
  head.scale.set(1, 1.1, 0.95);
  head.position.y = 2.8;
  g.add(head);

  // Visor eyes
  const eyeGeo = new THREE.BoxGeometry(0.12, 0.06, 0.06);
  const eyeL = new THREE.Mesh(eyeGeo, visor);
  eyeL.position.set(-0.13, 2.82, 0.34);
  eyeL.rotation.z = 0.25;
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.13;
  eyeR.rotation.z = -0.25;
  g.add(eyeL, eyeR);

  // Faceplate gold chin
  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.1, 0.08), gold);
  chin.position.set(0, 2.62, 0.3);
  g.add(chin);

  // Helmet gold trim
  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.08), gold);
  topTrim.position.set(0, 3.08, 0.2);
  topTrim.rotation.x = 0.4;
  g.add(topTrim);

  // ── Shoulders ─────────────────────────────────────────────────────────────
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), gold);
    shoulder.scale.set(1.1, 0.9, 1.1);
    shoulder.position.set(side * 0.72, 2.22, 0);
    g.add(shoulder);

    // Upper arm
    const ua = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.75, 8), red);
    ua.position.set(side * 0.72, 1.78, 0);
    g.add(ua);

    // Elbow gold band
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.12, 8), gold);
    elbow.position.set(side * 0.72, 1.38, 0);
    g.add(elbow);

    // Forearm
    const fa = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.7, 8), red);
    fa.position.set(side * 0.72, 0.95, 0);
    g.add(fa);

    // Hand / repulsor
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), gold);
    hand.position.set(side * 0.72, 0.58, 0);
    g.add(hand);

    // Repulsor glow
    const repulsor = new THREE.Mesh(new THREE.CircleGeometry(0.08, 8), arc);
    repulsor.rotation.x = -Math.PI / 2;
    repulsor.position.set(side * 0.72, 0.46, 0);
    g.add(repulsor);
  }

  // ── Legs ───────────────────────────────────────────────────────────────────
  for (const side of [-1, 1]) {
    const hip = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.45), dark);
    hip.position.set(side * 0.3, 0.85, 0);
    g.add(hip);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.75, 8), red);
    thigh.position.set(side * 0.3, 0.48, 0);
    g.add(thigh);

    const knee = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 8), gold);
    knee.position.set(side * 0.3, 0.08, 0);
    g.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.7, 8), red);
    shin.position.set(side * 0.3, -0.35, 0);
    g.add(shin);

    // Boot
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.45), gold);
    boot.position.set(side * 0.3, -0.75, 0.06);
    g.add(boot);

    // Boot thruster
    const thrust = new THREE.Mesh(new THREE.CircleGeometry(0.1, 8), arc);
    thrust.rotation.x = Math.PI / 2;
    thrust.position.set(side * 0.3, -0.85, 0);
    g.add(thrust);
  }

  // ── Suit glow aura ─────────────────────────────────────────────────────────
  const aura = new THREE.PointLight(0x88CCFF, 1.0, 12);
  aura.position.y = 1.8;
  g.add(aura);

  g.userData.auraRef = aura;
  g.userData.eyeLRef = eyeL;
  g.userData.eyeRRef = eyeR;

  return g;
}

export function tickTony(tony: THREE.Group, now: number, playerNear: boolean) {
  // Hover bob
  const base = tony.userData._baseY as number ?? 0;
  tony.position.y = base + Math.sin(now * 0.001) * 0.15;

  // Slow rotate to face around
  if (!playerNear) {
    tony.rotation.y = Math.sin(now * 0.0004) * 0.4;
  }

  // Aura pulse
  const aura = tony.userData.auraRef as THREE.PointLight | undefined;
  if (aura) aura.intensity = playerNear ? 3.5 + Math.sin(now * 0.006) * 1.0 : 0.8 + Math.sin(now * 0.003) * 0.3;

  // Eye brightness when player near
  const mat = (tony.userData.eyeLRef as THREE.Mesh | undefined)?.material as THREE.MeshStandardMaterial | undefined;
  if (mat) mat.emissiveIntensity = playerNear ? 4 + Math.sin(now * 0.01) * 1.5 : 2;
}

/** Floating "TONY STARK" nameplate above his head */
export function makeTonyNameplate(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(2.2, 0.45);
  const mat = new THREE.MeshBasicMaterial({ color: 0xFFAA00, side: THREE.DoubleSide, transparent: true, opacity: 0.0 });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 3.6;
  m.userData.nameMat = mat;
  return m;
}
