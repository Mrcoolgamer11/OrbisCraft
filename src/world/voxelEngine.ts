import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BIOME_MAP, type BiomeDefinition, type BiomeId, type TimeOfDay } from './biomes';
import { BLOCK, BLOCK_DEFS, type BlockId } from './blocks';
import { voxelAudio } from './audio';
import { hashCoords, SeededNoise } from './noise';
import { buildNpcActor, type NpcActor } from './npcMeshes';
import { createRemotePlayerActor, type RemotePlayerActor } from './remotePlayers';
import { NPCS, type NpcDefinition, type QuestStatus } from './rpg';
import { placeBiomeLandmark, placeTree } from './structures';
import { ATLAS_GRID, createVoxelAtlas, type VoxelAtlas } from './textures';

export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 40;
export const RENDER_RADIUS = 2; // 5x5 = 25 active chunks (80x80m streamed infinitely)
const STORAGE_PREFIX = 'orbiscraft_inf_edits_v2_';

export type EngineMode = 'preview' | 'play';

export interface PlayerHudState {
  x: number;
  y: number;
  z: number;
  biomeId: BiomeId;
  flying: boolean;
  locked: boolean;
  targetBlockName: string | null;
  nearbyNpcId: string | null;
  nearbyNpcName: string | null;
  editCount: number;
  loadedChunks: number;
}

export interface VoxelEngineCallbacks {
  onHudUpdate: (state: PlayerHudState) => void;
  onPickBlock: (blockId: BlockId) => void;
  onThumbnailsReady: (thumbnails: Record<number, string>) => void;
  onBreakBlock: (blockId: BlockId, y: number, biomeId: BiomeId) => void;
  onPlaceBlock: (blockId: BlockId) => boolean; // returns false if out of stock
  onTalkNpc: (npcId: string) => void;
  onDepthOrBiome: (y: number, biomeId: BiomeId) => void;
  onLocalMove?: (x: number, y: number, z: number, yaw: number, pitch: number) => void;
  onLocalBlockMutated?: (x: number, y: number, z: number, blockId: BlockId) => void;
}

interface ChunkData {
  cx: number;
  cz: number;
  key: string;
  voxels: Uint8Array;
  opaque: THREE.Mesh | null;
  water: THREE.Mesh | null;
  glass: THREE.Mesh | null;
}

interface FaceDef {
  dir: [number, number, number];
  corners: [number, number, number][];
  uvs: [number, number][];
  shade: number;
  tileKey: 'topTile' | 'sideTile' | 'bottomTile';
  aoOffsets: [[number, number, number], [number, number, number], [number, number, number]][];
}

const FACES: FaceDef[] = [
  {
    dir: [0, 1, 0],
    corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
    uvs: [[0, 1], [1, 1], [1, 0], [0, 0]],
    shade: 1.0,
    tileKey: 'topTile',
    aoOffsets: [
      [[-1, 1, 0], [0, 1, 1], [-1, 1, 1]],
      [[1, 1, 0], [0, 1, 1], [1, 1, 1]],
      [[1, 1, 0], [0, 1, -1], [1, 1, -1]],
      [[-1, 1, 0], [0, 1, -1], [-1, 1, -1]],
    ],
  },
  {
    dir: [0, -1, 0],
    corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    uvs: [[0, 0], [1, 0], [1, 1], [0, 1]],
    shade: 0.62,
    tileKey: 'bottomTile',
    aoOffsets: [
      [[-1, -1, 0], [0, -1, -1], [-1, -1, -1]],
      [[1, -1, 0], [0, -1, -1], [1, -1, -1]],
      [[1, -1, 0], [0, -1, 1], [1, -1, 1]],
      [[-1, -1, 0], [0, -1, 1], [-1, -1, 1]],
    ],
  },
  {
    dir: [1, 0, 0],
    corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
    uvs: [[0, 1], [1, 1], [1, 0], [0, 0]],
    shade: 0.86,
    tileKey: 'sideTile',
    aoOffsets: [
      [[1, -1, 0], [1, 0, 1], [1, -1, 1]],
      [[1, -1, 0], [1, 0, -1], [1, -1, -1]],
      [[1, 1, 0], [1, 0, -1], [1, 1, -1]],
      [[1, 1, 0], [1, 0, 1], [1, 1, 1]],
    ],
  },
  {
    dir: [-1, 0, 0],
    corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
    uvs: [[0, 1], [1, 1], [1, 0], [0, 0]],
    shade: 0.8,
    tileKey: 'sideTile',
    aoOffsets: [
      [[-1, -1, 0], [-1, 0, -1], [-1, -1, -1]],
      [[-1, -1, 0], [-1, 0, 1], [-1, -1, 1]],
      [[-1, 1, 0], [-1, 0, 1], [-1, 1, 1]],
      [[-1, 1, 0], [-1, 0, -1], [-1, 1, -1]],
    ],
  },
  {
    dir: [0, 0, 1],
    corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    uvs: [[0, 1], [1, 1], [1, 0], [0, 0]],
    shade: 0.9,
    tileKey: 'sideTile',
    aoOffsets: [
      [[-1, 0, 1], [0, -1, 1], [-1, -1, 1]],
      [[1, 0, 1], [0, -1, 1], [1, -1, 1]],
      [[1, 0, 1], [0, 1, 1], [1, 1, 1]],
      [[-1, 0, 1], [0, 1, 1], [-1, 1, 1]],
    ],
  },
  {
    dir: [0, 0, -1],
    corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
    uvs: [[0, 1], [1, 1], [1, 0], [0, 0]],
    shade: 0.78,
    tileKey: 'sideTile',
    aoOffsets: [
      [[1, 0, -1], [0, -1, -1], [1, -1, -1]],
      [[-1, 0, -1], [0, -1, -1], [-1, -1, -1]],
      [[-1, 0, -1], [0, 1, -1], [-1, 1, -1]],
      [[1, 0, -1], [0, 1, -1], [1, 1, -1]],
    ],
  },
];

const AO_CURVE = [1.0, 0.78, 0.62, 0.44];

// Module-scope scratch math objects (zero GC in loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _rayDir = new THREE.Vector3();
const _targetSkyA = new THREE.Color();
const _targetSkyB = new THREE.Color();
const _targetFog = new THREE.Color();
const _targetSun = new THREE.Color();
const _targetWater = new THREE.Color();

interface BreakParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

interface HitResult {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  blockId: BlockId;
}

const chunkKey = (cx: number, cz: number) => `${cx},${cz}`;
const floorDiv = (a: number, b: number) => Math.floor(a / b);
const modPos = (a: number, b: number) => ((a % b) + b) % b;
const voxelIdx = (lx: number, y: number, lz: number) => (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;

export class VoxelEngine {
  private container: HTMLElement;
  private callbacks: VoxelEngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private isSoftwareGl: boolean;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private atlas: VoxelAtlas;
  private opaqueMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshStandardMaterial;
  private glassMat: THREE.MeshStandardMaterial;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private landmarkLight: THREE.PointLight;
  private fog: THREE.FogExp2;
  private skyMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private sunDisc: THREE.Mesh;
  private cloudGroup: THREE.Group;
  private skirtMesh: THREE.Mesh;
  private particlePoints: THREE.Points | null = null;
  private particlePositions: Float32Array | null = null;
  private particleVel: Float32Array | null = null;
  private highlightBox: THREE.LineSegments;
  private breakParticles: BreakParticle[] = [];
  private particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);

  // Infinite chunk storage
  private chunks = new Map<string, ChunkData>();
  private edits = new Map<string, BlockId>();
  private noise: SeededNoise;
  private caveNoise: SeededNoise;
  private biomeNoise: SeededNoise;
  private lastCenterCx = 999999;
  private lastCenterCz = 999999;

  // NPCs & remote multiplayer avatars
  private npcs: NpcActor[] = [];
  private nearbyNpc: NpcActor | null = null;
  private npcQuestMarkers: Record<string, { available: boolean; ready: boolean }> = {};
  private remotePlayers = new Map<string, RemotePlayerActor>();
  private multiplayerActive = false;
  private mouseSensitivity = 1.0;
  private lastMoveSend = 0;

  private anchorBiome: BiomeId = 'emerald_grove';
  private activeBiome: BiomeDefinition = BIOME_MAP.emerald_grove;
  private seed = 4218;
  private timeOfDay: TimeOfDay = 'day';
  private mode: EngineMode = 'preview';
  private selectedBlock: BlockId = BLOCK.SOFTWOOD_PLANKS;
  private reachBonus = 0;

  // Player state (spawn near world origin (0,0)!)
  private playerPos = new THREE.Vector3(0.5, 22, 13.5);
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = -0.1;
  private grounded = false;
  private flying = false;
  private pointerLocked = false;
  private dragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private keys = new Set<string>();
  private orbitAngle = 0.65;
  private currentHit: HitResult | null = null;
  private lastHudPush = 0;
  private elapsed = 0;
  private lastFrameTime = performance.now();
  private frameId = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initialBiome: BiomeId,
    initialSeed: number,
    callbacks: VoxelEngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.seed = initialSeed;
    this.anchorBiome = initialBiome;
    this.activeBiome = BIOME_MAP[initialBiome];
    this.timeOfDay = this.activeBiome.defaultTime;
    this.noise = new SeededNoise(initialSeed);
    this.caveNoise = new SeededNoise(initialSeed + 31337);
    this.biomeNoise = new SeededNoise(initialSeed + 9001);

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(this.activeBiome.fogColor, this.activeBiome.fogDensity + 0.008);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(this.activeBiome.horizonColor);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(68, w / h, 0.1, 220);

    this.atlas = createVoxelAtlas(this.renderer.capabilities.getMaxAnisotropy());
    this.callbacks.onThumbnailsReady(this.atlas.thumbnails);

    this.opaqueMat = new THREE.MeshStandardMaterial({
      map: this.atlas.colorTexture,
      emissiveMap: this.atlas.emissiveTexture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 1.35,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.03,
    });

    this.waterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.activeBiome.waterColor),
      roughness: 0.16,
      metalness: 0.08,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.glassMat = new THREE.MeshStandardMaterial({
      map: this.atlas.colorTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.75,
      roughness: 0.1,
      metalness: 0.05,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.hemiLight = new THREE.HemisphereLight(
      this.activeBiome.hemiSky,
      this.activeBiome.hemiGround,
      this.activeBiome.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(this.activeBiome.sunColor, this.activeBiome.sunIntensity);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const d = 40;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 160;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight.target);
    this.scene.add(this.sunLight);

    this.landmarkLight = new THREE.PointLight(0xffbe66, 28, 30, 1.8);
    this.scene.add(this.landmarkLight);

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(this.activeBiome.skyColor) },
        bottomColor: { value: new THREE.Color(this.activeBiome.horizonColor) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos - cameraPosition).y * 1.65, 0.0, 1.0);
          vec3 col = mix(bottomColor, topColor, pow(h, 0.72));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(170, 20, 12), this.skyMat);
    this.scene.add(this.skyMesh);

    this.sunDisc = new THREE.Mesh(
      new THREE.BoxGeometry(9, 9, 2),
      new THREE.MeshBasicMaterial({ color: 0xfff5d4, fog: false }),
    );
    this.scene.add(this.sunDisc);

    this.cloudGroup = this.buildClouds();
    this.scene.add(this.cloudGroup);

    const skirtGeo = new THREE.PlaneGeometry(340, 340);
    skirtGeo.rotateX(-Math.PI / 2);
    this.skirtMesh = new THREE.Mesh(skirtGeo, this.waterMat);
    this.skirtMesh.position.set(0, 11.84, 0);
    this.scene.add(this.skirtMesh);

    const boxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.015, 1.015, 1.015));
    this.highlightBox = new THREE.LineSegments(
      boxEdges,
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
    );
    this.highlightBox.visible = false;
    this.scene.add(this.highlightBox);

    this.generateWorld(initialBiome, initialSeed);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.tick();
  }

  private buildClouds(): THREE.Group {
    const group = new THREE.Group();
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      fog: true,
    });
    const baseGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 16; i++) {
      const c = new THREE.Mesh(baseGeo, cloudMat);
      c.scale.set(
        8 + hashCoords(i, 1, 91) * 14,
        1.4 + hashCoords(i, 2, 91) * 1.1,
        5 + hashCoords(i, 3, 91) * 8,
      );
      c.position.set(
        -90 + hashCoords(i, 4, 91) * 180,
        36 + hashCoords(i, 5, 91) * 10,
        -90 + hashCoords(i, 6, 91) * 180,
      );
      group.add(c);
    }
    return group;
  }

  private rebuildParticles() {
    if (this.particlePoints) {
      this.scene.remove(this.particlePoints);
      this.particlePoints.geometry.dispose();
      (this.particlePoints.material as THREE.Material).dispose();
      this.particlePoints = null;
    }
    const count = 160;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 44;
      pos[i * 3 + 1] = -8 + Math.random() * 24;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 44;
      vel[i * 3] = (Math.random() - 0.5) * 0.8;
      vel[i * 3 + 1] =
        this.activeBiome.particleStyle === 'embers' || this.activeBiome.particleStyle === 'spores'
          ? 0.5 + Math.random() * 0.8
          : -(0.6 + Math.random() * 1.0);
      vel[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(this.activeBiome.particleColor),
      size: this.activeBiome.particleStyle === 'snow' ? 0.34 : 0.28,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.particlePositions = pos;
    this.particleVel = vel;
    this.particlePoints = new THREE.Points(geo, mat);
    this.scene.add(this.particlePoints);
  }

  /**
   * Infinite multi-biome sampler: anchored near (0,0) for reliable landmarks,
   * transitioning seamlessly into temperature/moisture biomes across infinity.
   */
  public sampleBiomeAt(wx: number, wz: number): BiomeId {
    const distFromOrigin = Math.hypot(wx, wz);
    if (distFromOrigin < 28) return this.anchorBiome;

    const temp = this.biomeNoise.fbm2D(wx * 0.011 + 101, wz * 0.011 + 211, 2);
    const moist = this.biomeNoise.fbm2D(wx * 0.011 + 503, wz * 0.011 + 709, 2);

    if (temp > 0.62 && moist < 0.48) return 'howling_sands';
    if (temp < 0.38) return 'whisperfrost';
    if (temp > 0.66 && moist > 0.58) return 'devastated_lands';
    if (moist > 0.63) return 'cherry_grove';
    return 'emerald_grove';
  }

  private sampleSurfaceHeight(wx: number, wz: number, biomeId: BiomeId): number {
    const b = BIOME_MAP[biomeId];
    const n = this.noise.fbm2D(wx * 0.036, wz * 0.036, 4, 2.0, 0.52);
    const detail = this.noise.fbm2D(wx * 0.12 + 31, wz * 0.12 + 19, 2, 2.0, 0.5);
    const ridge = this.noise.ridged2D(wx * 0.034 + 12, wz * 0.034 + 7, 3);

    let h = 14;
    if (biomeId === 'howling_sands') h = 11 + (n * 0.52 + ridge * 0.48) * 12;
    else if (biomeId === 'whisperfrost') h = 11 + (n * 0.44 + ridge * 0.56) * 15;
    else if (biomeId === 'devastated_lands') h = 11 + (ridge * 0.68 + detail * 0.32) * 13;
    else if (biomeId === 'lush_deep_dark') {
      const crater = Math.hypot(wx, wz);
      const bowl = crater < 16 ? -4.5 * Math.cos((crater / 16) * (Math.PI / 2)) : 0;
      h = 15 + bowl + (n * 0.72 + detail * 0.28) * 10;
    } else {
      h = 11 + (n * 0.78 + detail * 0.22) * b.heightAmp;
    }

    // Gentle flat pad near (0,0) for the village landmark
    const d0 = Math.hypot(wx, wz);
    if (d0 < 10) {
      const target = biomeId === 'lush_deep_dark' ? 12 : Math.max(b.waterLevel + 2, 14);
      const blend = 1 - Math.max(0, (d0 - 6) / 4);
      h = h * (1 - blend) + target * blend;
    }

    return Math.max(5, Math.min(WORLD_HEIGHT - 8, Math.round(h)));
  }

  private generateChunk(cx: number, cz: number): ChunkData {
    const voxels = new Uint8Array(CHUNK_SIZE * WORLD_HEIGHT * CHUNK_SIZE);
    const baseWx = cx * CHUNK_SIZE;
    const baseWz = cz * CHUNK_SIZE;
    const surfaceHeights = new Int16Array(CHUNK_SIZE * CHUNK_SIZE);
    const colBiomes: BiomeId[] = new Array(CHUNK_SIZE * CHUNK_SIZE);

    const setLocal = (lx: number, y: number, lz: number, id: BlockId) => {
      if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT) return;
      voxels[voxelIdx(lx, y, lz)] = id;
    };
    const getLocal = (lx: number, y: number, lz: number): BlockId => {
      if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT) return BLOCK.AIR;
      return voxels[voxelIdx(lx, y, lz)] as BlockId;
    };

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseWx + lx;
        const wz = baseWz + lz;
        const bId = this.sampleBiomeAt(wx, wz);
        const bDef = BIOME_MAP[bId];
        const topY = this.sampleSurfaceHeight(wx, wz, bId);
        const wl = bDef.waterLevel;
        const detail = this.noise.fbm2D(wx * 0.14 + 31, wz * 0.14 + 19, 2);

        surfaceHeights[lz * CHUNK_SIZE + lx] = topY;
        colBiomes[lz * CHUNK_SIZE + lx] = bId;

        for (let y = 0; y <= topY; y++) {
          // 3D underground cave carving (tunnels + chambers, sealed under bedrock y<=1)
          const nearOriginPad = Math.hypot(wx, wz) < 8 && y >= topY - 4;
          if (y > 1 && y <= topY - 2 && !nearOriginPad) {
            const cA = this.caveNoise.noise3D(wx * 0.085, y * 0.11, wz * 0.085);
            const cB = this.caveNoise.noise3D(wx * 0.065 + 41, y * 0.08 + 17, wz * 0.065 + 73);
            const tunnel = Math.abs(cA - 0.5) < 0.085 && Math.abs(cB - 0.5) < 0.085;
            const cavern = cA > 0.72 && y < 14;
            if (tunnel || cavern) {
              // Hang glowing berries occasionally on cave roofs
              if (y >= 4 && getLocal(lx, y + 1, lz) !== BLOCK.AIR && hashCoords(wx, wz + y, this.seed + 51) > 0.96) {
                setLocal(lx, y, lz, BLOCK.GLOW_BERRY);
              }
              continue;
            }
          }

          let mat: BlockId = BLOCK.STONE;
          if (y <= 1) {
            mat = BLOCK.DEEPSLATE;
          } else if (y <= 7) {
            mat = detail > 0.69 && hashCoords(wx, wz + y, this.seed + 29) > 0.65 ? BLOCK.SCULK : BLOCK.DEEPSLATE;
          } else if (bId === 'emerald_grove') {
            if (y === topY) mat = topY <= wl ? BLOCK.SAND : BLOCK.GRASS;
            else if (y >= topY - 2) mat = BLOCK.DIRT;
            else if (y === topY - 3 && detail > 0.56) mat = BLOCK.LIMESTONE;
          } else if (bId === 'howling_sands') {
            if (y === topY) mat = topY > wl + 7 ? BLOCK.TERRACOTTA_RED : topY > wl + 4 ? BLOCK.RED_SAND : BLOCK.SAND;
            else if (topY > wl + 3) {
              const band = modPos(y, 4);
              mat = band === 0 ? BLOCK.TERRACOTTA_RED : band === 1 ? BLOCK.TERRACOTTA_ORANGE : band === 2 ? BLOCK.TERRACOTTA_YELLOW : BLOCK.RED_SAND;
            } else if (y >= topY - 2) mat = BLOCK.SAND;
          } else if (bId === 'whisperfrost') {
            if (y === topY) mat = topY <= wl ? BLOCK.PACKED_ICE : BLOCK.SNOW;
            else if (y >= topY - 2) mat = BLOCK.DIRT;
          } else if (bId === 'devastated_lands') {
            if (y === topY) mat = topY <= wl + 1 ? BLOCK.BASALT : detail > 0.55 ? BLOCK.ASH : BLOCK.BASALT;
            else if (y >= topY - 2) mat = BLOCK.BASALT;
            else mat = BLOCK.DEEPSLATE;
            if (y === topY && topY === wl + 1 && hashCoords(wx, wz, this.seed + 9) > 0.85) mat = BLOCK.MAGMA;
          } else if (bId === 'cherry_grove') {
            if (y === topY) mat = topY <= wl ? BLOCK.CLAY : BLOCK.GRASS;
            else if (y >= topY - 2) mat = BLOCK.DIRT;
            else if (detail > 0.65 && y < topY - 3) mat = BLOCK.QUARTZITE;
          } else {
            const cDist = Math.hypot(wx, wz);
            if (y === topY) mat = cDist < 11 ? (detail > 0.7 ? BLOCK.SCULK : BLOCK.DEEPSLATE) : topY <= wl ? BLOCK.CLAY : BLOCK.MOSS;
            else if (y >= topY - 3) mat = cDist < 12 ? BLOCK.DEEPSLATE : BLOCK.MOSS;
            else mat = BLOCK.DEEPSLATE;
          }

          if (y >= 3 && y <= 11 && (mat === BLOCK.STONE || mat === BLOCK.DEEPSLATE) && hashCoords(wx * 3 + y, wz, this.seed + 77) > 0.945) {
            mat = BLOCK.GOLD_ORE;
          }
          setLocal(lx, y, lz, mat);
        }

        // Dramatic cave entrance carved near spawn east side so players immediately spot caves!
        const entrDist = Math.hypot(wx - 11, wz + 2);
        if (entrDist < 2.6 && topY >= 12) {
          for (let cy = 6; cy <= topY; cy++) {
            setLocal(lx, cy, lz, BLOCK.AIR);
          }
          if (entrDist < 1.3) setLocal(lx, 6, lz, BLOCK.GLOW_BERRY);
        }

        for (let y = topY + 1; y <= wl; y++) {
          if (bId === 'whisperfrost' && y === wl && detail > 0.42) setLocal(lx, y, lz, BLOCK.PACKED_ICE);
          else setLocal(lx, y, lz, BLOCK.WATER);
        }
      }
    }

    // Place trees inside chunk safe margins (3..12) so canopies stay cleanly inside chunks
    for (let lz = 3; lz < CHUNK_SIZE - 3; lz += 4) {
      for (let lx = 3; lx < CHUNK_SIZE - 3; lx += 4) {
        const wx = baseWx + lx;
        const wz = baseWz + lz;
        if (Math.hypot(wx, wz) < 10.5) continue;
        if (Math.hypot(wx - 11, wz + 2) < 4.5) continue;
        if (hashCoords(wx, wz, this.seed + 11) < 0.56) continue;

        const bId = colBiomes[lz * CHUNK_SIZE + lx];
        const wl = BIOME_MAP[bId].waterLevel;
        const ty = surfaceHeights[lz * CHUNK_SIZE + lx];
        if (ty <= wl || ty >= WORLD_HEIGHT - 12) continue;

        const setter = {
          sizeX: CHUNK_SIZE,
          sizeY: WORLD_HEIGHT,
          sizeZ: CHUNK_SIZE,
          set: (x: number, y: number, z: number, id: BlockId) => setLocal(x, y, z, id),
          get: (x: number, y: number, z: number) => getLocal(x, y, z),
          getSurfaceY: (x: number, z: number) => {
            const cx2 = Math.max(0, Math.min(CHUNK_SIZE - 1, x));
            const cz2 = Math.max(0, Math.min(CHUNK_SIZE - 1, z));
            return surfaceHeights[cz2 * CHUNK_SIZE + cx2];
          },
        };

        if (bId === 'emerald_grove') {
          placeTree(setter, lx, ty + 1, lz, hashCoords(wx, wz, this.seed + 19) > 0.62 ? 'azure' : 'oak', this.seed);
        } else if (bId === 'howling_sands') {
          if (ty <= wl + 4 && hashCoords(wx, wz, this.seed + 23) > 0.32) placeTree(setter, lx, ty + 1, lz, 'palm', this.seed);
        } else if (bId === 'whisperfrost') {
          placeTree(setter, lx, ty + 1, lz, 'spruce', this.seed);
        } else if (bId === 'devastated_lands') {
          if (hashCoords(wx, wz, this.seed + 31) > 0.48) placeTree(setter, lx, ty + 1, lz, 'charred', this.seed);
        } else if (bId === 'cherry_grove') {
          placeTree(setter, lx, ty + 1, lz, 'cherry', this.seed);
        } else {
          placeTree(setter, lx, ty + 1, lz, 'oak', this.seed);
          setLocal(lx, ty + 3, lz + 1, BLOCK.GLOW_BERRY);
        }
      }
    }

    const data: ChunkData = {
      cx,
      cz,
      key: chunkKey(cx, cz),
      voxels,
      opaque: null,
      water: null,
      glass: null,
    };

    // Place signature landmark if this chunk overlaps origin (0,0) — specifically handled via world edits below
    return data;
  }

  private applyLandmarkAndEditsToChunk(chunk: ChunkData) {
    const baseWx = chunk.cx * CHUNK_SIZE;
    const baseWz = chunk.cz * CHUNK_SIZE;
    this.edits.forEach((id, k) => {
      const [wx, wy, wz] = k.split(',').map(Number);
      const lx = wx - baseWx;
      const lz = wz - baseWz;
      if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE && wy >= 0 && wy < WORLD_HEIGHT) {
        chunk.voxels[voxelIdx(lx, wy, lz)] = id;
      }
    });
  }

  private stampLandmarkAtOrigin() {
    const landmarkBlocks = new Map<string, BlockId>();
    const setter = {
      sizeX: 999,
      sizeY: WORLD_HEIGHT,
      sizeZ: 999,
      set: (wx: number, wy: number, wz: number, id: BlockId) => {
        if (wy < 0 || wy >= WORLD_HEIGHT) return;
        landmarkBlocks.set(`${wx},${wy},${wz}`, id);
      },
      get: (wx: number, wy: number, wz: number): BlockId => {
        const key = `${wx},${wy},${wz}`;
        if (landmarkBlocks.has(key)) return landmarkBlocks.get(key)!;
        return this.getVoxel(wx, wy, wz);
      },
      getSurfaceY: (wx: number, wz: number) => this.sampleSurfaceHeight(wx, wz, this.anchorBiome),
    };
    placeBiomeLandmark(setter, this.anchorBiome, 0, 0);
    landmarkBlocks.forEach((id, k) => {
      if (!this.edits.has(k)) {
        const [wx, wy, wz] = k.split(',').map(Number);
        this.setVoxelLoadedOnly(wx, wy, wz, id);
      }
    });
  }

  private setVoxelLoadedOnly(wx: number, wy: number, wz: number, id: BlockId) {
    if (wy < 0 || wy >= WORLD_HEIGHT) return;
    const cx = floorDiv(wx, CHUNK_SIZE);
    const cz = floorDiv(wz, CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return;
    const lx = modPos(wx, CHUNK_SIZE);
    const lz = modPos(wz, CHUNK_SIZE);
    chunk.voxels[voxelIdx(lx, wy, lz)] = id;
  }

  public getVoxel(wx: number, wy: number, wz: number): BlockId {
    if (wy < 0 || wy >= WORLD_HEIGHT) return BLOCK.AIR;
    const cx = floorDiv(wx, CHUNK_SIZE);
    const cz = floorDiv(wz, CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return BLOCK.AIR;
    const lx = modPos(wx, CHUNK_SIZE);
    const lz = modPos(wz, CHUNK_SIZE);
    return chunk.voxels[voxelIdx(lx, wy, lz)] as BlockId;
  }

  public getSurfaceY(wx: number, wz: number): number {
    const ix = Math.floor(wx);
    const iz = Math.floor(wz);
    for (let y = WORLD_HEIGHT - 1; y >= 0; y--) {
      const id = this.getVoxel(ix, y, iz);
      if (id !== BLOCK.AIR && id !== BLOCK.WATER) return y;
    }
    return this.sampleSurfaceHeight(ix, iz, this.sampleBiomeAt(ix, iz));
  }

  private streamChunksAround(wx: number, wz: number, forceLandmark = false) {
    const ccx = floorDiv(Math.floor(wx), CHUNK_SIZE);
    const ccz = floorDiv(Math.floor(wz), CHUNK_SIZE);
    if (!forceLandmark && ccx === this.lastCenterCx && ccz === this.lastCenterCz) return;
    this.lastCenterCx = ccx;
    this.lastCenterCz = ccz;

    const needed = new Set<string>();
    const newlyAdded: ChunkData[] = [];

    for (let dz = -RENDER_RADIUS; dz <= RENDER_RADIUS; dz++) {
      for (let dx = -RENDER_RADIUS; dx <= RENDER_RADIUS; dx++) {
        const cx = ccx + dx;
        const cz = ccz + dz;
        const key = chunkKey(cx, cz);
        needed.add(key);
        if (!this.chunks.has(key)) {
          const ch = this.generateChunk(cx, cz);
          this.applyLandmarkAndEditsToChunk(ch);
          this.chunks.set(key, ch);
          newlyAdded.push(ch);
        }
      }
    }

    // Unload far chunks cleanly
    for (const [key, ch] of this.chunks.entries()) {
      if (!needed.has(key)) {
        for (const m of [ch.opaque, ch.water, ch.glass]) {
          if (m) {
            this.scene.remove(m);
            m.geometry.dispose();
          }
        }
        this.chunks.delete(key);
      }
    }

    // Stamp landmark into origin chunks when loaded
    if (newlyAdded.some((c) => Math.abs(c.cx) <= 1 && Math.abs(c.cz) <= 1)) {
      this.stampLandmarkAtOrigin();
    }

    // Build meshes for new chunks + borders so seams stay culled cleanly
    const toRebuild = new Set<ChunkData>(newlyAdded);
    for (const ch of newlyAdded) {
      for (const [ox, oz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const n = this.chunks.get(chunkKey(ch.cx + ox, ch.cz + oz));
        if (n) toRebuild.add(n);
      }
    }
    toRebuild.forEach((ch) => this.buildChunkMesh(ch));
  }

  private isOccludingForAO(wx: number, wy: number, wz: number): number {
    const id = this.getVoxel(wx, wy, wz);
    return id !== BLOCK.AIR && BLOCK_DEFS[id]?.opaque ? 1 : 0;
  }

  private buildChunkMesh(ch: ChunkData) {
    for (const m of [ch.opaque, ch.water, ch.glass]) {
      if (m) {
        this.scene.remove(m);
        m.geometry.dispose();
      }
    }
    ch.opaque = null;
    ch.water = null;
    ch.glass = null;

    const mkBuf = () => ({
      pos: [] as number[],
      norm: [] as number[],
      uv: [] as number[],
      col: [] as number[],
      idx: [] as number[],
    });
    const opaque = mkBuf();
    const water = mkBuf();
    const glass = mkBuf();

    const baseWx = ch.cx * CHUNK_SIZE;
    const baseWz = ch.cz * CHUNK_SIZE;
    const uvStep = 1 / ATLAS_GRID;
    const pad = 0.002;

    for (let y = 0; y < WORLD_HEIGHT; y++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wz = baseWz + lz;
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const id = ch.voxels[voxelIdx(lx, y, lz)] as BlockId;
          if (id === BLOCK.AIR) continue;
          const def = BLOCK_DEFS[id];
          if (!def) continue;
          const wx = baseWx + lx;

          const isWater = id === BLOCK.WATER;
          const isGlass = id === BLOCK.GLASS;
          const target = isWater ? water : isGlass ? glass : opaque;

          for (const face of FACES) {
            const nx = wx + face.dir[0];
            const ny = y + face.dir[1];
            const nz = wz + face.dir[2];
            const nId = this.getVoxel(nx, ny, nz);

            if (isWater) {
              if (nId === BLOCK.WATER || BLOCK_DEFS[nId]?.opaque) continue;
            } else if (isGlass) {
              if (nId === BLOCK.GLASS || BLOCK_DEFS[nId]?.opaque) continue;
            } else {
              if (BLOCK_DEFS[nId]?.opaque) continue;
            }

            const baseV = target.pos.length / 3;
            const tileIdx = def[face.tileKey];
            const tx = tileIdx % ATLAS_GRID;
            const ty = Math.floor(tileIdx / ATLAS_GRID);
            const u0 = tx * uvStep + pad;
            const v0 = ty * uvStep + pad;
            const u1 = (tx + 1) * uvStep - pad;
            const v1 = (ty + 1) * uvStep - pad;

            const aos: number[] = [1, 1, 1, 1];
            for (let ci = 0; ci < 4; ci++) {
              const corner = face.corners[ci];
              const wy =
                isWater && corner[1] === 1 && this.getVoxel(wx, y + 1, wz) !== BLOCK.WATER
                  ? y + 0.84
                  : y + corner[1];
              target.pos.push(wx + corner[0], wy, wz + corner[2]);
              target.norm.push(face.dir[0], face.dir[1], face.dir[2]);
              const [fu, fv] = face.uvs[ci];
              target.uv.push(fu === 0 ? u0 : u1, fv === 0 ? v0 : v1);

              let aoFactor = 1.0;
              if (!isWater && !isGlass && !def.emissive) {
                const [o1, o2, oc] = face.aoOffsets[ci];
                const s1 = this.isOccludingForAO(wx + o1[0], y + o1[1], wz + o1[2]);
                const s2 = this.isOccludingForAO(wx + o2[0], y + o2[1], wz + o2[2]);
                const cc = this.isOccludingForAO(wx + oc[0], y + oc[1], wz + oc[2]);
                aoFactor = AO_CURVE[s1 && s2 ? 3 : s1 + s2 + cc];
              }
              aos[ci] = aoFactor;
              const lit = face.shade * aoFactor;
              target.col.push(lit, lit, lit);
            }

            if (aos[0] + aos[2] > aos[1] + aos[3]) {
              target.idx.push(baseV, baseV + 1, baseV + 2, baseV, baseV + 2, baseV + 3);
            } else {
              target.idx.push(baseV + 1, baseV + 2, baseV + 3, baseV + 1, baseV + 3, baseV);
            }
          }
        }
      }
    }

    const toMesh = (buf: ReturnType<typeof mkBuf>, mat: THREE.Material, shadows: boolean) => {
      if (buf.pos.length === 0) return null;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.norm, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
      geo.setIndex(buf.idx);
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = shadows && !this.isSoftwareGl;
      m.receiveShadow = shadows && !this.isSoftwareGl;
      this.scene.add(m);
      return m;
    };

    ch.opaque = toMesh(opaque, this.opaqueMat, true);
    ch.water = toMesh(water, this.waterMat, false);
    ch.glass = toMesh(glass, this.glassMat, false);
  }

  private markVoxelDirty(wx: number, wz: number) {
    const cx = floorDiv(wx, CHUNK_SIZE);
    const cz = floorDiv(wz, CHUNK_SIZE);
    const rebuildSafe = (rx: number, rz: number) => {
      const ch = this.chunks.get(chunkKey(rx, rz));
      if (ch) this.buildChunkMesh(ch);
    };
    rebuildSafe(cx, cz);
    const lx = modPos(wx, CHUNK_SIZE);
    const lz = modPos(wz, CHUNK_SIZE);
    if (lx === 0) rebuildSafe(cx - 1, cz);
    if (lx === CHUNK_SIZE - 1) rebuildSafe(cx + 1, cz);
    if (lz === 0) rebuildSafe(cx, cz - 1);
    if (lz === CHUNK_SIZE - 1) rebuildSafe(cx, cz + 1);
  }

  private rebuildNpcs() {
    for (const actor of this.npcs) {
      this.scene.remove(actor.group);
      actor.dispose();
    }
    this.npcs = [];

    // Show biome-matching NPCs (always ensure at least Bramble/Kora or biome-specific ranger is present)
    const relevant: NpcDefinition[] = NPCS.filter((n) => n.biome === this.anchorBiome);
    const spawnList = relevant.length > 0 ? relevant : [NPCS[0], NPCS[1]];

    for (const def of spawnList) {
      const actor = buildNpcActor(def);
      const wx = def.offsetX + 0.5;
      const wz = def.offsetZ + 0.5;
      const wy = Math.max(this.getSurfaceY(wx, wz) + 1, BIOME_MAP[this.anchorBiome].waterLevel + 1);
      actor.worldX = wx;
      actor.worldY = wy;
      actor.worldZ = wz;
      actor.group.position.set(wx, wy, wz);
      const mState = this.npcQuestMarkers[def.id];
      actor.markerAvailable.visible = Boolean(mState?.available && !mState?.ready);
      actor.markerReady.visible = Boolean(mState?.ready);
      this.scene.add(actor.group);
      this.npcs.push(actor);
    }
  }

  public updateNpcMarkers(questStatus: Record<string, QuestStatus>, quests: { npcId: string; id: string }[]) {
    const map: Record<string, { available: boolean; ready: boolean }> = {};
    for (const q of quests) {
      const s = questStatus[q.id];
      if (!map[q.npcId]) map[q.npcId] = { available: false, ready: false };
      if (s === 'ready') map[q.npcId].ready = true;
      if (s === 'available') map[q.npcId].available = true;
    }
    this.npcQuestMarkers = map;
    for (const actor of this.npcs) {
      const m = map[actor.def.id];
      actor.markerAvailable.visible = Boolean(m?.available && !m?.ready);
      actor.markerReady.visible = Boolean(m?.ready);
    }
  }

  public setToolTier(tier: number) {
    this.reachBonus = tier * 0.9;
  }

  public setMouseSensitivity(s: number) {
    this.mouseSensitivity = Math.max(0.3, Math.min(2.5, s));
  }

  public setMultiplayerActive(active: boolean) {
    this.multiplayerActive = active;
    if (!active) this.clearRemotePlayers();
  }

  public upsertRemotePlayer(p: {
    id: string;
    username: string;
    avatarColor: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
  }) {
    const existing = this.remotePlayers.get(p.id);
    if (existing) {
      existing.targetPos.set(p.x, p.y - 1.55, p.z);
      existing.targetYaw = p.yaw;
      return;
    }
    const actor = createRemotePlayerActor(p.id, p.username, p.avatarColor);
    actor.targetPos.set(p.x, p.y - 1.55, p.z);
    actor.targetYaw = p.yaw;
    actor.group.position.copy(actor.targetPos);
    actor.group.rotation.y = p.yaw;
    this.scene.add(actor.group);
    this.remotePlayers.set(p.id, actor);
  }

  public moveRemotePlayer(id: string, x: number, y: number, z: number, yaw: number) {
    const actor = this.remotePlayers.get(id);
    if (!actor) return;
    actor.targetPos.set(x, y - 1.55, z);
    actor.targetYaw = yaw;
  }

  public removeRemotePlayer(id: string) {
    const actor = this.remotePlayers.get(id);
    if (!actor) return;
    this.scene.remove(actor.group);
    actor.dispose();
    this.remotePlayers.delete(id);
  }

  public clearRemotePlayers() {
    for (const actor of this.remotePlayers.values()) {
      this.scene.remove(actor.group);
      actor.dispose();
    }
    this.remotePlayers.clear();
  }

  public applyServerEdits(edits: Record<string, number>) {
    this.edits.clear();
    for (const [k, v] of Object.entries(edits)) {
      this.edits.set(k, v as BlockId);
      const [wx, wy, wz] = k.split(',').map(Number);
      this.setVoxelLoadedOnly(wx, wy, wz, v as BlockId);
    }
    for (const ch of this.chunks.values()) {
      this.buildChunkMesh(ch);
    }
  }

  public applyRemoteBlock(wx: number, wy: number, wz: number, blockId: BlockId) {
    this.edits.set(`${wx},${wy},${wz}`, blockId);
    this.setVoxelLoadedOnly(wx, wy, wz, blockId);
    this.markVoxelDirty(wx, wz);
  }

  private storageKey(): string {
    return `${STORAGE_PREFIX}${this.anchorBiome}_${this.seed}`;
  }

  private loadEdits() {
    this.edits.clear();
    if (this.multiplayerActive) return;
    try {
      const raw = localStorage.getItem(this.storageKey());
      if (!raw) return;
      const obj = JSON.parse(raw) as Record<string, BlockId>;
      for (const [k, v] of Object.entries(obj)) this.edits.set(k, v);
    } catch {
      // Ignore errors
    }
  }

  private saveEdits() {
    if (this.multiplayerActive) return;
    try {
      const obj: Record<string, BlockId> = {};
      this.edits.forEach((v, k) => {
        obj[k] = v;
      });
      localStorage.setItem(this.storageKey(), JSON.stringify(obj));
    } catch {
      // Ignore quota
    }
  }

  public generateWorld(biomeId: BiomeId, seed: number) {
    this.anchorBiome = biomeId;
    this.activeBiome = BIOME_MAP[biomeId];
    this.seed = seed;
    this.timeOfDay = this.activeBiome.defaultTime;
    this.noise = new SeededNoise(seed);
    this.caveNoise = new SeededNoise(seed + 31337);
    this.biomeNoise = new SeededNoise(seed + 9001);

    // Clear all chunks
    for (const ch of this.chunks.values()) {
      for (const m of [ch.opaque, ch.water, ch.glass]) {
        if (m) {
          this.scene.remove(m);
          m.geometry.dispose();
        }
      }
    }
    this.chunks.clear();
    this.lastCenterCx = 999999;
    this.lastCenterCz = 999999;
    this.loadEdits();

    this.skirtMesh.position.y = this.activeBiome.waterLevel - 0.16;
    this.streamChunksAround(0, 0, true);
    this.rebuildNpcs();
    this.rebuildParticles();
    this.applyAtmosphereInstant();

    const landmarkY = this.getSurfaceY(0, 0);
    this.landmarkLight.position.set(0, landmarkY + 5, 0);

    const spawnZ = 12.5;
    const spawnY = Math.max(this.getSurfaceY(0, spawnZ) + 2.2, this.activeBiome.waterLevel + 2.5);
    this.playerPos.set(0.5, spawnY, spawnZ);
    this.playerVel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = -0.1;
    this.flying = false;
    this.pushHud(true);
  }

  public setBiome(biomeId: BiomeId, newSeed?: number) {
    this.generateWorld(biomeId, newSeed ?? this.seed);
  }

  public setTimeOfDay(time: TimeOfDay) {
    this.timeOfDay = time;
    this.applyAtmosphereInstant();
  }

  public setMode(mode: EngineMode) {
    this.mode = mode;
    if (mode === 'play') {
      this.renderer.domElement.requestPointerLock?.();
    } else {
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      this.highlightBox.visible = false;
    }
    this.pushHud(true);
  }

  public setSelectedBlock(blockId: BlockId) {
    this.selectedBlock = blockId;
  }

  public toggleFly(): boolean {
    this.flying = !this.flying;
    this.playerVel.y = 0;
    this.pushHud(true);
    return this.flying;
  }

  public exitPointerLock() {
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  private computeTargetColors() {
    const b = this.activeBiome;
    let sunMul = 1.0;
    let hemiMul = 1.0;
    let angle = 0.72;
    let skyMixNight = 0;
    let sunsetMix = 0;

    if (this.timeOfDay === 'morning') {
      sunMul = 0.94;
      hemiMul = 0.96;
      angle = 0.42;
      sunsetMix = 0.32;
    } else if (this.timeOfDay === 'day') {
      sunMul = 1.08;
      hemiMul = 1.05;
      angle = 0.95;
    } else if (this.timeOfDay === 'sunset') {
      sunMul = 0.85;
      hemiMul = 0.78;
      angle = 0.25;
      sunsetMix = 0.68;
    } else {
      sunMul = 0.34;
      hemiMul = 0.42;
      angle = -0.6;
      skyMixNight = 0.78;
    }

    _targetSkyA.set(b.skyColor);
    _targetSkyB.set(b.horizonColor);
    _targetFog.set(b.fogColor);
    _targetSun.set(b.sunColor);
    _targetWater.set(b.waterColor);

    if (sunsetMix > 0) {
      _targetSkyB.lerp(new THREE.Color('#ed9464'), sunsetMix * 0.65);
      _targetFog.lerp(new THREE.Color('#d98d64'), sunsetMix * 0.45);
      _targetSun.lerp(new THREE.Color('#ff9d57'), sunsetMix * 0.7);
    }
    if (skyMixNight > 0) {
      _targetSkyA.lerp(new THREE.Color('#0a111f'), skyMixNight);
      _targetSkyB.lerp(new THREE.Color('#182438'), skyMixNight);
      _targetFog.lerp(new THREE.Color('#101926'), skyMixNight);
      _targetSun.set('#9ec0f0');
    }

    return { sunMul, hemiMul, angle, skyMixNight, sunsetMix };
  }

  private applyAtmosphereInstant() {
    const { sunMul, hemiMul, angle, skyMixNight, sunsetMix } = this.computeTargetColors();
    this.skyMat.uniforms.topColor.value.copy(_targetSkyA);
    this.skyMat.uniforms.bottomColor.value.copy(_targetSkyB);
    this.fog.color.copy(_targetFog);
    this.fog.density = this.activeBiome.fogDensity + 0.008 + (skyMixNight > 0 ? 0.003 : 0);
    (this.scene.background as THREE.Color).copy(_targetFog);
    this.waterMat.color.copy(_targetWater);

    this.sunLight.color.copy(_targetSun);
    this.sunLight.intensity = this.activeBiome.sunIntensity * sunMul;
    this.hemiLight.intensity = this.activeBiome.hemiIntensity * hemiMul;
    this.opaqueMat.emissiveIntensity = this.timeOfDay === 'night' ? 2.15 : 1.3;
    this.landmarkLight.intensity = this.timeOfDay === 'night' ? 54 : 24;

    if (this.activeBiome.id === 'devastated_lands') {
      this.waterMat.emissive.set('#a8320a');
      this.waterMat.emissiveIntensity = 0.7;
      this.landmarkLight.color.set('#ff8236');
    } else if (this.activeBiome.id === 'lush_deep_dark') {
      this.waterMat.emissive.set('#0e3c45');
      this.waterMat.emissiveIntensity = 0.4;
      this.landmarkLight.color.set('#2ee6f0');
    } else {
      this.waterMat.emissive.set('#000000');
      this.waterMat.emissiveIntensity = 0;
      this.landmarkLight.color.set('#ffbe66');
    }

    const sunElev = this.timeOfDay === 'night' ? 0.55 : Math.max(0.28, Math.sin(angle));
    this.sunDisc.position.set(
      this.playerPos.x + Math.cos(angle * 1.1) * 105,
      this.playerPos.y + sunElev * 115,
      this.playerPos.z + 65,
    );
    (this.sunDisc.material as THREE.MeshBasicMaterial).color.set(
      this.timeOfDay === 'night' ? '#d8e6ff' : sunsetMix > 0.4 ? '#ffbe70' : '#fff5d4',
    );
  }

  private spawnBreakBurst(x: number, y: number, z: number, colorHex: string) {
    const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(colorHex), roughness: 0.85 });
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.set(x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, z + 0.2 + Math.random() * 0.6);
      const vel = new THREE.Vector3((Math.random() - 0.5) * 3.8, 1.8 + Math.random() * 2.4, (Math.random() - 0.5) * 3.8);
      this.scene.add(m);
      this.breakParticles.push({ mesh: m, vel, life: 0.5 });
    }
  }

  private raycastVoxel(maxDist = 8.5): HitResult | null {
    const distLimit = maxDist + this.reachBonus;
    const ox = this.camera.position.x;
    const oy = this.camera.position.y;
    const oz = this.camera.position.z;
    this.camera.getWorldDirection(_rayDir);
    const dx = _rayDir.x;
    const dy = _rayDir.y;
    const dz = _rayDir.z;

    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);

    const stepX = dx >= 0 ? 1 : -1;
    const stepY = dy >= 0 ? 1 : -1;
    const stepZ = dz >= 0 ? 1 : -1;

    const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;

    let tMaxX = dx !== 0 ? (stepX > 0 ? x + 1 - ox : ox - x) * tDeltaX : Infinity;
    let tMaxY = dy !== 0 ? (stepY > 0 ? y + 1 - oy : oy - y) * tDeltaY : Infinity;
    let tMaxZ = dz !== 0 ? (stepZ > 0 ? z + 1 - oz : oz - z) * tDeltaZ : Infinity;

    let nx = 0;
    let ny = 0;
    let nz = 0;
    let dist = 0;

    while (dist <= distLimit) {
      if (y >= 0 && y < WORLD_HEIGHT) {
        const id = this.getVoxel(x, y, z);
        if (id !== BLOCK.AIR && id !== BLOCK.WATER) {
          return { x, y, z, nx, ny, nz, blockId: id };
        }
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        dist = tMaxX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        dist = tMaxY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        dist = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }
    }
    return null;
  }

  private breakTargetBlock() {
    if (!this.currentHit) return;
    const { x, y, z, blockId } = this.currentHit;
    if (y <= 1) return; // unbreakable bedrock floor
    const def = BLOCK_DEFS[blockId];
    this.setVoxelLoadedOnly(x, y, z, BLOCK.AIR);
    this.edits.set(`${x},${y},${z}`, BLOCK.AIR);
    this.markVoxelDirty(x, z);
    if (def) {
      voxelAudio.playBreak(def.sound);
      this.spawnBreakBurst(x, y, z, def.breakColor);
    }
    this.saveEdits();
    this.callbacks.onLocalBlockMutated?.(x, y, z, BLOCK.AIR);
    this.callbacks.onBreakBlock(blockId, y, this.sampleBiomeAt(x, z));
    this.pushHud(true);
  }

  private placeTargetBlock() {
    if (!this.currentHit) return;
    const tx = this.currentHit.x + this.currentHit.nx;
    const ty = this.currentHit.y + this.currentHit.ny;
    const tz = this.currentHit.z + this.currentHit.nz;
    if (ty < 1 || ty >= WORLD_HEIGHT) return;

    const px = this.playerPos.x;
    const py = this.playerPos.y;
    const pz = this.playerPos.z;
    const insidePlayer =
      tx + 1 > px - 0.32 &&
      tx < px + 0.32 &&
      ty + 1 > py - 1.55 &&
      ty < py + 0.25 &&
      tz + 1 > pz - 0.32 &&
      tz < pz + 0.32;
    if (insidePlayer) return;

    const existing = this.getVoxel(tx, ty, tz);
    if (existing !== BLOCK.AIR && existing !== BLOCK.WATER) return;

    if (!this.callbacks.onPlaceBlock(this.selectedBlock)) return;

    this.setVoxelLoadedOnly(tx, ty, tz, this.selectedBlock);
    this.edits.set(`${tx},${ty},${tz}`, this.selectedBlock);
    this.markVoxelDirty(tx, tz);
    const def = BLOCK_DEFS[this.selectedBlock];
    if (def) voxelAudio.playPlace(def.sound);
    this.saveEdits();
    this.callbacks.onLocalBlockMutated?.(tx, ty, tz, this.selectedBlock);
    this.pushHud(true);
  }

  private isSolidAt(x: number, y: number, z: number): boolean {
    const id = this.getVoxel(Math.floor(x), Math.floor(y), Math.floor(z));
    return id !== BLOCK.AIR && Boolean(BLOCK_DEFS[id]?.solid);
  }

  private collidesAt(pos: THREE.Vector3): boolean {
    const r = 0.28;
    for (const dy of [-1.55, -0.75, 0.2]) {
      for (const dx of [-r, r]) {
        for (const dz of [-r, r]) {
          if (this.isSolidAt(pos.x + dx, pos.y + dy, pos.z + dz)) return true;
        }
      }
    }
    return false;
  }

  private updatePlayer(dt: number) {
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    _right.crossVectors(_forward, _upAxis).normalize();

    const move = _vecA.set(0, 0, 0);
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(_forward);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(_forward);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(_right);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(_right);
    if (move.lengthSq() > 0) move.normalize();

    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = this.flying ? (sprint ? 17 : 10.5) : sprint ? 8.4 : 5.5;

    if (this.flying) {
      this.playerPos.x += move.x * speed * dt;
      this.playerPos.z += move.z * speed * dt;
      if (this.keys.has('Space')) this.playerPos.y += speed * 0.85 * dt;
      if (this.keys.has('KeyC') || this.keys.has('ControlLeft')) this.playerPos.y -= speed * 0.85 * dt;
      this.playerPos.y = Math.max(3, Math.min(WORLD_HEIGHT + 14, this.playerPos.y));
    } else {
      this.playerVel.y -= 23.0 * dt;
      if (this.keys.has('Space') && this.grounded) {
        this.playerVel.y = 8.4;
        this.grounded = false;
        voxelAudio.playJump();
      }
      _vecB.copy(this.playerPos);
      _vecB.x += move.x * speed * dt;
      if (!this.collidesAt(_vecB)) this.playerPos.x = _vecB.x;

      _vecB.copy(this.playerPos);
      _vecB.z += move.z * speed * dt;
      if (!this.collidesAt(_vecB)) this.playerPos.z = _vecB.z;

      _vecB.copy(this.playerPos);
      _vecB.y += this.playerVel.y * dt;
      if (this.collidesAt(_vecB)) {
        if (this.playerVel.y < 0) this.grounded = true;
        this.playerVel.y = 0;
      } else {
        this.playerPos.y = _vecB.y;
        this.grounded = false;
      }

      if (this.playerPos.y < 2.2) {
        this.playerPos.y = this.getSurfaceY(this.playerPos.x, this.playerPos.z) + 2.5;
        this.playerVel.y = 0;
      }

      if (this.grounded && move.lengthSq() > 0.01) {
        const under = this.getVoxel(
          Math.floor(this.playerPos.x),
          Math.floor(this.playerPos.y - 1.65),
          Math.floor(this.playerPos.z),
        );
        voxelAudio.playStep(BLOCK_DEFS[under]?.sound ?? 'grass', sprint);
      }
    }

    // Stream infinite chunks dynamically around player!
    this.streamChunksAround(this.playerPos.x, this.playerPos.z);

    // Check current biome & smooth atmosphere blending
    const bIdNow = this.sampleBiomeAt(this.playerPos.x, this.playerPos.z);
    if (bIdNow !== this.activeBiome.id) {
      this.activeBiome = BIOME_MAP[bIdNow];
      this.rebuildParticles();
      this.callbacks.onDepthOrBiome(this.playerPos.y, bIdNow);
    }

    // Keep sun, sky, clouds, water skirt centered around player
    this.skyMesh.position.copy(this.playerPos);
    this.skirtMesh.position.set(this.playerPos.x, this.activeBiome.waterLevel - 0.16, this.playerPos.z);
    this.sunLight.position.set(this.playerPos.x + 36, this.playerPos.y + 52, this.playerPos.z + 22);
    this.sunLight.target.position.copy(this.playerPos);
    this.cloudGroup.position.set(
      this.playerPos.x + Math.sin(this.elapsed * 0.03) * 14,
      0,
      this.playerPos.z,
    );

    this.camera.position.copy(this.playerPos);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;

    // Throttled position sync to multiplayer server (~12 Hz)
    if (this.multiplayerActive) {
      const nowMs = performance.now();
      if (nowMs - this.lastMoveSend > 80) {
        this.lastMoveSend = nowMs;
        this.callbacks.onLocalMove?.(
          this.playerPos.x,
          this.playerPos.y,
          this.playerPos.z,
          this.yaw,
          this.pitch,
        );
      }
    }

    // Proximity NPC check
    let closest: NpcActor | null = null;
    let bestDist = 4.6;
    for (const actor of this.npcs) {
      const dist = Math.hypot(this.playerPos.x - actor.worldX, this.playerPos.z - actor.worldZ);
      if (dist < bestDist) {
        bestDist = dist;
        closest = actor;
      }
    }
    this.nearbyNpc = closest;

    this.currentHit = this.raycastVoxel();
    if (this.currentHit) {
      this.highlightBox.visible = true;
      this.highlightBox.position.set(
        this.currentHit.x + 0.5,
        this.currentHit.y + 0.5,
        this.currentHit.z + 0.5,
      );
    } else {
      this.highlightBox.visible = false;
    }
  }

  private pushHud(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 120) return;
    this.lastHudPush = now;
    this.callbacks.onHudUpdate({
      x: Math.round(this.playerPos.x),
      y: Math.round(this.playerPos.y),
      z: Math.round(this.playerPos.z),
      biomeId: this.activeBiome.id,
      flying: this.flying,
      locked: this.pointerLocked,
      targetBlockName: this.currentHit ? BLOCK_DEFS[this.currentHit.blockId]?.name ?? null : null,
      nearbyNpcId: this.nearbyNpc?.def.id ?? null,
      nearbyNpcName: this.nearbyNpc?.def.name ?? null,
      editCount: this.edits.size,
      loadedChunks: this.chunks.size,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.elapsed += dt;

    // Smooth atmospheric crossfade across infinite biome borders
    const { sunMul, hemiMul } = this.computeTargetColors();
    const blend = 1 - Math.exp(-2.2 * dt);
    this.skyMat.uniforms.topColor.value.lerp(_targetSkyA, blend);
    this.skyMat.uniforms.bottomColor.value.lerp(_targetSkyB, blend);
    this.fog.color.lerp(_targetFog, blend);
    (this.scene.background as THREE.Color).copy(this.fog.color);
    this.waterMat.color.lerp(_targetWater, blend);
    this.sunLight.color.lerp(_targetSun, blend);
    this.sunLight.intensity = THREE.MathUtils.lerp(
      this.sunLight.intensity,
      this.activeBiome.sunIntensity * sunMul,
      blend,
    );
    this.hemiLight.intensity = THREE.MathUtils.lerp(
      this.hemiLight.intensity,
      this.activeBiome.hemiIntensity * hemiMul,
      blend,
    );

    // Animate NPC gentle breathing & turning toward player
    for (const actor of this.npcs) {
      actor.group.position.y = actor.worldY + Math.sin(this.elapsed * 2.2 + actor.worldX) * 0.04;
      const dx = this.camera.position.x - actor.worldX;
      const dz = this.camera.position.z - actor.worldZ;
      actor.group.rotation.y = Math.atan2(dx, dz);
      actor.markerAvailable.position.y = 2.4 + Math.sin(this.elapsed * 3.4) * 0.09;
      actor.markerReady.position.y = 2.4 + Math.sin(this.elapsed * 3.8) * 0.09;
    }

    // Smoothly interpolate remote multiplayer players & animate walk cycle
    for (const rp of this.remotePlayers.values()) {
      const dist = rp.group.position.distanceTo(rp.targetPos);
      rp.group.position.lerp(rp.targetPos, Math.min(1, dt * 10));
      const yawDiff = ((rp.targetYaw - rp.group.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      rp.group.rotation.y += yawDiff * Math.min(1, dt * 10);
      if (dist > 0.04) {
        rp.walkPhase += dt * 9.5;
        const swing = Math.sin(rp.walkPhase) * 0.55;
        rp.armL.rotation.x = swing;
        rp.armR.rotation.x = -swing;
        rp.legL.rotation.x = -swing;
        rp.legR.rotation.x = swing;
      } else {
        rp.armL.rotation.x *= 0.85;
        rp.armR.rotation.x *= 0.85;
        rp.legL.rotation.x *= 0.85;
        rp.legR.rotation.x *= 0.85;
      }
    }

    // Drift ambient particles around camera
    if (this.particlePoints && this.particlePositions && this.particleVel) {
      this.particlePoints.position.copy(this.camera.position);
      const pos = this.particlePositions;
      const vel = this.particleVel;
      for (let i = 0; i < pos.length / 3; i++) {
        const i3 = i * 3;
        pos[i3] += (vel[i3] + Math.sin(this.elapsed + i) * 0.25) * dt;
        pos[i3 + 1] += vel[i3 + 1] * dt;
        pos[i3 + 2] += vel[i3 + 2] * dt;
        if (pos[i3 + 1] < -10) pos[i3 + 1] = 14;
        if (pos[i3 + 1] > 16) pos[i3 + 1] = -8;
      }
      this.particlePoints.geometry.attributes.position.needsUpdate = true;
    }

    // Break burst particles
    for (let i = this.breakParticles.length - 1; i >= 0; i--) {
      const p = this.breakParticles[i];
      p.life -= dt;
      p.vel.y -= 14 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += 5 * dt;
      p.mesh.rotation.y += 4 * dt;
      p.mesh.scale.setScalar(Math.max(0.01, p.life / 0.5));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.breakParticles.splice(i, 1);
      }
    }

    if (this.mode === 'preview') {
      this.orbitAngle += dt * 0.14;
      const rad = 20;
      const ly = this.getSurfaceY(0, 0) + 4;
      this.camera.position.set(
        Math.cos(this.orbitAngle) * rad,
        ly + 8.5 + Math.sin(this.orbitAngle * 0.6) * 1.8,
        Math.sin(this.orbitAngle) * rad,
      );
      this.camera.lookAt(0, ly + 1.5, 0);
      this.skyMesh.position.set(0, 12, 0);
    } else {
      this.updatePlayer(dt);
      this.pushHud(false);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (document.activeElement?.tagName === 'INPUT') return;
    this.keys.add(e.code);
    if (this.mode !== 'play') return;
    if (e.code === 'KeyF') {
      this.toggleFly();
    } else if (e.code === 'KeyG' && this.nearbyNpc) {
      this.exitPointerLock();
      this.callbacks.onTalkNpc(this.nearbyNpc.def.id);
    } else if (e.code === 'KeyE') {
      if (this.nearbyNpc) {
        this.exitPointerLock();
        this.callbacks.onTalkNpc(this.nearbyNpc.def.id);
      } else {
        this.placeTargetBlock();
      }
    } else if (e.code === 'KeyQ' && this.currentHit && this.currentHit.blockId !== BLOCK.WATER) {
      this.callbacks.onPickBlock(this.currentHit.blockId);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
    this.dragging = false;
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.pushHud(true);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.mode !== 'play') return;
    const sens = this.mouseSensitivity;
    if (this.pointerLocked) {
      this.yaw -= e.movementX * 0.0023 * sens;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - e.movementY * 0.0023 * sens));
    } else if (this.dragging) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.yaw -= dx * 0.0055 * sens;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * 0.0055 * sens));
    }
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.mode !== 'play') return;
    if (e.target !== this.renderer.domElement) return;

    if (!this.pointerLocked) {
      this.dragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      if (e.button === 2) {
        this.placeTargetBlock();
        return;
      }
      if (e.button === 0 && e.shiftKey) {
        this.placeTargetBlock();
        return;
      }
      if (e.button === 0) {
        this.renderer.domElement.requestPointerLock?.();
        if (this.currentHit) this.breakTargetBlock();
      }
      return;
    }

    if (e.button === 0) {
      this.breakTargetBlock();
    } else if (e.button === 2) {
      this.placeTargetBlock();
    } else if (e.button === 1 && this.currentHit && this.currentHit.blockId !== BLOCK.WATER) {
      e.preventDefault();
      this.callbacks.onPickBlock(this.currentHit.blockId);
    }
  };

  private onMouseUp = () => {
    this.dragging = false;
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.mode === 'play') e.preventDefault();
  };

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    const el = this.renderer.domElement;
    el.addEventListener('mousemove', this.onMouseMove);
    el.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    el.addEventListener('contextmenu', this.onContextMenu);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    const el = this.renderer.domElement;
    el.removeEventListener('mousemove', this.onMouseMove);
    el.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    el.removeEventListener('contextmenu', this.onContextMenu);

    for (const ch of this.chunks.values()) {
      for (const m of [ch.opaque, ch.water, ch.glass]) {
        if (m) m.geometry.dispose();
      }
    }
    for (const actor of this.npcs) actor.dispose();
    this.clearRemotePlayers();
    this.atlas.dispose();
    this.opaqueMat.dispose();
    this.waterMat.dispose();
    this.glassMat.dispose();
    this.skyMat.dispose();
    this.skyMesh.geometry.dispose();
    this.skirtMesh.geometry.dispose();
    this.particleGeo.dispose();
    this.highlightBox.geometry.dispose();
    (this.highlightBox.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (el.parentNode) el.parentNode.removeChild(el);
  }
}
