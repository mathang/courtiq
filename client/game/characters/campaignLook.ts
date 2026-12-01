import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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
  const parts: THREE.BufferGeometry[] = [];
  const crown = new THREE.SphereGeometry(1,48,22,0,2*Math.PI,0,Math.PI/2);
  const positions = crown.attributes.position;
  const uv = crown.attributes.uv;
  for (let i=0;i<positions.count;i++) {
    const a=uv.getX(i)*2*Math.PI, t=1-uv.getY(i);
    const front=Math.cos(a), side=Math.sin(a);
    const polar=t*(1.27+.32*(1-front)+.12*Math.abs(side));
    const fuzz=curls ? .0015*(Math.sin(a*18+3*t)+Math.sin(83*t+5*Math.cos(a*5))) : 0;
    const lift=style==='high' ? .030 : style==='swept' ? .012+.013*front : 0;
    positions.setXYZ(i,
      side*Math.sin(polar)*(.090+fuzz)+(style==='swept' ? .014*(1-t) : 0),
      1.725+Math.cos(polar)*(.102+fuzz+lift),
      -.013+front*Math.sin(polar)*(.105+fuzz));
  }
  crown.computeVertexNormals(); parts.push(crown);
  if (tied) {
    const braids=style==='braid' ? [-1,1] : [0];
    for(const group of braids) for(let lock=0;lock<3;lock++) {
      const points=[];
      for(let i=0;i<=18;i++) {
        const t=i/18, a=t*11+lock*2*Math.PI/3, radius=.013*(1-.7*t);
        points.push(new THREE.Vector3(group*(.057-.008*t)+Math.cos(a)*radius,
          1.736-t*.135, -.095-.071*t+Math.sin(a)*radius));
      }
      parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),20,.010,6,false));
    }
  }
  const combined=mergeGeometries(parts)!;
  parts.forEach(part=>part.dispose());
  const hair=new THREE.Mesh(combined,new THREE.MeshStandardMaterial({color:colour,roughness:.86}));
  hair.castShadow=true;
  avatar.add(hair);
  avatar.updateWorldMatrix(true,true);
  head.attach(hair);
  return hair;
}
