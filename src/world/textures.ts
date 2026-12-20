import * as THREE from 'three';
import { BLOCK, BLOCK_DEFS, TILE, type BlockId } from './blocks';

export const ATLAS_GRID = 8; // 8x8 tiles
export const TILE_PX = 16; // 16x16 pixel art per block face
export const ATLAS_PX = ATLAS_GRID * TILE_PX;

function hash(x: number, y: number, s: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  return [
    parseInt(c.slice(0, 2), 16),
    parseInt(c.slice(2, 4), 16),
    parseInt(c.slice(4, 6), 16),
  ];
}

function setPx(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  x: number,
  y: number,
  hex: string,
  jitter = 0,
  alpha = 1,
) {
  const [r, g, b] = hexToRgb(hex);
  const rr = clampByte(r + jitter);
  const gg = clampByte(g + jitter);
  const bb = clampByte(b + jitter);
  ctx.fillStyle = alpha < 1 ? `rgba(${rr},${gg},${bb},${alpha})` : `rgb(${rr},${gg},${bb})`;
  ctx.fillRect(ox + x, oy + y, 1, 1);
}

function fillNoise(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  palette: string[],
  seed: number,
  amp = 10,
) {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const n = hash(x, y, seed);
      const col = palette[Math.floor(n * palette.length)];
      const j = (hash(x, y, seed + 17) - 0.5) * 2 * amp;
      setPx(ctx, ox, oy, x, y, col, j);
    }
  }
}

function drawTile(
  ctx: CanvasRenderingContext2D,
  emCtx: CanvasRenderingContext2D,
  tileIndex: number,
) {
  const tx = tileIndex % ATLAS_GRID;
  const ty = Math.floor(tileIndex / ATLAS_GRID);
  const ox = tx * TILE_PX;
  const oy = ty * TILE_PX;

  // Clear emissive tile to black
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(ox, oy, TILE_PX, TILE_PX);

  switch (tileIndex) {
    case TILE.GRASS_TOP:
      fillNoise(ctx, ox, oy, ['#4d9640', '#58a649', '#458a3a', '#64b252'], 10, 10);
      for (let i = 0; i < 18; i++) {
        const x = Math.floor(hash(i, 1, 11) * 16);
        const y = Math.floor(hash(i, 2, 11) * 16);
        setPx(ctx, ox, oy, x, y, '#74be5e', 6);
      }
      break;

    case TILE.GRASS_SIDE:
      fillNoise(ctx, ox, oy, ['#785334', '#6b492e', '#845d3c', '#614127'], 20, 8);
      for (let x = 0; x < 16; x++) {
        const drop = 2 + Math.floor(hash(x, 0, 21) * 3);
        for (let y = 0; y < drop; y++) {
          const col = y === drop - 1 ? '#3f7f35' : y === 0 ? '#68b456' : '#4f9942';
          setPx(ctx, ox, oy, x, y, col, (hash(x, y, 22) - 0.5) * 12);
        }
      }
      // Subtle pebbles
      setPx(ctx, ox, oy, 4, 10, '#8d8882', 6);
      setPx(ctx, ox, oy, 11, 13, '#7e7a74', 4);
      break;

    case TILE.DIRT:
      fillNoise(ctx, ox, oy, ['#785334', '#6a482d', '#855d3b', '#5d3e26'], 30, 8);
      for (let i = 0; i < 10; i++) {
        const x = Math.floor(hash(i, 3, 31) * 16);
        const y = Math.floor(hash(i, 4, 31) * 16);
        setPx(ctx, ox, oy, x, y, i % 2 === 0 ? '#936e4c' : '#807a73', 4);
      }
      break;

    case TILE.STONE:
      fillNoise(ctx, ox, oy, ['#7c838a', '#858d94', '#71787f', '#8e969c'], 40, 8);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (hash(Math.floor(x / 3), y, 42) > 0.88) {
            setPx(ctx, ox, oy, x, y, '#626970', -4);
          }
        }
      }
      break;

    case TILE.COBBLESTONE:
      ctx.fillStyle = '#4c5157';
      ctx.fillRect(ox, oy, 16, 16);
      for (let row = 0; row < 4; row++) {
        const shift = (row % 2) * 3;
        for (let col = 0; col < 3; col++) {
          const sx = (col * 5 + shift) % 16;
          const sy = row * 4;
          for (let dy = 0; dy < 3; dy++) {
            for (let dx = 0; dx < 4; dx++) {
              const px = (sx + dx) % 16;
              const py = sy + dy;
              const c = hash(col + row * 7, row, 50) > 0.5 ? '#848a90' : '#737980';
              const shade = dy === 0 ? 12 : dy === 2 ? -10 : 0;
              setPx(ctx, ox, oy, px, py, c, shade + (hash(px, py, 51) - 0.5) * 10);
            }
          }
        }
      }
      break;

    case TILE.LIMESTONE:
      fillNoise(ctx, ox, oy, ['#cfc8b4', '#c5bea8', '#dad3c0', '#b9b19a'], 60, 7);
      for (let y = 0; y < 16; y += 4) {
        for (let x = 0; x < 16; x++) {
          setPx(ctx, ox, oy, x, y, '#b2a891', (hash(x, y, 61) - 0.5) * 6);
        }
      }
      break;

    case TILE.DEEPSLATE:
      fillNoise(ctx, ox, oy, ['#3c414b', '#333841', '#454b56', '#2c3038'], 70, 7);
      for (let y = 0; y < 16; y += 3) {
        for (let x = 0; x < 16; x++) {
          setPx(ctx, ox, oy, x, y, hash(x, y, 71) > 0.4 ? '#4d535f' : '#262a31', 0);
        }
      }
      break;

    case TILE.SAND:
      fillNoise(ctx, ox, oy, ['#e4ca8d', '#dcc080', '#ebd59d', '#d3b574'], 80, 6);
      for (let y = 0; y < 16; y += 4) {
        for (let x = 0; x < 16; x++) {
          const wave = Math.round(Math.sin(x * 0.65) * 0.6);
          setPx(ctx, ox, oy, x, (y + wave + 16) % 16, '#edd7a1', 4);
        }
      }
      break;

    case TILE.RED_SAND:
      fillNoise(ctx, ox, oy, ['#c86f3e', '#bc6334', '#d47b47', '#b2592c'], 90, 7);
      for (let y = 0; y < 16; y += 5) {
        for (let x = 0; x < 16; x++) {
          setPx(ctx, ox, oy, x, y, '#da844f', 4);
        }
      }
      break;

    case TILE.TERRACOTTA_ORANGE:
      fillNoise(ctx, ox, oy, ['#bd653a', '#b05a31', '#c97144'], 100, 6);
      for (let x = 0; x < 16; x++) {
        setPx(ctx, ox, oy, x, 4, '#a6532b', 0);
        setPx(ctx, ox, oy, x, 11, '#ce7c4e', 0);
      }
      break;

    case TILE.TERRACOTTA_RED:
      fillNoise(ctx, ox, oy, ['#913f2e', '#843526', '#9e4735'], 110, 6);
      for (let x = 0; x < 16; x++) {
        setPx(ctx, ox, oy, x, 6, '#762e20', 0);
        setPx(ctx, ox, oy, x, 13, '#ab513d', 0);
      }
      break;

    case TILE.TERRACOTTA_YELLOW:
      fillNoise(ctx, ox, oy, ['#c99a4d', '#bd8e42', '#d4a65a'], 120, 6);
      for (let x = 0; x < 16; x++) {
        setPx(ctx, ox, oy, x, 3, '#dcae63', 0);
        setPx(ctx, ox, oy, x, 10, '#ae8138', 0);
      }
      break;

    case TILE.SANDSTONE_BRICK:
      fillNoise(ctx, ox, oy, ['#dcb978', '#d2ae6d', '#e4c486'], 130, 6);
      for (let x = 0; x < 16; x++) {
        setPx(ctx, ox, oy, x, 0, '#ae8b50', 0);
        setPx(ctx, ox, oy, x, 8, '#ae8b50', 0);
      }
      for (let y = 0; y < 8; y++) setPx(ctx, ox, oy, 7, y, '#ae8b50', 0);
      for (let y = 8; y < 16; y++) {
        setPx(ctx, ox, oy, 0, y, '#ae8b50', 0);
        setPx(ctx, ox, oy, 15, y, '#ae8b50', 0);
      }
      // Subtle Feran trim band
      for (let x = 0; x < 16; x++) {
        if (x % 4 === 1 || x % 4 === 2) setPx(ctx, ox, oy, x, 4, '#c06d42', 0);
      }
      break;

    case TILE.SNOW:
      fillNoise(ctx, ox, oy, ['#eef4fa', '#e4edf6', '#f6fafe', '#dbe7f2'], 140, 5);
      break;

    case TILE.SNOW_SIDE:
      fillNoise(ctx, ox, oy, ['#6b4c35', '#5d412d', '#77563c'], 145, 7);
      for (let x = 0; x < 16; x++) {
        const drop = 3 + Math.floor(hash(x, 0, 146) * 4);
        for (let y = 0; y < drop; y++) {
          setPx(ctx, ox, oy, x, y, y === drop - 1 ? '#cddceb' : '#f1f6fb', 0);
        }
      }
      break;

    case TILE.PACKED_ICE:
      fillNoise(ctx, ox, oy, ['#7db4ea', '#6fa7df', '#8fc2f2', '#9fd0f7'], 150, 6);
      for (let i = 0; i < 10; i++) {
        setPx(ctx, ox, oy, (i * 2) % 16, i, '#cce8ff', 6);
        setPx(ctx, ox, oy, (i * 2 + 1) % 16, i, '#e4f4ff', 4);
      }
      break;

    case TILE.BASALT:
      fillNoise(ctx, ox, oy, ['#343137', '#2b282e', '#3e3a42', '#47434b'], 160, 7);
      for (let x = 0; x < 16; x += 4) {
        for (let y = 0; y < 16; y++) {
          setPx(ctx, ox, oy, x, y, '#201e23', 0);
        }
      }
      break;

    case TILE.ASH:
      fillNoise(ctx, ox, oy, ['#554f56', '#4a454b', '#615b62', '#3f3b41'], 170, 8);
      break;

    case TILE.MAGMA:
      fillNoise(ctx, ox, oy, ['#2d1b18', '#3c211b', '#4d261a'], 180, 6);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const v =
            Math.sin((x + y * 0.7) * 0.85) * 0.5 +
            Math.cos((x * 0.6 - y) * 0.9) * 0.5 +
            (hash(x, y, 181) - 0.5) * 0.5;
          if (v > 0.35) {
            const hot = v > 0.68 ? '#ffd354' : v > 0.5 ? '#ff7d24' : '#e04216';
            setPx(ctx, ox, oy, x, y, hot, 0);
            setPx(emCtx, ox, oy, x, y, hot, 0);
          }
        }
      }
      break;

    case TILE.MOSS:
      fillNoise(ctx, ox, oy, ['#4f853a', '#5b9443', '#427331', '#69a24e'], 190, 9);
      break;

    case TILE.SCULK:
      fillNoise(ctx, ox, oy, ['#0b1e29', '#0e2836', '#081720'], 200, 6);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const n = hash(x, y, 202);
          if (n > 0.82) {
            const c = n > 0.93 ? '#5cf6ff' : '#18b8c9';
            setPx(ctx, ox, oy, x, y, c, 0);
            setPx(emCtx, ox, oy, x, y, c, 0);
          } else if (n > 0.75) {
            setPx(ctx, ox, oy, x, y, '#14586a', 0);
          }
        }
      }
      break;

    case TILE.SOFTWOOD_LOG_SIDE:
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const stripe = (x % 3 === 0 ? -12 : 4) + (hash(x, Math.floor(y / 3), 210) - 0.5) * 14;
          setPx(ctx, ox, oy, x, y, '#7e5938', stripe);
        }
      }
      break;

    case TILE.SOFTWOOD_LOG_TOP:
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
          const col =
            d > 6.5 ? '#6d4a2c' : Math.round(d) % 2 === 0 ? '#c39767' : '#a97d50';
          setPx(ctx, ox, oy, x, y, col, (hash(x, y, 215) - 0.5) * 8);
        }
      }
      break;

    case TILE.SOFTWOOD_PLANKS:
      fillNoise(ctx, ox, oy, ['#b88855', '#ac7d4b', '#c49461'], 220, 6);
      for (let y = 0; y < 16; y += 4) {
        for (let x = 0; x < 16; x++) setPx(ctx, ox, oy, x, y, '#855d34', 0);
      }
      for (let x = 0; x < 16; x++) {
        if (x === 0) for (let y = 0; y < 4; y++) setPx(ctx, ox, oy, x, y, '#855d34', 0);
        if (x === 9) for (let y = 4; y < 8; y++) setPx(ctx, ox, oy, x, y, '#855d34', 0);
        if (x === 4) for (let y = 8; y < 12; y++) setPx(ctx, ox, oy, x, y, '#855d34', 0);
        if (x === 12) for (let y = 12; y < 16; y++) setPx(ctx, ox, oy, x, y, '#855d34', 0);
      }
      break;

    case TILE.SPRUCE_LOG_SIDE:
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const s = (x % 3 === 0 ? -10 : 5) + (hash(x, Math.floor(y / 2), 230) - 0.5) * 12;
          setPx(ctx, ox, oy, x, y, '#4a3322', s);
        }
      }
      break;

    case TILE.SPRUCE_LOG_TOP:
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
          const col =
            d > 6.5 ? '#3d281a' : Math.round(d) % 2 === 0 ? '#8c6642' : '#735032';
          setPx(ctx, ox, oy, x, y, col, (hash(x, y, 235) - 0.5) * 8);
        }
      }
      break;

    case TILE.SPRUCE_PLANKS:
      fillNoise(ctx, ox, oy, ['#734f32', '#68462b', '#7e5838'], 240, 6);
      for (let y = 0; y < 16; y += 4) {
        for (let x = 0; x < 16; x++) setPx(ctx, ox, oy, x, y, '#4c321d', 0);
      }
      break;

    case TILE.CHERRY_LOG_SIDE:
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const band = hash(0, y, 250) > 0.78 ? 10 : 0;
          setPx(ctx, ox, oy, x, y, '#4d2e35', band + (hash(x, y, 251) - 0.5) * 10);
        }
      }
      break;

    case TILE.CHERRY_LOG_TOP:
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
          const col = d > 6.5 ? '#43262d' : '#e6a8b6';
          setPx(ctx, ox, oy, x, y, col, (hash(x, y, 255) - 0.5) * 10);
        }
      }
      break;

    case TILE.CHERRY_PLANKS:
      fillNoise(ctx, ox, oy, ['#e7aab5', '#dca0ab', '#efb6c0'], 260, 5);
      for (let y = 0; y < 16; y += 4) {
        for (let x = 0; x < 16; x++) setPx(ctx, ox, oy, x, y, '#c07e8b', 0);
      }
      break;

    case TILE.DARK_TIMBER:
      fillNoise(ctx, ox, oy, ['#433227', '#3a2b22', '#4f3b2e'], 270, 6);
      for (let i = 0; i < 16; i++) {
        setPx(ctx, ox, oy, i, 0, '#2a1f18', 0);
        setPx(ctx, ox, oy, i, 15, '#2a1f18', 0);
        setPx(ctx, ox, oy, 0, i, '#2a1f18', 0);
        setPx(ctx, ox, oy, 15, i, '#2a1f18', 0);
        // Cross timber brace
        setPx(ctx, ox, oy, i, i, '#2f231b', 0);
        setPx(ctx, ox, oy, i, 15 - i, '#2f231b', 0);
      }
      break;

    case TILE.THATCH_ROOF:
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const straw =
            (x + Math.floor(y / 2)) % 2 === 0 ? '#cdb062' : '#b7974d';
          const shadow = y % 4 === 3 ? -18 : 0;
          setPx(ctx, ox, oy, x, y, straw, shadow + (hash(x, y, 280) - 0.5) * 14);
        }
      }
      break;

    case TILE.SHINGLE_ROOF:
      ctx.fillStyle = '#2d3744';
      ctx.fillRect(ox, oy, 16, 16);
      for (let row = 0; row < 4; row++) {
        const shift = (row % 2) * 2;
        for (let col = 0; col < 4; col++) {
          for (let dy = 0; dy < 3; dy++) {
            for (let dx = 0; dx < 3; dx++) {
              const px = (col * 4 + shift + dx) % 16;
              const py = row * 4 + dy;
              const c = hash(col, row, 290) > 0.45 ? '#485b70' : '#3d4d5f';
              setPx(ctx, ox, oy, px, py, c, dy === 2 ? -10 : 6);
            }
          }
        }
      }
      break;

    case TILE.OAK_LEAVES:
      fillNoise(ctx, ox, oy, ['#3b7d31', '#478f3a', '#2f6827', '#54a145'], 300, 12);
      break;

    case TILE.AZURE_LEAVES:
      fillNoise(ctx, ox, oy, ['#2e8296', '#3a97ad', '#246b7d', '#4bb0c4'], 310, 12);
      break;

    case TILE.CHERRY_LEAVES:
      fillNoise(ctx, ox, oy, ['#f5acc6', '#ea95b4', '#fbd0df', '#e284a7'], 320, 9);
      break;

    case TILE.PINE_LEAVES:
      fillNoise(ctx, ox, oy, ['#285040', '#31604d', '#204234', '#396f59'], 330, 10);
      for (let i = 0; i < 10; i++) {
        setPx(ctx, ox, oy, Math.floor(hash(i, 1, 331) * 16), Math.floor(hash(i, 2, 331) * 16), '#dce8f2', 0);
      }
      break;

    case TILE.LANTERN:
      ctx.fillStyle = '#332722';
      ctx.fillRect(ox, oy, 16, 16);
      for (let y = 2; y < 14; y++) {
        for (let x = 2; x < 14; x++) {
          const isBar = x === 7 || x === 8 || y === 7 || y === 8;
          if (isBar && (x === 2 || x === 13 || y === 2 || y === 13)) {
            setPx(ctx, ox, oy, x, y, '#4e3c32', 0);
          } else {
            const dist = Math.hypot(x - 7.5, y - 7.5);
            const col = dist < 3 ? '#fff3bf' : dist < 5.5 ? '#ffc454' : '#e68c2e';
            setPx(ctx, ox, oy, x, y, col, 0);
            setPx(emCtx, ox, oy, x, y, col, 0);
          }
        }
      }
      // Corner rivets
      setPx(ctx, ox, oy, 2, 2, '#695244', 0);
      setPx(ctx, ox, oy, 13, 2, '#695244', 0);
      setPx(ctx, ox, oy, 2, 13, '#695244', 0);
      setPx(ctx, ox, oy, 13, 13, '#695244', 0);
      break;

    case TILE.GLOW_BERRY:
      fillNoise(ctx, ox, oy, ['#3c6e32', '#2f5927', '#4a823c'], 350, 8);
      for (let i = 0; i < 6; i++) {
        const bx = 2 + Math.floor(hash(i, 1, 351) * 11);
        const by = 2 + Math.floor(hash(i, 2, 351) * 11);
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const c = dx === 0 && dy === 0 ? '#fff2aa' : '#ffbd45';
            setPx(ctx, ox, oy, bx + dx, by + dy, c, 0);
            setPx(emCtx, ox, oy, bx + dx, by + dy, c, 0);
          }
        }
      }
      break;

    case TILE.WATER:
      fillNoise(ctx, ox, oy, ['#388ac9', '#2f7db8', '#4598d6'], 360, 6);
      for (let y = 0; y < 16; y += 4) {
        for (let x = 0; x < 16; x++) {
          if ((x + y) % 5 < 2) setPx(ctx, ox, oy, x, y, '#7ec2f0', 0);
        }
      }
      break;

    case TILE.GLASS:
      ctx.clearRect(ox, oy, 16, 16);
      ctx.fillStyle = 'rgba(206, 238, 252, 0.28)';
      ctx.fillRect(ox, oy, 16, 16);
      ctx.fillStyle = 'rgba(235, 248, 255, 0.85)';
      ctx.fillRect(ox, oy, 16, 1);
      ctx.fillRect(ox, oy + 15, 16, 1);
      ctx.fillRect(ox, oy, 1, 16);
      ctx.fillRect(ox + 15, oy, 1, 16);
      // Glare streak
      setPx(ctx, ox, oy, 3, 3, '#ffffff', 0, 0.85);
      setPx(ctx, ox, oy, 4, 3, '#ffffff', 0, 0.7);
      setPx(ctx, ox, oy, 3, 4, '#ffffff', 0, 0.7);
      setPx(ctx, ox, oy, 11, 11, '#ffffff', 0, 0.55);
      setPx(ctx, ox, oy, 12, 12, '#ffffff', 0, 0.55);
      break;

    case TILE.CLAY:
      fillNoise(ctx, ox, oy, ['#9aa3b2', '#8f98a7', '#a6afbe'], 380, 6);
      break;

    case TILE.GOLD_ORE:
      fillNoise(ctx, ox, oy, ['#6e747c', '#646a72', '#787f87'], 390, 8);
      for (let i = 0; i < 6; i++) {
        const gx = 2 + Math.floor(hash(i, 1, 391) * 11);
        const gy = 2 + Math.floor(hash(i, 2, 391) * 11);
        setPx(ctx, ox, oy, gx, gy, '#ffd452', 0);
        setPx(ctx, ox, oy, gx + 1, gy, '#e6b12e', 0);
        setPx(ctx, ox, oy, gx, gy + 1, '#c9931c', 0);
      }
      break;

    case TILE.QUARTZITE:
      fillNoise(ctx, ox, oy, ['#e5e2dc', '#dbd8d0', '#edeae4', '#d0cdc4'], 400, 6);
      for (let i = 0; i < 16; i++) {
        if (i % 3 === 0) setPx(ctx, ox, oy, i, (i * 2) % 16, '#c4c0b6', 0);
      }
      break;

    default:
      fillNoise(ctx, ox, oy, ['#808080', '#707070'], tileIndex, 6);
  }
}

export interface VoxelAtlas {
  colorTexture: THREE.CanvasTexture;
  emissiveTexture: THREE.CanvasTexture;
  thumbnails: Record<number, string>;
  dispose: () => void;
}

export function createVoxelAtlas(maxAnisotropy: number): VoxelAtlas {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_PX;
  canvas.height = ATLAS_PX;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, ATLAS_PX, ATLAS_PX);

  const emCanvas = document.createElement('canvas');
  emCanvas.width = ATLAS_PX;
  emCanvas.height = ATLAS_PX;
  const emCtx = emCanvas.getContext('2d')!;
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, ATLAS_PX, ATLAS_PX);

  for (let i = 0; i < 44; i++) {
    drawTile(ctx, emCtx, i);
  }

  const colorTexture = new THREE.CanvasTexture(canvas);
  colorTexture.colorSpace = THREE.SRGBColorSpace;
  colorTexture.magFilter = THREE.NearestFilter;
  colorTexture.minFilter = THREE.NearestMipmapLinearFilter;
  colorTexture.anisotropy = Math.min(8, maxAnisotropy);
  colorTexture.flipY = false; // Row 0 = top of canvas (v in [0, 1/8])
  colorTexture.needsUpdate = true;

  const emissiveTexture = new THREE.CanvasTexture(emCanvas);
  emissiveTexture.colorSpace = THREE.SRGBColorSpace;
  emissiveTexture.magFilter = THREE.NearestFilter;
  emissiveTexture.minFilter = THREE.NearestFilter;
  emissiveTexture.flipY = false;
  emissiveTexture.needsUpdate = true;

  // Render crisp isometric-style 2D block thumbnails for the hotbar & palette
  const thumbnails: Record<number, string> = {};
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = 48;
  thumbCanvas.height = 48;
  const tctx = thumbCanvas.getContext('2d')!;

  const tileCopy = (tileIdx: number) => {
    const sx = (tileIdx % ATLAS_GRID) * TILE_PX;
    const sy = Math.floor(tileIdx / ATLAS_GRID) * TILE_PX;
    const tmp = document.createElement('canvas');
    tmp.width = TILE_PX;
    tmp.height = TILE_PX;
    tmp.getContext('2d')!.drawImage(canvas, sx, sy, TILE_PX, TILE_PX, 0, 0, TILE_PX, TILE_PX);
    return tmp;
  };

  for (const rawId of Object.keys(BLOCK_DEFS)) {
    const id = Number(rawId) as BlockId;
    if (id === BLOCK.AIR) continue;
    const def = BLOCK_DEFS[id];
    tctx.clearRect(0, 0, 48, 48);
    tctx.imageSmoothingEnabled = false;

    const topImg = tileCopy(def.topTile);
    const sideImg = tileCopy(def.sideTile);

    // Isometric diamond cube centered in 48x48
    // Top face
    tctx.save();
    tctx.transform(1, 0.5, -1, 0.5, 24, 6);
    tctx.drawImage(topImg, 0, 0, 16, 16);
    tctx.restore();

    // Left face
    tctx.save();
    tctx.transform(1, 0.5, 0, 1, 8, 14);
    tctx.drawImage(sideImg, 0, 0, 16, 20);
    tctx.fillStyle = 'rgba(0,0,0,0.16)';
    tctx.fillRect(0, 0, 16, 20);
    tctx.restore();

    // Right face
    tctx.save();
    tctx.transform(1, -0.5, 0, 1, 24, 22);
    tctx.drawImage(sideImg, 0, 0, 16, 20);
    tctx.fillStyle = 'rgba(0,0,0,0.32)';
    tctx.fillRect(0, 0, 16, 20);
    tctx.restore();

    thumbnails[id] = thumbCanvas.toDataURL('image/png');
  }

  return {
    colorTexture,
    emissiveTexture,
    thumbnails,
    dispose: () => {
      colorTexture.dispose();
      emissiveTexture.dispose();
    },
  };
}
