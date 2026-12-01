import { dunkTiming } from '../../shared/rules/dunkFlight';
import { dunkContact, standardDunkProgress } from '../../shared/rules/standardDunkMoves';
import { campaignStunt, poseCampaignBody, moveHeldBall } from '../../client/game/animation/campaignDunk';
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { StreetballRig } from "../../client/game/characters/streetballRig";
import { AuthoritativeMatchEngine } from "../../shared/rules/matchStateMachine";
import { BUNDLED_QUESTION_PACKS } from "../../content/packRegistry";
import {
  CLASSIC_DUNK_STYLES,
  DUNK_STYLES,
  dunkBallPosition,
  dunkReboundPosition,
} from "../../shared/rules/dunks";
import { dribbleBallPosition } from "../../shared/rules/dribble";
import { getAirPose } from "../../shared/rules/streetMoves";

for (const assetFile of ['streetball-player.glb', 'athlete-sky.glb']) {
const bytes = readFileSync(
  new URL("../../public/assets/player/" + assetFile, import.meta.url),
);
const asset = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  "",
);
function actor() {
  const root = new THREE.Group(),
    body = new THREE.Group(),
    model = clone(asset.scene);
  model.scale.setScalar(1.05);
  body.add(model);
  root.add(body);
  return {
    root,
    body,
    model,
    rig: new StreetballRig(model, body, asset.animations),
  };
}
function player() {
  return new AuthoritativeMatchEngine({
    matchId: "asset-check",
    mode: "solo",
    seed: 1,
    pack: BUNDLED_QUESTION_PACKS[0],
    roomPresetId: "standard",
    sessionLengthId: "quick",
    player0: { id: "a", pseudonym: "CLARK" },
    player1: { id: "b", pseudonym: "BOT", isAi: true },
  }).players[0];
}
describe("shipped streetball player: " + assetFile, () => {
  it("ships editable skeletal clips and uses independent blended playback with contact IK", () => {
    expect(asset.animations).toHaveLength(17);
    for (const name of [
      "court_idle",
      "court_walk",
      "court_jog",
      "court_sprint",
      "court_crossover",
      "court_eurostep",
      "court_spin",
      "court_land",
      "court_block",
      "court_swipe",
      ...CLASSIC_DUNK_STYLES.map((s) => "court_dunk_" + s),
    ])
      expect(asset.animations.some((c) => c.name === name)).toBe(true);
    for (const clip of asset.animations)
      for (const track of clip.tracks)
        expect([...track.values].every(Number.isFinite)).toBe(true);
    const a = actor(),
      b = actor(),
      p = player();
    p.x = p.z = p.facingAngle = 0;
    p.vz = 6;
    for (let i = 0; i < 60; i++) {
      a.body.position.set(0, 0, 0);
      a.body.rotation.set(0, 0, 0);
      a.rig.update(p, true, 1 / 60);
    }
    expect(a.rig.animationState().active).toBe("court_sprint");
    expect(b.rig.animationState().active).toBe("court_idle");
    p.vz = 0;
    for (let i = 0; i < 30; i++) {
      a.body.position.set(0, 0, 0);
      a.body.rotation.set(0, 0, 0);
      a.rig.update(p, true, 1 / 60);
    }
    expect(a.rig.animationState().active).toBe("court_idle");
  });
  it("has a complete, finite skinned asset inside the browser budget", () => {
    let bones = 0,
      meshes = 0,
      triangles = 0;
    asset.scene.traverse((o) => {
      if (o instanceof THREE.Bone) bones++;
      if (!(o instanceof THREE.SkinnedMesh)) return;
      meshes++;
      triangles += o.geometry.index!.count / 3;
      expect(o.geometry.attributes.position.count).toBe(
        o.geometry.attributes.skinWeight.count,
      );
      if (o.name === "Body_Jersey") {
        expect(o.geometry.attributes.uv?.count).toBe(
          o.geometry.attributes.position.count,
        );
      }
      const weights = o.geometry.attributes.skinWeight;
      for (let i = 0; i < weights.count; i++)
        expect(
          weights.getX(i) + weights.getY(i) + weights.getZ(i) + weights.getW(i),
        ).toBeCloseTo(1, 4);
      const position = o.geometry.getAttribute('position');
      for (let vertex = 0; vertex < position.count; vertex++) {
        expect([position.getX(vertex), position.getY(vertex), position.getZ(vertex)].every(Number.isFinite)).toBe(true);
      }
    });
    expect(bones).toBe(65);
    expect(meshes).toBeLessThanOrEqual(12);
    expect(triangles).toBeLessThan(40000);
    expect(bytes.byteLength).toBeLessThan(2_000_000);
  });
  it("packs the independent uniform regions into a single skinned surface", () => {
    const uniform = asset.scene.getObjectByName('Body_Uniform');
    expect(uniform).toBeInstanceOf(THREE.SkinnedMesh);
    const { geometry } = uniform as THREE.SkinnedMesh;
    const uv = geometry.getAttribute('uv');
    const colour = geometry.getAttribute('color');
    expect(colour.count).toBe(uv.count);
    const zones = uniform!.userData.uniformZones as string[];
    const regionNames = new Set(Array.from({ length: uv.count }, (_, vertex) => zones[uv.getX(vertex)]));
    expect(regionNames).toEqual(new Set(['KitNavy', 'Shorts', 'ShortsAccent', 'Headband', 'ArmSleeve']));
    const sleeve = zones.indexOf('ArmSleeve');
    const position = geometry.getAttribute('position');
    for (let vertex = 0; vertex < uv.count; vertex++) {
      if (uv.getX(vertex) === sleeve) {
        expect(position.getY(vertex)).toBeGreaterThan(1);
        expect(Math.abs(position.getX(vertex))).toBeGreaterThan(.27 - 1e-5);
      }
    }
    expect(asset.scene.getObjectByName('Detail_Brow')).toBeInstanceOf(THREE.SkinnedMesh);
  });
  it("shares garment boundaries with the body through bent poses", () => {
    const a = actor(),
      seams = new Map<
        string,
        Array<{ mesh: THREE.SkinnedMesh; index: number }>
      >();
    a.model.traverse((o) => {
      if (
        !(o instanceof THREE.SkinnedMesh) ||
        o.userData.surface !== "continuous-body"
      )
        return;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const key = [pos.getX(i), pos.getY(i), pos.getZ(i)]
          .map((n) => n.toFixed(5))
          .join(",");
        if (!seams.has(key)) seams.set(key, []);
        seams.get(key)!.push({ mesh: o, index: i });
      }
    });
    const shared = [...seams.values()].filter(
      (v) => new Set(v.map((p) => p.mesh.name)).size > 1,
    );
    expect(shared.length).toBeGreaterThan(100);
    expect(a.model.getObjectByName("Player_JerseyPrint")).toBeUndefined();
    for (const t of [0.18, 0.4, 0.65, 0.84]) {
      const p = player();
      p.finishKind = "dunk";
      p.finishElapsedSec = t;
      p.dunkStyle = "windmill";
      a.body.position.set(0, 0, 0);
      a.body.rotation.set(0, 0, 0);
      a.rig.update(p, true, 1 / 60);
      a.root.updateMatrixWorld(true);
      for (const points of shared) {
        const base = points[0].mesh.getVertexPosition(
          points[0].index,
          new THREE.Vector3(),
        );
        for (const point of points.slice(1))
          expect(
            point.mesh
              .getVertexPosition(point.index, new THREE.Vector3())
              .distanceTo(base),
          ).toBeLessThan(0.0015);
      }
    }
  });
  it("gives opponents independent skeletons", () => {
    const a = actor(),
      b = actor();
    const p = player();
    p.finishKind = "dunk";
    p.finishElapsedSec = 0.42;
    const before = b.model.getObjectByName("upperarm_l")!.quaternion.clone();
    a.rig.update(p, true, 1 / 60);
    expect(
      b.model.getObjectByName("upperarm_l")!.quaternion.equals(before),
    ).toBe(true);
    expect(a.model.getObjectByName("upperarm_l")).not.toBe(
      b.model.getObjectByName("upperarm_l"),
    );
  });
  it("keeps the dunking palm on the ball through every style and turn", () => {
    for (const style of CLASSIC_DUNK_STYLES)
      for (const elapsed of [0.18, 0.3, 0.45, 0.62, 0.84]) {
        const a = actor(),
          p = player();
        p.x = 1.2;
        p.z = -3.4;
        p.facingAngle = 0.91;
        p.finishKind = "dunk";
        p.finishElapsedSec = elapsed;
        p.finishResolutionSec = -1;
        p.dunkStyle = style;
        p.dunkBallStart = null;
        const pose = getAirPose(p);
        a.root.position.set(pose.x, 0, pose.z);
        a.body.position.y = pose.y;
        a.body.rotation.y = p.facingAngle;
        a.rig.update(p, true, 1 / 60);
        const ball = dunkBallPosition(p, pose);
        expect(
          a.rig.palm.distanceTo(new THREE.Vector3(ball.x, ball.y, ball.z)),
          `${style} at ${elapsed}`,
        ).toBeLessThan(0.15);
      }
  });
  it("keeps the rendered hand on the ball through signature spins and the entire descent to the rim", () => {
    for (const level of [0, 6, 12]) {
      const a = actor(), p = player(), flight = dunkTiming(level);
      Object.assign(p, { x: 1.3, z: -1.7, facingAngle: Math.atan2(-1.3, -3.55), finishKind: "dunk",
        dunkStyle: "windmill", campaignDunkLevel: level, dunkBallStart: null });
      const hand = a.model.getObjectByName("hand_l")!;
      const fingertips: Array<{mesh:THREE.SkinnedMesh,vertices:number[]}> = [];
      a.model.traverse(mesh=>{
        if (!(mesh instanceof THREE.SkinnedMesh)) return;
        const a=mesh.geometry.attributes;
        const vertices:number[]=[];
        for(let v=0;v<a.skinIndex.count;v++) {
          const name=mesh.skeleton.bones[a.skinIndex.getX(v)].name;
          if (/^(?:hand|(?:index|middle|ring|pinky|thumb)_\d+)_l$/.test(name) && a.skinWeight.getX(v)>.5) vertices.push(v);
        }
        if(vertices.length) fingertips.push({mesh,vertices});
      });
      expect(fingertips.length).toBeGreaterThan(0);
      const worst = {gap:0,t:0};
      for (let frame = 0; frame <= Math.ceil((flight.holdElapsedSec + flight.rimResolutionSec) * 60); frame++) {
        const t = Math.min(frame / 60, flight.holdElapsedSec + flight.rimResolutionSec - 1e-6);
        p.finishElapsedSec=t;
        p.finishResolutionSec=t>=flight.holdElapsedSec?t-flight.holdElapsedSec:-1;
        const pose=getAirPose(p), ball=dunkBallPosition(p, pose);
        const target=new THREE.Vector3(pose.x,0,pose.z);
        if (!frame) a.root.position.copy(target);
        else a.root.position.lerp(target,1-Math.exp(-32/60));
        a.body.position.set(0,pose.y,0); a.body.rotation.set(0,p.facingAngle,0);
        const stunt=campaignStunt(p,level,12,false);
        a.rig.update(p,true,(p.finishResolutionSec<0?.14:1)/60,ball,{stunt});
        poseCampaignBody(a.body,stunt);
        const drawn=new THREE.Vector3(ball.x,ball.y,ball.z);
        if (stunt) moveHeldBall(drawn,stunt,a.root.position);
        if (t < .25) continue;
        const gap=drawn.distanceTo(hand.localToWorld(new THREE.Vector3(0,.075,0)));
        if (gap>worst.gap) Object.assign(worst,{gap,t});
        if (frame%12===0) {
          a.root.updateMatrixWorld(true);
          const closest = Math.min(...fingertips.map(({mesh,vertices})=>{
            mesh.skeleton.update();
            const vertex = new THREE.Vector3();
            let min = Infinity;
            for(const i of vertices) min=Math.min(min,mesh.localToWorld(mesh.getVertexPosition(i,vertex)).distanceTo(drawn));
            return min;
          }));
          expect(closest,'skinned hand at '+t+'s, tier '+level).toBeLessThan(.15);
        }
      }
      expect(worst.gap, 'level '+level+' worst at '+worst.t+'s').toBeLessThan(.17);
    }
  });
  it("carries each new standard with its owning hands and makes the distinctive leg and ball shapes", () => {
    for(const style of ['between-the-legs','backboard-self-oop','two-hand-tomahawk'] as const) {
      const a=actor(), p=player();
      Object.assign(p,{x:.32,z:-2.22,facingAngle:Math.atan2(-.32,-3.03),finishKind:'dunk',dunkStyle:style});
      const flight=dunkTiming(0,style);
      let gap=0, airborneGap=0, kneeHeight=-1, clearance=-1, heelToHip=5, flex=0, behindHead=0, shinGap=5, shoeGap=5;
      const fingers=(bone:string)=>a.model.getObjectByName(bone)!.localToWorld(new THREE.Vector3(0,.075,0));
      const point=(bone:string)=>a.model.getObjectByName(bone)!.getWorldPosition(new THREE.Vector3());
      for(let frame=0; frame<=(flight.holdElapsedSec+flight.rimResolutionSec)*120;frame++) {
        p.finishElapsedSec=frame/120;
        p.finishResolutionSec=p.finishElapsedSec<flight.holdElapsedSec?-1:p.finishElapsedSec-flight.holdElapsedSec;
        const pose=getAirPose(p), centre=dunkBallPosition(p,pose), ball=new THREE.Vector3(centre.x,centre.y,centre.z);
        a.root.position.set(pose.x,0,pose.z); a.body.position.set(0,pose.y,0); a.body.rotation.set(0,p.facingAngle,0);
        a.rig.update(p,true,1/120,ball);
        const owner=dunkContact(p),u=standardDunkProgress(p);
        const left=fingers('hand_r'),right=fingers('hand_l');
        if(p.finishElapsedSec<flight.gatherSec) continue;
        if(owner.hands==='right'||owner.hands==='both')gap=Math.max(gap,right.distanceTo(ball));
        if(owner.hands==='left'||owner.hands==='both')gap=Math.max(gap,left.distanceTo(ball));
        if(owner.hands==='free')airborneGap=Math.max(airborneGap,Math.min(left.distanceTo(ball),right.distanceTo(ball)));
        if(owner.phase==='transfer' && u>.52 && u<.55){
          const knee=point('calf_l');
          kneeHeight=Math.max(kneeHeight,knee.y-pose.y);
          clearance=Math.max(clearance,knee.y-ball.y);
        }
        if(style==='between-the-legs' && u>.35 && u<.70){
          const knee=point('calf_l'), ankle=point('foot_l'), toe=point('ball_l');
          const gapTo=(start:THREE.Vector3,end:THREE.Vector3)=>new THREE.Line3(start,end)
            .closestPointToPoint(ball,true,new THREE.Vector3()).distanceTo(ball);
          shinGap=Math.min(shinGap,gapTo(knee,ankle));
          shoeGap=Math.min(shoeGap,gapTo(ankle,toe));
        }
        if(owner.phase==='cock'){
          const hip=point('thigh_l'),knee=point('calf_l'),ankle=point('foot_l');
          heelToHip=Math.min(heelToHip,ankle.distanceTo(hip));
          flex=Math.max(flex,180-THREE.MathUtils.radToDeg(hip.sub(knee).angleTo(ankle.sub(knee))));
          behindHead=Math.max(behindHead,a.body.worldToLocal(point('Head')).z-a.body.worldToLocal(ball.clone()).z);
        }
      }
      expect(gap,style+' maximum palm-to-ball-centre distance').toBeLessThan(.19);
      if(style==='between-the-legs'){
        expect(kneeHeight).toBeGreaterThan(1.08);
        expect(clearance).toBeGreaterThan(.13);
        expect(shinGap).toBeGreaterThan(.22); expect(shoeGap).toBeGreaterThan(.23);
      }
      if(style==='two-hand-tomahawk'){
        expect(heelToHip).toBeLessThan(.35);
        expect(flex).toBeGreaterThan(127); expect(flex).toBeLessThan(161);
        expect(behindHead).toBeGreaterThan(.19);
      }
      if(style==='backboard-self-oop') expect(airborneGap).toBeGreaterThan(1.1);
    }
  });
  it("plants both feet in the idle and defensive stance", () => {
    for (const isAttacker of [true, false]) {
      const a = actor(),
        p = player();
      p.vx = p.vz = 0;
      a.rig.update(p, isAttacker, 1 / 60);
      a.root.updateMatrixWorld(true);
      for (const name of ["foot_l", "foot_r"]) {
        const y = a.model
          .getObjectByName(name)!
          .getWorldPosition(new THREE.Vector3()).y;
        expect(y).toBeGreaterThan(0.065);
        expect(y).toBeLessThan(0.115);
      }
    }
  });
  it("cradles the basketball with both hands in the idle triple-threat pocket", () => {
    const a = actor(),
      p = player();
    p.x = 0;
    p.z = 2.6;
    p.facingAngle = Math.PI;
    p.vx = p.vz = 0;
    p.animState = "idle";
    const ball = dribbleBallPosition(p, 0);
    a.root.position.set(p.x, 0, p.z);
    for (let i = 0; i < 45; i++) {
      a.body.position.set(0, 0, 0);
      a.body.rotation.set(0, p.facingAngle, 0);
      a.rig.update(p, true, 1 / 60, ball);
    }
    a.root.updateMatrixWorld(true);
    const ballCenter = new THREE.Vector3(ball.x, ball.y, ball.z);
    for (const handName of ["hand_l", "hand_r"]) {
      const wrist = a.model
        .getObjectByName(handName)!
        .getWorldPosition(new THREE.Vector3());
      expect(wrist.distanceTo(ballCenter)).toBeLessThan(0.24);
    }
  });
  it("holds the emitted hand pose when presentation time is paused", () => {
    const a = actor(),
      p = player();
    p.facingAngle = 0;
    p.x = p.z = 0;
    p.vz = 3.2;
    function update(dt: number) {
      a.body.position.set(0, 0, 0);
      a.body.rotation.set(0, 0, 0);
      a.rig.update(
        p,
        true,
        dt,
        { x: 0.34, y: 0.85, z: 0.28 },
        { inPlace: true },
      );
    }
    for (let i = 0; i < 30; i++) update(1 / 60);
    const before = a.rig.palm.clone();
    for (let i = 0; i < 30; i++) update(0);
    expect(a.rig.palm.distanceTo(before)).toBeLessThan(1e-7);
  });
  it("freezes hand settling when paused in the middle of a dunk gather", () => {
    for (const style of DUNK_STYLES) {
      const a = actor(),
        p = player();
      p.x = p.z = p.facingAngle = 0;
      p.finishKind = "dunk";
      p.dunkStyle = style;
      p.finishElapsedSec = 0.15;
      p.finishResolutionSec = -1;
      const air = getAirPose(p),
        ball = dunkBallPosition(p, air);
      const update = (dt: number) => {
        a.root.position.set(air.x, 0, air.z);
        a.body.position.set(0, air.y, 0);
        a.body.rotation.set(0, 0, 0);
        a.rig.update(p, true, dt, ball, { inPlace: true });
      };
      update(1 / 60);
      const before = a.rig.palm.clone();
      for (let i = 0; i < 30; i++) update(0);
      expect(a.rig.palm.distanceTo(before)).toBeLessThan(1e-7);
    }
  });
  it("emits footstep contacts without replaying a sound every frame of a cut", () => {
    const a = actor(),
      p = player();
    p.x = p.z = p.facingAngle = 0;
    p.vz = 5;
    let steps = 0;
    for (let i = 0; i < 120; i++) {
      p.z += p.vz / 60;
      p.streetMove = i >= 30 && i < 51 ? "crossover" : null;
      p.moveElapsedSec = (i - 30) / 60;
      a.root.position.set(0, 0, p.z);
      a.body.position.set(0, 0, 0);
      a.body.rotation.set(0, 0, 0);
      a.rig.update(p, true, 1 / 60);
      const emitted = a.rig.consumeFootContacts();
      if (p.streetMove) expect(emitted).toHaveLength(0);
      steps += emitted.length;
    }
    expect(steps).toBeGreaterThan(3);
    expect(steps).toBeLessThan(18);
  });
  it("keeps a support foot planted while the player travels", () => {
    const a = actor(),
      p = player();
    p.facingAngle = 0;
    p.x = p.z = 0;
    p.vz = 3.2;
    let grounded = 0;
    const previous = new Map<string, THREE.Vector3>();
    for (let i = 0; i < 120; i++) {
      p.z += p.vz / 60;
      a.root.position.set(0, 0, p.z);
      a.body.position.set(0, 0, 0);
      a.body.rotation.set(0, 0, 0);
      a.rig.update(p, true, 1 / 60);
      a.root.updateMatrixWorld(true);
      for (const name of ["foot_l", "foot_r"]) {
        const now = a.model
            .getObjectByName(name)!
            .getWorldPosition(new THREE.Vector3()),
          old = previous.get(name);
        if (
          old &&
          Math.abs(now.y - 0.092) < 0.004 &&
          now.distanceTo(old) < 0.002
        )
          grounded++;
        previous.set(name, now);
      }
    }
    expect(grounded).toBeGreaterThan(25);
  });
  it("settles the arms continuously from a run into a dunk and back to defence", () => {
    const a = actor(),
      p = player();
    p.x = 0;
    p.z = 0.2;
    p.facingAngle = Math.PI;
    p.animState = "dribble";
    let previous: THREE.Vector3 | null = null,
      maxStep = 0;
    for (let i = 0; i < 270; i++) {
      const t = i / 60;
      p.vz = t < 1.0 ? -3.2 : 0;
      if (t < 1.0) p.z += p.vz / 60;
      if (t >= 1 && t < 3.8) {
        p.finishKind = "dunk";
        p.finishElapsedSec = Math.min(0.84, t - 1);
        p.finishResolutionSec = t > 2.2 ? t - 2.2 : -1;
      } else if (t >= 3.8 && p.finishKind) {
        const landed = getAirPose(p);
        p.x = landed.x;
        p.z = landed.z;
        p.finishKind = null;
      }
      const air = getAirPose(p);
      a.root.position.set(air.x, 0, air.z);
      a.body.position.set(0, air.y, 0);
      a.body.rotation.set(0, p.facingAngle, 0);
      a.rig.update(p, t < 3.8, 1 / 60);
      const point = a.rig.palm.clone();
      if (previous) maxStep = Math.max(maxStep, point.distanceTo(previous));
      previous = point;
    }
    expect(maxStep).toBeLessThan(0.3);
  });
  it("carries the sprinting feet into the gather without snapping or sinking through court", () => {
    for (const runFrames of [30, 36, 42, 48, 54, 60]) {
      const a = actor(),
        p = player();
      p.x = 1.8;
      p.z = 0.5;
      p.facingAngle = Math.PI;
      p.vz = -4.2;
      const update = () => {
        const air = getAirPose(p);
        a.root.position.set(air.x, 0, air.z);
        a.body.position.set(0, air.y, 0);
        a.body.rotation.set(0, p.facingAngle, 0);
        a.rig.update(p, true, 1 / 60);
        a.root.updateMatrixWorld(true);
      };
      for (let i = 0; i < runFrames; i++) {
        p.z += p.vz / 60;
        update();
      }
      const before = ["foot_l", "foot_r"].map((n) =>
        a.model.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()),
      );
      p.finishKind = "dunk";
      p.vz = 0;
      for (let i = 0; i < 14; i++) {
        p.finishElapsedSec = i / 60;
        update();
        if (i === 0)
          ["foot_l", "foot_r"].forEach((n, j) => {
            expect(
              a.model
                .getObjectByName(n)!
                .getWorldPosition(new THREE.Vector3())
                .distanceTo(before[j]),
            ).toBeLessThan(0.08);
          });
        a.model.traverse((o) => {
          if (!(o instanceof THREE.SkinnedMesh) || !o.name.includes("Shoe"))
            return;
          o.skeleton.update();
          let minimum = Infinity;
          for (let j = 0; j < o.geometry.attributes.position.count; j++)
            minimum = Math.min(
              minimum,
              o.localToWorld(o.getVertexPosition(j, new THREE.Vector3())).y,
            );
          expect(
            minimum,
            `${runFrames} frame run, gather ${i}`,
          ).toBeGreaterThan(-0.003);
        });
      }
    }
  });
  it("keeps misses and swats clear of the descending head from either lane", () => {
    for (const style of DUNK_STYLES)
      for (const facing of [-2.36, -0.7, 0.7, 2.36]) {
        const a = actor(),
          p = player();
        p.x = 1.9;
        p.z = -3.3;
        p.facingAngle = facing;
        p.finishKind = "dunk";
        p.dunkStyle = style;
        p.finishElapsedSec = 2;
        const headSurfaces: Array<{mesh:THREE.SkinnedMesh;triangles:number[][]}> = [];
        a.model.traverse(object => {
          if (!(object instanceof THREE.SkinnedMesh)) return;
          const attr=object.geometry.attributes,indices=object.geometry.index!;
          const isHead=(i:number)=>{
            let weight=0;
            for(let j=0;j<4;j++)if(['Head','neck_01'].includes(object.skeleton.bones[attr.skinIndex.getComponent(i,j)].name))weight+=attr.skinWeight.getComponent(i,j);
            return weight>.5;
          };
          const triangles:number[][]=[];
          for(let i=0;i<indices.count;i+=3){const ids=[indices.getX(i),indices.getX(i+1),indices.getX(i+2)];if(ids.every(isHead))triangles.push(ids);}
          if(triangles.length)headSurfaces.push({mesh:object,triangles});
        });
        for (const outcome of ["miss", "block"] as const)
          for (const afterImpact of [.015, .05, .1, .15, .2, .25, .35, .45]) {
            const r = dunkTiming().rimResolutionSec + afterImpact;
            p.finishResolutionSec = r;
            const air = getAirPose(p);
            a.root.position.set(air.x, 0, air.z);
            a.body.position.set(0, air.y, 0);
            a.body.rotation.set(0, facing, 0);
            a.rig.update(p, true, 1 / 60);
            a.root.updateMatrixWorld(true);
            for(const {mesh} of headSurfaces)mesh.skeleton.update();
            const b = dunkReboundPosition(p, outcome),
              center = new THREE.Vector3(b.x, b.y, b.z);
            let closest=Infinity;
            for(const {mesh,triangles} of headSurfaces)for(const ids of triangles){
              const triangle=new THREE.Triangle(...ids.map(i=>mesh.localToWorld(mesh.getVertexPosition(i,new THREE.Vector3()))) as [THREE.Vector3,THREE.Vector3,THREE.Vector3]);
              closest=Math.min(closest,triangle.closestPointToPoint(center,new THREE.Vector3()).distanceTo(center));
            }
            expect(closest,`${assetFile} ${style}, ${facing}, ${outcome}, ${r}; includes hair/eyes/headband`).toBeGreaterThan(.145);
          }
      }
  });
});

}
