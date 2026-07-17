import * as THREE from 'three';

export type BiomeId = 'africa' | 'arctic' | 'amazon' | 'asia' | 'pacific' | 'europe' | 'australia' | 'ocean';

export interface VegConfig {
  name: string;
  density: number;   // trees per 100m²
  minHeight: number; // minimum world height to spawn
  scale: [number, number]; // [min, max] scale
}

export interface AnimalSpecies {
  name: string;
  legLen: number;
  bodyLen: number;
  bodyH: number;
  scale: number;
  speed: number;
  color: number;
  tailUp: number;
  isHerd: boolean;
  kind: 'quadruped' | 'bird' | 'reptile';
}

export interface BiomeConfig {
  id: BiomeId;
  name: string;
  emoji: string;
  // World position (sector angle range in degrees from +Z axis, CW)
  angleMin: number;
  angleMax: number;
  distMin: number;
  distMax: number;
  // Terrain
  heightScale: number;
  heightOffset: number;
  noiseFreq: number;
  octaves: number;
  waterLevel: number;
  // Colors
  groundColor: number;
  rockColor: number;
  snowColor: number;
  waterColor: number;
  skyTopColor: number;
  skyBotColor: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  // Lighting
  ambientIntensity: number;
  sunColor: number;
  sunIntensity: number;
  // Features
  hasCaves: boolean;
  hasAurora: boolean;
  hasVolcano: boolean;
  hasWaterfall: boolean;
  hasCorals: boolean;
  // Content
  vegetation: VegConfig[];
  species: AnimalSpecies[];
}

const AFRICA_SPECIES: AnimalSpecies[] = [
  { name:'Lion',      legLen:0.9, bodyLen:2.2, bodyH:0.8, scale:1.4, speed:7,  color:0xC8933A, tailUp:0.3, isHerd:false, kind:'quadruped' },
  { name:'Elephant',  legLen:1.4, bodyLen:4.0, bodyH:2.0, scale:2.2, speed:4,  color:0x6B6B6B, tailUp:0.1, isHerd:true,  kind:'quadruped' },
  { name:'Zebra',     legLen:1.0, bodyLen:2.0, bodyH:0.9, scale:1.3, speed:8,  color:0xDDDDDD, tailUp:0.4, isHerd:true,  kind:'quadruped' },
  { name:'Giraffe',   legLen:2.0, bodyLen:2.5, bodyH:2.8, scale:1.8, speed:5,  color:0xD4A03A, tailUp:0.2, isHerd:true,  kind:'quadruped' },
  { name:'Cheetah',   legLen:0.8, bodyLen:1.8, bodyH:0.6, scale:1.1, speed:12, color:0xD4AA55, tailUp:0.5, isHerd:false, kind:'quadruped' },
  { name:'Wildebeest',legLen:0.9, bodyLen:2.0, bodyH:1.0, scale:1.2, speed:7,  color:0x554433, tailUp:0.3, isHerd:true,  kind:'quadruped' },
  { name:'Warthog',   legLen:0.5, bodyLen:1.2, bodyH:0.5, scale:0.8, speed:6,  color:0x8B6B4A, tailUp:0.8, isHerd:true,  kind:'quadruped' },
  { name:'Hyena',     legLen:0.7, bodyLen:1.5, bodyH:0.65,scale:1.0, speed:8,  color:0x9B8A65, tailUp:0.4, isHerd:true,  kind:'quadruped' },
  { name:'Ostrich',   legLen:1.2, bodyLen:1.0, bodyH:1.5, scale:1.1, speed:9,  color:0x333333, tailUp:0.6, isHerd:false, kind:'bird' },
  { name:'Flamingo',  legLen:1.1, bodyLen:0.6, bodyH:1.2, scale:0.7, speed:3,  color:0xFF9999, tailUp:0.3, isHerd:true,  kind:'bird' },
  { name:'Baboon',    legLen:0.55,bodyLen:1.0, bodyH:0.6, scale:0.9, speed:6,  color:0x8B7355, tailUp:0.6, isHerd:true,  kind:'quadruped' },
  { name:'Cape Buffalo',legLen:1.0,bodyLen:2.2,bodyH:1.1,scale:1.5, speed:6,  color:0x2A2A2A, tailUp:0.2, isHerd:true,  kind:'quadruped' },
];

const ARCTIC_SPECIES: AnimalSpecies[] = [
  { name:'Polar Bear', legLen:1.0,bodyLen:2.5,bodyH:1.0,scale:1.7, speed:5,  color:0xEEEEDD, tailUp:0.1, isHerd:false, kind:'quadruped' },
  { name:'Arctic Fox', legLen:0.5,bodyLen:0.9,bodyH:0.4,scale:0.7, speed:7,  color:0xF0F0E0, tailUp:0.6, isHerd:false, kind:'quadruped' },
  { name:'Reindeer',   legLen:1.0,bodyLen:2.0,bodyH:1.0,scale:1.3, speed:7,  color:0x8B7355, tailUp:0.2, isHerd:true,  kind:'quadruped' },
  { name:'Musk Ox',    legLen:0.8,bodyLen:2.0,bodyH:1.0,scale:1.4, speed:4,  color:0x3A2A1A, tailUp:0.1, isHerd:true,  kind:'quadruped' },
  { name:'Snowy Owl',  legLen:0.4,bodyLen:0.6,bodyH:0.7,scale:0.6, speed:5,  color:0xF5F5F5, tailUp:0.3, isHerd:false, kind:'bird' },
  { name:'Arctic Wolf',legLen:0.8,bodyLen:1.6,bodyH:0.7,scale:1.2, speed:9,  color:0xCCCCCC, tailUp:0.5, isHerd:true,  kind:'quadruped' },
  { name:'Walrus',     legLen:0.3,bodyLen:2.2,bodyH:0.8,scale:1.6, speed:2,  color:0xAA8866, tailUp:0.1, isHerd:true,  kind:'quadruped' },
  { name:'Snow Leopard',legLen:0.8,bodyLen:1.8,bodyH:0.7,scale:1.1,speed:8, color:0xCCBB99, tailUp:0.7, isHerd:false, kind:'quadruped' },
];

const AMAZON_SPECIES: AnimalSpecies[] = [
  { name:'Jaguar',    legLen:0.85,bodyLen:2.0,bodyH:0.75,scale:1.3, speed:8,  color:0xC8A040, tailUp:0.4, isHerd:false, kind:'quadruped' },
  { name:'Tapir',     legLen:0.7, bodyLen:2.0,bodyH:0.9, scale:1.2, speed:4,  color:0x3A3A3A, tailUp:0.1, isHerd:false, kind:'quadruped' },
  { name:'Capybara',  legLen:0.45,bodyLen:1.4,bodyH:0.55,scale:0.9, speed:3,  color:0x8B7355, tailUp:0.1, isHerd:true,  kind:'quadruped' },
  { name:'Giant Anteater',legLen:0.6,bodyLen:1.8,bodyH:0.65,scale:1.1,speed:3,color:0x445533,tailUp:0.5,isHerd:false,kind:'quadruped'},
  { name:'Ocelot',    legLen:0.55,bodyLen:1.2,bodyH:0.5, scale:0.8, speed:7,  color:0xCC9944, tailUp:0.5, isHerd:false, kind:'quadruped' },
  { name:'Macaw',     legLen:0.3, bodyLen:0.5,bodyH:0.6, scale:0.5, speed:6,  color:0xFF4400, tailUp:0.4, isHerd:false, kind:'bird' },
  { name:'Toucan',    legLen:0.25,bodyLen:0.45,bodyH:0.5,scale:0.45,speed:4,  color:0x111111, tailUp:0.3, isHerd:false, kind:'bird' },
  { name:'Piranha',   legLen:0.1, bodyLen:0.5,bodyH:0.25,scale:0.4, speed:5,  color:0xCC2222, tailUp:0.2, isHerd:true,  kind:'reptile' },
  { name:'Anaconda',  legLen:0.05,bodyLen:4.0,bodyH:0.3, scale:1.0, speed:2,  color:0x336622, tailUp:0.1, isHerd:false, kind:'reptile' },
  { name:'Sloth',     legLen:0.6, bodyLen:1.0,bodyH:0.6, scale:0.8, speed:0.5,color:0x887766, tailUp:0.1, isHerd:false, kind:'quadruped' },
  { name:'Tapir',     legLen:0.7, bodyLen:1.9,bodyH:0.85,scale:1.2, speed:4,  color:0x4A4A4A, tailUp:0.1, isHerd:false, kind:'quadruped' },
];

const ASIA_SPECIES: AnimalSpecies[] = [
  { name:'Snow Leopard', legLen:0.8,bodyLen:1.8,bodyH:0.7,scale:1.1,speed:8,color:0xCCBB99, tailUp:0.7,isHerd:false,kind:'quadruped'},
  { name:'Himalayan Bear',legLen:1.0,bodyLen:2.4,bodyH:1.1,scale:1.6,speed:4,color:0x2A1A0A,tailUp:0.1,isHerd:false,kind:'quadruped'},
  { name:'Red Panda',  legLen:0.5,bodyLen:1.0,bodyH:0.45,scale:0.7, speed:4,  color:0xBB4422, tailUp:0.7, isHerd:false, kind:'quadruped' },
  { name:'Yak',        legLen:1.0,bodyLen:2.5,bodyH:1.2, scale:1.7, speed:4,  color:0x1A0A00, tailUp:0.2, isHerd:true,  kind:'quadruped' },
  { name:'Tiger',      legLen:0.9,bodyLen:2.2,bodyH:0.85,scale:1.5, speed:9,  color:0xCC6633, tailUp:0.4, isHerd:false, kind:'quadruped' },
  { name:'Giant Panda',legLen:0.8,bodyLen:1.8,bodyH:0.9, scale:1.3, speed:3,  color:0xEEEEEE, tailUp:0.1, isHerd:false, kind:'quadruped' },
  { name:'Marco Polo Sheep',legLen:0.9,bodyLen:1.8,bodyH:0.85,scale:1.2,speed:7,color:0xCCBBAA,tailUp:0.3,isHerd:true,kind:'quadruped'},
  { name:'Golden Eagle',legLen:0.5,bodyLen:0.9,bodyH:0.8, scale:0.9, speed:8,  color:0x6B4A00, tailUp:0.3, isHerd:false, kind:'bird' },
  { name:'Ibex',       legLen:1.0,bodyLen:1.7,bodyH:0.9, scale:1.2, speed:8,  color:0x998877, tailUp:0.3, isHerd:true,  kind:'quadruped' },
];

const PACIFIC_SPECIES: AnimalSpecies[] = [
  { name:'Sea Turtle',  legLen:0.2,bodyLen:1.0,bodyH:0.3, scale:0.8, speed:2, color:0x336633, tailUp:0.1, isHerd:false, kind:'reptile' },
  { name:'Whale',       legLen:0.1,bodyLen:8.0,bodyH:1.5, scale:2.5, speed:3, color:0x334455, tailUp:0.2, isHerd:true,  kind:'reptile' },
  { name:'Manta Ray',   legLen:0.1,bodyLen:2.0,bodyH:0.2, scale:1.2, speed:4, color:0x222244, tailUp:0.5, isHerd:false, kind:'reptile' },
  { name:'Shark',       legLen:0.1,bodyLen:3.0,bodyH:0.7, scale:1.5, speed:7, color:0x556677, tailUp:0.3, isHerd:false, kind:'reptile' },
  { name:'Pelican',     legLen:0.5,bodyLen:0.9,bodyH:0.7, scale:0.8, speed:5, color:0xEEEECC, tailUp:0.2, isHerd:true,  kind:'bird' },
  { name:'Seagull',     legLen:0.3,bodyLen:0.5,bodyH:0.4, scale:0.5, speed:5, color:0xFFFFFF, tailUp:0.3, isHerd:true,  kind:'bird' },
  { name:'Humpback Whale',legLen:0.1,bodyLen:10.0,bodyH:2.0,scale:3.0,speed:2,color:0x222233,tailUp:0.1,isHerd:true,kind:'reptile'},
  { name:'Dolphin',     legLen:0.1,bodyLen:2.0,bodyH:0.6, scale:0.9, speed:8, color:0x6688AA, tailUp:0.3, isHerd:true,  kind:'reptile' },
  { name:'Parrotfish',  legLen:0.1,bodyLen:0.8,bodyH:0.4, scale:0.5, speed:4, color:0x44AAFF, tailUp:0.2, isHerd:true,  kind:'reptile' },
];

const EUROPE_SPECIES: AnimalSpecies[] = [
  { name:'Brown Bear',  legLen:1.0,bodyLen:2.3,bodyH:1.1,scale:1.6, speed:5, color:0x6B4A2A, tailUp:0.1, isHerd:false, kind:'quadruped' },
  { name:'Red Deer',    legLen:1.0,bodyLen:2.0,bodyH:1.0,scale:1.3, speed:7, color:0xAA6633, tailUp:0.2, isHerd:true,  kind:'quadruped' },
  { name:'Grey Wolf',   legLen:0.8,bodyLen:1.6,bodyH:0.7,scale:1.2, speed:9, color:0x888888, tailUp:0.5, isHerd:true,  kind:'quadruped' },
  { name:'Wild Boar',   legLen:0.6,bodyLen:1.5,bodyH:0.7,scale:1.0, speed:6, color:0x554433, tailUp:0.3, isHerd:true,  kind:'quadruped' },
  { name:'Red Fox',     legLen:0.5,bodyLen:1.0,bodyH:0.45,scale:0.7, speed:7, color:0xCC5522, tailUp:0.6, isHerd:false, kind:'quadruped' },
  { name:'Lynx',        legLen:0.7,bodyLen:1.3,bodyH:0.6,scale:0.9, speed:7, color:0xAA9977, tailUp:0.2, isHerd:false, kind:'quadruped' },
  { name:'Badger',      legLen:0.35,bodyLen:0.9,bodyH:0.35,scale:0.65,speed:3,color:0x555555,tailUp:0.2, isHerd:false, kind:'quadruped' },
  { name:'Stork',       legLen:0.9,bodyLen:0.7,bodyH:1.1,scale:0.8, speed:3, color:0xFFFFFF, tailUp:0.2, isHerd:false, kind:'bird' },
  { name:'Roe Deer',    legLen:0.8,bodyLen:1.4,bodyH:0.8,scale:1.0, speed:8, color:0xAA7744, tailUp:0.3, isHerd:true,  kind:'quadruped' },
  { name:'Chamois',     legLen:0.75,bodyLen:1.3,bodyH:0.75,scale:1.0,speed:8, color:0x776655, tailUp:0.3, isHerd:true,  kind:'quadruped' },
];

const AUSTRALIA_SPECIES: AnimalSpecies[] = [
  { name:'Red Kangaroo',legLen:1.2,bodyLen:1.8,bodyH:1.4,scale:1.4, speed:10, color:0xCC7744, tailUp:0.1, isHerd:true,  kind:'quadruped' },
  { name:'Koala',       legLen:0.5,bodyLen:0.8,bodyH:0.7,scale:0.75,speed:1,  color:0xAAAAAA, tailUp:0.1, isHerd:false, kind:'quadruped' },
  { name:'Wombat',      legLen:0.4,bodyLen:1.0,bodyH:0.45,scale:0.8, speed:3, color:0x886655, tailUp:0.1, isHerd:false, kind:'quadruped' },
  { name:'Dingo',       legLen:0.7,bodyLen:1.4,bodyH:0.65,scale:1.0, speed:8, color:0xCC8833, tailUp:0.5, isHerd:true,  kind:'quadruped' },
  { name:'Emu',         legLen:1.1,bodyLen:1.2,bodyH:1.6,scale:1.0, speed:7, color:0x554433, tailUp:0.2, isHerd:false, kind:'bird' },
  { name:'Saltwater Croc',legLen:0.3,bodyLen:4.0,bodyH:0.5,scale:1.5,speed:5,color:0x446633, tailUp:0.1, isHerd:false, kind:'reptile' },
  { name:'Wallaby',     legLen:0.9,bodyLen:1.2,bodyH:0.9,scale:0.9, speed:7, color:0xAA8866, tailUp:0.2, isHerd:true,  kind:'quadruped' },
  { name:'Quokka',      legLen:0.45,bodyLen:0.7,bodyH:0.45,scale:0.55,speed:4,color:0xBBA488,tailUp:0.2, isHerd:true,  kind:'quadruped' },
  { name:'Kookaburra',  legLen:0.25,bodyLen:0.5,bodyH:0.45,scale:0.45,speed:4,color:0x664422,tailUp:0.2, isHerd:false, kind:'bird' },
  { name:'Tasmanian Devil',legLen:0.5,bodyLen:0.9,bodyH:0.45,scale:0.7,speed:5,color:0x222222,tailUp:0.2,isHerd:false,kind:'quadruped'},
];

export const BIOMES: BiomeConfig[] = [
  {
    id: 'africa',
    name: 'Savanna',
    emoji: '🌍',
    angleMin: 0,   angleMax: 51,
    distMin: 800,  distMax: 5000,
    heightScale: 25,   heightOffset: 2,   noiseFreq: 0.0008, octaves: 4,
    waterLevel: 0.5,
    groundColor: 0xC8A052, rockColor: 0xAA8844, snowColor: 0xFFFFFF,
    waterColor: 0x4488AA,
    skyTopColor: 0x1A6699, skyBotColor: 0xFFAA55,
    fogColor: 0xC8A052, fogNear: 300, fogFar: 1800,
    ambientIntensity: 0.6, sunColor: 0xFFDDAA, sunIntensity: 2.0,
    hasCaves: false, hasAurora: false, hasVolcano: false, hasWaterfall: false, hasCorals: false,
    vegetation: [
      { name:'Baobab', density:0.4, minHeight:2, scale:[6,12] },
      { name:'Acacia', density:1.2, minHeight:1, scale:[4,9] },
      { name:'Shrub',  density:3.0, minHeight:1, scale:[1,2.5] },
    ],
    species: AFRICA_SPECIES,
  },
  {
    id: 'arctic',
    name: 'Arctic',
    emoji: '🧊',
    angleMin: 51,  angleMax: 103,
    distMin: 800,  distMax: 5000,
    heightScale: 80,   heightOffset: 5,   noiseFreq: 0.0006, octaves: 6,
    waterLevel: 0.5,
    groundColor: 0xDDEEFF, rockColor: 0x8899AA, snowColor: 0xFFFFFF,
    waterColor: 0x1A3A6A,
    skyTopColor: 0x0A1A44, skyBotColor: 0x224466,
    fogColor: 0xAABBCC, fogNear: 200, fogFar: 1200,
    ambientIntensity: 0.4, sunColor: 0xAABBCC, sunIntensity: 0.8,
    hasCaves: true, hasAurora: true, hasVolcano: true, hasWaterfall: false, hasCorals: false,
    vegetation: [
      { name:'PineSparse', density:0.8, minHeight:2, scale:[5,12] },
      { name:'Rock', density:2.0, minHeight:5, scale:[1,4] },
    ],
    species: ARCTIC_SPECIES,
  },
  {
    id: 'amazon',
    name: 'Rainforest',
    emoji: '🌿',
    angleMin: 103, angleMax: 154,
    distMin: 800,  distMax: 5000,
    heightScale: 40,   heightOffset: 3,   noiseFreq: 0.0010, octaves: 5,
    waterLevel: 1.5,
    groundColor: 0x3A5A22, rockColor: 0x445533, snowColor: 0xFFFFFF,
    waterColor: 0x226644,
    skyTopColor: 0x0A3A22, skyBotColor: 0x336633,
    fogColor: 0x3A6633, fogNear: 80, fogFar: 600,
    ambientIntensity: 0.5, sunColor: 0x88FFAA, sunIntensity: 1.2,
    hasCaves: true, hasAurora: false, hasVolcano: false, hasWaterfall: true, hasCorals: false,
    vegetation: [
      { name:'JungleTree', density:8.0, minHeight:1, scale:[8,20] },
      { name:'Fern', density:15.0, minHeight:1, scale:[1,3] },
      { name:'Bamboo', density:3.0, minHeight:1, scale:[5,12] },
    ],
    species: AMAZON_SPECIES,
  },
  {
    id: 'asia',
    name: 'Himalayas',
    emoji: '🏔️',
    angleMin: 154, angleMax: 206,
    distMin: 800,  distMax: 5000,
    heightScale: 120,  heightOffset: 10,  noiseFreq: 0.0007, octaves: 7,
    waterLevel: 0.5,
    groundColor: 0x7A9977, rockColor: 0x666666, snowColor: 0xFFFFFF,
    waterColor: 0x2255AA,
    skyTopColor: 0x0A2244, skyBotColor: 0x557799,
    fogColor: 0xAABBCC, fogNear: 250, fogFar: 2500,
    ambientIntensity: 0.5, sunColor: 0xCCDDFF, sunIntensity: 1.5,
    hasCaves: true, hasAurora: false, hasVolcano: false, hasWaterfall: true, hasCorals: false,
    vegetation: [
      { name:'Pine',   density:3.0, minHeight:5,  scale:[6,15] },
      { name:'Cedar',  density:1.5, minHeight:15, scale:[5,12] },
      { name:'Rock',   density:4.0, minHeight:25, scale:[2,6] },
    ],
    species: ASIA_SPECIES,
  },
  {
    id: 'pacific',
    name: 'Tropical Islands',
    emoji: '🏝️',
    angleMin: 206, angleMax: 257,
    distMin: 800,  distMax: 5000,
    heightScale: 20,   heightOffset: 0,   noiseFreq: 0.0015, octaves: 3,
    waterLevel: 0.3,
    groundColor: 0xF5DEB3, rockColor: 0x999977, snowColor: 0xFFFFFF,
    waterColor: 0x00BBFF,
    skyTopColor: 0x0044AA, skyBotColor: 0x66AAFF,
    fogColor: 0x88BBFF, fogNear: 400, fogFar: 2000,
    ambientIntensity: 0.7, sunColor: 0xFFEEAA, sunIntensity: 2.5,
    hasCaves: true, hasAurora: false, hasVolcano: true, hasWaterfall: false, hasCorals: true,
    vegetation: [
      { name:'Palm',   density:2.0, minHeight:0.5, scale:[5,12] },
      { name:'Fern',   density:5.0, minHeight:0.5, scale:[1,3] },
      { name:'Coral',  density:4.0, minHeight:-3,  scale:[1,3] },
    ],
    species: PACIFIC_SPECIES,
  },
  {
    id: 'europe',
    name: 'Forest',
    emoji: '🌲',
    angleMin: 257, angleMax: 309,
    distMin: 800,  distMax: 5000,
    heightScale: 50,   heightOffset: 3,   noiseFreq: 0.0009, octaves: 5,
    waterLevel: 0.5,
    groundColor: 0x5A7A44, rockColor: 0x778866, snowColor: 0xFFFFFF,
    waterColor: 0x3366AA,
    skyTopColor: 0x224477, skyBotColor: 0x88AACC,
    fogColor: 0x7799AA, fogNear: 200, fogFar: 1500,
    ambientIntensity: 0.55, sunColor: 0xDDEEFF, sunIntensity: 1.5,
    hasCaves: true, hasAurora: false, hasVolcano: false, hasWaterfall: true, hasCorals: false,
    vegetation: [
      { name:'Oak',    density:4.0, minHeight:2, scale:[6,16] },
      { name:'Birch',  density:3.0, minHeight:1, scale:[5,13] },
      { name:'Shrub',  density:6.0, minHeight:1, scale:[1,3] },
    ],
    species: EUROPE_SPECIES,
  },
  {
    id: 'australia',
    name: 'Outback',
    emoji: '🦘',
    angleMin: 309, angleMax: 360,
    distMin: 800,  distMax: 5000,
    heightScale: 20,   heightOffset: 2,   noiseFreq: 0.0011, octaves: 4,
    waterLevel: 0.3,
    groundColor: 0xCC5522, rockColor: 0xAA4411, snowColor: 0xFFFFFF,
    waterColor: 0x5588AA,
    skyTopColor: 0x3355AA, skyBotColor: 0xFF8833,
    fogColor: 0xCC7744, fogNear: 400, fogFar: 2200,
    ambientIntensity: 0.65, sunColor: 0xFFCC88, sunIntensity: 2.2,
    hasCaves: true, hasAurora: false, hasVolcano: false, hasWaterfall: false, hasCorals: false,
    vegetation: [
      { name:'Eucalyptus',density:2.0, minHeight:1, scale:[6,15] },
      { name:'Spinifex',  density:8.0, minHeight:0.5,scale:[0.5,1.5] },
      { name:'Uluru',     density:0.05,minHeight:3, scale:[8,20] },
    ],
    species: AUSTRALIA_SPECIES,
  },
];

export const OCEAN_BIOME: BiomeConfig = {
  id: 'ocean',
  name: 'Ocean',
  emoji: '🌊',
  angleMin: 0, angleMax: 360,
  distMin: 0, distMax: 800,
  heightScale: 0, heightOffset: -10, noiseFreq: 0.001, octaves: 2,
  waterLevel: 0.5,
  groundColor: 0x1A3A6A, rockColor: 0x334455, snowColor: 0xFFFFFF,
  waterColor: 0x0066CC,
  skyTopColor: 0x0A2266, skyBotColor: 0x4488CC,
  fogColor: 0x336688, fogNear: 500, fogFar: 3000,
  ambientIntensity: 0.6, sunColor: 0xFFEEAA, sunIntensity: 1.8,
  hasCaves: false, hasAurora: false, hasVolcano: false, hasWaterfall: false, hasCorals: true,
  vegetation: [],
  species: [],
};

export function getBiomeAt(worldX: number, worldZ: number): BiomeConfig {
  const dist = Math.hypot(worldX, worldZ);
  if (dist < 800) return OCEAN_BIOME;

  const angleDeg = ((Math.atan2(worldX, worldZ) * 180 / Math.PI) + 360) % 360;
  for (const biome of BIOMES) {
    if (angleDeg >= biome.angleMin && angleDeg < biome.angleMax) {
      return biome;
    }
  }
  return BIOMES[0];
}

export function blendBiomes(worldX: number, worldZ: number): { primary: BiomeConfig; secondary: BiomeConfig; t: number } {
  const primary = getBiomeAt(worldX, worldZ);
  // Blend near biome borders (15° transition zone)
  const dist = Math.hypot(worldX, worldZ);
  const angleDeg = ((Math.atan2(worldX, worldZ) * 180 / Math.PI) + 360) % 360;
  const BLEND_ANGLE = 12;
  for (const biome of BIOMES) {
    if (biome.id === primary.id) continue;
    const distToMin = Math.abs(angleDeg - biome.angleMin);
    const distToMax = Math.abs(angleDeg - biome.angleMax);
    const minDist = Math.min(distToMin, distToMax);
    if (minDist < BLEND_ANGLE && dist > 800) {
      const t = 1 - (minDist / BLEND_ANGLE);
      return { primary, secondary: biome, t };
    }
  }
  return { primary, secondary: primary, t: 0 };
}

export function lerpColor(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 0xFF, ag = (a >> 8) & 0xFF, ab = a & 0xFF;
  const br = (b >> 16) & 0xFF, bg = (b >> 8) & 0xFF, bb = b & 0xFF;
  const rr = Math.round(ar + (br - ar) * t);
  const rg = Math.round(ag + (bg - ag) * t);
  const rb = Math.round(ab + (bb - ab) * t);
  return (rr << 16) | (rg << 8) | rb;
}
