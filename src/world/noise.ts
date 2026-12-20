/**
 * Deterministic seeded PRNG (Mulberry32) and smooth 2D/3D value noise.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class SeededNoise {
  private perm: Uint8Array;

  constructor(seed: number) {
    const rand = mulberry32(seed);
    this.perm = new Uint8Array(512);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }

  private hash2(ix: number, iz: number): number {
    return this.perm[(this.perm[ix & 255] + (iz & 255)) & 255] / 255;
  }

  private hash3(ix: number, iy: number, iz: number): number {
    return (
      this.perm[
        (this.perm[(this.perm[ix & 255] + (iy & 255)) & 255] + (iz & 255)) & 255
      ] / 255
    );
  }

  private fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
  }

  noise2D(x: number, z: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = this.fade(x - ix);
    const fz = this.fade(z - iz);

    const v00 = this.hash2(ix, iz);
    const v10 = this.hash2(ix + 1, iz);
    const v01 = this.hash2(ix, iz + 1);
    const v11 = this.hash2(ix + 1, iz + 1);

    const nx0 = this.lerp(v00, v10, fx);
    const nx1 = this.lerp(v01, v11, fx);
    return this.lerp(nx0, nx1, fz);
  }

  noise3D(x: number, y: number, z: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx = this.fade(x - ix);
    const fy = this.fade(y - iy);
    const fz = this.fade(z - iz);

    const c000 = this.hash3(ix, iy, iz);
    const c100 = this.hash3(ix + 1, iy, iz);
    const c010 = this.hash3(ix, iy + 1, iz);
    const c110 = this.hash3(ix + 1, iy + 1, iz);
    const c001 = this.hash3(ix, iy, iz + 1);
    const c101 = this.hash3(ix + 1, iy, iz + 1);
    const c011 = this.hash3(ix, iy + 1, iz + 1);
    const c111 = this.hash3(ix + 1, iy + 1, iz + 1);

    const x00 = this.lerp(c000, c100, fx);
    const x10 = this.lerp(c010, c110, fx);
    const x01 = this.lerp(c001, c101, fx);
    const x11 = this.lerp(c011, c111, fx);

    const y0 = this.lerp(x00, x10, fy);
    const y1 = this.lerp(x01, x11, fy);
    return this.lerp(y0, y1, fz);
  }

  fbm2D(x: number, z: number, octaves = 4, lacunarity = 2.0, gain = 0.5): number {
    let total = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxValue = 0;
    for (let i = 0; i < octaves; i++) {
      total += this.noise2D(x * frequency, z * frequency) * amplitude;
      maxValue += amplitude;
      amplitude *= gain;
      frequency *= lacunarity;
    }
    return total / maxValue;
  }

  ridged2D(x: number, z: number, octaves = 3): number {
    let total = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxValue = 0;
    for (let i = 0; i < octaves; i++) {
      const n = this.noise2D(x * frequency, z * frequency);
      const ridge = 1 - Math.abs(n * 2 - 1);
      total += ridge * ridge * amplitude;
      maxValue += amplitude;
      amplitude *= 0.5;
      frequency *= 2.1;
    }
    return total / maxValue;
  }
}

export function hashCoords(x: number, z: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
