import { BLOCK, type BlockId } from './blocks';
import type { BiomeId } from './biomes';
import { hashCoords } from './noise';

export interface VoxelSetter {
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  set: (x: number, y: number, z: number, id: BlockId) => void;
  get: (x: number, y: number, z: number) => BlockId;
  getSurfaceY: (x: number, z: number) => number;
}

function fillBox(
  v: VoxelSetter,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  id: BlockId,
) {
  for (let y = y0; y <= y1; y++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        v.set(x, y, z, id);
      }
    }
  }
}

export function placeTree(
  v: VoxelSetter,
  x: number,
  y: number,
  z: number,
  style: 'oak' | 'azure' | 'spruce' | 'cherry' | 'palm' | 'charred',
  seed: number,
) {
  const hRand = hashCoords(x, z, seed + 17);

  if (style === 'oak' || style === 'azure') {
    const trunkH = 4 + Math.floor(hRand * 3);
    const leaves = style === 'azure' ? BLOCK.AZURE_LEAVES : BLOCK.OAK_LEAVES;
    for (let dy = 0; dy < trunkH; dy++) v.set(x, y + dy, z, BLOCK.SOFTWOOD_LOG);
    for (let dy = -2; dy <= 2; dy++) {
      const r = dy >= 2 ? 1 : dy === -2 ? 1 : 2;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) === r && Math.abs(dz) === r && hashCoords(x + dx, z + dz, seed + dy) > 0.35) {
            continue;
          }
          const ly = y + trunkH + dy;
          if (v.get(x + dx, ly, z + dz) === BLOCK.AIR) {
            v.set(x + dx, ly, z + dz, leaves);
          }
        }
      }
    }
    return;
  }

  if (style === 'spruce') {
    const trunkH = 6 + Math.floor(hRand * 4);
    for (let dy = 0; dy < trunkH; dy++) v.set(x, y + dy, z, BLOCK.SPRUCE_LOG);
    for (let layer = 0; layer < 4; layer++) {
      const ly = y + trunkH - 1 - layer;
      const r = layer === 0 ? 0 : layer === 1 ? 1 : layer === 2 ? 2 : 2;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (r === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
          if (v.get(x + dx, ly, z + dz) === BLOCK.AIR) {
            v.set(x + dx, ly, z + dz, BLOCK.PINE_LEAVES);
          }
        }
      }
    }
    v.set(x, y + trunkH, z, BLOCK.PINE_LEAVES);
    v.set(x, y + trunkH + 1, z, BLOCK.SNOW);
    return;
  }

  if (style === 'cherry') {
    const trunkH = 5 + Math.floor(hRand * 2);
    const leanX = hRand > 0.5 ? 1 : -1;
    for (let dy = 0; dy < trunkH; dy++) {
      const cx = dy >= 3 ? x + leanX : x;
      v.set(cx, y + dy, z, BLOCK.CHERRY_LOG);
    }
    const topX = x + leanX;
    for (let dy = -1; dy <= 2; dy++) {
      const r = dy === 2 ? 2 : dy === -1 ? 2 : 3;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const d = dx * dx + dz * dz;
          if (d > r * r + 1) continue;
          if (dy === -1 && hashCoords(topX + dx, z + dz, seed + 51) > 0.55) continue;
          if (v.get(topX + dx, y + trunkH + dy, z + dz) === BLOCK.AIR) {
            v.set(topX + dx, y + trunkH + dy, z + dz, BLOCK.CHERRY_LEAVES);
          }
        }
      }
    }
    return;
  }

  if (style === 'palm') {
    const trunkH = 5 + Math.floor(hRand * 3);
    for (let dy = 0; dy < trunkH; dy++) v.set(x, y + dy, z, BLOCK.SOFTWOOD_LOG);
    const topY = y + trunkH;
    v.set(x, topY, z, BLOCK.OAK_LEAVES);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dz] of dirs) {
      v.set(x + dx, topY, z + dz, BLOCK.OAK_LEAVES);
      v.set(x + dx * 2, topY, z + dz * 2, BLOCK.OAK_LEAVES);
      v.set(x + dx * 2, topY - 1, z + dz * 2, BLOCK.OAK_LEAVES);
    }
    return;
  }

  if (style === 'charred') {
    const h = 3 + Math.floor(hRand * 5);
    for (let dy = 0; dy < h; dy++) v.set(x, y + dy, z, BLOCK.BASALT);
    if (h > 4) {
      v.set(x + 1, y + h - 2, z, BLOCK.BASALT);
      v.set(x - 1, y + h - 1, z, BLOCK.ASH);
    }
  }
}

/**
 * Generates authentic Hytale/Minecraft inspired architectural landmarks flush on the terrain.
 */
export function placeBiomeLandmark(v: VoxelSetter, biome: BiomeId, cx: number, cz: number) {
  const groundY = Math.max(v.getSurfaceY(cx, cz), 13);

  // Level a small foundation pad underneath so structures never float
  const padFoundation = (rx: number, rz: number, mat: BlockId) => {
    for (let dz = -rz; dz <= rz; dz++) {
      for (let dx = -rx; dx <= rx; dx++) {
        const top = v.getSurfaceY(cx + dx, cz + dz);
        for (let y = Math.min(top, groundY - 4); y <= groundY; y++) {
          v.set(cx + dx, y, cz + dz, mat);
        }
        // Clear space directly above the pad
        for (let y = groundY + 1; y <= groundY + 14; y++) {
          v.set(cx + dx, y, cz + dz, BLOCK.AIR);
        }
      }
    }
  };

  if (biome === 'emerald_grove') {
    // Kweebec treetop cottage + adjacent azure treehouse bridge
    padFoundation(5, 5, BLOCK.LIMESTONE);
    fillBox(v, cx - 3, groundY + 1, cz - 3, cx + 3, groundY + 1, cz + 3, BLOCK.SOFTWOOD_PLANKS);
    // Stone corner pillars
    for (const [ox, oz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      fillBox(v, cx + ox, groundY + 1, cz + oz, cx + ox, groundY + 5, cz + oz, BLOCK.SOFTWOOD_LOG);
    }
    // Cottage walls with windows
    for (let y = groundY + 2; y <= groundY + 4; y++) {
      for (let d = -2; d <= 2; d++) {
        v.set(cx + d, y, cz - 3, y === groundY + 3 && Math.abs(d) <= 1 ? BLOCK.GLASS : BLOCK.SOFTWOOD_PLANKS);
        v.set(cx + d, y, cz + 3, y === groundY + 3 && Math.abs(d) === 0 ? BLOCK.AIR : BLOCK.SOFTWOOD_PLANKS);
        v.set(cx - 3, y, cz + d, y === groundY + 3 && Math.abs(d) <= 1 ? BLOCK.GLASS : BLOCK.SOFTWOOD_PLANKS);
        v.set(cx + 3, y, cz + d, y === groundY + 3 && Math.abs(d) <= 1 ? BLOCK.GLASS : BLOCK.SOFTWOOD_PLANKS);
      }
    }
    // Front door arch + lanterns
    v.set(cx, groundY + 2, cz + 3, BLOCK.AIR);
    v.set(cx, groundY + 3, cz + 3, BLOCK.AIR);
    v.set(cx - 1, groundY + 4, cz + 4, BLOCK.LANTERN);
    v.set(cx + 1, groundY + 4, cz + 4, BLOCK.LANTERN);
    // Interior lantern
    v.set(cx, groundY + 4, cz, BLOCK.LANTERN);

    // Pitched Kweebec thatch roof with overhanging eaves
    for (let step = 0; step <= 4; step++) {
      const y = groundY + 5 + step;
      for (let dx = -4; dx <= 4; dx++) {
        v.set(cx + dx, y, cz - 4 + step, BLOCK.THATCH_ROOF);
        v.set(cx + dx, y, cz + 4 - step, BLOCK.THATCH_ROOF);
      }
    }
    // Living mossy vines & azure blossoms on roof edge
    v.set(cx - 4, groundY + 4, cz + 3, BLOCK.OAK_LEAVES);
    v.set(cx - 4, groundY + 3, cz + 3, BLOCK.OAK_LEAVES);
    v.set(cx + 4, groundY + 4, cz - 2, BLOCK.AZURE_LEAVES);
    v.set(cx + 4, groundY + 3, cz - 2, BLOCK.AZURE_LEAVES);
    return;
  }

  if (biome === 'howling_sands') {
    // Feran sandstone oasis pavilion with terracotta arches
    padFoundation(5, 5, BLOCK.SANDSTONE_BRICK);
    fillBox(v, cx - 4, groundY, cz - 4, cx + 4, groundY, cz + 4, BLOCK.SANDSTONE_BRICK);
    // Decorative oasis pool at center
    fillBox(v, cx - 1, groundY, cz - 1, cx + 1, groundY, cz + 1, BLOCK.WATER);
    // Pillars
    for (const [ox, oz] of [[-4, -4], [4, -4], [-4, 4], [4, 4], [0, -4], [-4, 0], [4, 0]]) {
      fillBox(v, cx + ox, groundY + 1, cz + oz, cx + ox, groundY + 5, cz + oz, BLOCK.SANDSTONE_BRICK);
    }
    // Terracotta banded frieze
    for (let d = -4; d <= 4; d++) {
      v.set(cx + d, groundY + 5, cz - 4, BLOCK.TERRACOTTA_ORANGE);
      v.set(cx + d, groundY + 5, cz + 4, BLOCK.TERRACOTTA_ORANGE);
      v.set(cx - 4, groundY + 5, cz + d, BLOCK.TERRACOTTA_RED);
      v.set(cx + 4, groundY + 5, cz + d, BLOCK.TERRACOTTA_RED);
    }
    // Canopy roof with central skylight opening
    fillBox(v, cx - 4, groundY + 6, cz - 4, cx + 4, groundY + 6, cz + 4, BLOCK.TERRACOTTA_YELLOW);
    fillBox(v, cx - 2, groundY + 6, cz - 2, cx + 2, groundY + 6, cz + 2, BLOCK.AIR);
    // Hanging Feran lanterns
    for (const [ox, oz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      v.set(cx + ox, groundY + 4, cz + oz, BLOCK.LANTERN);
    }
    return;
  }

  if (biome === 'whisperfrost') {
    // Outlander timber lodge on cobblestone base with steep shingle roof
    padFoundation(5, 5, BLOCK.COBBLESTONE);
    fillBox(v, cx - 3, groundY + 1, cz - 3, cx + 3, groundY + 1, cz + 3, BLOCK.COBBLESTONE);
    // Spruce log corners & beams
    for (const [ox, oz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) {
      fillBox(v, cx + ox, groundY + 1, cz + oz, cx + ox, groundY + 5, cz + oz, BLOCK.SPRUCE_LOG);
    }
    // Timber walls
    for (let y = groundY + 2; y <= groundY + 4; y++) {
      for (let d = -2; d <= 2; d++) {
        v.set(cx + d, y, cz - 3, y === groundY + 3 && Math.abs(d) <= 1 ? BLOCK.GLASS : BLOCK.SPRUCE_PLANKS);
        v.set(cx + d, y, cz + 3, BLOCK.SPRUCE_PLANKS);
        v.set(cx - 3, y, cz + d, y === groundY + 3 && d === 0 ? BLOCK.GLASS : BLOCK.SPRUCE_PLANKS);
        v.set(cx + 3, y, cz + d, y === groundY + 3 && d === 0 ? BLOCK.GLASS : BLOCK.SPRUCE_PLANKS);
      }
    }
    // Doorway & hearth light
    v.set(cx, groundY + 2, cz + 3, BLOCK.AIR);
    v.set(cx, groundY + 3, cz + 3, BLOCK.AIR);
    v.set(cx - 1, groundY + 4, cz + 4, BLOCK.LANTERN);
    v.set(cx + 1, groundY + 4, cz + 4, BLOCK.LANTERN);
    v.set(cx, groundY + 2, cz - 1, BLOCK.LANTERN);

    // Steep shingle roof + snow caps
    for (let step = 0; step <= 4; step++) {
      const y = groundY + 5 + step;
      for (let dx = -4; dx <= 4; dx++) {
        v.set(cx + dx, y, cz - 4 + step, BLOCK.SHINGLE_ROOF);
        v.set(cx + dx, y, cz + 4 - step, BLOCK.SHINGLE_ROOF);
        if (step < 3) {
          v.set(cx + dx, y + 1, cz - 4 + step, BLOCK.SNOW);
        }
      }
    }
    // Stone chimney
    fillBox(v, cx + 2, groundY + 5, cz - 2, cx + 2, groundY + 11, cz - 2, BLOCK.COBBLESTONE);
    v.set(cx + 2, groundY + 11, cz - 2, BLOCK.LANTERN);
    return;
  }

  if (biome === 'devastated_lands') {
    // Trork watchtower & palisade camp
    padFoundation(5, 5, BLOCK.BASALT);
    // Corner heavy dark timber legs
    for (const [ox, oz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      fillBox(v, cx + ox, groundY + 1, cz + oz, cx + ox, groundY + 9, cz + oz, BLOCK.DARK_TIMBER);
    }
    // Lower stone bunker walls
    for (let y = groundY + 1; y <= groundY + 3; y++) {
      for (let d = -2; d <= 2; d++) {
        v.set(cx + d, y, cz - 2, BLOCK.DEEPSLATE);
        v.set(cx + d, y, cz + 2, Math.abs(d) === 0 && y <= groundY + 2 ? BLOCK.AIR : BLOCK.DEEPSLATE);
        v.set(cx - 2, y, cz + d, BLOCK.DEEPSLATE);
        v.set(cx + 2, y, cz + d, BLOCK.DEEPSLATE);
      }
    }
    // Upper platform & battlements
    fillBox(v, cx - 3, groundY + 6, cz - 3, cx + 3, groundY + 6, cz + 3, BLOCK.DARK_TIMBER);
    for (let d = -3; d <= 3; d += 2) {
      v.set(cx + d, groundY + 7, cz - 3, BLOCK.COBBLESTONE);
      v.set(cx + d, groundY + 7, cz + 3, BLOCK.COBBLESTONE);
      v.set(cx - 3, groundY + 7, cz + d, BLOCK.COBBLESTONE);
      v.set(cx + 3, groundY + 7, cz + d, BLOCK.COBBLESTONE);
    }
    // Signal magma brazier at peak
    fillBox(v, cx - 1, groundY + 7, cz - 1, cx + 1, groundY + 7, cz + 1, BLOCK.BASALT);
    v.set(cx, groundY + 8, cz, BLOCK.MAGMA);
    v.set(cx, groundY + 9, cz, BLOCK.LANTERN);
    // Flanking rough spikes/barricades
    for (const [ox, oz] of [[-5, 3], [-4, 4], [4, 4], [5, 3], [-5, -3], [5, -3]]) {
      fillBox(v, cx + ox, groundY + 1, cz + oz, cx + ox, groundY + 3, cz + oz, BLOCK.DARK_TIMBER);
    }
    return;
  }

  if (biome === 'cherry_grove') {
    // Serene Cherry wood shrine gate (Torii-inspired) + quartz garden deck
    padFoundation(5, 5, BLOCK.QUARTZITE);
    fillBox(v, cx - 4, groundY, cz - 4, cx + 4, groundY, cz + 4, BLOCK.QUARTZITE);
    fillBox(v, cx - 2, groundY, cz - 2, cx + 2, groundY, cz + 2, BLOCK.WATER);
    // Arched bridge across center
    for (let dx = -3; dx <= 3; dx++) {
      const arch = Math.abs(dx) <= 1 ? 1 : 0;
      v.set(cx + dx, groundY + arch, cz - 1, BLOCK.CHERRY_PLANKS);
      v.set(cx + dx, groundY + arch, cz, BLOCK.CHERRY_PLANKS);
      v.set(cx + dx, groundY + arch, cz + 1, BLOCK.CHERRY_PLANKS);
    }
    // Grand cherry gate pillars
    fillBox(v, cx - 3, groundY + 1, cz + 3, cx - 3, groundY + 6, cz + 3, BLOCK.CHERRY_LOG);
    fillBox(v, cx + 3, groundY + 1, cz + 3, cx + 3, groundY + 6, cz + 3, BLOCK.CHERRY_LOG);
    fillBox(v, cx - 5, groundY + 6, cz + 3, cx + 5, groundY + 6, cz + 3, BLOCK.DARK_TIMBER);
    fillBox(v, cx - 4, groundY + 5, cz + 3, cx + 4, groundY + 5, cz + 3, BLOCK.CHERRY_PLANKS);
    v.set(cx - 4, groundY + 4, cz + 3, BLOCK.LANTERN);
    v.set(cx + 4, groundY + 4, cz + 3, BLOCK.LANTERN);
    return;
  }

  // lush_deep_dark — Ancient City Sculk Portal + Lush Glow Berry arches
  padFoundation(6, 5, BLOCK.DEEPSLATE);
  fillBox(v, cx - 5, groundY, cz - 4, cx + 5, groundY, cz + 4, BLOCK.DEEPSLATE);
  // Lush moss border
  for (let d = -5; d <= 5; d++) {
    v.set(cx + d, groundY, cz - 4, BLOCK.MOSS);
    v.set(cx + d, groundY, cz + 4, BLOCK.MOSS);
  }
  // Portal frame with glowing sculk veins
  fillBox(v, cx - 4, groundY + 1, cz, cx - 4, groundY + 7, cz, BLOCK.DEEPSLATE);
  fillBox(v, cx + 4, groundY + 1, cz, cx + 4, groundY + 7, cz, BLOCK.DEEPSLATE);
  fillBox(v, cx - 5, groundY + 7, cz, cx + 5, groundY + 7, cz, BLOCK.DEEPSLATE);
  fillBox(v, cx - 3, groundY + 1, cz, cx + 3, groundY + 1, cz, BLOCK.SCULK);
  fillBox(v, cx - 3, groundY + 6, cz, cx + 3, groundY + 6, cz, BLOCK.SCULK);
  fillBox(v, cx - 3, groundY + 2, cz, cx - 3, groundY + 5, cz, BLOCK.SCULK);
  fillBox(v, cx + 3, groundY + 2, cz, cx + 3, groundY + 5, cz, BLOCK.SCULK);
  // Warm glow-berry pillars contrasting with cool cyan sculk
  for (const [ox, oz] of [[-5, 3], [5, 3], [-5, -3], [5, -3]]) {
    fillBox(v, cx + ox, groundY + 1, cz + oz, cx + ox, groundY + 4, cz + oz, BLOCK.MOSS);
    v.set(cx + ox, groundY + 5, cz + oz, BLOCK.GLOW_BERRY);
  }
}
