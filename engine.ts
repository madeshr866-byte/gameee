import * as THREE from 'three';
import { WorldSystem, heightAt } from './world.js';
import { makePlayerMesh, makeHorseMesh, animatePlayer, animateHorse, type PlayerLimbs, type HorseData } from './player.js';
import { makeAnimal, tickAnimals, type AnimalData } from './animals.js';
import { createControls, type Controls } from './controls.js';
import { MultiplayerClient, type MPEvent, type RemotePlayer } from './multiplayer.js';
import { particlePoints, spawnBurst, spawnDust, tickParticles, createAurora, tickAurora } from './particles.js';
import { getBiomeAt, BIOMES, type BiomeConfig } from './biomes.js';
import {
  CLUE_DATA, TONY_POS, makeClueBeacon, tickClueBeacon, type ClueData,
} from './quest.js';
import { makeTonyMesh, tickTony } from './tony.js';

export interface GameState {
  biome: string;
  biomeName: string;
  biomeEmoji: string;
  x: number; y: number; z: number;
  hp: number; food: number; stamina: number;
  onHorse: boolean;
  onlinePlayers: RemotePlayer[];
  nearCampfire: boolean;
  nearCave: boolean;
  inCave: boolean;
  fps: number;
  chatMessages: Array<{ id: string; name: string; text: string; ts: number }>;
  // Quest
  questClues: number;
  biomesVisited: string[];
  nearClueMessage: string | null;
  nearClueBiome: string | null;
  nearTony: boolean;
  tonyFound: boolean;
}

export type StateListener = (state: GameState) => void;

// Remote player visual
interface RemoteAvatar {
  group: THREE.Group;
  limbs: PlayerLimbs;
  nameLabel: THREE.Sprite | null;
  data: RemotePlayer;
  _vel: number;
}

export class GameEngine {
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private world!: WorldSystem;
  private controls!: Controls;
  private mp = new MultiplayerClient();

  // Player
  private playerGroup!: THREE.Group;
  private playerLimbs!: PlayerLimbs;
  private playerVy = 0;
  private camShakeT = 0;      // seconds of shake remaining
  private camShakeMag = 0;    // current shake magnitude
  private stepAccum = 0;      // distance walked since last footstep dust

  // Horse
  private horseGroup!: THREE.Group;
  private horseData!: HorseData;
  private onHorse = false;
  private horseVel = 0;

  // Animals
  private animals: Array<{ group: THREE.Group; ud: AnimalData }> = [];

  // Remote players
  private remoteAvatars = new Map<string, RemoteAvatar>();

  // Lights
  private sunLight!: THREE.DirectionalLight;
  private ambientLight!: THREE.AmbientLight;
  private skyMat!: THREE.MeshBasicMaterial;

  // Cave
  private inCave = false;
  private caveEntrance: THREE.Object3D | null = null;
  private caveScene: THREE.Group | null = null;

  // Quest
  private clueBeacons = new Map<string, THREE.Group>(); // biomeId → beacon group
  private tonyGroup: THREE.Group | null = null;
  private questBiomesVisited = new Set<string>();
  private questCluesCollected = new Set<string>();
  private questTonyFound = false;

  // State
  private state: GameState = {
    biome: 'europe', biomeName: 'Forest', biomeEmoji: '🌲',
    x: 0, y: 0, z: 0, hp: 100, food: 100, stamina: 100,
    onHorse: false, onlinePlayers: [],
    nearCampfire: false, nearCave: false, inCave: false, fps: 60,
    chatMessages: [],
    questClues: 0, biomesVisited: [], nearClueMessage: null, nearClueBiome: null,
    nearTony: false, tonyFound: false,
  };
  private listeners: StateListener[] = [];

  // Timing
  private last = 0;
  private frame = 0;
  private rafId = 0;
  private resizeHandler!: () => void;

  // Move send throttle
  private lastMoveSend = 0;

  constructor(
    private container: HTMLElement,
    private playerName: string,
    private roomCode: string,
    private colorSeed: number,
  ) {}

  async init() {
    this.buildRenderer();
    this.buildScene();
    this.buildLights();
    this.buildPlayer();
    this.buildHorse();
    this.spawnAnimals();
    this.buildCaveEntrance();
    this.buildQuestObjects();
    this.controls = createControls(this.container);
    this.setupMultiplayer();
    this.last = performance.now();
    this.loop(this.last);
  }

  private buildRenderer() {
    const isMobile = window.innerWidth < 768;
    this.renderer = new THREE.WebGLRenderer({
      antialias: !isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.container.appendChild(this.renderer.domElement);

    this.resizeHandler = () => {
      this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    };
    window.addEventListener('resize', this.resizeHandler);
  }

  private buildScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x88AACC, 300, 1500);
    this.camera = new THREE.PerspectiveCamera(65, this.container.clientWidth / this.container.clientHeight, 0.2, 4000);
    this.world = new WorldSystem(this.scene);
    this.scene.add(particlePoints);
  }

  private buildLights() {
    this.ambientLight = new THREE.AmbientLight(0x8899AA, 0.6);
    this.scene.add(this.ambientLight);
    this.sunLight = new THREE.DirectionalLight(0xFFDDAA, 2.0);
    this.sunLight.position.set(300, 400, 200);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 2000;
    this.sunLight.shadow.camera.left = -200;
    this.sunLight.shadow.camera.right = 200;
    this.sunLight.shadow.camera.top = 200;
    this.sunLight.shadow.camera.bottom = -200;
    this.sunLight.shadow.bias = -0.001;
    this.scene.add(this.sunLight);
    this.scene.add(new THREE.HemisphereLight(0x87CEEB, 0x4A7A33, 0.4));
  }

  private buildPlayer() {
    const { group, limbs } = makePlayerMesh(this.colorSeed);
    this.playerGroup = group;
    this.playerLimbs = limbs;
    // Spawn in Europe Forest — starting biome of the quest
    const sx = Math.sin(283 * Math.PI / 180) * 1100;
    const sz = Math.cos(283 * Math.PI / 180) * 1100;
    this.playerGroup.position.set(sx, heightAt(sx, sz) + 1, sz);
    this.scene.add(this.playerGroup);
  }

  private buildHorse() {
    const { group, data } = makeHorseMesh();
    this.horseGroup = group;
    this.horseData = data;
    const sx = Math.sin(283 * Math.PI / 180) * 1100 + 8;
    const sz = Math.cos(283 * Math.PI / 180) * 1100 + 4;
    this.horseGroup.position.set(sx, heightAt(sx, sz) + 1, sz);
    this.horseGroup.visible = true;
    this.scene.add(this.horseGroup);
  }

  private spawnAnimals() {
    const ANIMALS_PER_BIOME = 25;
    for (const biome of BIOMES) {
      const angle = (biome.angleMin + biome.angleMax) / 2 * Math.PI / 180;
      const dist = 1500;
      const cx = Math.sin(angle) * dist;
      const cz = Math.cos(angle) * dist;

      for (let i = 0; i < ANIMALS_PER_BIOME && i < biome.species.length * 3; i++) {
        const spec = biome.species[i % biome.species.length];
        const { group, ud } = makeAnimal(spec);
        const ox = cx + (Math.random() - 0.5) * 800;
        const oz = cz + (Math.random() - 0.5) * 800;
        const h = heightAt(ox, oz);
        if (h < 1) continue;
        group.position.set(ox, h, oz);
        ud.home.set(ox, h, oz);
        this.scene.add(group);
        this.animals.push({ group, ud });
      }
    }
  }

  private buildQuestObjects() {
    // Place one clue beacon per non-Asia biome
    for (const clue of CLUE_DATA) {
      const h = Math.max(1, heightAt(clue.worldX, clue.worldZ));
      const beacon = makeClueBeacon(clue);
      beacon.position.set(clue.worldX, h, clue.worldZ);
      this.scene.add(beacon);
      this.clueBeacons.set(clue.biome, beacon);
    }

    // Tony Stark — hidden in the Himalayas
    const tonyH = Math.max(2, heightAt(TONY_POS.x, TONY_POS.z));
    const tony = makeTonyMesh();
    tony.position.set(TONY_POS.x, tonyH, TONY_POS.z);
    tony.userData._baseY = tonyH;
    // Start invisible — reveals once all 6 clues collected
    tony.visible = false;
    this.scene.add(tony);
    this.tonyGroup = tony;

    // Directional arrow/marker pointing at first clue (Europe forest beacon)
    // Encoded as a glowing cone the player can walk toward
    const markerMat = new THREE.MeshStandardMaterial({ color: 0xFFEE00, emissive: 0xFFCC00, emissiveIntensity: 1.5 });
    const marker = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.2, 6), markerMat);
    marker.position.set(CLUE_DATA[0].worldX, Math.max(1, heightAt(CLUE_DATA[0].worldX, CLUE_DATA[0].worldZ)) + 6, CLUE_DATA[0].worldZ);
    marker.userData.isStartMarker = true;
    this.scene.add(marker);
    this.scene.userData.startMarker = marker;
  }

  private collectClue(biomeId: string) {
    if (this.questCluesCollected.has(biomeId)) return;
    this.questCluesCollected.add(biomeId);
    // Remove beacon from scene
    const beacon = this.clueBeacons.get(biomeId);
    if (beacon) {
      spawnBurst(beacon.position.x, beacon.position.y + 2, beacon.position.z, 0x44AAFF, 30);
      this.scene.remove(beacon);
      this.clueBeacons.delete(biomeId);
    }
    // When all 6 clues collected, reveal Tony
    if (this.questCluesCollected.size >= 6 && this.tonyGroup) {
      this.tonyGroup.visible = true;
      spawnBurst(TONY_POS.x, heightAt(TONY_POS.x, TONY_POS.z) + 5, TONY_POS.z, 0xFF6600, 40);
    }
    this.emitState();
  }

  private findTony() {
    if (this.questTonyFound) return;
    this.questTonyFound = true;
    if (this.tonyGroup) {
      spawnBurst(this.tonyGroup.position.x, this.tonyGroup.position.y + 2, this.tonyGroup.position.z, 0xFFAA00, 80);
      spawnBurst(this.tonyGroup.position.x, this.tonyGroup.position.y + 4, this.tonyGroup.position.z, 0xFF4400, 60);
    }
    this.emitState();
  }

  private buildCaveEntrance() {
    // Build a visible cave entrance in Asia biome (mountains)
    const angle = 180 * Math.PI / 180;
    const dist = 1400;
    const cx = Math.sin(angle) * dist;
    const cz = Math.cos(angle) * dist;

    for (let attempt = 0; attempt < 20; attempt++) {
      const x = cx + (Math.random() - 0.5) * 400;
      const z = cz + (Math.random() - 0.5) * 400;
      const h = heightAt(x, z);
      if (h > 15 && h < 60) {
        this.caveEntrance = this.makeCaveEntrance(x, h, z);
        this.scene.add(this.caveEntrance);
        break;
      }
    }
  }

  private makeCaveEntrance(x: number, y: number, z: number): THREE.Group {
    const g = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x555566, roughness: 0.95 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.7, 8, 12, Math.PI), rockMat);
    arch.rotation.x = Math.PI / 2;
    arch.position.y = 2.5;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshStandardMaterial({ color: 0x050510, side: THREE.FrontSide }));
    back.rotation.y = Math.PI;
    back.position.z = 0.3;
    back.position.y = 2;
    // Glowing crystals
    const crystalMat = new THREE.MeshStandardMaterial({ color: 0x4488FF, emissive: 0x2244AA, emissiveIntensity: 0.8, roughness: 0.2 });
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5 + Math.random() * 0.6, 5), crystalMat);
      c.position.set((Math.random() - 0.5) * 4, Math.random() * 2.5, (Math.random() - 0.5) * 0.8);
      c.rotation.x = Math.random() * 0.5;
      g.add(c);
    }
    // Cave light
    const light = new THREE.PointLight(0x4444FF, 1.5, 15);
    light.position.set(0, 2, 0);
    g.add(arch, back, light);
    g.position.set(x, y, z);
    g.userData.isCaveEntrance = true;
    return g;
  }

  private buildUnderground(): THREE.Group {
    const g = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x334455, roughness: 0.9 });
    const crystalMat = new THREE.MeshStandardMaterial({ color: 0x2266FF, emissive: 0x1133CC, emissiveIntensity: 1.2, roughness: 0.1 });
    const mushroomMat = new THREE.MeshStandardMaterial({ color: 0xFF8800, emissive: 0xFF4400, emissiveIntensity: 0.5 });

    // Floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80, 10, 10), rockMat);
    floor.rotation.x = -Math.PI / 2;
    g.add(floor);
    // Ceiling
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(80, 80, 10, 10), rockMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 12;
    g.add(ceil);
    // Walls
    const wallGeo = new THREE.BoxGeometry(80, 12, 2);
    for (let i = 0; i < 4; i++) {
      const wall = new THREE.Mesh(wallGeo, rockMat);
      wall.rotation.y = i * Math.PI / 2;
      wall.position.y = 6;
      const d = 40;
      if (i === 0) wall.position.z = -d;
      if (i === 1) wall.position.x = -d;
      if (i === 2) wall.position.z = d;
      if (i === 3) wall.position.x = d;
      g.add(wall);
    }

    // Stalactites + crystals
    for (let i = 0; i < 60; i++) {
      const h = 0.5 + Math.random() * 2.5;
      const stalac = new THREE.Mesh(new THREE.ConeGeometry(0.15, h, 5), rockMat);
      stalac.position.set((Math.random() - 0.5) * 70, 12 - h / 2, (Math.random() - 0.5) * 70);
      stalac.rotation.z = Math.PI;
      g.add(stalac);
    }
    for (let i = 0; i < 30; i++) {
      const h = 0.3 + Math.random() * 1.5;
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(0.1, h, 5), crystalMat);
      crystal.position.set((Math.random() - 0.5) * 60, h / 2, (Math.random() - 0.5) * 60);
      g.add(crystal);
    }
    for (let i = 0; i < 20; i++) {
      const mushroom = new THREE.Mesh(new THREE.SphereGeometry(0.2 + Math.random() * 0.3, 6, 5), mushroomMat);
      mushroom.position.set((Math.random() - 0.5) * 50, 0.2, (Math.random() - 0.5) * 50);
      g.add(mushroom);
    }

    // Ambient light inside cave
    g.add(new THREE.AmbientLight(0x112244, 0.5));
    for (let i = 0; i < 5; i++) {
      const pl = new THREE.PointLight(0x2244FF, 1.2, 20);
      pl.position.set((Math.random() - 0.5) * 50, 3, (Math.random() - 0.5) * 50);
      g.add(pl);
    }

    g.position.y = -200; // underground
    g.userData.isCave = true;
    return g;
  }

  private enterCave() {
    if (this.inCave) return;
    this.inCave = true;
    this.caveScene = this.buildUnderground();
    this.scene.add(this.caveScene);
    this.playerGroup.position.set(0, -192, 0);
    this.playerVy = 0;
    (this.scene.fog as THREE.Fog).near = 30;
    (this.scene.fog as THREE.Fog).far = 200;
    (this.scene.fog as THREE.Fog).color.setHex(0x050510);
    this.emitState();
  }

  private exitCave() {
    if (!this.inCave) return;
    this.inCave = false;
    if (this.caveScene) {
      this.scene.remove(this.caveScene);
      this.caveScene = null;
    }
    if (this.caveEntrance) {
      this.playerGroup.position.set(
        this.caveEntrance.position.x + 5,
        this.caveEntrance.position.y + 2,
        this.caveEntrance.position.z + 5,
      );
    }
    (this.scene.fog as THREE.Fog).near = 300;
    (this.scene.fog as THREE.Fog).far = 1500;
    this.emitState();
  }

  private setupMultiplayer() {
    if (!this.roomCode) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/game/ws`;

    this.mp.connect(wsUrl, this.roomCode, this.playerName, (evt: MPEvent) => {
      if (evt.type === 'joined') {
        this.mp.selfId = evt.selfId;
        for (const p of evt.players) this.addRemotePlayer(p);
      } else if (evt.type === 'player_join') {
        this.addRemotePlayer(evt.player);
      } else if (evt.type === 'player_leave') {
        this.removeRemotePlayer(evt.id);
      } else if (evt.type === 'player_move') {
        this.updateRemotePlayer(evt.id, evt.x, evt.y, evt.z, evt.rotY, evt.biome, evt.anim);
      } else if (evt.type === 'chat') {
        this.state.chatMessages.push({ id: evt.id, name: evt.name, text: evt.text, ts: Date.now() });
        if (this.state.chatMessages.length > 15) this.state.chatMessages.shift();
      }
      this.state.onlinePlayers = Array.from(this.remoteAvatars.values()).map(a => a.data);
      this.emitState();
    });
  }

  private addRemotePlayer(data: RemotePlayer) {
    const { group, limbs } = makePlayerMesh(data.color);
    group.position.set(data.x, data.y, data.z);
    group.rotation.y = data.rotY;
    this.scene.add(group);
    this.remoteAvatars.set(data.id, { group, limbs, nameLabel: null, data: { ...data }, _vel: 0 });
  }

  private removeRemotePlayer(id: string) {
    const av = this.remoteAvatars.get(id);
    if (av) { this.scene.remove(av.group); this.remoteAvatars.delete(id); }
  }

  private updateRemotePlayer(id: string, x: number, y: number, z: number, rotY: number, biome: string, anim: string) {
    const av = this.remoteAvatars.get(id);
    if (!av) return;
    av.data = { ...av.data, x, y, z, rotY, biome, anim };
  }

  private loop = (now: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.frame++;

    this.controls.tick();
    this.update(dt, now);
    this.render(now);
  };

  private update(dt: number, now: number) {
    if (this.camShakeT > 0) this.camShakeT = Math.max(0, this.camShakeT - dt);

    const ctrl = this.controls;
    const mx = ctrl.joy.x, mz = ctrl.joy.y;
    const running = ctrl.running;
    const moving = (mx || mz) ? Math.min(1, Math.hypot(mx, mz)) : 0;
    const cs = Math.cos(ctrl.cam.yaw), sn = Math.sin(ctrl.cam.yaw);

    // ---- Player / Horse movement ----
    if (this.onHorse) {
      this.updateHorse(mx, mz, running, dt, now, moving);
    } else {
      this.updatePlayerOnFoot(mx, mz, running, dt, now, moving, cs, sn);
    }

    // Reset single-press flags
    if (ctrl.jumping) ctrl.jumping = false;

    // ---- Mount / dismount ----
    if (ctrl.mount) {
      ctrl.mount = false;
      const dh = this.horseGroup.position.distanceTo(this.playerGroup.position);
      if (!this.onHorse && dh < 5) {
        this.onHorse = true;
      } else if (this.onHorse) {
        this.onHorse = false;
        this.playerGroup.position.set(
          this.horseGroup.position.x + 2,
          this.horseGroup.position.y + 1,
          this.horseGroup.position.z,
        );
      }
    }

    // ---- Action key (E): cave / clue / Tony ----
    if (ctrl.action) {
      ctrl.action = false;
      if (this.state.nearCave && !this.inCave) this.enterCave();
      else if (this.inCave) this.exitCave();
      else if (this.state.nearClueBiome) this.collectClue(this.state.nearClueBiome);
      else if (this.state.nearTony && this.questCluesCollected.size >= 6) this.findTony();
    }

    // ---- World update ----
    const px = this.playerGroup.position.x;
    const pz = this.playerGroup.position.z;
    this.world.update(px, pz, dt);
    this.world.tickCampfires(now);

    // ---- Biome detection ----
    const biome = getBiomeAt(px, pz);
    this.updateBiomeAtmosphere(biome);

    // ---- Animals ----
    if (this.frame % 1 === 0) {
      tickAnimals(this.animals, this.playerGroup.position, running, dt, now, this.frame);
    }

    // ---- Particles ----
    tickParticles(dt);
    if (biome.hasAurora) { createAurora(this.scene); tickAurora(now); }

    // ---- Remote avatar interpolation ----
    for (const av of this.remoteAvatars.values()) {
      const d = av.data;
      av.group.position.x += (d.x - av.group.position.x) * Math.min(1, dt * 10);
      av.group.position.y += (d.y - av.group.position.y) * Math.min(1, dt * 10);
      av.group.position.z += (d.z - av.group.position.z) * Math.min(1, dt * 10);
      av.group.rotation.y += ((d.rotY - av.group.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 12);
      const rMov = Math.hypot(d.x - av.group.position.x, d.z - av.group.position.z) * 5;
      animatePlayer(av.limbs, now, dt, Math.min(1, rMov), d.anim === 'run', false);
    }

    // ---- Campfire / Cave proximity ----
    let nearCampfire = false;
    for (const cf of this.world.campfires) {
      if (cf.position.distanceTo(this.playerGroup.position) < 6) { nearCampfire = true; break; }
    }
    let nearCave = false;
    if (this.caveEntrance) {
      nearCave = this.caveEntrance.position.distanceTo(this.playerGroup.position) < 8;
    }

    // ---- Quest: biome visits, clue proximity, Tony proximity ----
    const biomeId = biome.id;
    if (biomeId !== 'ocean') this.questBiomesVisited.add(biomeId);

    let nearClueMessage: string | null = null;
    let nearClueBiome: string | null = null;
    for (const [bid, beacon] of this.clueBeacons) {
      if (beacon.position.distanceTo(this.playerGroup.position) < 9) {
        const clue = beacon.userData.clue as ClueData;
        nearClueMessage = clue.message;
        nearClueBiome = bid;
        break;
      }
    }

    // Tick beacon animations
    for (const beacon of this.clueBeacons.values()) {
      tickClueBeacon(beacon, now);
    }

    // Tony proximity (only matters once visible)
    let nearTony = false;
    if (this.tonyGroup?.visible) {
      nearTony = this.tonyGroup.position.distanceTo(this.playerGroup.position) < 10;
      tickTony(this.tonyGroup, now, nearTony);
      // Face player when near
      if (nearTony) {
        const dx = this.playerGroup.position.x - this.tonyGroup.position.x;
        const dz = this.playerGroup.position.z - this.tonyGroup.position.z;
        this.tonyGroup.rotation.y += (Math.atan2(dx, dz) - this.tonyGroup.rotation.y) * Math.min(1, dt * 3);
      }
    }

    // Rotate start marker
    const sm = this.scene.userData.startMarker as THREE.Mesh | undefined;
    if (sm) {
      sm.rotation.y = now * 0.002;
      sm.position.y = Math.max(1, heightAt(sm.position.x, sm.position.z)) + 6 + Math.sin(now * 0.002) * 0.4;
      if (this.questCluesCollected.has('europe')) sm.visible = false;
    }

    // ---- Sun tracking player ----
    this.sunLight.position.set(px + 300, 400, pz + 200);
    this.sunLight.target.position.set(px, 0, pz);
    this.sunLight.target.updateMatrixWorld();

    // ---- Multiplayer position broadcast ----
    const now2 = performance.now();
    if (this.roomCode && now2 - this.lastMoveSend > 50) {
      const anim = this.onHorse ? 'horse' : running && moving > 0.1 ? 'run' : moving > 0.05 ? 'walk' : 'idle';
      this.mp.sendMove(px, this.playerGroup.position.y, pz, this.playerGroup.rotation.y, biome.id, anim);
      this.lastMoveSend = now2;
    }

    // ---- Update state ----
    this.state.biome = biome.id;
    this.state.biomeName = biome.name;
    this.state.biomeEmoji = biome.emoji;
    this.state.x = px; this.state.y = this.playerGroup.position.y; this.state.z = pz;
    this.state.onHorse = this.onHorse;
    this.state.nearCampfire = nearCampfire;
    this.state.nearCave = nearCave;
    this.state.inCave = this.inCave;
    this.state.fps = Math.round(1 / dt);
    this.state.nearClueMessage = nearClueMessage;
    this.state.nearClueBiome = nearClueBiome;
    this.state.nearTony = nearTony;
    this.state.tonyFound = this.questTonyFound;
    this.state.questClues = this.questCluesCollected.size;
    this.state.biomesVisited = Array.from(this.questBiomesVisited);
    if (this.frame % 6 === 0) this.emitState();
  }

  private updatePlayerOnFoot(
    mx: number, mz: number, running: boolean, dt: number, now: number,
    moving: number, cs: number, sn: number
  ) {
    const SPEEDS = { walk: 5.5, run: 9.5 };
    const speed = running ? SPEEDS.run : SPEEDS.walk;
    const wx = (mx * cs - mz * sn) * speed * dt;
    const wz = (mx * sn + mz * cs) * speed * dt;

    const p = this.playerGroup.position;

    if (this.inCave) {
      p.x += wx; p.z += wz;
      p.x = Math.max(-38, Math.min(38, p.x - (this.caveScene?.position.x ?? 0))) + (this.caveScene?.position.x ?? 0);
      p.z = Math.max(-38, Math.min(38, p.z - (this.caveScene?.position.z ?? 0))) + (this.caveScene?.position.z ?? 0);
      const floorY = (this.caveScene?.position.y ?? -200) + 1.0;
      this.playerVy -= 20 * dt;
      p.y += this.playerVy * dt;
      if (p.y < floorY) { p.y = floorY; this.playerVy = 0; }
    } else {
      p.x += wx; p.z += wz;
      const gh = heightAt(p.x, p.z);
      const ground = Math.max(0.5, gh);
      const wasAir = p.y > ground + 0.15;
      const dustColor = getBiomeAt(p.x, p.z).groundColor;
      this.playerVy -= 22 * dt;
      if (this.controls.jumping && p.y <= ground + 0.15) {
        this.playerVy = 9.5;
        spawnDust(p.x, ground, p.z, 6);
      }
      p.y += this.playerVy * dt;
      if (p.y < ground) {
        if (wasAir && -this.playerVy > 6) {
          spawnBurst(p.x, ground, p.z, Math.min(16, 4 + -this.playerVy), dustColor, 1, 3, 0.6);
          this.triggerShake(Math.min(0.25, -this.playerVy * 0.015), 0.25);
        }
        p.y = ground; this.playerVy = 0;
      }

      // Footstep dust — a small puff every ~1.3 world units of ground travel,
      // tinted to the biome underfoot (tan sand, grey rock, white snow, etc.)
      if (!wasAir && (mx || mz)) {
        this.stepAccum += Math.hypot(wx, wz);
        const stepEvery = running ? 1.6 : 1.3;
        if (this.stepAccum > stepEvery) {
          this.stepAccum = 0;
          spawnBurst(p.x, ground + 0.05, p.z, 3, dustColor, 0.4, 1.4, 0.45);
        }
      }
    }

    if (mx || mz) {
      const tY = Math.atan2(-wx, -wz);
      const diff = ((tY - this.playerGroup.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      this.playerGroup.rotation.y += diff * Math.min(1, dt * 10);
    }

    animatePlayer(this.playerLimbs, now, dt, moving, running, false);
  }

  private updateHorse(mx: number, mz: number, running: boolean, dt: number, now: number, moving: number) {
    const SPEED = running ? 22 : 14;
    const turnRate = 2.8 * (running ? 1.25 : 1.0);
    if (mx) this.horseGroup.rotation.y -= mx * turnRate * dt;

    this.horseVel += (-mz * SPEED - this.horseVel) * Math.min(1, dt * 6);
    const hx = Math.sin(this.horseGroup.rotation.y) * this.horseVel * dt;
    const hz = Math.cos(this.horseGroup.rotation.y) * this.horseVel * dt;

    this.horseGroup.position.x += hx;
    this.horseGroup.position.z += hz;
    const gh = heightAt(this.horseGroup.position.x, this.horseGroup.position.z);
    this.horseGroup.position.y = Math.max(0.5, gh) + (this.horseGroup.userData._suspOffset ?? 0);

    // Lean
    const leanZ = mx * (running ? 0.08 : 0.05);
    const leanX = (this.horseVel / SPEED) * 0.06;
    this.horseGroup.rotation.z += (leanZ - this.horseGroup.rotation.z) * Math.min(1, dt * 6);
    this.horseGroup.rotation.x += (leanX - this.horseGroup.rotation.x) * Math.min(1, dt * 6);

    this.playerGroup.position.copy(this.horseGroup.position);
    this.playerGroup.position.y += 2.2;
    this.playerGroup.rotation.y = this.horseGroup.rotation.y;

    animateHorse(this.horseData, this.horseGroup, now, dt, moving, running);
    animatePlayer(this.playerLimbs, now, dt, moving, running, true);
  }

  private updateBiomeAtmosphere(biome: BiomeConfig) {
    if (this.inCave) return;
    const fog = this.scene.fog as THREE.Fog;
    fog.color.setHex(biome.fogColor);
    fog.near = biome.fogNear;
    fog.far = biome.fogFar;
    this.ambientLight.intensity = biome.ambientIntensity;
    this.sunLight.color.setHex(biome.sunColor);
    this.sunLight.intensity = biome.sunIntensity;
    this.renderer.setClearColor(biome.fogColor, 1);
  }

  private triggerShake(mag: number, duration = 0.3) {
    this.camShakeMag = Math.max(this.camShakeMag, mag);
    this.camShakeT = Math.max(this.camShakeT, duration);
  }

  private render(now: number) {
    // Camera orbit
    const ctrl = this.controls;
    const camDist = this.onHorse ? 13 : 10;
    const camYaw = ctrl.cam.yaw;
    const camPitch = ctrl.cam.pitch;
    const target = this.playerGroup.position;

    // Decaying screen shake — hard landings, big-animal impacts, etc.
    let shakeX = 0, shakeY = 0;
    if (this.camShakeT > 0) {
      const t = this.camShakeT / 0.3;
      const mag = this.camShakeMag * Math.min(1, t);
      shakeX = (Math.random() - 0.5) * mag;
      shakeY = (Math.random() - 0.5) * mag;
    }

    this.camera.position.set(
      target.x + Math.sin(camYaw) * camDist + shakeX,
      target.y + camDist * camPitch + 2 + shakeY,
      target.z + Math.cos(camYaw) * camDist + shakeX,
    );
    this.camera.lookAt(target.x, target.y + 1.5, target.z);
    this.renderer.render(this.scene, this.camera);
  }

  sendChat(text: string) { this.mp.sendChat(text); }

  onState(cb: StateListener) {
    this.listeners.push(cb);
    cb({ ...this.state });
    return () => { this.listeners = this.listeners.filter(l => l !== cb); };
  }

  private emitState() {
    const s = { ...this.state, onlinePlayers: [...this.state.onlinePlayers], chatMessages: [...this.state.chatMessages] };
    for (const l of this.listeners) l(s);
  }

  dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resizeHandler);
    this.controls.cleanup();
    this.mp.disconnect();
    this.world.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
