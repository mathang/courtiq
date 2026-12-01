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
    const output = document.createElement('canvas'), inset = document.createElement('canvas');
    output.width = width; output.height = height; inset.width = 264; inset.height = 148;
    const ctx = output.getContext('2d')!, insetContext = inset.getContext('2d')!;
    const stepMs = 1000 / fps;
    const neutral = {moveX:0,moveZ:0,shoot:false,sprint:false};
    let match, currentFrame=0, checkpoints, motion, standingHeight=.95, maxLift=0, landed=false, lastImpact=false;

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
    window.beginDunk = ({style,week}) => {
      for (let seed=1;seed<=3000;seed++) {
        const candidate=newMatch(seed,week);
        for(let i=0;i<240 && !candidate.players[0].finishOutcome;i++) simulate(candidate);
        const p=candidate.players[0];
        if(p.finishKind !== 'dunk' || p.dunkStyle !== style || p.campaignDunkLevel !== week || p.finishOutcome !== 'basket') continue;
        match = newMatch(seed,week);
        app.soloEngine = match;
        engine.setCampaignLook({}, {}, week, 12);
        for(let f=0;f<40;f++) render(match,(f-40)/fps,false);
        currentFrame=0; checkpoints={}; motion=[]; standingHeight=.95; maxLift=0; landed=false; lastImpact=false;
        return seed;
      }
      throw Error('Could not find a matching seeded basket');
    };
    window.captureDunkFrames = () => {
      const images: string[] = [];
      for(let sub=0;sub<5 && !landed;sub++) {
        simulate(match);
        const p=match.players[0], ball=match.getBallPosition3D();
        // Mirror the shipping tick: phase effects (including net/meteor), then render the authoritative state.
        app.handlePhaseAudioEffects(match.phase,match.players,match.feedbackState,ball,0);
        if (course === 'SPX101' && p.finishOutcome === 'basket' && p.finishResolutionSec >= .30 && !lastImpact) {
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
          if(currentFrame % 3 === checkpoints.gather % 3 && p.finishResolutionSec < .30) {
            const palm = engine.chars[0].getPalmPosition().clone().sub(root);
            motion.push([...body.quaternion.toArray(), ...palm.toArray()]);
          }
          if(lift>.32) checkpoints.takeoff ??= currentFrame;
          maxLift=Math.max(maxLift,lift);
          if(p.finishResolutionSec>=.30) {
            checkpoints.rim ??= currentFrame;
            if(lift<.17 && p.finishResolutionSec>.76) checkpoints.landing ??= currentFrame;
          }
        }
        if (p.finishOutcome) {
          if(p.finishOutcome!=='basket') throw Error('Unexpected finish outcome');
          lastImpact ||= p.finishResolutionSec>=.30;
        }
        insetContext.drawImage(graphics.domElement,0,0,inset.width,inset.height);
        // This separate inspection camera uses the same posed scene and lighting as the gameplay inset.
        const targetZ=.82*root.z + .18*(-5.25);
        const targetX=.63*root.x;
        shotCamera.aspect=width/height;shotCamera.fov=38;shotCamera.clearViewOffset();shotCamera.updateProjectionMatrix();
        shotCamera.position.set(targetX+7.4,2.48,targetZ+1.80);
        shotCamera.lookAt(targetX,1.76+.50*Math.min(1.85,lift),targetZ);
        graphics.render(engine.scene,shotCamera);
        const ballScreen=engine.displayedBall.clone().project(shotCamera);
        const hipScreen=body.localToWorld(root.clone().set(0,.95,0)).project(shotCamera);
        if([ballScreen,hipScreen].some(v=>Math.abs(v.x)>.96||Math.abs(v.y)>.96))
          throw Error('Inspection camera cropped a subject at frame '+currentFrame+' '+JSON.stringify([ballScreen,hipScreen]));
        ctx.drawImage(graphics.domElement,0,0,width,height);
        ctx.fillStyle='#10252b'; ctx.fillRect(16,14,inset.width+4,inset.height+4);
        ctx.drawImage(inset,18,16);
        images.push(output.toDataURL('image/jpeg',.91).split(',')[1]);
        currentFrame++;
        landed=checkpoints.landing!=null && currentFrame-checkpoints.landing>=22 && lastImpact;
        if(currentFrame>300) throw Error('Did not complete the dunk');
      }
      return {images,landed,frames:currentFrame,checkpoints,maxLift,motion:landed?motion:[],style:match.players[0].dunkStyle,
        week:match.players[0].campaignDunkLevel,outcome:match.players[0].finishOutcome};
    };
  },{fps,width,height,course});
  for (const dunk of selected) {
    const filename=dunk.slug+'.mp4', target=path.join(clipDir,filename), tmp=target+'.partial.mp4';
    const seed = await page.evaluate(d => window.beginDunk(d), dunk);
    const encoder = spawn(ffmpeg,['-hide_banner','-loglevel','error','-y','-f','image2pipe','-vcodec','mjpeg','-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',tmp],{stdio:['pipe','ignore','inherit']});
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
    const {gather,takeoff,rim,landing}=result.checkpoints;
    assert.ok(gather>0 && gather<takeoff && takeoff<rim && rim<landing && result.maxLift>1, JSON.stringify({checkpoints:result.checkpoints,maxLift:result.maxLift}));
    const decoded = spawnSync(ffmpeg,['-v','error','-i',tmp,'-vf','scale=64:36','-pix_fmt','gray','-f','rawvideo','-']);
    assert.equal(decoded.status,0,'Video failed to decode');
    const bytes=decoded.stdout, area=64*36;
    assert.equal(bytes.length/area,result.frames,'Decoded frame count mismatch');
    const frames=[gather,takeoff,rim,landing].map(f=>bytes.subarray(f*area,(f+1)*area));
    for(const frame of frames) assert.ok(Math.max(...frame)-Math.min(...frame)>70,'Blank inspection image');
    for(let i=1;i<frames.length;i++) {
      const change=frames[i].reduce((sum,v,j)=>sum+Math.abs(v-frames[i-1][j]),0)/area;
      assert.ok(change>2,'Frozen inspection image');
    }
    const poster=spawnSync(ffmpeg,['-v','error','-y','-ss',String((gather+.55*(rim-gather))/fps),'-i',tmp,'-frames:v','1','-q:v','3',path.join(posterDir,dunk.slug+'.jpg')]);
    assert.equal(poster.status,0,'Poster generation failed');
    await rename(tmp,target);
    const sha256=createHash('sha256').update(await readFile(target)).digest('hex');
    const clip={name:dunk.name,slug:dunk.slug,filename,group:dunk.group,...(dunk.week?{week:dunk.week}:{}),duration:result.frames/fps,frames:result.frames,seed,checkpoints:result.checkpoints,sha256};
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
      assert.equal(traceA.length,traceB.length);
      let sum=0;
      for(let f=0;f<traceA.length;f++) {
        const x=traceA[f],y=traceB[f];
        const dot=Math.abs(x[0]*y[0]+x[1]*y[1]+x[2]*y[2]+x[3]*y[3]);
        const angle=2*Math.acos(Math.min(1,dot));
        sum += angle**2 + (x[4]-y[4])**2 + (x[5]-y[5])**2 + (x[6]-y[6])**2;
      }
      motionPairs.push({pair:[clips[a].slug,clips[b].slug],separation:Math.sqrt(sum/traceA.length)});
    }
    const closestMotionPair=motionPairs.sort((a,b)=>a.separation-b.separation)[0];
    assert.ok(closestMotionPair.separation>.05,'Duplicate athlete motion: '+JSON.stringify(closestMotionPair));
    await writeFile(path.join(out,'manifest.json'), JSON.stringify({
      course,fps,width,height,releaseAssets:assetHashes,motionVerification:{comparedPairs:motionPairs.length,closestMotionPair},method:'Scripted solo '+course+' possession in the built game, 60 fixed ticks/s. Seeded genuine makes, correct attacker and incorrect defender answers submitted on the first duel tick. Main view is a courtside inspection camera. Inset is the unmodified gameplay camera. Silent H.264 video.',clips
    },null,2)+'\n');
  }
} finally { await browser.close(); }
