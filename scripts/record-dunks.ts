// Run against a local static preview of the production build with Chrome, Playwright and ffmpeg/libx264.
// COURTIQ_URL=http://127.0.0.1:4173 FFMPEG=ffmpeg npx tsx scripts/record-dunks.ts
// A slug argument records a single inspection clip. A full run also writes manifest.json.
// The Playwright response hook exposes the booted application to this capture page only.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import { CAMPAIGN_DUNKS } from '../shared/campaign/progression';
import { DUNK_STYLES } from '../shared/rules/dunks';
import { dunkFlight } from '../shared/rules/dunkFlight';

const fps = 60, width = 1280, height = 720;
const source = new URL(process.env.COURTIQ_URL || 'http://127.0.0.1:4173/');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(source.hostname), 'Use a local static release preview');
const course = process.env.COURTIQ_COURSE || 'SPX100';
assert.ok(['SPX100','SPX101'].includes(course), 'Unknown course');
source.searchParams.set('course', course);
const out = path.resolve(process.env.DUNK_OUT || (course === 'SPX101' ? 'output/arena-dunks' : 'output/dunk-inspection'));
const ffmpeg = process.env.FFMPEG || 'ffmpeg';
assert.equal(spawnSync(ffmpeg, ['-version']).status, 0, 'Set FFMPEG to an ffmpeg build with libx264');
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
const baseNames = {tomahawk:'Tomahawk', windmill:'Windmill', '360':'360 Slam', reverse:'Reverse'};
const catalog = [
  ...DUNK_STYLES.map(style => ({name:baseNames[style], style, slug:slug(baseNames[style]), group:'base', week:0})),
  ...CAMPAIGN_DUNKS.map(d => ({name:d.name, style:'windmill', slug:slug(d.name), group:'campaign', week:d.week})),
];
const selected = process.argv[2] ? catalog.filter(c => c.slug === process.argv[2]) : catalog;
assert.ok(selected.length, 'Unknown dunk slug');
const clipDir = path.join(out, 'clips'), posterDir = path.join(out, 'posters');
await Promise.all([mkdir(clipDir, {recursive:true}), mkdir(posterDir, {recursive:true})]);
const browser = await chromium.launch({channel:process.env.PW_CHANNEL || 'chrome', args:process.platform==='darwin'?['--use-angle=metal']:[]});
const clips = [], motionTraces: number[][][] = [], assetHashes: Record<string,string> = {};
try {
  const page = await browser.newPage({viewport:{width,height}, deviceScaleFactor:1});
  const errors: string[] = [];
  const modelDigests: Promise<void>[] = [];
  page.on('response', response => {
    const pathname=new URL(response.url()).pathname;
    if(response.ok() && /\/assets\/(?:player|courts)\/.+\.(?:glb|webp)$/.test(pathname)) {
      modelDigests.push(response.body().then(bytes=>{
        assetHashes[pathname]=createHash('sha256').update(bytes).digest('hex');
      }));
    }
  });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if(msg.type()==='error') errors.push(msg.text()); });
  await page.route(/\/assets\/game-[\w-]+\.js(?:\?|$)/, async route => {
    const response = await route.fetch(), body = await response.text();
    const hook = /window\.addEventListener\("DOMContentLoaded",\(\)=>\{new ([$\w]+)(?:\(\))?\}\)/g;
    assert.equal([...body.matchAll(hook)].length, 1, 'Expected the production game entry point');
    assetHashes[new URL(route.request().url()).pathname] = createHash('sha256').update(body).digest('hex');
    await route.fulfill({response, body:body.replace(hook,'window.addEventListener("DOMContentLoaded",()=>{window.__inspectCourt=new $1})')});
  });
  // tsx annotates nested function names in the page.evaluate closure.
  await page.addInitScript('window.__name = (fn) => fn;');
  await page.goto(source.href);
  await page.waitForFunction(() => window.__inspectCourt && window.advanceTime);
  await page.evaluate(() => window.advanceTime(0));
  await page.locator('#btn-start-solo').click();
  await page.waitForFunction(() => window.__inspectCourt.renderer.getPlayerAssetStates().every((s:string) => s==='ready'));
  await page.evaluate(({fps,width,height,course}) => {
    const app = window.__inspectCourt;
    if (app.selectedCourse !== course || !app.renderer.webglAvailable) throw Error('Expected the selected venue in the live WebGL renderer');
    const loaded = app.soloEngine, engine = app.renderer, graphics = engine.renderer;
    const gameCamera = engine.cameraCtrl.camera, shotCamera = gameCamera.clone();
    const groundBounce = engine.hemisphere.groundColor.clone();
    const output = document.createElement('canvas'), inset = document.createElement('canvas');
    output.width = width; output.height = height; inset.width = 264; inset.height = 148;
    const ctx = output.getContext('2d')!, insetContext = inset.getContext('2d')!;
    const stepMs = 1000 / fps;
    const neutral = {moveX:0,moveZ:0,shoot:false,sprint:false};
    let match, currentFrame=0, checkpoints, motion, standingHeight=.95, maxLift=0, landed=false, lastImpact=false;
    let flight, limbs, maxHandGap, lateHandGap, launchRoot, landingRoot;

    function newMatch(seed, week) {
      const match = new loaded.constructor({
        matchId:'dunk-inspection', seed, mode:'solo', pack:{packId:loaded.packId, packVersion:loaded.packVersion, questions:loaded.approvedQuestions},
        roomPresetId:'standard', sessionLengthId:'quick', aiDifficulty:'intermediate',
        player0:{id:'river',pseudonym:'River',appearancePreset:0},
        player1:{id:'sky',pseudonym:'Sky',appearancePreset:1,isAi:true},
        campaignDunkUnlocked:week, campaignDunkDebut:week
      });
      match.startMatch();
      Object.assign(match.players[0], {x:1.30,z:2.45});
      Object.assign(match.players[1], {x:-4.65,z:-4.8});
      return match;
    }
    function render(match, time, draw) {
      engine.renderFrame({phase:match.phase,players:match.players,attackerSlot:0,
        scores:match.scoreState.scores,shotClockSec:Math.ceil(match.movementClockRemainingMs/1000),
        ballPos:match.getBallPosition3D(),blockEligible:match.getLiveBlockEligibility().eligible,reducedMotion:false},1/fps,time,draw);
    }
    function simulate(match) {
      const p = match.players[0], duel = match.activeDuel;
      if (match.phase === 'QuestionReady') {
        match.confirmClientDuelReady(0,duel.duelId);
        match.confirmClientDuelReady(1,duel.duelId);
      }
      if (match.phase === 'Duel') {
        const correct = duel.question.correctOptionId;
        const wrong = duel.question.options.find(o => o.id !== correct).id;
        for (const [slot,optionId] of [[0,correct],[1,wrong]]) {
          const result = match.submitAnswer({slot,duelId:duel.duelId,optionId,overrideElapsedMs:duel.config.readingMs + (slot?220:100)});
          if (!result.accepted) throw Error('Inspection answer rejected: '+result.rejectionReason);
        }
      }
      const control = match.phase === 'Possession'
        ? {moveX:-.19,moveZ:-1,sprint:false,shoot:p.z < -1.68} : neutral;
      match.step(stepMs, [control,neutral]);
    }
    window.beginDunk = async ({style,week}) => {
      for (let seed=1;seed<=3000;seed++) {
        const candidate=newMatch(seed,week);
        for(let i=0;i<900 && !candidate.players[0].finishOutcome;i++) simulate(candidate);
        const p=candidate.players[0];
        if(p.finishKind !== 'dunk' || p.dunkStyle !== style || p.campaignDunkLevel !== week || p.finishOutcome !== 'basket') continue;
        match = newMatch(seed,week);
        app.soloEngine = match;
        engine.setCampaignLook({}, {}, week, 12);
        render(match,-1,false);
        await Promise.all(engine.chars.map(c=>c.ready));
        if(engine.chars.some(c=>c.assetState!=='ready')) throw Error('Rigged athlete failed to load');
        for(let f=0;f<40;f++) render(match,(f-40)/fps,false);
        currentFrame=0; checkpoints={}; motion=[]; standingHeight=.95; maxLift=0; landed=false; lastImpact=false;
        limbs = []; maxHandGap={distance:0};lateHandGap={distance:0};launchRoot=null;landingRoot=null;
        engine.chars[0].body.traverse(o => {
          if (o.isBone && /^(?:head|hand_[lr]|foot_[lr])$/i.test(o.name)) limbs.push(o);
        });
        if (limbs.length < 5) throw Error('Missing head, feet or hands on inspection athlete: '+limbs.map(b=>b.name));
        return {seed, athlete:p};
      }
      throw Error('Could not find a matching seeded basket');
    };
    window.setInspectionFlight = value => { flight=value; };
    window.captureDunkFrames = () => {
      const images: string[] = [];
      for(let sub=0;sub<5 && !landed;sub++) {
        simulate(match);
        const p=match.players[0], ball=match.getBallPosition3D();
        // Mirror the shipping tick: phase effects (including net/meteor), then render the authoritative state.
        app.handlePhaseAudioEffects(match.phase,match.players,match.feedbackState,ball,0);
        if (course === 'SPX101' && p.finishOutcome === 'basket' && p.finishResolutionSec >= flight.rimResolutionSec && !lastImpact) {
          engine.triggerBasketCelebration(true);
        }
        render(match,currentFrame/fps,true);
        const root=engine.chars[0].root.position;
        const body=engine.chars[0].body;
        const hipHeight=body.localToWorld(root.clone().set(0,.95,0)).y;
        if(!p.finishKind) standingHeight=hipHeight;
        const lift=Math.max(0,hipHeight-standingHeight);
        if(p.finishKind==='dunk') {
          checkpoints.gather ??= currentFrame;
          if(currentFrame % 3 === checkpoints.gather % 3 && p.finishResolutionSec < flight.rimResolutionSec) {
            const palm = engine.chars[0].getPalmPosition().clone().sub(root);
            motion.push([...body.quaternion.toArray(), ...palm.toArray()]);
          }
          if(p.finishElapsedSec+1e-6>=flight.gatherSec) checkpoints.takeoff ??= currentFrame;
          if(p.finishElapsedSec+1e-6>=flight.holdElapsedSec || p.finishResolutionSec>=0) checkpoints.apex ??= currentFrame;
          if(checkpoints.takeoff!=null && !launchRoot) launchRoot=root.clone();
          if(checkpoints.takeoff!=null && p.finishResolutionSec<flight.rimResolutionSec) {
            // Read the final skinned hand's world-space location *after* the flip.
            const hand=limbs.find(o=>o.name==='hand_l');
            const palm=hand.localToWorld(root.clone().set(0,.075,0));
            const distance=palm.distanceTo(engine.displayedBall);
            const sample={distance,frame:currentFrame,resolution:p.finishResolutionSec};
            if(distance>maxHandGap.distance) maxHandGap=sample;
            if(p.finishResolutionSec>flight.rimResolutionSec-.6 && distance>lateHandGap.distance) lateHandGap=sample;
          }
          maxLift=Math.max(maxLift,lift);
          if(p.finishResolutionSec>=flight.rimResolutionSec) {
            checkpoints.rim ??= currentFrame;
            if(p.finishResolutionSec+1e-6>=flight.landingResolutionSec && checkpoints.landing==null) {
              checkpoints.landing=currentFrame;landingRoot=root.clone();
            }
          }
        }
        if (p.finishOutcome) {
          if(p.finishOutcome!=='basket') throw Error('Unexpected finish outcome');
          lastImpact ||= p.finishResolutionSec>=flight.rimResolutionSec;
        }
        insetContext.drawImage(graphics.domElement,0,0,inset.width,inset.height);
        // This separate inspection camera uses the same posed scene and lighting as the gameplay inset.
        const targetZ=.83*root.z+.17*(-5.25), targetX=.80*root.x;
        // Keep the main view close enough to read the rotation. Use a low mount inside
        // the Fieldhouse roof and tilt upwards during the tall signatures.
        const targetY=1.20+.94*lift;
        shotCamera.aspect=width/height;shotCamera.fov=29.5;shotCamera.clearViewOffset();
        shotCamera.position.set(targetX-6.75,Math.min(6.2,2.12+.67*lift),targetZ+3.30);
        shotCamera.lookAt(targetX,targetY,targetZ);
        shotCamera.updateProjectionMatrix();
        // The reverse sideline faces the shadow side of the athlete. A soft,
        // neutral bounce in this inspection view keeps the hands visible under the roof.
        if(course==='SPX101') engine.hemisphere.groundColor.setHex(0x9a9388);
        graphics.render(engine.scene,shotCamera);
        engine.hemisphere.groundColor.copy(groundBounce);
        if(!body.visible) throw Error('Athlete disappeared at frame '+currentFrame);
        const points=limbs.map(b=>b.getWorldPosition(root.clone()));
        if (p.finishKind==='dunk' && checkpoints.takeoff!=null && checkpoints.landing==null) {
          const ring=root.clone().set(0,3.05,-5.25);
          for(const subject of [...points,ring,engine.displayedBall]) {
            const projected=subject.clone().project(gameCamera);
            if(Math.abs(projected.x)>.985||Math.abs(projected.y)>.985)
              throw Error('Gameplay overview clipped the airborne athlete, ball or hoop at frame '+currentFrame+' '+JSON.stringify(projected));
          }
        }
        if(!checkpoints.rim) points.push(engine.displayedBall.clone());
        for(const point of points) {
          const v=point.project(shotCamera);
          if(Math.abs(v.x)>.93||Math.abs(v.y)>.93 || (v.x<-.54 && v.y>.53))
            throw Error('Inspection camera cropped or inset covered athlete at frame '+currentFrame+' '+JSON.stringify(v));
        }
        ctx.drawImage(graphics.domElement,0,0,width,height);
        ctx.fillStyle='#10252b'; ctx.fillRect(16,14,inset.width+4,inset.height+4);
        ctx.drawImage(inset,18,16);
        if(p.finishKind==='dunk') {
          // A compact phase cue remains legible when the MP4 is shared outside the gallery.
          const phase=checkpoints.landing!=null?'LANDING':checkpoints.rim!=null?'RIM CONTACT':
            p.finishResolutionSec>.055?'DESCENT':checkpoints.apex!=null?'APEX':
            checkpoints.takeoff!=null?'ASCENT':'GATHER';
          ctx.font='600 17px system-ui';ctx.textBaseline='middle';ctx.textAlign='right';
          const labelW=ctx.measureText(phase).width+26;
          ctx.fillStyle='rgba(8,24,30,.89)';ctx.fillRect(width-labelW-18,16,labelW,34);
          ctx.fillStyle='#ffe0a0';ctx.fillText(phase,width-31,33);
        }
        images.push(output.toDataURL('image/jpeg',.91).split(',')[1]);
        currentFrame++;
        landed=checkpoints.landing!=null && currentFrame-checkpoints.landing>=22 && lastImpact;
        if(currentFrame>1000) throw Error('Did not complete the dunk');
      }
      const observedRangeM=launchRoot && landingRoot ? Math.hypot(launchRoot.x-landingRoot.x,launchRoot.z-landingRoot.z) : null;
      return {images,landed,frames:currentFrame,checkpoints,maxLift,maxHandGap,lateHandGap,observedRangeM,motion:landed?motion:[],style:match.players[0].dunkStyle,
        week:match.players[0].campaignDunkLevel,outcome:match.players[0].finishOutcome};
    };
  },{fps,width,height,course});
  for (const dunk of selected) {
    const filename=dunk.slug+'.mp4', target=path.join(clipDir,filename), tmp=target+'.partial.mp4';
    const {seed,athlete} = await page.evaluate(d => window.beginDunk(d), dunk);
    const flight=dunkFlight(athlete);
    await page.evaluate(value=>window.setInspectionFlight(value),flight);
    const encoder = spawn(ffmpeg,['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','23','-pix_fmt','yuv420p','-movflags','+faststart',tmp],{stdio:['pipe','ignore','inherit']});
    const done = once(encoder,'close');
    let result;
    do {
      result = await page.evaluate(() => window.captureDunkFrames());
      for(const image of result.images) {
        if(!encoder.stdin.write(Buffer.from(image,'base64'))) await once(encoder.stdin,'drain');
      }
    } while(!result.landed);
    encoder.stdin.end();
    assert.equal((await done)[0],0,'H.264 encoding failed');
    assert.equal(result.style,dunk.style);assert.equal(result.week,dunk.week);assert.equal(result.outcome,'basket');
    if(process.argv[2]) console.log('Flight checks',JSON.stringify({handGap:result.maxHandGap,late:result.lateHandGap,range:result.observedRangeM,modelRange:flight.distanceM}));
    assert.ok(result.maxHandGap.distance<.20,'Ball lost contact with the shooting hand: '+JSON.stringify(result.maxHandGap));
    assert.ok(Math.abs(flight.distanceM-result.observedRangeM)<.16,'Rendered jump range differs from model');
    const {gather,takeoff,apex,rim,landing}=result.checkpoints;
    assert.ok(gather>0 && gather<takeoff && takeoff<apex && apex<rim && rim<landing && Math.abs(result.maxLift-flight.peakRiseM)<.30, JSON.stringify({checkpoints:result.checkpoints,maxLift:result.maxLift}));
    const decoded = spawnSync(ffmpeg,['-v','error','-i',tmp,'-vf','scale=64:36','-pix_fmt','gray','-f','rawvideo','-'],{maxBuffer:(result.frames+1)*64*36});
    assert.equal(decoded.status,0,'Video failed to decode');
    const bytes=decoded.stdout, area=64*36;
    assert.equal(bytes.length/area,result.frames,'Decoded frame count mismatch');
    const frames=[gather,takeoff,apex,rim,landing].map(f=>bytes.subarray(f*area,(f+1)*area));
    for(const frame of frames) assert.ok(Math.max(...frame)-Math.min(...frame)>70,'Blank inspection image');
    for(let i=1;i<frames.length;i++) {
      const change=frames[i].reduce((sum,v,j)=>sum+Math.abs(v-frames[i-1][j]),0)/area;
      assert.ok(change>2,'Frozen inspection image');
    }
    const poster=spawnSync(ffmpeg,['-v','error','-y','-ss',String(apex/fps),'-i',tmp,'-frames:v','1','-q:v','3',path.join(posterDir,dunk.slug+'.jpg')]);
    assert.equal(poster.status,0,'Poster generation failed');
    await rename(tmp,target);
    const sha256=createHash('sha256').update(await readFile(target)).digest('hex');
    const clip={name:dunk.name,slug:dunk.slug,filename,group:dunk.group,...(dunk.week?{week:dunk.week}:{}),duration:result.frames/fps,frames:result.frames,seed,checkpoints:result.checkpoints,flight,observedRiseM:result.maxLift,observedRangeM:result.observedRangeM,maxPalmToBallCentreM:result.maxHandGap.distance,sha256};
    assert.ok(result.motion.length>12,'Missing in-flight rotation or hand samples');
    motionTraces.push(result.motion);
    clips.push(clip); console.log(dunk.name,clip.frames+' frames',clip.duration.toFixed(2)+'s',sha256.slice(0,12));
  }
  await Promise.all(modelDigests);
  assert.deepEqual(errors,[],'Browser errors');
  assert.equal(new Set(clips.map(c=>c.sha256)).size,clips.length,'Duplicate clip bytes');
  if(!process.argv[2]) {
    assert.equal(clips.length,catalog.length);
    // Check the athlete, independently of the changing waves, shadows and cameras.
    // Rotation separation in radians, plus relative palm position separation in metres.
    const motionPairs = [];
    for(let a=0;a<clips.length;a++) for(let b=0;b<a;b++) {
      const traceA=motionTraces[a], traceB=motionTraces[b];
      // The unlocks have different airtimes. Compare equivalent fractions of
      // the gather-to-rim motion, including the endpoints, rather than wall ticks.
      const samples=64;
      let sum=0;
      for(let f=0;f<samples;f++) {
        const x=traceA[Math.round(f*(traceA.length-1)/(samples-1))];
        const y=traceB[Math.round(f*(traceB.length-1)/(samples-1))];
        const dot=Math.abs(x[0]*y[0]+x[1]*y[1]+x[2]*y[2]+x[3]*y[3]);
        const angle=2*Math.acos(Math.min(1,dot));
        sum += angle**2 + (x[4]-y[4])**2 + (x[5]-y[5])**2 + (x[6]-y[6])**2;
      }
      motionPairs.push({pair:[clips[a].slug,clips[b].slug],separation:Math.sqrt(sum/samples)});
    }
    const closestMotionPair=motionPairs.sort((a,b)=>a.separation-b.separation)[0];
    assert.ok(closestMotionPair.separation>.05,'Duplicate athlete motion: '+JSON.stringify(closestMotionPair));
    await writeFile(path.join(out,'manifest.json'), JSON.stringify({
      course,fps,width,height,releaseAssets:assetHashes,motionVerification:{comparedPairs:motionPairs.length,closestMotionPair},method:'Scripted solo '+course+' possession in the built game, 60 fixed ticks/s. Seeded genuine makes, correct attacker and incorrect defender answers submitted on the first duel tick. Main view is a shooting-hand-side inspection camera with neutral fill in the Fieldhouse. Inset is the gameplay camera. Flight metrics use the game projectile model and exclude presentation slowdown. Silent H.264 video.',clips
    },null,2)+'\n');
  }
} finally { await browser.close(); }
