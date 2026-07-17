import * as THREE from 'three';

// Simple pooled particle system

interface Particle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

const POOL_SIZE = 500;
const pool: Particle[] = [];
const active: Particle[] = [];

for (let i = 0; i < POOL_SIZE; i++) {
  pool.push({
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    life: 0, maxLife: 1,
    size: 1,
    color: new THREE.Color(1, 1, 1),
  });
}

function acquire(): Particle | null {
  return pool.pop() ?? null;
}
function release(p: Particle) {
  pool.push(p);
}

// ---- Points object for rendering ----
const MAX_POINTS = POOL_SIZE;
const positions = new Float32Array(MAX_POINTS * 3);
const colors_buf = new Float32Array(MAX_POINTS * 3);
const sizes_buf = new Float32Array(MAX_POINTS);

const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
geo.setAttribute('color', new THREE.BufferAttribute(colors_buf, 3));
geo.setAttribute('size', new THREE.BufferAttribute(sizes_buf, 1));

const mat = new THREE.PointsMaterial({
  size: 0.25,
  vertexColors: true,
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
  sizeAttenuation: true,
});

export const particlePoints = new THREE.Points(geo, mat);
particlePoints.frustumCulled = false;

export function spawnBurst(
  x: number, y: number, z: number,
  count: number,
  color: number,
  speedMin = 2, speedMax = 6,
  life = 0.8
) {
  for (let i = 0; i < count; i++) {
    const p = acquire();
    if (!p) break;
    p.position.set(x, y, z);
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const speed = speedMin + Math.random() * (speedMax - speedMin);
    p.velocity.set(
      Math.sin(phi) * Math.cos(theta) * speed,
      Math.abs(Math.sin(phi)) * speed * 0.6 + 1,
      Math.sin(phi) * Math.sin(theta) * speed
    );
    p.life = life * (0.7 + Math.random() * 0.6);
    p.maxLife = p.life;
    p.size = 0.15 + Math.random() * 0.25;
    p.color.setHex(color);
    active.push(p);
  }
}

export function spawnDust(x: number, y: number, z: number, count = 6) {
  spawnBurst(x, y, z, count, 0xCCBB99, 1, 3, 0.6);
}

export function spawnSplash(x: number, y: number, z: number, count = 8) {
  spawnBurst(x, y, z, count, 0x88CCFF, 2, 5, 0.5);
}

export function spawnFireSpark(x: number, y: number, z: number) {
  const p = acquire();
  if (!p) return;
  p.position.set(x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3);
  p.velocity.set((Math.random() - 0.5) * 0.8, 2 + Math.random() * 3, (Math.random() - 0.5) * 0.8);
  p.life = 0.4 + Math.random() * 0.5;
  p.maxLife = p.life;
  p.size = 0.08 + Math.random() * 0.12;
  p.color.setHex(Math.random() > 0.5 ? 0xFF6600 : 0xFFCC00);
  active.push(p);
}

export function tickParticles(dt: number) {
  let count = 0;
  const posArr = positions;
  const colArr = colors_buf;
  const sizeArr = sizes_buf;

  for (let i = active.length - 1; i >= 0; i--) {
    const p = active[i];
    p.life -= dt;
    if (p.life <= 0) {
      release(p);
      active.splice(i, 1);
      continue;
    }
    p.position.x += p.velocity.x * dt;
    p.position.y += p.velocity.y * dt;
    p.position.z += p.velocity.z * dt;
    p.velocity.y -= 9.8 * dt * 0.5; // gravity
    p.velocity.x *= 0.98;
    p.velocity.z *= 0.98;

    if (count < MAX_POINTS) {
      const t = p.life / p.maxLife;
      posArr[count * 3 + 0] = p.position.x;
      posArr[count * 3 + 1] = p.position.y;
      posArr[count * 3 + 2] = p.position.z;
      colArr[count * 3 + 0] = p.color.r * t;
      colArr[count * 3 + 1] = p.color.g * t;
      colArr[count * 3 + 2] = p.color.b * t;
      sizeArr[count] = p.size * t;
      count++;
    }
  }

  // Zero-out remaining slots
  for (let i = count; i < MAX_POINTS; i++) {
    posArr[i * 3] = 0; posArr[i * 3 + 1] = -1000; posArr[i * 3 + 2] = 0;
    sizeArr[i] = 0;
  }

  (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  (geo.attributes.size as THREE.BufferAttribute).needsUpdate = true;

  geo.setDrawRange(0, count);
}

// Aurora effect (polar regions)
let auroraMesh: THREE.Mesh | null = null;

export function createAurora(scene: THREE.Scene) {
  if (auroraMesh) return;
  const geo = new THREE.PlaneGeometry(3000, 800, 20, 8);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x00FF88,
    transparent: true,
    opacity: 0.15,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  auroraMesh = new THREE.Mesh(geo, mat);
  auroraMesh.position.y = 600;
  auroraMesh.frustumCulled = false;
  scene.add(auroraMesh);
}

export function tickAurora(now: number) {
  if (!auroraMesh) return;
  const mat = auroraMesh.material as THREE.MeshBasicMaterial;
  mat.opacity = 0.1 + Math.sin(now * 0.0008) * 0.08 + Math.cos(now * 0.0005) * 0.05;
  const hue = (now * 0.0001) % 1;
  mat.color.setHSL(hue * 0.3 + 0.4, 1, 0.5);
  auroraMesh.rotation.y = now * 0.00005;
}
