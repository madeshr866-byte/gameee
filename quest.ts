import * as THREE from 'three';

export type BiomeId = 'africa' | 'arctic' | 'amazon' | 'asia' | 'pacific' | 'europe' | 'australia';

export interface ClueData {
  biome: BiomeId;
  biomeName: string;
  emoji: string;
  worldX: number;
  worldZ: number;
  message: string;
}

export interface QuestState {
  biomesVisited: Set<BiomeId>;
  cluesCollected: Set<BiomeId>;
  tonyFound: boolean;
  nearClue: ClueData | null;
  nearTony: boolean;
}

// Biome center angle midpoints (degrees) and fixed radii for clue beacons
// Tony is hidden deep in Asia (Himalayas) — only reachable after collecting all clues
export const CLUE_DATA: ClueData[] = [
  {
    biome: 'europe', biomeName: 'Forest', emoji: '🌲',
    worldX: Math.sin(283 * Math.PI / 180) * 1250,
    worldZ: Math.cos(283 * Math.PI / 180) * 1250,
    message: 'Signal 1/6 · Tony destroyed his Stark facility here. Coordinates lead east.',
  },
  {
    biome: 'africa', biomeName: 'Savanna', emoji: '🌍',
    worldX: Math.sin(25.5 * Math.PI / 180) * 1250,
    worldZ: Math.cos(25.5 * Math.PI / 180) * 1250,
    message: 'Signal 2/6 · Energy readings from repulsor boots picked up in the savanna.',
  },
  {
    biome: 'arctic', biomeName: 'Arctic', emoji: '🧊',
    worldX: Math.sin(77 * Math.PI / 180) * 1250,
    worldZ: Math.cos(77 * Math.PI / 180) * 1250,
    message: 'Signal 3/6 · Aurora magnetism matches Iron Man\'s boot jets. He passed through.',
  },
  {
    biome: 'amazon', biomeName: 'Rainforest', emoji: '🌿',
    worldX: Math.sin(128.5 * Math.PI / 180) * 1250,
    worldZ: Math.cos(128.5 * Math.PI / 180) * 1250,
    message: 'Signal 4/6 · Jungle tribes carved him in stone. "Red sky god." He was here.',
  },
  {
    biome: 'pacific', biomeName: 'Pacific', emoji: '🏝️',
    worldX: Math.sin(231.5 * Math.PI / 180) * 1250,
    worldZ: Math.cos(231.5 * Math.PI / 180) * 1250,
    message: 'Signal 5/6 · Stark tech debris washed ashore. He crossed the Pacific.',
  },
  {
    biome: 'australia', biomeName: 'Outback', emoji: '🦘',
    worldX: Math.sin(334.5 * Math.PI / 180) * 1250,
    worldZ: Math.cos(334.5 * Math.PI / 180) * 1250,
    message: 'Signal 6/6 · Last emergency ping traced to the Himalayas. Find him.',
  },
];

// Tony's world position — deep in Asia/Himalayas
export const TONY_POS = {
  x: Math.sin(180 * Math.PI / 180) * 1900,
  z: Math.cos(180 * Math.PI / 180) * 1900,
};

export function makeClueBeacon(clue: ClueData): THREE.Group {
  const g = new THREE.Group();

  // Hexagonal base
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xFFCC00, metalness: 0.9, roughness: 0.2 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 0.3, 6), baseMat);
  g.add(base);

  // Pillar
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x44AAFF, metalness: 0.3, roughness: 0.1,
    transparent: true, opacity: 0.6,
  });
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4, 8), pillarMat);
  pillar.position.y = 2;
  g.add(pillar);

  // Hologram sphere (Tony face approximation — glowing orb with rings)
  const holoMat = new THREE.MeshStandardMaterial({
    color: 0x44AAFF, emissive: 0x2266CC, emissiveIntensity: 1.5,
    transparent: true, opacity: 0.7, wireframe: false,
  });
  const holo = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), holoMat);
  holo.position.y = 4.4;
  g.add(holo);

  // Iron Man mask outline — flat pentagon/visor shapes in emissive gold
  const visorMat = new THREE.MeshStandardMaterial({ color: 0xFFCC00, emissive: 0xFFAA00, emissiveIntensity: 2 });
  const visorL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.05), visorMat);
  visorL.position.set(-0.15, 4.45, 0.48);
  const visorR = visorL.clone();
  visorR.position.x = 0.15;
  g.add(visorL, visorR);

  // Orbit ring
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x88CCFF, emissive: 0x4488FF, emissiveIntensity: 0.8,
    transparent: true, opacity: 0.5,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.04, 8, 32), ringMat);
  ring.position.y = 4.4;
  ring.rotation.x = Math.PI / 2;
  g.add(ring);

  // Arc light
  const light = new THREE.PointLight(0x4488FF, 2, 20);
  light.position.y = 4.4;
  g.add(light);

  // Biome emoji label (a tiny glowing disc with the emoji baked in via color)
  const discMat = new THREE.MeshStandardMaterial({ color: 0xFFEE44, emissive: 0xFFCC00, emissiveIntensity: 0.6 });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.35, 12), discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.16;
  g.add(disc);

  g.userData.clue = clue;
  g.userData.ringRef = ring;
  g.userData.holoRef = holo;
  g.userData.lightRef = light;

  return g;
}

export function tickClueBeacon(beacon: THREE.Group, now: number) {
  const ring = beacon.userData.ringRef as THREE.Mesh | undefined;
  const holo = beacon.userData.holoRef as THREE.Mesh | undefined;
  const light = beacon.userData.lightRef as THREE.PointLight | undefined;
  if (ring) ring.rotation.z = now * 0.001;
  if (holo) {
    holo.position.y = 4.4 + Math.sin(now * 0.002) * 0.25;
    holo.rotation.y = now * 0.0015;
  }
  if (light) light.intensity = 1.5 + Math.sin(now * 0.003) * 0.5;
}
