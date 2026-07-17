import * as THREE from 'three';
import { fbm, ridgedFbm, noise2D } from './noise.js';
import { getBiomeAt, blendBiomes, lerpColor, type BiomeConfig } from './biomes.js';

// Chunk system
const CHUNK_SIZE = 128;
const CHUNK_SEGS = 32; // vertex segments per chunk
const LOAD_RADIUS = 4;  // chunks around player
const UNLOAD_RADIUS = 6;

interface Chunk {
  key: string;
  cx: number; cz: number;
  mesh: THREE.Mesh;
  objects: THREE.Object3D[];
  biomeId: string;
}

// Height function shared everywhere
export function heightAt(worldX: number, worldZ: number): number {
  const { primary, secondary, t } = blendBiomes(worldX, worldZ);
  const h1 = biomeHeight(worldX, worldZ, primary);
  const h2 = t > 0 ? biomeHeight(worldX, worldZ, secondary) : h1;
  return h1 + (h2 - h1) * t;
}

function biomeHeight(wx: number, wz: number, b: BiomeConfig): number {
  const f = b.noiseFreq;
  let h = fbm(wx * f, wz * f, b.octaves);
  if (b.id === 'asia' || b.id === 'arctic') {
    // Ridged mountains
    const ridged = ridgedFbm(wx * f * 0.6, wz * f * 0.6, 5);
    h = h * 0.4 + ridged * 0.6;
  }
  if (b.id === 'pacific' || b.id === 'australia') {
    // Flat with island peaks
    h = Math.pow(Math.max(0, h), 1.5);
  }
  if (b.id === 'amazon') {
    // Rolling hills with river valleys
    const valley = Math.abs(noise2D(wx * f * 2, wz * f * 2));
    h = h * 0.8 - valley * 0.3;
  }
  return h * b.heightScale + b.heightOffset;
}

export class WorldSystem {
  private scene: THREE.Scene;
  private chunks = new Map<string, Chunk>();
  private chunkQueue: Array<[number, number]> = [];
  private buildingChunk = false;
  private treeMat: Map<string, THREE.MeshStandardMaterial> = new Map();
  private rockMat!: THREE.MeshStandardMaterial;

  // Water
  private waterMesh!: THREE.Mesh;
  private waterUniforms: { time: { value: number } } = { time: { value: 0 } };

  // Campfire positions exposed for interaction
  public campfires: THREE.Object3D[] = [];
  public waterfalls: THREE.Object3D[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.buildSharedMaterials();
    this.buildWater();
    this.buildSkyDome();
  }

  private buildSharedMaterials() {
    this.rockMat = new THREE.MeshStandardMaterial({
      color: 0x888888, roughness: 0.95, metalness: 0.05,
    });
  }

  private buildWater() {
    const wgeo = new THREE.PlaneGeometry(20000, 20000, 64, 64);
    wgeo.rotateX(-Math.PI / 2);
    const wmat = new THREE.MeshStandardMaterial({
      color: 0x0088CC,
      roughness: 0.05,
      metalness: 0.3,
      transparent: true,
      opacity: 0.85,
    });
    this.waterMesh = new THREE.Mesh(wgeo, wmat);
    this.waterMesh.position.y = 0.4;
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);
  }

  private buildSkyDome() {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(8000, 32, 16),
      new THREE.MeshBasicMaterial({
        color: 0x4488CC,
        side: THREE.BackSide,
        fog: false,
      })
    );
    sky.userData.isSky = true;
    this.scene.add(sky);
  }

  private getTerrainMat(biomeId: string): THREE.MeshStandardMaterial {
    if (!this.treeMat.has(biomeId)) {
      const colors: Record<string, number> = {
        africa: 0xC8A052, arctic: 0xDDEEFF, amazon: 0x3A5A22,
        asia: 0x7A9977, pacific: 0xF5DEB3, europe: 0x5A7A44,
        australia: 0xCC5522, ocean: 0x1A3A6A,
      };
      this.treeMat.set(biomeId, new THREE.MeshStandardMaterial({
        color: colors[biomeId] || 0x888888,
        roughness: 0.9,
        metalness: 0.0,
        vertexColors: true,
      }));
    }
    return this.treeMat.get(biomeId)!;
  }

  update(playerX: number, playerZ: number, dt: number) {
    this.waterUniforms.time.value += dt;

    // Animate water surface (simple vertex bobbing handled by shader)
    const wmat = this.waterMesh.material as THREE.MeshStandardMaterial;
    const t = this.waterUniforms.time.value;
    wmat.color.setHex(0x0088CC + Math.floor(Math.sin(t * 0.5) * 0x001010));

    // Sky follows player
    for (const obj of this.scene.children) {
      if (obj.userData.isSky) {
        obj.position.x = playerX;
        obj.position.z = playerZ;
      }
    }

    // Queue nearby chunks
    const cx0 = Math.floor(playerX / CHUNK_SIZE);
    const cz0 = Math.floor(playerZ / CHUNK_SIZE);
    for (let dx = -LOAD_RADIUS; dx <= LOAD_RADIUS; dx++) {
      for (let dz = -LOAD_RADIUS; dz <= LOAD_RADIUS; dz++) {
        const cx = cx0 + dx, cz = cz0 + dz;
        const key = `${cx},${cz}`;
        if (!this.chunks.has(key)) {
          this.chunkQueue.push([cx, cz]);
          this.chunks.set(key, null as unknown as Chunk); // mark pending
        }
      }
    }

    // Unload far chunks
    for (const [key, chunk] of this.chunks) {
      if (!chunk) continue;
      const dcx = chunk.cx - cx0, dcz = chunk.cz - cz0;
      if (Math.abs(dcx) > UNLOAD_RADIUS || Math.abs(dcz) > UNLOAD_RADIUS) {
        this.scene.remove(chunk.mesh);
        chunk.mesh.geometry.dispose();
        for (const obj of chunk.objects) this.scene.remove(obj);
        this.chunks.delete(key);
      }
    }

    // Build one chunk per frame
    if (!this.buildingChunk && this.chunkQueue.length > 0) {
      // Sort by distance
      this.chunkQueue.sort(([ax, az], [bx, bz]) => {
        const da = (ax - cx0) ** 2 + (az - cz0) ** 2;
        const db = (bx - cx0) ** 2 + (bz - cz0) ** 2;
        return da - db;
      });
      const [cx, cz] = this.chunkQueue.shift()!;
      const key = `${cx},${cz}`;
      if (this.chunks.get(key) === null) {
        this.buildingChunk = true;
        setTimeout(() => {
          const chunk = this.buildChunk(cx, cz);
          this.chunks.set(key, chunk);
          this.buildingChunk = false;
        }, 0);
      }
    }
  }

  private buildChunk(cx: number, cz: number): Chunk {
    const wx0 = cx * CHUNK_SIZE;
    const wz0 = cz * CHUNK_SIZE;
    const biome = getBiomeAt(wx0 + CHUNK_SIZE / 2, wz0 + CHUNK_SIZE / 2);

    const segs = CHUNK_SEGS;
    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const positions = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(positions.count * 3);

    for (let i = 0; i < positions.count; i++) {
      const lx = positions.getX(i);
      const lz = positions.getZ(i);
      const wx = wx0 + CHUNK_SIZE / 2 + lx;
      const wz = wz0 + CHUNK_SIZE / 2 + lz;
      const h = heightAt(wx, wz);
      positions.setY(i, h);

      // Vertex color: blend rock/snow/ground
      const { primary } = blendBiomes(wx, wz);
      let col = primary.groundColor;
      if (h > 40) col = lerpColor(col, primary.rockColor, Math.min(1, (h - 40) / 30));
      if (h > 70) col = lerpColor(col, primary.snowColor, Math.min(1, (h - 70) / 20));
      if (h < 1.5) col = lerpColor(col, 0xCCBB99, Math.max(0, 1 - h / 1.5)); // beach sand
      colors[i * 3 + 0] = ((col >> 16) & 0xFF) / 255;
      colors[i * 3 + 1] = ((col >> 8) & 0xFF) / 255;
      colors[i * 3 + 2] = (col & 0xFF) / 255;
    }

    positions.needsUpdate = true;
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = this.getTerrainMat(biome.id);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(wx0 + CHUNK_SIZE / 2, 0, wz0 + CHUNK_SIZE / 2);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    this.scene.add(mesh);

    // Spawn vegetation + objects
    const objects: THREE.Object3D[] = [];
    this.spawnVegetation(biome, wx0, wz0, objects);

    return { key: `${cx},${cz}`, cx, cz, mesh, objects, biomeId: biome.id };
  }

  private spawnVegetation(biome: BiomeConfig, wx0: number, wz0: number, objects: THREE.Object3D[]) {
    for (const veg of biome.vegetation) {
      const count = Math.floor(veg.density * 0.8);
      for (let i = 0; i < count; i++) {
        const wx = wx0 + Math.random() * CHUNK_SIZE;
        const wz = wz0 + Math.random() * CHUNK_SIZE;
        const h = heightAt(wx, wz);
        if (h < veg.minHeight || h < 0.5) continue;
        const scale = veg.scale[0] + Math.random() * (veg.scale[1] - veg.scale[0]);
        const obj = this.makeVegetation(veg.name, scale, biome);
        if (!obj) continue;
        obj.position.set(wx, h, wz);
        obj.rotation.y = Math.random() * Math.PI * 2;
        this.scene.add(obj);
        objects.push(obj);
      }
    }

    // Campfire every 3 chunks (approx)
    if (Math.random() < 0.3) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const wx = wx0 + 20 + Math.random() * (CHUNK_SIZE - 40);
        const wz = wz0 + 20 + Math.random() * (CHUNK_SIZE - 40);
        const h = heightAt(wx, wz);
        if (h > 1 && h < 40) {
          const cf = this.makeCampfire();
          cf.position.set(wx, h, wz);
          this.scene.add(cf);
          objects.push(cf);
          this.campfires.push(cf);
          break;
        }
      }
    }
  }

  private makeVegetation(name: string, scale: number, biome: BiomeConfig): THREE.Object3D | null {
    const group = new THREE.Group();
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5C3A1A, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: biome.groundColor, roughness: 0.8 });

    if (name === 'Baobab') {
      leafMat.color.setHex(0x4A7A33);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.22, scale * 0.28, scale * 0.6, 8), trunkMat);
      trunk.position.y = scale * 0.3;
      const crown = new THREE.Mesh(new THREE.SphereGeometry(scale * 0.55, 8, 6), leafMat);
      crown.position.y = scale * 0.75;
      group.add(trunk, crown);
    } else if (name === 'Acacia') {
      leafMat.color.setHex(0x6A9A44);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.07, scale * 0.1, scale * 0.65, 6), trunkMat);
      trunk.position.y = scale * 0.33;
      const flat = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.55, scale * 0.55, scale * 0.07, 10), leafMat);
      flat.position.y = scale * 0.7;
      group.add(trunk, flat);
    } else if (name === 'Palm') {
      trunkMat.color.setHex(0x8B7355);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.07, scale * 0.09, scale * 0.8, 7), trunkMat);
      trunk.position.y = scale * 0.4;
      trunk.rotation.z = (Math.random() - 0.5) * 0.3;
      for (let i = 0; i < 6; i++) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(scale * 0.55, 0.08, scale * 0.12), new THREE.MeshStandardMaterial({ color: 0x44AA44 }));
        leaf.position.set(Math.cos(i * Math.PI / 3) * scale * 0.3, scale * 0.85, Math.sin(i * Math.PI / 3) * scale * 0.3);
        leaf.rotation.z = Math.cos(i * Math.PI / 3) * 0.5;
        leaf.rotation.x = Math.sin(i * Math.PI / 3) * 0.5;
        group.add(leaf);
      }
      group.add(trunk);
    } else if (name === 'JungleTree') {
      leafMat.color.setHex(0x2A6622);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.1, scale * 0.14, scale * 0.7, 8), trunkMat);
      trunk.position.y = scale * 0.35;
      const crown1 = new THREE.Mesh(new THREE.SphereGeometry(scale * 0.5, 8, 6), leafMat);
      crown1.position.y = scale * 0.8;
      const crown2 = new THREE.Mesh(new THREE.SphereGeometry(scale * 0.38, 7, 5), leafMat);
      crown2.position.set(scale * 0.25, scale * 0.68, scale * 0.1);
      group.add(trunk, crown1, crown2);
    } else if (name === 'Pine' || name === 'PineSparse' || name === 'Cedar') {
      leafMat.color.setHex(0x1A5533);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.07, scale * 0.1, scale * 0.7, 7), trunkMat);
      trunk.position.y = scale * 0.35;
      for (let tier = 0; tier < 4; tier++) {
        const r = scale * (0.45 - tier * 0.08);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r, scale * 0.3, 8), leafMat);
        cone.position.y = scale * (0.55 + tier * 0.18);
        group.add(cone);
      }
      group.add(trunk);
    } else if (name === 'Oak' || name === 'Birch') {
      leafMat.color.setHex(name === 'Birch' ? 0x7AAA55 : 0x4A7A33);
      if (name === 'Birch') trunkMat.color.setHex(0xCCCCBB);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.07, scale * 0.1, scale * 0.6, 7), trunkMat);
      trunk.position.y = scale * 0.3;
      const crown = new THREE.Mesh(new THREE.SphereGeometry(scale * 0.45, 8, 6), leafMat);
      crown.position.y = scale * 0.72;
      const crown2 = new THREE.Mesh(new THREE.SphereGeometry(scale * 0.3, 7, 5), leafMat);
      crown2.position.set(scale * 0.22, scale * 0.62, 0);
      group.add(trunk, crown, crown2);
    } else if (name === 'Eucalyptus') {
      leafMat.color.setHex(0x88AA77);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(scale * 0.06, scale * 0.09, scale * 0.75, 7), trunkMat);
      trunk.position.y = scale * 0.38;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(scale * 0.35, scale * 0.55, 8), leafMat);
      crown.position.y = scale * 0.85;
      group.add(trunk, crown);
    } else if (name === 'Rock' || name === 'Uluru') {
      const rmat = new THREE.MeshStandardMaterial({ color: name === 'Uluru' ? 0x994422 : 0x888888, roughness: 0.95 });
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(scale * 0.5, 1), rmat);
      rock.scale.y = name === 'Uluru' ? 0.5 : 0.8;
      rock.position.y = scale * 0.2;
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      group.add(rock);
    } else if (name === 'Fern' || name === 'Spinifex' || name === 'Shrub' || name === 'Bamboo') {
      leafMat.color.setHex(0x336622);
      for (let i = 0; i < 5; i++) {
        const leaf = new THREE.Mesh(new THREE.PlaneGeometry(scale * 0.2, scale * 0.5), leafMat);
        leaf.rotation.y = i * Math.PI * 0.4;
        leaf.position.y = scale * 0.25;
        group.add(leaf);
      }
    } else {
      return null;
    }

    group.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return group;
  }

  private makeCampfire(): THREE.Object3D {
    const group = new THREE.Group();
    // Log base
    const logMat = new THREE.MeshStandardMaterial({ color: 0x5A3310, roughness: 0.95 });
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.2, 6), logMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i / 3) * Math.PI;
      log.position.y = 0.08;
      group.add(log);
    }
    // Rocks ring
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x666666, roughness: 0.9 });
    for (let i = 0; i < 8; i++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 0), rockMat);
      rock.position.set(Math.cos(i * Math.PI / 4) * 0.55, 0.08, Math.sin(i * Math.PI / 4) * 0.55);
      group.add(rock);
    }
    // Flame (emissive)
    const flameMat = new THREE.MeshStandardMaterial({ color: 0xFF6600, emissive: 0xFF4400, emissiveIntensity: 1.5, transparent: true, opacity: 0.85 });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 7), flameMat);
    flame.position.y = 0.35;
    flame.userData.isFlame = true;
    group.add(flame);
    // Point light
    const light = new THREE.PointLight(0xFF6600, 2.0, 12);
    light.position.y = 0.5;
    light.castShadow = false;
    light.userData.isFireLight = true;
    group.add(light);
    group.userData.isCampfire = true;
    return group;
  }

  tickCampfires(now: number) {
    for (const cf of this.campfires) {
      cf.traverse(o => {
        if (o.userData.isFlame) {
          o.scale.y = 0.85 + Math.sin(now * 0.006) * 0.2;
          o.position.y = 0.35 + Math.sin(now * 0.005) * 0.05;
          o.rotation.y += 0.04;
          (o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material.opacity = 0.75 + Math.sin(now * 0.008) * 0.15;
        }
        if (o.userData.isFireLight) {
          (o as THREE.PointLight).intensity = 1.8 + Math.sin(now * 0.007) * 0.6;
        }
      });
    }
  }

  dispose() {
    for (const chunk of this.chunks.values()) {
      if (chunk) {
        chunk.mesh.geometry.dispose();
        this.scene.remove(chunk.mesh);
        for (const obj of chunk.objects) this.scene.remove(obj);
      }
    }
    this.chunks.clear();
  }
}
