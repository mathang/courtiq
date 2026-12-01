import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.COURTIQ_URL || 'http://127.0.0.1:4871/';
const out = process.env.REVIEW_OUT || 'output/gameplay-camera';
const screens = {desktop:[1280,800], landscape:[844,390], portrait:[390,844]};
const views = ['broadcast','sideline','baseline'];
const requested = process.argv.slice(2);
await mkdir(out,{recursive:true});
const browser = await chromium.launch({
  channel:process.env.PW_CHANNEL || 'chrome',
  args:process.platform === 'darwin' ? ['--use-angle=metal'] : [],
});

try {
  for (const screen of requested.length ? requested : Object.keys(screens)) {
    assert.ok(screen in screens, screen);
    const [width,height] = screens[screen];
    const touch = screen !== 'desktop';
    const page = await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
    const cdp = touch ? await page.context().newCDPSession(page) : null;
    const errors = [], report = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    const press = selector => touch ? page.locator(selector).tap() : page.locator(selector).click();
    const state = () => page.evaluate(()=>JSON.parse(window.render_game_to_text()));
    const step = ms => page.evaluate(t=>window.advanceTime(t),ms);
    let savedView = 'broadcast';

    async function start(course) {
      const url = new URL(base);
      url.searchParams.set('course',course);
      await page.goto(url.href);
      await page.waitForFunction(()=>window.render_game_to_text &&
        JSON.parse(window.render_game_to_text()).playerModels.every(s=>s==='ready'));
      await step(0);
      await press('#btn-start-solo');
      await step((await state()).possessionCountdownMs+100);
      const opened = await state();
      assert.equal(opened.course,course);
      assert.equal(opened.phase,'Possession');
      assert.equal(opened.presentation.gameplayView,savedView,'Previous camera survives navigation');
    }
    async function select(view) {
      const before = await state();
      await press('#btn-game-camera');
      await step(400);
      const paused = await state();
      assert.equal(paused.phase,before.phase);
      assert.equal(paused.clockMs,before.clockMs,'Opening the picker pauses the possession clock');
      if (before.phase === 'Duel') {
        assert.equal(paused.questionId,before.questionId);
        assert.equal(paused.duel.elapsedMs,before.duel.elapsedMs,'Camera picker pauses the answer timer');
      }
      const option = page.locator('[data-game-camera="'+view+'"]');
      const box = await option.boundingBox();
      assert.ok(box && box.x >= 0 && box.y >= 0 && box.x+box.width <= width+1 && box.y+box.height <= height+1,
        'Camera picker fits '+screen);
      await press('[data-game-camera="'+view+'"]');
      await option.waitFor({state:'hidden'});
      await step(650);
      assert.equal((await state()).presentation.gameplayView,view);
      savedView = view;
    }
    async function move() {
      if (cdp) {
        const box = await page.locator('#touch-joystick-base').boundingBox();
        const pt = x => ({x:box.x+box.width*x,y:box.y+box.height*.5,id:1});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt(.5)]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[pt(.86)]});
        await step(240);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      } else {
        await page.keyboard.down('KeyD');
        await step(240);
        await page.keyboard.up('KeyD');
      }
    }
    async function frame(course,view,phase) {
      const s = await state(), {camera,gameplayView} = s.presentation;
      assert.equal(s.phase,phase);
      assert.equal(gameplayView,view);
      const image = await page.screenshot({path:out+'/'+[course,screen,view,phase].join('-')+'.jpg',quality:84});
      if (course === 'SPX101' && phase === 'Duel') {
        // Projection bounds also pass from behind an opaque roof. Check that the visible
        // shot area actually contains the hardwood between the HUD and the question.
        const hardwood = await page.evaluate(async ({src, rect, right})=>{
          const photo = new Image();
          photo.src = src;
          await photo.decode();
          const canvas = document.createElement('canvas');
          canvas.width = 90; canvas.height = 65;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(photo,.08*photo.width,rect.top*photo.height,
            (right-.08)*photo.width,(rect.bottom-rect.top)*photo.height,0,0,90,65);
          const rgba = ctx.getImageData(0,0,90,65).data;
          let wood = 0;
          for (let i=0;i<rgba.length;i+=4) {
            const [r,g,b] = rgba.subarray(i,i+3);
            if (r>140 && g>107 && g>1.08*b && r>1.04*g && r<1.65*g) wood++;
          }
          return wood/(90*65);
        }, {src:'data:image/jpeg;base64,'+image.toString('base64'),rect:camera.safeRect,
          right:screen==='landscape'?.46:.92});
        assert.ok(hardwood>.015,'Indoor court occluded: '+screen+' '+view+' floor fraction '+hardwood);
      }
      report.push({course,view,phase,camera});
      const right = screen === 'landscape' && phase === 'Duel' ? .475 : 1;
      assert.ok(camera.subjects.length >= 3,phase+' subjects');
      for (const p of camera.subjects) {
        assert.ok(p.x >= 0 && p.x <= right+.012 && p.y >= camera.safeRect.top-.012 &&
          p.y <= camera.safeRect.bottom+.012,
          [course,screen,view,phase,'subject '+JSON.stringify(p),'safe '+JSON.stringify(camera.safeRect)].join(' '));
      }
      return camera.position;
    }

    for (const course of ['SPX101','SPX100']) {
      const positions = [];
      for (const view of views) {
        await start(course);
        if (!touch && view === 'broadcast') {
          await page.keyboard.press('KeyC');
          await step(500);
          const next = views[(views.indexOf(savedView)+1)%views.length];
          assert.equal((await state()).presentation.gameplayView,next,'C cycles the camera during play');
        }
        await select(view);
        const cameraPosition = await frame(course,view,'Possession');
        positions.push(cameraPosition);
        const athlete = (await state()).players[0];
        await move();
        const moved = (await state()).players[0];
        const dx = moved.x-athlete.x, dz = moved.z-athlete.z;
        assert.ok(Math.hypot(dx,dz)>.05,'Movement works in '+view);
        // The camera-to-athlete ground vector defines screen right for this position.
        const rightward = dx*(cameraPosition[2]-athlete.z) - dz*(cameraPosition[0]-athlete.x);
        assert.ok(rightward>0,'Pressing right moves the ballhandler towards screen right in '+view);
        if (touch) await press('#btn-touch-shoot');
        else await page.keyboard.press('KeyJ');
        await step(1250);
        for (let i=0;i<36 && (await state()).phase==='QuestionReady';i++) await step(100);
        await step(600);
        await frame(course,view,'Duel');
        if (view === 'baseline') {
          const original = await state();
          await select('sideline');
          const switched = await state();
          assert.equal(switched.questionId,original.questionId);
          assert.equal(switched.phase,'Duel');
          assert.ok(switched.duel.elapsedMs>original.duel.elapsedMs,'Answer timer resumes when the picker closes');
          assert.notDeepEqual(switched.presentation.camera.position,original.presentation.camera.position);
          await select(view);
          const duel = (await state()).duel;
          await step(Math.max(0,duel.readingMs-duel.elapsedMs)+40);
          await press('#btn-opt-0');
          for (let i=0;i<40 && (await state()).phase!=='Feedback';i++) await step(500);
          assert.equal((await state()).phase,'Feedback');
          await press('#btn-next-possession');
          await step(100);
          const next = await state();
          assert.equal(next.phase,'Possession');
          assert.equal(next.presentation.gameplayView,view);
        }
      }
      for (let i=0;i<positions.length;i++) for (let j=0;j<i;j++) {
        assert.ok(Math.hypot(...positions[i].map((n,k)=>n-positions[j][k]))>1.5,
          'Distinct physical camera positions for '+course+' '+views[i]+' and '+views[j]);
      }
    }

    await start('SPX101');
    await press('#btn-open-settings');
    await page.locator('#chk-reduced-motion').check();
    await press('#btn-close-settings');
    const steady = [];
    for (const view of views) {
      await select(view);
      const a = (await state()).presentation.camera;
      await step(300);
      const b = (await state()).presentation.camera;
      assert.equal(b.mode,'steady');
      assert.deepEqual(b.position,a.position,'Reduced motion holds the chosen camera steady');
      steady.push(b.position);
    }
    assert.equal(new Set(steady.map(p=>p.join(','))).size,3,'Reduced motion supports three distinct camera positions');
    assert.deepEqual(errors,[]);
    await writeFile(out+'/'+screen+'.json',JSON.stringify({base,screen,errors,steady,report},null,2));
    console.log(screen+' passed both courts, three physical angles, input, shot framing, reload and reduced motion.');
    await page.close();
  }
} finally { await browser.close(); }
