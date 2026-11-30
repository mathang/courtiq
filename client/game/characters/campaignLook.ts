import * as THREE from 'three';

export interface CampaignLook {
  shoes?: string;
  jersey?: string;
  hair?: string;
}

export function sameLook(a: CampaignLook, b: CampaignLook): boolean {
  return a.shoes === b.shoes && a.jersey === b.jersey && a.hair === b.hair;
}

/** Attach a new silhouette in the model's bind pose, then let the head bone carry it. */
export function addHairStyle(avatar: THREE.Object3D, colour: string): THREE.Mesh | null {
  const head = avatar.getObjectByName('Head');
  if (!head) return null;
  
  const tint = new THREE.Color(colour);
  const style = tint.getHex() % 3;
  const parts = style === 0 ? 7 : style === 1 ? 2 : 5;
  const geometry = new THREE.SphereGeometry(1, 12, 8);
  const material = new THREE.MeshStandardMaterial({ color: tint, roughness: .91 });
  const hair = new THREE.InstancedMesh(geometry, material, parts);
  const strand = new THREE.Object3D();
  for (let i = 0; i < parts; i++) {
    const t = i / (parts - 1);
    if (style === 0) {
      strand.position.set(0, 1.855 + .025 * Math.sin(t * Math.PI), .086 - .18 * t);
      strand.scale.set(.033, .072, .035);
    } else if (style === 1) {
      strand.position.set(i === 0 ? -.09 : .09, 1.87, -.04);
      strand.scale.set(.065, .071, .062);
    } else {
      strand.position.set(-.074 + t * .148, 1.852 + .022 * Math.sin(t * Math.PI), -.008);
      strand.scale.set(.031, .048, .10);
    }
    strand.updateMatrix();
    hair.setMatrixAt(i, strand.matrix);
  }
  hair.castShadow = true;
  avatar.add(hair);
  avatar.updateWorldMatrix(true, true);
  head.attach(hair);
  return hair;
}
