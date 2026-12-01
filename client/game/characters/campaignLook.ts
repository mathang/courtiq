import * as THREE from 'three';
import { COSMETICS, type CampaignProgress, type RewardHair } from '../../../shared/campaign/progression';
import type { JerseyPattern, PlayerProfile } from '../../../shared/config/playerProfile';
import type { RivalHair } from '../../../shared/config/rivalAppearance';

export interface CampaignLook {
  shoes?: string;
  jersey?: string;
  jerseyPattern?: JerseyPattern;
  hair?: string;
  hairStyle?: RivalHair;
  rewardHair?: RewardHair;
  shorts?: string;
  headband?: string;
  armSleeve?: string;
  skin?: string;
  trim?: string;
  jerseyNumber?: number;
  heightScale?: number;
}

export function sameLook(a: CampaignLook, b: CampaignLook): boolean {
  return a.shoes === b.shoes && a.jersey === b.jersey && a.jerseyPattern === b.jerseyPattern && a.hair === b.hair
    && a.hairStyle === b.hairStyle && a.rewardHair === b.rewardHair
    && a.shorts === b.shorts && a.headband === b.headband && a.armSleeve === b.armSleeve
    && a.skin === b.skin && a.trim === b.trim
    && a.jerseyNumber === b.jerseyNumber && a.heightScale === b.heightScale;
}

export function playerLook(profile: PlayerProfile, equipped: CampaignProgress['equipped']): CampaignLook {
  const gear = (slot: keyof CampaignProgress['equipped']) => COSMETICS.find(item => item.id === equipped[slot]);
  const hair = gear('hair');
  const jersey = gear('jersey');
  return {
    hair: hair?.colour ?? (profile.hair || undefined),
    hairStyle: hair ? undefined : profile.hairStyle || undefined,
    rewardHair: hair?.rewardHair,
    jersey: jersey?.colour ?? (profile.jersey || undefined),
    jerseyPattern: jersey ? undefined : profile.jerseyPattern || undefined,
    shorts: profile.shorts || undefined,
    shoes: gear('shoes')?.colour ?? (profile.shoes || undefined),
    headband: profile.headband || undefined,
    armSleeve: profile.armSleeve || undefined,
    jerseyNumber: profile.jerseyNumber ?? undefined,
  };
}

/** Attach the earned silhouette to the same head bone that carries the standard hair. */
export function addRewardHair(avatar: THREE.Object3D, colour: string, style: RewardHair): THREE.Mesh | null {
  const head = avatar.getObjectByName('Head');
  if (!head) return null;
  
  const tint = new THREE.Color(colour);
  const parts = style === 'hawk' ? 7 : style === 'puffs' ? 2 : 5;
  const geometry = new THREE.SphereGeometry(1, 12, 8);
  const material = new THREE.MeshStandardMaterial({ color: tint, roughness: .91 });
  const hair = new THREE.InstancedMesh(geometry, material, parts);
  const strand = new THREE.Object3D();
  for (let i = 0; i < parts; i++) {
    const t = i / (parts - 1);
    if (style === 'hawk') {
      strand.position.set(0, 1.855 + .025 * Math.sin(t * Math.PI), .086 - .18 * t);
      strand.scale.set(.033, .072, .035);
    } else if (style === 'puffs') {
      strand.position.set(i === 0 ? -.095 : .095, 1.903, -.031);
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

/** Shapes for the illustrated campaign rivals, projected onto the same rig as the selectable athletes. */
export function addRosterHair(avatar: THREE.Object3D, colour: string, style: RivalHair): THREE.Mesh | null {
  const head = avatar.getObjectByName('Head');
  if (!head || style === 'bald') return null;

  const curls = style === 'curl' || style === 'high';
  const tied = style === 'braid' || style === 'tied';
  const joints = curls ? 28 : tied ? 12 : style === 'swept' ? 8 : 6;
  const geometry = new THREE.SphereGeometry(1, 12, 8);
  const hair = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color: colour, roughness: .92 }), joints);
  const strand = new THREE.Object3D();
  strand.position.set(0, 1.775, -.010);
  strand.scale.set(.114, style === 'crop' ? .050 : .090, .104);
  strand.updateMatrix();
  hair.setMatrixAt(0, strand.matrix);

  for (let i = 1; i < joints; i++) {
    if (curls) {
      const angle = i * 2.4;
      const r = .025 + .065 * Math.sqrt(i / joints);
      const lift = style === 'high' ? .04 : 0;
      strand.position.set(Math.cos(angle) * r, 1.836 + lift - r * .22, -.013 + Math.sin(angle) * r);
      strand.scale.set(.038, .037, .036);
    } else if (tied) {
      const braid = (i - 1) % 2 === 0 ? -1 : 1;
      const step = Math.floor((i - 1) / 2);
      strand.position.set(style === 'braid' ? braid * (.081 - .006 * step) : braid * .014, 1.752 - step * .028, -.102 - step * .012);
      strand.scale.set(.023, .035, .026);
    } else {
      const sweep = style === 'swept';
      const x = (i / joints - .5) * .162;
      strand.position.set(x, 1.809 + .022 * Math.cos(x * 12), sweep ? -.018 : .004);
      strand.rotation.z = sweep ? -.32 : -.15;
      strand.scale.set(.031, sweep ? .044 : .025, .078 - .2 * Math.abs(x));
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
