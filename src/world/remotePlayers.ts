import * as THREE from 'three';

function createNameSprite(name: string, colorHex: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 56;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 56);

  ctx.font = 'bold 26px "DM Sans", system-ui, sans-serif';
  const tw = Math.min(232, ctx.measureText(name).width + 26);
  const rx = (256 - tw) / 2;

  ctx.fillStyle = 'rgba(10, 14, 20, 0.78)';
  ctx.fillRect(rx, 10, tw, 36);
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(rx, 10, tw, 36);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 29);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.9, 0.42, 1);
  return sprite;
}

export interface RemotePlayerActor {
  id: string;
  username: string;
  group: THREE.Group;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  nameSprite: THREE.Sprite;
  targetPos: THREE.Vector3;
  targetYaw: number;
  walkPhase: number;
  dispose: () => void;
}

export function createRemotePlayerActor(
  id: string,
  username: string,
  avatarColor: string,
): RemotePlayerActor {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const mkMat = (hex: string, roughness = 0.84) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness: 0.05 });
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

  const skinMat = mkMat('#dfba99');
  const tunicMat = mkMat(avatarColor || '#3b82f6');
  const pantsMat = mkMat('#2d3748');
  const hairMat = mkMat('#3c2b21');
  const eyeMat = mkMat('#111827');

  const legL = mkBox(0.22, 0.62, 0.24, pantsMat);
  legL.position.set(-0.13, 0.31, 0);
  const legR = mkBox(0.22, 0.62, 0.24, pantsMat);
  legR.position.set(0.13, 0.31, 0);

  const torso = mkBox(0.52, 0.64, 0.3, tunicMat);
  torso.position.set(0, 0.94, 0);

  const armL = mkBox(0.18, 0.56, 0.2, tunicMat);
  armL.position.set(-0.35, 0.94, 0);
  const armR = mkBox(0.18, 0.56, 0.2, tunicMat);
  armR.position.set(0.35, 0.94, 0);

  const head = mkBox(0.46, 0.46, 0.46, skinMat);
  head.position.set(0, 1.49, 0);

  const hair = mkBox(0.48, 0.16, 0.48, hairMat);
  hair.position.set(0, 1.66, -0.02);

  const eyeL = mkBox(0.08, 0.08, 0.04, eyeMat);
  eyeL.position.set(-0.1, 1.5, -0.23);
  const eyeR = mkBox(0.08, 0.08, 0.04, eyeMat);
  eyeR.position.set(0.1, 1.5, -0.23);

  const nameSprite = createNameSprite(username, avatarColor || '#f3d078');
  nameSprite.position.set(0, 2.25, 0);

  group.add(legL, legR, torso, armL, armR, head, hair, eyeL, eyeR, nameSprite);

  return {
    id,
    username,
    group,
    armL,
    armR,
    legL,
    legR,
    nameSprite,
    targetPos: new THREE.Vector3(0.5, 16, 12.5),
    targetYaw: 0,
    walkPhase: 0,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      (nameSprite.material as THREE.SpriteMaterial).map?.dispose();
      nameSprite.material.dispose();
    },
  };
}
