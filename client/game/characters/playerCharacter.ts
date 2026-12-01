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
// Decoder results are shared across the roster. Each player's material still owns
// its complexion and kit choices. A missing map retains the skinned mesh and colour.
const sharedSurfaces = new Map<string, Promise<THREE.Texture | null>>();
function loadSurface(filename: string, colour = true) {
  let pending = sharedSurfaces.get(filename);
  if (!pending) {
    pending = new THREE.TextureLoader().loadAsync('/assets/player/' + filename).then(texture => {
      texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.flipY = false;
      texture.anisotropy = 4;
      return texture;
    }).catch(() => null);
    sharedSurfaces.set(filename, pending);
  }
  return pending;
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
  indoorFloor?: boolean;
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
  private readonly footContacts: Array<{
    bone: THREE.Object3D; mesh: THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>;
  }> = [];
  private readonly footWorld = new THREE.Vector3();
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
    const athlete = characterForAppearance(this.presetId);
    this.ready = Promise.all([
      loadAsset(athlete.assetUrl), loadSurface(athlete.key + '-skin.webp'),
      loadSurface(athlete.key + '-relief.webp', false), loadSurface('iris.webp'),
    ]).then(([gltf, complexion, relief, irises]) => {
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
          Headband: skin,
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
              if (complexion) {
                m.map = complexion;
                m.color.multiplyScalar(1.23);
              }
              m.normalMap = relief;
              m.normalScale.set(.62, .62);
              m.roughness = .66;
              break;
            case "Eyes":
              m.map = irises;
              m.color.setHex(0xffffff);
              m.roughness = .27;
              break;
            case "Hair":
              m.color.set(this.look.hair ?? preset.hairHex);
              if (this.look.hairStyle) o.visible = false;
              break;
            case "Brow":
              m.color.set(this.look.hair ?? preset.hairHex);
              m.color.lerp(skin, .12);
              break;
            case "KitNavy":
              m.color.copy(kit);
              break;
            case "BandFabric":
              m.color.set(this.look.headband && this.look.headband !== 'none' ? this.look.headband : accent);
              o.visible = this.look.headband !== 'none';
              break;
            case "Uniform":
              this.colourUniform(o, uniformColours, complexion);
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
        for (const side of ['l', 'r']) {
          const bone = avatar.getObjectByName('foot_' + side);
          if (!bone) continue;
          const sole = new THREE.Mesh(this.shadow.geometry, this.shadow.material.clone());
          sole.rotation.x = -Math.PI / 2;
          sole.visible = false;
          this.root.add(sole);
          this.footContacts.push({bone, mesh:sole});
        }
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
  private colourUniform(mesh: THREE.Mesh, tints: Readonly<Record<string, THREE.Color>>, complexion: THREE.Texture | null): void {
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
    const bare = new THREE.Float32BufferAttribute(new Float32Array(regions.count), 1);
    for (let vertex = 0; vertex < regions.count; vertex++) {
      const zone = zones[Math.round(regions.getX(vertex))];
      const tint = tints[zone];
      const showSkin = zone === 'Headband' || (zone === 'ArmSleeve' && (!this.look.armSleeve || this.look.armSleeve === 'none'));
      bare.setX(vertex, showSkin ? 1 : zone === 'Shorts' || zone === 'ShortsAccent' ? -1 : 0);
      if (tint) colours.setXYZ(vertex, tint.r, tint.g, tint.b);
      else colours.setXYZ(vertex, originalColours.getX(vertex), originalColours.getY(vertex), originalColours.getZ(vertex));
    }
    geometry.setAttribute('color', colours);
    const atlas = original.getAttribute('uv1');
    if (complexion && atlas) {
      geometry.setAttribute('bareSkin', bare);
      geometry.setAttribute('kitAtlas', atlas);
      const material = mesh.material as THREE.MeshStandardMaterial;
      material.onBeforeCompile = shader => {
        shader.uniforms.skinAtlas = {value: complexion};
        shader.vertexShader = shader.vertexShader.replace('#include <common>',
          '#include <common>\nattribute float bareSkin; attribute vec2 kitAtlas; varying float showSkin; varying vec2 atlasUv; varying vec3 clothPosition;');
        shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nshowSkin = bareSkin; atlasUv = kitAtlas; clothPosition = position;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
          '#include <common>\nuniform sampler2D skinAtlas; varying float showSkin; varying vec2 atlasUv; varying vec3 clothPosition;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>',
          `#include <color_fragment>
          if (showSkin > 0.5) diffuseColor.rgb *= texture2D(skinAtlas,atlasUv).rgb * 1.23;
          if (showSkin < -0.5) {
            float height = clothPosition.y;
            float side = abs(clothPosition.x);
            float fold = sin(side * 122.0 + height * 17.0 + 1.8 * sin(height * 13.0));
            diffuseColor.rgb *= .94 + .085 * fold;
            float waistband = smoothstep(.94,.949,height);
            diffuseColor.rgb *= 1.0 - waistband * (.19 + .095 * sin(height * 650.0));
            float seam = 1.0 - smoothstep(.0007,.003,abs(height - (.688 + .028 * smoothstep(.18,.26,side))));
            diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.78,.76,.64),seam*.48);
          }`);
      };
      material.customProgramCacheKey = () => 'courtiq-uniform-complexion';
    }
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
    // Side panels wrap around the waist; the piping and small woven patch remain
    // separate from the player's chosen base colour, pattern and number.
    for (const center of [256, 768]) {
      for (const side of [-1, 1]) {
        const chart = (offset: number, y: number) => [center + side*offset, y] as const;
        ctx.beginPath();
        ctx.moveTo(...chart(252, 185)); ctx.lineTo(...chart(204, 252));
        ctx.bezierCurveTo(...chart(162, 490), ...chart(177, 690), ...chart(120, 1024));
        ctx.lineTo(...chart(254, 1024)); ctx.closePath();
        ctx.fillStyle = 'rgba(19,30,45,.21)'; ctx.fill();
        ctx.beginPath(); ctx.moveTo(...chart(199, 262));
        ctx.bezierCurveTo(...chart(160, 515), ...chart(171, 710), ...chart(114, 1024));
        ctx.strokeStyle = 'rgba(255,250,231,.73)'; ctx.lineWidth = 4; ctx.stroke();
      }
    }
    ctx.fillStyle = ink; ctx.fillRect(116, 909, 63, 38);
    ctx.strokeStyle = 'rgba(255,248,225,.92)'; ctx.lineWidth = 2; ctx.strokeRect(120,913,55,30);
    for (let i=0;i<3;i++) { ctx.fillStyle = 'rgba(255,248,225,.92)'; ctx.fillRect(128+i*7,921,3,13); }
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
      { inPlace: params.inPlace, stunt: params.stunt },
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
      this.shadow.visible = true;
      this.shadow.scale.setScalar((params.indoorFloor ? 1.16 : 1) + Math.max(0, air.y) * 0.2);
      this.shadow.material.opacity = (params.indoorFloor ? .52 : .34) / (1 + Math.max(0, air.y) * (params.indoorFloor ? .76 : 1.2));
    }
    for (const {bone, mesh} of this.footContacts) {
      mesh.visible = Boolean(params.indoorFloor);
      if (!mesh.visible) continue;
      bone.getWorldPosition(this.footWorld);
      const lift = Math.max(0, this.footWorld.y - .13);
      mesh.visible = lift < .45;
      if (!mesh.visible) continue;
      mesh.position.set(this.footWorld.x - this.root.position.x, .014, this.footWorld.z - this.root.position.z);
      mesh.rotation.z = this.visualYaw;
      mesh.scale.set(.24 + lift * .28, .51 + lift * .35, 1);
      mesh.material.opacity = .69 * (1 - lift / .45) ** 2;
    }
  }
  /** Use the existing upright roster pose while the lobby broadcasts a close-up. */
  public poseCourtside(turn: number, breath: number): void {
    if (!this.rig) return;
    this.body.position.y = breath * 0.008;
    this.body.rotation.set(0, turn + breath*0.017, 0);
    this.rig.posePortrait(false);
  }

  public posePortrait(name: string, turn: number, back: boolean): void {
    this.printName(name);
    this.body.rotation.y = turn;
    this.rig?.posePortrait(back);
    this.ring.visible = this.contest.visible = this.fireRing.visible = false;
    if (this.shadow) this.shadow.visible = false;
    for (const {mesh} of this.footContacts) mesh.visible = false;
  }

  /** The active mesh or loading proxy owns its interpolated floor position. */
  public get courtPosition(): THREE.Vector3 {
    return this.fallback?.root.position ?? this.root.position;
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
    for (const {mesh} of this.footContacts) mesh.material.dispose();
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
