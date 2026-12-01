import * as THREE from 'three';
import { COURT_GEOMETRY } from '../../../shared/config/balance';
import { makeChainNet, makePostWrap, makeSteelNet } from './outdoorHoop';
import { createIndoorHardwood, createIndoorLightProbe, reflectFieldhouseFixtures } from './indoorHardwood';
import { createIndoorBasket, buildWarmupCart } from './indoorBasket';
import { drawBlacktopPaint } from './blacktopPaint';
import { buildAlexHeadland } from './alexHeadland';
import { createBackboardClock, createIndoorVenue } from './indoorVenue';
import { createIndoorCrowd } from './indoorCrowd';
import type { CourseCode } from '../../../shared/content/courses';
import type { MatchPhase } from '../../../shared/rules/matchStateMachine';

/** Shared regulation basket and court simulation, with a course-specific venue and equipment. */
export class CourtIqArena3D {
  public readonly group = new THREE.Group();
  private readonly campusSurround = new THREE.Group();
  private beachSurround: ReturnType<typeof buildAlexHeadland> | null = null;
  private lowDetailCoast = false;
  private readonly campusFloor: THREE.CanvasTexture;
  private readonly hardwoodProbe = createIndoorLightProbe();
  private readonly indoorBasket = createIndoorBasket(COURT_GEOMETRY.rimRadiusM * .98);
  private grain: THREE.Texture | null = null;
  private beachFloor: THREE.CanvasTexture | null = null;
  private readonly floorMaterial: THREE.MeshPhysicalMaterial;
  private readonly fixtureReflection: {value:number};

  private backboardPivot = new THREE.Group();
  private rimPivot = new THREE.Group();
  private ledBorderMat: THREE.MeshStandardMaterial;

  private netMesh: THREE.Mesh;
  private steelNet: ReturnType<typeof makeSteelNet> | null = null;
  private readonly postPad: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  private readonly indoorPad: THREE.MeshStandardMaterial;
  private outdoorPad: THREE.MeshStandardMaterial | null = null;
  private readonly cordTexture: THREE.CanvasTexture;
  private chainTexture: THREE.CanvasTexture | null = null;
  private netGeometry: THREE.CylinderGeometry;
  private netBasePositions: Float32Array;
  private netSwishTimer = 0;

  private rimFlexTimer = 0;
  private rimFlexStrength = 0;
  private boardFlashTimer = 0;
  private boardFlashMode: 'basket' | 'block' | null = null;

  private scoreboardCanvas: HTMLCanvasElement;
  private scoreboardCtx: CanvasRenderingContext2D;
  private scoreboardTexture: THREE.CanvasTexture;
  private lastScoreboardSignature = '';

  private readonly fieldhouse = createIndoorVenue();
  private readonly backboardClock = createBackboardClock();
  private readonly homeCrowd: ReturnType<typeof createIndoorCrowd>;
  private crowdCheerTimer = 0;

  constructor(lowQuality = false) {
    this.lowDetailCoast = lowQuality;
    this.group.add(this.campusSurround);
    this.campusSurround.add(this.fieldhouse.group);
    this.fieldhouse.setLowQuality(lowQuality);

    // 1. Hardwood court floor + apron
    this.campusFloor = createIndoorHardwood();
    const floorGeo = new THREE.PlaneGeometry(18.4, 16.8);
    this.floorMaterial = new THREE.MeshPhysicalMaterial({
      map: this.campusFloor,
      envMap: this.hardwoodProbe,
      envMapIntensity: .60,
      clearcoat: .38,
      clearcoatRoughness: .20,
      roughness: .26,
      metalness: .06,
    });
    this.fixtureReflection=reflectFieldhouseFixtures(this.floorMaterial);
    const floorMesh = new THREE.Mesh(floorGeo, this.floorMaterial);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, 0, 0.4);
    floorMesh.receiveShadow = true;
    this.group.add(floorMesh);

    // Asphalt / rubberized rooftop court deck surround
    const hallFloorGeo = new THREE.PlaneGeometry(54, 46);
    const hallFloorMat = new THREE.MeshStandardMaterial({
      color: 0x0d1829,
      roughness: 0.82,
      metalness: 0.06,
    });
    const hallFloor = new THREE.Mesh(hallFloorGeo, hallFloorMat);
    hallFloor.rotation.x = -Math.PI / 2;
    hallFloor.position.set(0, -0.02, 0);
    hallFloor.receiveShadow = true;
    this.campusSurround.add(hallFloor, buildWarmupCart());

    // Raised court deck curb trim
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0xfdb913,
      roughness: 0.45,
      metalness: 0.25,
    });
    const frontCurb = new THREE.Mesh(
      new THREE.BoxGeometry(18.44, 0.035, 0.09),
      curbMat
    );
    frontCurb.position.set(0, 0.005, 8.8);
    this.campusSurround.add(frontCurb);

    // 2. Pro Overhang Hoop Stanchion, LED Backboard, Breakaway Rim & Woven Net
    const hoopGroup = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x15253d,
      roughness: 0.35,
      metalness: 0.65,
    });
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x004b87,
      roughness: 0.58,
      metalness: 0.08,
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xfdb913,
      roughness: 0.35,
      metalness: 0.4,
    });

    // Pro base pad & angled stanchion safely behind baseline (z = -7.38; front face z = -6.95,
    // 0.75m behind playable minZ = -6.2 so baseline drives & dunks NEVER clip!)
    const basePad = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 2.05, 0.86),
      padMat
    );
    this.postPad = basePad;
    this.indoorPad = new THREE.MeshStandardMaterial({ map: this.indoorBasket.pad, roughness:.67, metalness:.02 });
    basePad.material=this.indoorPad;
    basePad.position.set(0, 1.025, -7.38);
    basePad.castShadow = true;
    basePad.receiveShadow = true;
    hoopGroup.add(basePad);

    const padStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.09, 0.88),
      goldTrimMat
    );
    padStripe.position.set(0, 1.88, -7.38);
    hoopGroup.add(padStripe);

    const verticalPost = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 3.55, 0.3),
      postMat
    );
    verticalPost.position.set(0, 1.78, -7.36);
    verticalPost.castShadow = true;
    hoopGroup.add(verticalPost);

    // Angled overhang truss boom reaching cleanly over the baseline to the backboard
    const diagonalBoom = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 1.42),
      postMat
    );
    diagonalBoom.position.set(0, 3.12, -6.78);
    diagonalBoom.rotation.x = 0.52;
    diagonalBoom.castShadow = true;
    hoopGroup.add(diagonalBoom);

    const upperBoom = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.2, 1.24),
      postMat
    );
    upperBoom.position.set(0, 3.44, -6.24);
    upperBoom.castShadow = true;
    hoopGroup.add(upperBoom);

    const supportStrutL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 1.18, 8),
      postMat
    );
    supportStrutL.position.set(-0.46, 3.24, -6.12);
    supportStrutL.rotation.x = Math.PI / 2 - 0.18;
    supportStrutL.rotation.z = -0.35;
    hoopGroup.add(supportStrutL);

    const supportStrutR = supportStrutL.clone();
    supportStrutR.position.x = 0.46;
    supportStrutR.rotation.z = 0.35;
    hoopGroup.add(supportStrutR);

    // Backboard assembly pivot (allows subtle impact vibration on slams/blocks)
    this.backboardPivot.position.set(
      COURT_GEOMETRY.hoopX,
      3.38,
      COURT_GEOMETRY.backboardZ
    );
    hoopGroup.add(this.backboardPivot);
    this.backboardPivot.add(this.backboardClock.group);

    const boardTex = this.createBackboardTexture();
    const backboard = new THREE.Mesh(
      new THREE.BoxGeometry(1.82, 1.08, 0.046),
      new THREE.MeshStandardMaterial({
        map: boardTex,
        transparent: true,
        opacity: 0.92,
        roughness: 0.12,
        metalness: 0.16,
      })
    );
    backboard.castShadow = true;
    this.backboardPivot.add(backboard);

    // Bottom safety padding along lower edge of backboard
    const boardBottomPad = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.075, 0.075),
      padMat
    );
    boardBottomPad.position.set(0, -0.54, 0);
    this.backboardPivot.add(boardBottomPad);

    // Emissive arena LED strip framing the backboard perimeter
    this.ledBorderMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });
    const topLed = new THREE.Mesh(
      new THREE.BoxGeometry(1.86, 0.034, 0.056),
      this.ledBorderMat
    );
    topLed.position.set(0, 0.555, 0);
    this.backboardPivot.add(topLed);

    for (const side of [-1, 1]) {
      const sideLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.034, 1.12, 0.056),
        this.ledBorderMat
      );
      sideLed.position.set(side * 0.92, 0, 0);
      this.backboardPivot.add(sideLed);
    }

    // Breakaway orange rim hinged at (0, 3.05, -5.48) with torus center at exact (0, 3.05, -5.25)
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xff5722,
      roughness: 0.26,
      metalness: 0.68,
    });
    const hingeZ = COURT_GEOMETRY.hoopZ - COURT_GEOMETRY.rimRadiusM;
    this.rimPivot.position.set(
      COURT_GEOMETRY.hoopX,
      COURT_GEOMETRY.hoopY,
      hingeZ
    );
    hoopGroup.add(this.rimPivot);

    const rimBracket = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.08, 0.14),
      rimMat
    );
    rimBracket.position.set(0, -0.02, -0.05);
    this.rimPivot.add(rimBracket);

    const rimOffsetZ = COURT_GEOMETRY.hoopZ - hingeZ;
    const rimTorus = new THREE.Mesh(
      new THREE.TorusGeometry(COURT_GEOMETRY.rimRadiusM, 0.017, 14, 32),
      rimMat
    );
    rimTorus.rotation.x = Math.PI / 2;
    rimTorus.position.set(0, 0, rimOffsetZ);
    rimTorus.castShadow = true;
    this.rimPivot.add(rimTorus);

    // Pro tapered hourglass diamond-cord net attached to rimPivot
    this.netGeometry = new THREE.CylinderGeometry(
      COURT_GEOMETRY.rimRadiusM * 0.98,
      0.135,
      0.45,
      18,
      7,
      true
    );
    const posAttr = this.netGeometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const bx = posAttr.getX(i);
      const by = posAttr.getY(i);
      const bz = posAttr.getZ(i);
      const depth = (0.225 - by) / 0.45;
      // Subtle pro hourglass pinch at 72% depth then slight bottom flare
      const pinch = 1 - Math.sin(Math.min(1, depth * 1.15) * Math.PI) * 0.14;
      posAttr.setXYZ(i, bx * pinch, by, bz * pinch);
    }
    posAttr.needsUpdate = true;
    this.netBasePositions = new Float32Array(posAttr.array);

    const netCordTex = this.cordTexture = this.createNetCordTexture();
    const netSurfaceMat = new THREE.MeshBasicMaterial({
      map: netCordTex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.netMesh = new THREE.Mesh(this.netGeometry, netSurfaceMat);
    this.netMesh.position.set(0, -0.225, rimOffsetZ);
    this.rimPivot.add(this.netMesh);

    this.indoorBasket.net.position.z=rimOffsetZ;
    this.rimPivot.add(this.indoorBasket.net);
    this.setNetDetail(false);

    this.group.add(hoopGroup);

    // Hang the live scoreboard above the left bank, clear of the rim and central entry.

    this.scoreboardCanvas = document.createElement('canvas');
    this.scoreboardCanvas.width = 512;
    this.scoreboardCanvas.height = 192;
    this.scoreboardCtx = this.scoreboardCanvas.getContext('2d')!;
    this.scoreboardTexture = new THREE.CanvasTexture(this.scoreboardCanvas);
    this.scoreboardTexture.colorSpace = THREE.SRGBColorSpace;

    const jumbotronFrame = new THREE.Mesh(
      new THREE.BoxGeometry(5.12, 1.59, 0.24),
      new THREE.MeshStandardMaterial({
        color: 0x091322,
        roughness: 0.38,
        metalness: 0.68,
      })
    );
    jumbotronFrame.position.set(-7.42, 3.65, -11.62);
    this.campusSurround.add(jumbotronFrame);

    const jumbotronScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(4.91, 1.45),
      new THREE.MeshBasicMaterial({ map: this.scoreboardTexture })
    );
    jumbotronScreen.position.set(-7.42, 3.65, -11.494);
    this.campusSurround.add(jumbotronScreen);

    this.updateScoreboard({
      p0Name: 'PLAYER 1',
      p1Name: 'COURTBOT',
      score0: 0,
      score1: 0,
      shotClockSec: 15,
      attackerSlot: 0,
      onFire: false,
      comboCount: 0,
    });

    this.homeCrowd = createIndoorCrowd(lowQuality);
    this.campusSurround.add(this.homeCrowd.group);
  }

  public setCameraFocus(view: 'surf'|'dolphins'|null): void {
    this.beachSurround?.setCameraFocus(view);
  }

  public setCourse(course: CourseCode): void {
    const beach = course === 'SPX100';
    this.backboardClock.group.visible = !beach;
    if (beach && !this.beachSurround) {
      this.beachSurround = buildAlexHeadland(this.lowDetailCoast);
      this.beachFloor = this.createBlacktopFloorTexture();
      const beachFloor = this.beachFloor;
      this.grain = new THREE.TextureLoader().load('/assets/courts/blacktop/aggregate.webp', (map) => {
        // Bond the paint and pavement visually, including the lane and white lines.
        const ctx = (beachFloor.image as HTMLCanvasElement).getContext('2d')!;
        const pattern = ctx.createPattern(map.image, 'repeat');
        if (!pattern) return;
        ctx.save();
        pattern.setTransform(new DOMMatrix().scale(.48));
        ctx.globalCompositeOperation = 'soft-light';
        ctx.globalAlpha = .53;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.restore();
        beachFloor.needsUpdate = true;
      });
      this.grain.wrapS = this.grain.wrapT = THREE.RepeatWrapping;
      this.grain.repeat.set(18.4 / 2.2, 16.8 / 2.2);
      this.grain.anisotropy = 4;
      this.outdoorPad = new THREE.MeshStandardMaterial({ map: makePostWrap(), roughness: .76 });
      this.chainTexture = makeChainNet();
      this.steelNet = makeSteelNet(COURT_GEOMETRY.rimRadiusM * .98);
      this.steelNet.mesh.position.z = this.netMesh.position.z;
      this.rimPivot.add(this.steelNet.mesh);
      this.group.add(this.beachSurround.group);
    }
    this.campusSurround.visible = !beach;
    if (this.beachSurround) this.beachSurround.group.visible = beach;
    this.postPad.material = beach ? this.outdoorPad! : this.indoorPad;
    (this.netMesh.material as THREE.MeshBasicMaterial).map = beach ? this.chainTexture : this.cordTexture;
    this.setNetDetail(beach);
    this.floorMaterial.map = beach ? this.beachFloor : this.campusFloor;
    this.floorMaterial.bumpMap = beach && !this.lowDetailCoast ? this.grain : null;
    this.floorMaterial.bumpScale = .017;
    this.floorMaterial.needsUpdate = true;
    this.floorMaterial.envMap = beach ? null : this.hardwoodProbe;
    this.floorMaterial.clearcoat = beach ? 0 : .38;
    this.fixtureReflection.value = beach ? 0 : 1;
    this.floorMaterial.roughness = beach ? .96 : .26;
    this.floorMaterial.metalness = beach ? 0 : .06;
  }

  private setNetDetail(beach: boolean): void {
    const linked = beach && !this.lowDetailCoast && this.steelNet !== null;
    if (this.steelNet) this.steelNet.mesh.visible = linked;
    this.indoorBasket.net.visible = !beach && !this.lowDetailCoast;
    this.netMesh.visible = !linked && !this.indoorBasket.net.visible;
  }

  public setBackboardVisible(visible: boolean): void {
    this.backboardPivot.visible = visible;
  }

  public setQualityMode(lowQuality: boolean): void {
    this.lowDetailCoast = lowQuality;
    this.beachSurround?.setLowQuality(lowQuality);
    this.setNetDetail(Boolean(this.beachSurround?.group.visible));
    this.floorMaterial.bumpMap = this.beachSurround?.group.visible && !lowQuality ? this.grain : null;
    this.floorMaterial.needsUpdate = true;
    this.fieldhouse.setLowQuality(lowQuality);
    this.homeCrowd.setLowQuality(lowQuality);
  }

  public triggerNetSwish(isDunk = false): void {
    this.netSwishTimer = isDunk ? 0.92 : 0.75;
    this.crowdCheerTimer = isDunk ? 2.1 : 1.6;
    this.boardFlashTimer = 1.1;
    this.boardFlashMode = 'basket';
    if (isDunk) {
      this.rimFlexTimer = 0.85;
      this.rimFlexStrength = 1.0;
    }
  }

  public triggerRimFlex(
    strength = 0.65,
    flashMode: 'basket' | 'block' | null = null
  ): void {
    this.rimFlexTimer = 0.72;
    this.rimFlexStrength = Math.max(0.2, Math.min(1.1, strength));
    if (flashMode) {
      this.boardFlashTimer = 0.9;
      this.boardFlashMode = flashMode;
    }
    this.crowdCheerTimer = Math.max(this.crowdCheerTimer, 1.4);
  }

  public triggerCrowdExcitement(): void {
    this.crowdCheerTimer = 1.5;
  }

  public updateScoreboard(params: {
    p0Name: string;
    p1Name: string;
    score0: number;
    score1: number;
    shotClockSec: number;
    attackerSlot: 0 | 1;
    onFire?: boolean;
    comboCount?: number;
  }): void {
    if (!this.campusSurround.visible) return;
    this.backboardClock.setSeconds(params.shotClockSec);
    const fireFlag = params.onFire ? '1' : '0';
    const combo = params.comboCount ?? 0;
    const sig = `${params.p0Name}|${params.p1Name}|${params.score0}|${params.score1}|${params.shotClockSec}|${params.attackerSlot}|${fireFlag}|${combo}`;
    if (sig === this.lastScoreboardSignature) {
      return;
    }
    this.lastScoreboardSignature = sig;

    const ctx = this.scoreboardCtx;
    ctx.fillStyle = '#07171d';
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = '#10323b';
    ctx.fillRect(0, 0, 512, 35);
    ctx.fillStyle = params.onFire ? '#ffae68' : '#e7c688';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(params.onFire ? 'ON FIRE' : combo >= 2 ? `${combo}×  TRICK CHAIN` : 'SUNSHINE COAST FIELDHOUSE', 256, 25, 480);
    ctx.fillStyle = '#29424b';
    ctx.fillRect(175, 47, 2, 123);
    ctx.fillRect(335, 47, 2, 123);
    const names = [params.p0Name, params.p1Name];
    const scores = [params.score0, params.score1];
    for (const side of [0, 1]) {
      const cx = side === 0 ? 88 : 424;
      const accent = side === 0 ? '#f7c16e' : '#94e0db';
      ctx.fillStyle = accent;
      ctx.font = 'bold 23px system-ui, sans-serif';
      ctx.fillText(names[side].toUpperCase(), cx, 71, 145);
      ctx.fillStyle = '#fff6df';
      ctx.font = 'bold 74px ui-monospace, monospace';
      ctx.fillText(String(scores[side]).padStart(2, '0'), cx, 151, 145);
      if (side === params.attackerSlot) {
        ctx.fillStyle = accent;
        ctx.fillRect(cx-31, 166, 62, 6);
      }
    }
    ctx.fillStyle = '#b4cbcb';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('SHOT CLOCK', 256, 70);
    ctx.fillStyle = params.shotClockSec <= 4 ? '#ffa05b' : '#f3cd8b';
    ctx.font = 'bold 60px ui-monospace, monospace';
    ctx.fillText(String(params.shotClockSec).padStart(2, '0'), 256, 146);

    this.scoreboardTexture.needsUpdate = true;
  }

  public update(
    deltaSec: number,
    nowSec: number,
    reducedMotion: boolean,
    context?: {
      phase?: MatchPhase;
      handlerX?: number;
      handlerZ?: number;
      shotClockSec?: number;
      onFire?: boolean;
    }
  ): void {
    if (this.beachSurround?.group.visible) this.beachSurround.update(deltaSec, reducedMotion);
    // Update backboard LED perimeter color & intensity
    if (this.boardFlashTimer > 0) {
      this.boardFlashTimer = Math.max(0, this.boardFlashTimer - deltaSec);
    }
    const phase = context?.phase ?? 'Possession';
    const shotClock = context?.shotClockSec ?? 15;
    const onFire = context?.onFire ?? false;

    if (this.boardFlashTimer > 0 && this.boardFlashMode === 'basket') {
      this.ledBorderMat.color.setHex(0xfdb913);
      this.ledBorderMat.emissive.setHex(0xfdb913);
      this.ledBorderMat.emissiveIntensity = 1.25;
    } else if (
      (this.boardFlashTimer > 0 && this.boardFlashMode === 'block') ||
      (phase === 'Possession' && shotClock <= 4)
    ) {
      this.ledBorderMat.color.setHex(0xef4444);
      this.ledBorderMat.emissive.setHex(0xef4444);
      this.ledBorderMat.emissiveIntensity = 1.1;
    } else if (phase === 'QuestionReady' || phase === 'Duel') {
      this.ledBorderMat.color.setHex(0x38bdf8);
      this.ledBorderMat.emissive.setHex(0x38bdf8);
      this.ledBorderMat.emissiveIntensity = 0.95;
    } else if (onFire) {
      this.ledBorderMat.color.setHex(0xff6b00);
      this.ledBorderMat.emissive.setHex(0xff6b00);
      this.ledBorderMat.emissiveIntensity = 0.85;
    } else {
      this.ledBorderMat.color.setHex(0x38bdf8);
      this.ledBorderMat.emissive.setHex(0x38bdf8);
      this.ledBorderMat.emissiveIntensity = 0.35;
    }

    // Dynamic breakaway rim flex & backboard shudder
    if (this.rimFlexTimer > 0) {
      this.rimFlexTimer = Math.max(0, this.rimFlexTimer - deltaSec);
      if (reducedMotion) {
        this.rimPivot.rotation.x = 0;
        this.backboardPivot.rotation.set(0, 0, 0);
      } else {
        const elapsed = 0.85 - this.rimFlexTimer;
        const decay = Math.exp(-elapsed * 6.2) * (this.rimFlexTimer / 0.85);
        const downSnap =
          Math.max(0, Math.sin(elapsed * 26)) * 0.22 * this.rimFlexStrength * decay +
          Math.sin(elapsed * 34) * 0.045 * this.rimFlexStrength * decay;
        this.rimPivot.rotation.x = downSnap;
        this.backboardPivot.rotation.z =
          Math.sin(elapsed * 44) * 0.014 * this.rimFlexStrength * decay;
        this.backboardPivot.rotation.x =
          Math.cos(elapsed * 38) * 0.01 * this.rimFlexStrength * decay;
      }
    } else {
      this.rimPivot.rotation.x = 0;
      this.backboardPivot.rotation.set(0, 0, 0);
    }

    // Animate net whip & ripple when swished or dunked
    if (this.netSwishTimer > 0) {
      this.netSwishTimer = Math.max(0, this.netSwishTimer - deltaSec);
      const posAttr = this.netGeometry.attributes
        .position as THREE.BufferAttribute;
      const intensity = Math.min(1, this.netSwishTimer / 0.75);
      for (let i = 0; i < posAttr.count; i++) {
        const bx = this.netBasePositions[i * 3];
        const by = this.netBasePositions[i * 3 + 1];
        const bz = this.netBasePositions[i * 3 + 2];
        const depthFactor = Math.max(0, (0.225 - by) / 0.45);
        const flare =
          1 +
          Math.sin(nowSec * 28 - depthFactor * 4.4) *
            0.52 *
            intensity *
            depthFactor;
        const kickUp =
          Math.max(0, Math.sin(nowSec * 22)) * 0.09 * intensity * depthFactor;
        posAttr.setXYZ(i, bx * flare, by + kickUp, bz * flare);
      }
      posAttr.needsUpdate = true;
    }

    this.indoorBasket.pulse.value = reducedMotion ? 0 : Math.min(1, this.netSwishTimer / .75);
    if (this.steelNet) this.steelNet.pulse.value = this.indoorBasket.pulse.value;

    if (this.crowdCheerTimer > 0) {
      this.crowdCheerTimer = Math.max(0, this.crowdCheerTimer - deltaSec);
    }

    if (this.campusSurround.visible) {
      this.fieldhouse.loadMural();
      const reading = phase === 'QuestionReady' || phase === 'Duel' || phase === 'Feedback';
      this.homeCrowd.update(nowSec, reducedMotion, this.crowdCheerTimer, onFire, reading);
      this.fieldhouse.update(this.crowdCheerTimer, reducedMotion, deltaSec, context?.handlerX ?? 0, context?.handlerZ ?? 0);
    }
  }

  private createBlacktopFloorTexture(): THREE.CanvasTexture {
    const S = 2048;
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d')!;

    // Outdoor apron and foreshore mural.
    ctx.fillStyle = '#444b4b';
    ctx.fillRect(0, 0, S, S);
    drawBlacktopPaint(ctx, S);

    const toPxX = (wx: number) => ((wx + 9.2) / 18.4) * S;
    const toPxZ = (wz: number) => ((wz + 8.0) / 16.8) * S;
    const scaleX = S / 18.4;
    const scaleZ = S / 16.8;

    const courtLeft = toPxX(-7.5);
    const courtRight = toPxX(7.5);
    const courtTop = toPxZ(-6.5);
    const courtBottom = toPxZ(7.5);
    const courtW = courtRight - courtLeft;
    const courtH = courtBottom - courtTop;

    // Gold outer court accent frame on apron
    ctx.strokeStyle = 'rgba(253, 185, 19, 0.42)';
    ctx.lineWidth = 4;
    ctx.strokeRect(courtLeft - 14, courtTop - 14, courtW + 28, courtH + 28);

    // Clip play markings to the blacktop.
    ctx.save();
    ctx.beginPath();
    ctx.rect(courtLeft, courtTop, courtW, courtH);
    ctx.clip();

    // Subtle two-tone perimeter stain inside 3PT arc vs outside
    const hoopPxX = toPxX(COURT_GEOMETRY.hoopX);
    const hoopPxZ = toPxZ(COURT_GEOMETRY.hoopZ);
    const radius = COURT_GEOMETRY.threePointRadiusM;
    const corner = COURT_GEOMETRY.threePointCornerM;
    const cornerAngle = Math.acos(corner / radius);
    const threePointLine = new Path2D();
    threePointLine.moveTo(toPxX(COURT_GEOMETRY.hoopX + corner), courtTop);
    threePointLine.ellipse(hoopPxX, hoopPxZ, radius * scaleX, radius * scaleZ,
      0, cornerAngle, Math.PI - cornerAngle);
    threePointLine.lineTo(toPxX(COURT_GEOMETRY.hoopX - corner), courtTop);
    ctx.fillStyle = 'rgba(215, 238, 208, 0.028)';
    ctx.fill(threePointLine);

    // Painted Key / Lane (4.9m wide, baseline z=-6.5 to free-throw line z=-0.65)
    const keyLeft = toPxX(COURT_GEOMETRY.paint.minX);
    const keyRight = toPxX(COURT_GEOMETRY.paint.maxX);
    const keyTop = toPxZ(COURT_GEOMETRY.paint.minZ);
    const keyBottom = toPxZ(COURT_GEOMETRY.paint.maxZ);
    const keyGrad = ctx.createLinearGradient(0, keyTop, 0, keyBottom);
    keyGrad.addColorStop(0, '#116168');
    keyGrad.addColorStop(1, '#307d7a');
    ctx.fillStyle = keyGrad;
    ctx.fillRect(keyLeft, keyTop, keyRight - keyLeft, keyBottom - keyTop);

    // Subtle gold inner lane accent border & hash marks
    ctx.strokeStyle = 'rgba(253, 185, 19, 0.65)';
    ctx.lineWidth = 4;
    ctx.strokeRect(
      keyLeft + 10,
      keyTop + 10,
      keyRight - keyLeft - 20,
      keyBottom - keyTop - 20
    );

    // Lane block hash marks along the key
    ctx.fillStyle = '#ffffff';
    for (const hz of [-4.7, -3.7, -2.7, -1.7]) {
      const py = toPxZ(hz);
      ctx.fillRect(keyLeft - 18, py - 4, 18, 8);
      ctx.fillRect(keyRight, py - 4, 18, 8);
    }

    // Three-point arc (6.75m radius around hoop (0, -5.25))
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.stroke(threePointLine);

    // Free-throw circle
    ctx.beginPath();
    ctx.arc(toPxX(0), keyBottom, 1.8 * scaleX, 0, Math.PI * 2);
    ctx.stroke();

    // Restricted area arc under basket
    ctx.strokeStyle = '#fdb913';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(hoopPxX, hoopPxZ, 1.25 * scaleX, 0, Math.PI);
    ctx.stroke();

    // Key border & court boundary lines
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.strokeRect(keyLeft, keyTop, keyRight - keyLeft, keyBottom - keyTop);
    ctx.lineWidth = 12;
    ctx.strokeRect(courtLeft, courtTop, courtW, courtH);

    ctx.restore();

    // Baseline branding text split cleanly left & right of the center overhang stanchion
    ctx.fillStyle = '#fdb913';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Alex Heads', S * 0.275, courtTop - 38);
    ctx.fillText('SUNSHINE COAST', S * 0.725, courtTop - 38);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  private createBackboardTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 300;
    const ctx = canvas.getContext('2d')!;

    const glassGrad = ctx.createLinearGradient(0, 0, 512, 300);
    glassGrad.addColorStop(0, 'rgba(216, 238, 255, 0.28)');
    glassGrad.addColorStop(0.48, 'rgba(255, 255, 255, 0.14)');
    glassGrad.addColorStop(1, 'rgba(186, 224, 255, 0.26)');
    ctx.fillStyle = glassGrad;
    ctx.fillRect(0, 0, 512, 300);

    // Subtle diagonal specular reflection streak on tempered glass
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.beginPath();
    ctx.moveTo(70, 0);
    ctx.lineTo(155, 0);
    ctx.lineTo(65, 300);
    ctx.lineTo(-20, 300);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 12;
    ctx.strokeRect(8, 8, 496, 284);

    // Crisp shooter's square
    ctx.strokeStyle = '#fdb913';
    ctx.lineWidth = 9;
    ctx.strokeRect(176, 130, 160, 120);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createNetCordTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
    ctx.lineWidth = 4.2;
    const cells = 12;
    const step = 256 / cells;
    for (let i = -cells; i <= cells * 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo((i + cells * 0.55) * step, 256);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo((i - cells * 0.55) * step, 256);
      ctx.stroke();
    }

    // Top red/white/blue streetball loop knots near rim collar
    ctx.fillStyle = 'rgba(253, 185, 19, 0.9)';
    ctx.fillRect(0, 0, 256, 10);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

}
