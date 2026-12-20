import * as THREE from 'three';
import type { NpcDefinition } from './rpg';

function makeMarkerSprite(symbol: '!' | '?', bgHex: string, fgHex: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);

  // Clean dark-outlined diamond badge for high visibility
  ctx.save();
  ctx.translate(32, 32);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = bgHex;
  ctx.strokeStyle = '#11161c';
  ctx.lineWidth = 4;
  ctx.fillRect(-18, -18, 36, 36);
  ctx.strokeRect(-18, -18, 36, 36);
  ctx.restore();

  ctx.font = 'bold 34px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fgHex;
  ctx.fillText(symbol, 32, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.65, 0.65, 1);
  return sprite;
}

export interface NpcActor {
  def: NpcDefinition;
  group: THREE.Group;
  head: THREE.Group;
  markerAvailable: THREE.Sprite;
  markerReady: THREE.Sprite;
  worldX: number;
  worldY: number;
  worldZ: number;
  dispose: () => void;
}

/**
 * Builds a composite multi-part 3D voxel character (9-12 parts) pivoted cleanly at bottom-center (y = 0).
 */
export function buildNpcActor(def: NpcDefinition): NpcActor {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const mkMat = (hex: string, roughness = 0.85, metalness = 0.05) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
    mats.push(m);
    return m;
  };
  const mkBox = (w: number, h: number, d: number, mat: THREE.Material) => {
    const g = new THREE.BoxGeometry(w, h, d);
    geos.push(g);
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const skinMat = mkMat(def.palette.skin, 0.82);
  const tunicMat = mkMat(def.palette.tunic, 0.88);
  const accentMat = mkMat(def.palette.accent, 0.55, 0.25);
  const hatMat = mkMat(def.palette.hairOrHat, 0.9);
  const darkMat = mkMat('#1f1e22', 0.9);
  const bootMat = mkMat('#3c2b21', 0.9);

  // Legs / boots (resting flush at y = 0)
  const legL = mkBox(0.22, 0.52, 0.24, bootMat);
  legL.position.set(-0.14, 0.26, 0);
  const legR = mkBox(0.22, 0.52, 0.24, bootMat);
  legR.position.set(0.14, 0.26, 0);
  group.add(legL, legR);

  // Torso tunic
  const torso = mkBox(0.56, 0.68, 0.34, tunicMat);
  torso.position.set(0, 0.86, 0);
  group.add(torso);

  // Belt / sash accent
  const belt = mkBox(0.6, 0.12, 0.38, accentMat);
  belt.position.set(0, 0.62, 0);
  group.add(belt);

  // Arms
  const armL = mkBox(0.18, 0.56, 0.2, tunicMat);
  armL.position.set(-0.38, 0.86, 0);
  armL.rotation.z = 0.08;
  const armR = mkBox(0.18, 0.56, 0.2, tunicMat);
  armR.position.set(0.38, 0.86, 0);
  armR.rotation.z = -0.08;
  group.add(armL, armR);

  // Staff / Lantern prop in right hand
  const staff = mkBox(0.08, 1.45, 0.08, bootMat);
  staff.position.set(0.48, 0.86, 0.14);
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffdf85',
    emissive: '#ffb84d',
    emissiveIntensity: 1.6,
    roughness: 0.3,
  });
  mats.push(lanternGlowMat);
  const knob = mkBox(0.18, 0.18, 0.18, def.style === 'artisan' ? accentMat : lanternGlowMat);
  knob.position.set(0.48, 1.62, 0.14);
  group.add(staff, knob);

  // Head group (pivoted at neck for smooth look-at)
  const head = new THREE.Group();
  head.position.set(0, 1.24, 0);
  const skull = mkBox(0.46, 0.44, 0.46, skinMat);
  skull.position.set(0, 0.22, 0);
  head.add(skull);

  // Expressive eyes
  const eyeL = mkBox(0.08, 0.09, 0.04, darkMat);
  eyeL.position.set(-0.1, 0.24, 0.23);
  const eyeR = mkBox(0.08, 0.09, 0.04, darkMat);
  eyeR.position.set(0.1, 0.24, 0.23);
  head.add(eyeL, eyeR);

  // Distinct faction headgear
  if (def.style === 'kweebec') {
    const crown = mkBox(0.58, 0.18, 0.58, hatMat);
    crown.position.set(0, 0.48, 0);
    const leafTop = mkBox(0.32, 0.2, 0.32, tunicMat);
    leafTop.position.set(0, 0.62, 0);
    head.add(crown, leafTop);
  } else if (def.style === 'feran') {
    const earL = mkBox(0.14, 0.3, 0.12, hatMat);
    earL.position.set(-0.2, 0.52, -0.02);
    earL.rotation.z = 0.22;
    const earR = mkBox(0.14, 0.3, 0.12, hatMat);
    earR.position.set(0.2, 0.52, -0.02);
    earR.rotation.z = -0.22;
    const scarf = mkBox(0.52, 0.14, 0.5, accentMat);
    scarf.position.set(0, 0.05, 0);
    head.add(earL, earR, scarf);
  } else if (def.style === 'outlander') {
    const hood = mkBox(0.54, 0.22, 0.54, hatMat);
    hood.position.set(0, 0.44, -0.03);
    const furTrim = mkBox(0.58, 0.1, 0.44, accentMat);
    furTrim.position.set(0, 0.06, 0.04);
    head.add(hood, furTrim);
  } else {
    // Artisan bandana / goggles
    const hair = mkBox(0.5, 0.18, 0.5, hatMat);
    hair.position.set(0, 0.44, -0.02);
    const goggle = mkBox(0.42, 0.1, 0.08, accentMat);
    goggle.position.set(0, 0.38, 0.24);
    head.add(hair, goggle);
  }
  group.add(head);

  // Quest indicator sprites
  const markerAvailable = makeMarkerSprite('!', '#f3d078', '#141920');
  markerAvailable.position.set(0, 2.38, 0);
  markerAvailable.visible = false;

  const markerReady = makeMarkerSprite('?', '#52e0b6', '#0d1a16');
  markerReady.position.set(0, 2.38, 0);
  markerReady.visible = false;

  group.add(markerAvailable, markerReady);

  return {
    def,
    group,
    head,
    markerAvailable,
    markerReady,
    worldX: 0,
    worldY: 0,
    worldZ: 0,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      (markerAvailable.material as THREE.SpriteMaterial).map?.dispose();
      markerAvailable.material.dispose();
      (markerReady.material as THREE.SpriteMaterial).map?.dispose();
      markerReady.material.dispose();
    },
  };
}
