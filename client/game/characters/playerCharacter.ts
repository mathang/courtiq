import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { PlayerSimState } from "../../../shared/rules/matchStateMachine";
import { PlayerSlot } from "../../../shared/rules/possession";
import { getAirPose } from "../../../shared/rules/streetMoves";
import {
  APPEARANCE_PRESETS,
  LegacyPlayerCharacter3D,
} from "./legacyPlayerCharacter";
import { poseCampaignBody, type CampaignStunt } from '../animation/campaignDunk';
import { addRewardHair, addRosterHair, type CampaignLook } from './campaignLook';
import { StreetballRig } from "./streetballRig";
import { smoothMotion } from "../../../shared/rules/motionCurves";
import { characterForAppearance, normaliseAppearancePreset, paletteForAppearance } from "../../../shared/config/appearance";
export { APPEARANCE_PRESETS } from "./legacyPlayerCharacter";
export type { AppearancePresetOption } from "./legacyPlayerCharacter";

const sharedAssets = new Map<string, Promise<GLTF>>();
function loadAsset(url: string): Promise<GLTF> {
  let asset = sharedAssets.get(url);
  if (!asset) {
    asset = new GLTFLoader().loadAsync(url).catch(error => {
      sharedAssets.delete(url);
      throw error;
    });
    sharedAssets.set(url, asset);
  }
  return asset;
}
export interface PlayerRenderParams {
  sim: PlayerSimState;
  stunt?: CampaignStunt;
  isAttacker: boolean;
  showBlockEligibleRing: boolean;
  presentationDeltaSec: number;
  realDeltaSec: number;
  ballPosition?: { x: number; y: number; z: number };
  inPlace?: boolean;
  slump?: number;
}

/** Each athlete is loaded once; skeletons, materials and jersey artwork stay independent. */
export class PlayerCharacter3D {
  public readonly root = new THREE.Group();
  public readonly ready: Promise<void>;
  public assetState: "loading" | "ready" | "fallback" = "loading";
  private fallback: LegacyPlayerCharacter3D | null;
  private body = new THREE.Group();
  private rig: StreetballRig | null = null;
  private ring!: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private contest!: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private fireRing!: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private accentMaterial: THREE.MeshStandardMaterial | null = null;
  private auraPulse = 0;
  private campaignHair: THREE.Mesh | null = null;
  private shadow: THREE.Mesh<
    THREE.PlaneGeometry,
    THREE.MeshBasicMaterial
  > | null = null;
  private disposed = false;
  private initialized = false;
  private rotation = Math.PI;
  private visualYaw = Math.PI;
  private dunkStartYaw = Math.PI;
  private wasDunk = false;
  private jerseyName = "";
  private readonly canvas = document.createElement("canvas");
  private readonly texture: THREE.CanvasTexture;
  private ownedMaterials: THREE.Material[] = [];
  private uniformGeometry: THREE.BufferGeometry | null = null;
  constructor(
    private slot: PlayerSlot,
    private presetId = 0,
    private look: CampaignLook = {},
  ) {
    this.presetId = normaliseAppearancePreset(presetId);
    this.canvas.width = 1024;
    this.canvas.height = 1024;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.flipY = false;
    this.texture.anisotropy = 4;
    this.fallback = new LegacyPlayerCharacter3D(slot, this.presetId, this.look);
    this.root.add(this.fallback.root);
    this.ready = loadAsset(characterForAppearance(this.presetId).assetUrl)
      .then((gltf) => {
        if (this.disposed) return;
        const avatar = clone(gltf.scene);
        avatar.scale.setScalar(1.05 * (this.look.heightScale ?? 1));
        const preset =
          APPEARANCE_PRESETS[paletteForAppearance(this.presetId)];
        const skin = this.look.skin ? new THREE.Color(this.look.skin)
          : new THREE.Color(preset.skinHex).lerp(new THREE.Color(0xbc815b), 0.18);
        const accent = this.look.trim ?? this.look.jersey ?? (slot === 0 ? 0xffbd2d : 0x29c6de);
        const kit = new THREE.Color(this.look.trim ?? this.look.jersey ?? '#101e38');
        if (this.look.jersey && !this.look.trim) kit.multiplyScalar(.30);
        const accessory = (colour: string | undefined, fallback: THREE.Color) =>
          colour === 'none' ? skin : colour ? new THREE.Color(colour) : fallback;
        const uniformColours: Record<string, THREE.Color> = {
          KitNavy: kit,
          Shorts: this.look.shorts ? new THREE.Color(this.look.shorts) : kit,
          ShortsAccent: this.look.shorts ? kit : new THREE.Color(accent),
          Headband: accessory(this.look.headband, new THREE.Color(accent)),
          ArmSleeve: accessory(this.look.armSleeve, skin),
        };
        avatar.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          o.castShadow = true;
          o.receiveShadow = true;
          o.frustumCulled = false;
          const source = o.material as THREE.MeshStandardMaterial;
          const m = source.clone();
          this.ownedMaterials.push(m);
          o.material = m;
          switch (m.name) {
            case "Skin":
              m.color.copy(skin);
              break;
            case "Hair":
              m.color.set(this.look.hair ?? preset.hairHex);
              if (this.look.hairStyle) o.visible = false;
              break;
            case "Brow":
              m.color.setHex(preset.hairHex);
              break;
            case "KitNavy":
              m.color.copy(kit);
              break;
            case "Uniform":
              this.colourUniform(o, uniformColours);
              break;
            case "TeamAccent":
              m.color.set(accent);
              this.accentMaterial = m;
              break;
          }
          if (this.look.shoes && /^Shoe_(Upper|Accent|Sole)/i.test(o.name)) {
            m.color.set(this.look.shoes);
            if (m.name === "Sole") m.color.lerp(new THREE.Color(0xffffff), .5);
          }
          if (m.name === "Jersey") {
            m.color.setHex(0xffffff);
            m.map = this.texture;
            m.needsUpdate = true;
          }
        });
        this.body.add(avatar);
        this.root.add(this.body);
        this.rig = new StreetballRig(avatar, this.body, gltf.animations);
        if (this.look.rewardHair && this.look.hair) {
          this.campaignHair = addRewardHair(avatar, this.look.hair, this.look.rewardHair);
        } else if (this.look.hairStyle) {
          this.campaignHair = addRosterHair(avatar, this.look.hair ?? '#' + new THREE.Color(preset.hairHex).getHexString(), this.look.hairStyle);
        }
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 64;
        const context = canvas.getContext("2d")!,
          gradient = context.createRadialGradient(32, 32, 3, 32, 32, 32);
        gradient.addColorStop(0, "rgba(0,0,0,.7)");
        gradient.addColorStop(0.5, "rgba(0,0,0,.3)");
        gradient.addColorStop(1, "rgba(0,0,0,0)");
        context.fillStyle = gradient;
        context.fillRect(0, 0, 64, 64);
        this.shadow = new THREE.Mesh(
          new THREE.PlaneGeometry(1.2, 0.95),
          new THREE.MeshBasicMaterial({
            map: new THREE.CanvasTexture(canvas),
            transparent: true,
            depthWrite: false,
            opacity: 0.48,
          }),
        );
        this.shadow.rotation.x = -Math.PI / 2;
        this.shadow.position.y = 0.009;
        this.root.add(this.shadow);
        this.fallback?.dispose();
        if (this.fallback) this.root.remove(this.fallback.root);
        this.fallback = null;
        this.ring = this.floorRing(
          0.37,
          0.41,
          slot === 0 ? 0xffbd2d : 0x29c6de,
        );
        this.contest = this.floorRing(0.53, 0.565, 0x34d399);
        this.contest.visible = false;
        this.fireRing = this.floorRing(0.45, 0.515, 0xff6b00);
        this.fireRing.visible = false;
        this.assetState = "ready";
      })
      .catch(() => {
        this.assetState = "fallback";
      });
  }
  private colourUniform(mesh: THREE.Mesh, tints: Readonly<Record<string, THREE.Color>>): void {
    const zones = mesh.userData.uniformZones as string[] | undefined;
    const original = mesh.geometry;
    const regions = original.getAttribute('uv');
    const originalColours = original.getAttribute('color');
    if (!zones || !regions || !originalColours) return;

    // The glTF buffer interleaves floats and skin indices. Share its original
    // attribute views and replace only the colour buffer owned by this athlete.
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(original.getIndex());
    for (const [name, attribute] of Object.entries(original.attributes)) {
      if (name !== 'color') geometry.setAttribute(name, attribute);
    }
    const colours = new THREE.Float32BufferAttribute(new Float32Array(regions.count * 3), 3);
    for (let vertex = 0; vertex < regions.count; vertex++) {
      const tint = tints[zones[Math.round(regions.getX(vertex))]];
      if (tint) colours.setXYZ(vertex, tint.r, tint.g, tint.b);
      else colours.setXYZ(vertex, originalColours.getX(vertex), originalColours.getY(vertex), originalColours.getZ(vertex));
    }
    geometry.setAttribute('color', colours);
    mesh.geometry = this.uniformGeometry = geometry;
  }

  private floorRing(inner: number, outer: number, color: number) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(inner, outer, 48),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      }),
    );
    mesh.position.y = 0.014;
    mesh.rotation.x = -Math.PI / 2;
    this.root.add(mesh);
    return mesh;
  }
  private printName(name: string): void {
    if (this.jerseyName === name) return;
    this.jerseyName = name;
    const ctx = this.canvas.getContext("2d")!;
    ctx.fillStyle = this.look.jersey ?? (this.slot === 0 ? "#ffbd2d" : "#29c6de");
    ctx.fillRect(0, 0, 1024, 1024);
    // Subtle woven cloth, baked into the same surface as the name and number.
    ctx.fillStyle = "rgba(255,255,255,.055)";
    for (let y = 0; y < 1024; y += 6) ctx.fillRect(0, y, 1024, 1);
    ctx.fillStyle = "rgba(10,26,45,.035)";
    for (let x = 0; x < 1024; x += 6) ctx.fillRect(x, 0, 1, 1024);
    const ink = this.look.trim ?? (this.look.jersey
      ? new THREE.Color(this.look.jersey).getHSL({ h: 0, s: 0, l: 0 }).l > .35 ? "#111e36" : "#ffffff"
      : this.slot === 0 ? "#111e36" : "#ffffff");
    if (this.look.trim) {
      for (const center of [256, 768]) {
        ctx.strokeStyle = this.look.trim;
        ctx.lineWidth = 19;
        ctx.beginPath();
        ctx.arc(center, 570, 205, .18 * Math.PI, .82 * Math.PI);
        ctx.stroke();
        ctx.strokeStyle = '#faf2d9';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(center, 570, 220, .18 * Math.PI, .82 * Math.PI);
        ctx.stroke();
      }
    } else if (this.look.jerseyPattern === 'pinstripe') {
      ctx.fillStyle = "rgba(255,255,255,.28)";
      for (let x = 0; x < 1024; x += 40) ctx.fillRect(x, 0, 5, 1024);
    } else if (this.look.jerseyPattern === 'panel') {
      ctx.fillStyle = "rgba(9,22,41,.26)";
      for (const center of [256, 768]) {
        ctx.fillRect(center - 252, 0, 137, 1024);
        ctx.fillRect(center + 115, 0, 137, 1024);
      }
    } else if (this.look.jerseyPattern === 'diagonal' || (!this.look.jerseyPattern && this.look.jersey)) {
      ctx.fillStyle = "rgba(255,255,255,.17)";
      for (let y = 75; y < 1024; y += 180) {
        ctx.beginPath();
        ctx.moveTo(0,y); ctx.lineTo(1024,y-145); ctx.lineTo(1024,y-105); ctx.lineTo(0,y+40);
        ctx.fill();
      }
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const [x, back] of [
      [256, false],
      [768, true],
    ] as const) {
      ctx.fillStyle = ink;
      const label = back ? name.toLocaleUpperCase() : "COURTIQ";
      let size = back ? 48 : 43;
      do {
        ctx.font = `900 ${size}px "Arial",sans-serif`;
        size -= 2;
      } while (ctx.measureText(label).width > 290 && size > 16);
      ctx.fillText(label, x, back ? 215 : 255, 290);
      const number = String(this.look.jerseyNumber ?? (this.slot === 0 ? 9 : 5));
      ctx.font = `900 ${number.length > 1 ? 236 : 340}px "Arial",sans-serif`;
      ctx.lineWidth = 8;
      ctx.strokeStyle = this.look.trim ? '#fff5db' : this.slot === 0 ? "#fff5db" : "#12213b";
      ctx.strokeText(number, x, 570);
      ctx.fillText(number, x, 570);
      ctx.font = '700 20px "Arial",sans-serif';
      ctx.fillText(back ? "STREETBALL" : "SPX  •  ATHLETICS", x, 845, 290);
    }
    this.texture.needsUpdate = true;
  }
  public update(params: PlayerRenderParams): void {
    if (this.disposed) return;
    this.printName(params.sim.pseudonym);
    if (this.fallback) {
      this.fallback.update(params);
      return;
    }
    const { sim: p } = params,
      air = getAirPose(p),
      target = new THREE.Vector3(air.x, 0, air.z);
    const dunk = p.finishKind === "dunk";
    if (dunk && !this.wasDunk) this.dunkStartYaw = this.visualYaw;
    if (!dunk && this.wasDunk) this.rotation = this.visualYaw;
    if (!this.initialized || this.root.position.distanceTo(target) > 3.5) {
      this.root.position.copy(target);
      this.rotation = p.facingAngle;
      this.dunkStartYaw = p.facingAngle;
      this.rig?.resetMotion();
    } else
      this.root.position.lerp(target, 1 - Math.exp(-params.realDeltaSec * 32));
    this.initialized = true;
    const delta = Math.atan2(
      Math.sin(p.facingAngle - this.rotation),
      Math.cos(p.facingAngle - this.rotation),
    );
    const turnDt =
      p.finishKind || p.defenseAction === "jump"
        ? Math.max(params.presentationDeltaSec, params.realDeltaSec)
        : params.presentationDeltaSec;
    this.rotation += delta * (1 - Math.exp(-turnDt * 25));
    // Turn through the gather, preserving the displayed spin/stance at entry.
    const gatherTurn = Math.atan2(
      Math.sin(p.facingAngle - this.dunkStartYaw),
      Math.cos(p.facingAngle - this.dunkStartYaw),
    );
    this.body.rotation.set(
      0,
      dunk
        ? this.dunkStartYaw +
            gatherTurn * smoothMotion(p.finishElapsedSec / 0.18)
        : this.rotation,
      0,
    );
    const tuck = dunk ? (1 - (this.look.heightScale ?? 1)) * 1.5 : 0;
    this.body.position.set(0, air.y + tuck, 0);
    this.rig?.update(
      p,
      params.isAttacker,
      params.presentationDeltaSec,
      params.ballPosition,
      { inPlace: params.inPlace },
    );
    this.visualYaw = this.body.rotation.y;
    this.wasDunk = dunk;
    poseCampaignBody(this.body, params.stunt);
    if (params.slump) this.rig?.poseDefeat(params.slump);
    this.contest.visible = !params.isAttacker && params.showBlockEligibleRing;
    this.auraPulse += params.presentationDeltaSec * 7.5;
    const comboGlow = p.onFire || p.trickCombo >= 2;
    this.fireRing.visible = comboGlow;
    if (comboGlow) {
      const pulse = 1 + Math.sin(this.auraPulse) * 0.085;
      this.fireRing.scale.setScalar(pulse * (p.onFire ? 1.12 : 1.0));
      this.fireRing.material.color.setHex(p.onFire ? 0xff6b00 : 0xfdb913);
      this.fireRing.material.opacity = p.onFire ? 0.86 : 0.58;
    }
    if (this.accentMaterial) {
      this.accentMaterial.emissive.setHex(
        p.onFire ? 0xff5500 : p.trickCombo >= 2 ? 0xfdb913 : 0x000000,
      );
      this.accentMaterial.emissiveIntensity = p.onFire
        ? 0.42
        : p.trickCombo >= 2
          ? 0.18
          : 0;
    }
    this.ring.material.opacity = params.isAttacker ? 0.88 : 0.4;
    this.ring.scale.setScalar(p.streetMove ? 1.2 : 1);
    if (this.shadow) {
      this.shadow.scale.setScalar(1 + Math.max(0, air.y) * 0.2);
      this.shadow.material.opacity = 0.34 / (1 + Math.max(0, air.y) * 1.2);
    }
  }
  public posePortrait(name: string, turn: number, back: boolean): void {
    this.printName(name);
    this.body.rotation.y = turn;
    this.rig?.posePortrait(back);
    this.ring.visible = this.contest.visible = this.fireRing.visible = false;
    if (this.shadow) this.shadow.visible = false;
  }

  /** A world-space contact point for asset verification, never used to decide game outcomes. */
  public getPalmPosition(): THREE.Vector3 | null {
    return this.rig?.palm.clone() ?? null;
  }
  public getAnimationState() {
    return this.rig?.animationState() ?? null;
  }
  public consumeFootContacts() {
    return this.rig?.consumeFootContacts() ?? [];
  }
  public dispose(): void {
    this.disposed = true;
    this.rig?.dispose();
    this.shadow?.geometry.dispose();
    this.shadow?.material.map?.dispose();
    this.shadow?.material.dispose();
    this.fallback?.dispose();
    this.campaignHair?.geometry.dispose();
    if (this.campaignHair) (this.campaignHair.material as THREE.Material).dispose();
    this.uniformGeometry?.dispose();
    this.ownedMaterials.forEach((m) => m.dispose());
    this.texture.dispose();
    for (const ring of [this.ring, this.contest, this.fireRing]) {
      ring?.geometry.dispose();
      ring?.material.dispose();
    }
    this.root.clear();
  }
}
