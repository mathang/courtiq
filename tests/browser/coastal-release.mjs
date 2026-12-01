// Reproducible hard-mode possession. Set COURTIQ_URL, REVIEW_OUT and PW_CHANNEL as needed.
import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = new URL(process.env.COURTIQ_URL || 'http://127.0.0.1:4871');
const course = process.env.COURTIQ_COURSE || 'SPX100';
assert.ok(['SPX100','SPX101'].includes(course));
url.searchParams.set('course', course);
url.searchParams.set('difficulty', 'hard');
const out = process.env.REVIEW_OUT || 'output/release-qa/local';
const viewport = process.argv[2] || 'desktop';
const attack = process.argv[3] || 'drive';
assert.ok(['desktop', 'portrait', 'landscape'].includes(viewport));
assert.ok(['drive', 'cut', 'hesitate'].includes(attack));
await mkdir(out, { recursive: true });
const touch = viewport !== 'desktop';
const [width, height] = viewport === 'desktop' ? [1440, 900] : viewport === 'portrait' ? [390, 844] : [844, 390];
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : [],
});
try {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  const input = touch && await page.context().newCDPSession(page);
  const errors = [], assets = {}, checkpoints = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (new URL(r.url()).pathname.startsWith('/assets/')) assets[new URL(r.url()).pathname] = r.status(); });
  await page.goto(url.href);
  await page.waitForFunction(() => window.render_game_to_text && JSON.parse(window.render_game_to_text()).playerModels.every(v => v === 'ready'));
  const state = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const step = ms => page.evaluate(v => window.advanceTime(v), ms);
  const tap = selector => touch ? page.locator(selector).tap() : page.locator(selector).click();
  async function frame(name) {
    const s = await state();
    await page.screenshot({ path: out + '/' + name + '.jpg', quality: 88 });
    checkpoints.push({name, phase:s.phase, attacker:s.attacker, clock:s.clockMs, players:s.players.map(p => [p.x,p.z]), score:s.score,
      camera:s.presentation.camera, rendering:s.presentation.rendering, commentary:s.commentary, animations:s.presentation.animations,
      forecast:s.defensiveForecast, move:s.players[0].lastTrick});
  }
  async function move(x, z, turbo, ms) {
    if (touch) {
      const b = await page.locator('#touch-joystick-base').boundingBox();
      const pt = (b,x,y,id) => ({x:b.x+b.width*x, y:b.y+b.height*y,id});
      const center=pt(b,.5,.5,1), target=pt(b,.5+.42*x,.5+.42*z,1);
      const sprint = turbo ? [pt(await page.locator('#btn-touch-sprint').boundingBox(),.5,.5,2)] : [];
      await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[center,...sprint]});
      await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[target,...sprint]});
      await step(ms);
      await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    } else {
      const keys = [x>0?'KeyD':x<0?'KeyA':null,z<0?'KeyW':z>0?'KeyS':null,turbo?'KeyL':null].filter(Boolean);
      for(const key of keys) await page.keyboard.down(key);
      await step(ms);
      for(const key of keys) await page.keyboard.up(key);
    }
  }
  await step(0);
  if (process.argv.includes('--courtside')) {
    await tap('#btn-venue-cameras');
    await page.locator('#venue-viewer[open]').waitFor();
    for (const view of (course === 'SPX100' ? ['player','rival','surf','dolphins'] : ['player','rival','arena','supporters','baseline'])) {
      await tap('[data-venue-view="'+view+'"]');
      await step(view === 'dolphins' ? 1100 : 450);
      await frame('00-view-'+view);
    }
    await page.keyboard.press('Escape');
    await page.locator('#venue-viewer').waitFor({state:'hidden'});
    assert.equal(await page.evaluate(() => document.activeElement?.id),'btn-venue-cameras');
    await tap('#btn-venue-cameras');
    await tap('#venue-play');
  } else {
    await tap('#btn-start-solo');
  }
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).phase === 'Possession');
  await step((await state()).possessionCountdownMs + 75);
  const opening = await state();
  assert.equal(opening.course,course);
  assert.equal(opening.presentation.rendering.mode,'high');
  await frame('01-tip');
  function checkClock(s) {
    if (course !== 'SPX101' || !touch || !process.argv.includes('--check-clock')) return;
    const camera = s.presentation.camera;
    assert.ok(camera.subjects.slice(-2).every(p => p.y >= camera.safeRect.top - .005),
      'The shot-clock housing clears the top HUD');
  }
  checkClock(opening);
  await move(attack === 'cut' ? -1 : 1, 0, false, attack === 'hesitate' ? 260 : 490);
  if (touch) await tap('#btn-touch-trick'); else await page.keyboard.press('KeyK');
  await move(attack === 'cut' ? 1 : 0, -1, true, 870);
  await frame('02-drive');
  checkClock(await state());
  const subjects = (await state()).presentation.camera.subjects;
  assert.ok(subjects.every(p => p.x >= .035 && p.x <= .965), 'Athletes and rim stay visible through the cut');
  assert.ok(Math.hypot((await state()).players[0].x-opening.players[0].x,(await state()).players[0].z-opening.players[0].z)>.3);
  if (process.argv.includes('--coach')) {
    await tap('#btn-coach-film');
    const frozen = (await state()).clockMs;
    await step(600);
    assert.equal((await state()).clockMs, frozen);
    await tap('[data-read="up"]');
    await tap('#film-reveal');
    await tap('#film-compare');
    await page.locator('#film-example-stat').waitFor({state:'visible'});
    const measured = await page.locator('#film-example-error').innerText();
    assert.match(measured, /[0-9]+\.[0-9]{2} m/);
    await frame('02-film');
    await tap('#film-resume');
    await page.locator('#coach-film').waitFor({state:'hidden'});
  }
  if (attack !== 'drive' && (await state()).phase === 'Possession' && (await state()).attacker === 0) {
    if (touch) await tap('#btn-touch-shoot'); else await page.keyboard.press('KeyJ');
    await step(30);
    assert.equal((await state()).phase, 'QuestionReady', 'Human took the shot');
  }
  for(let i=0;i<4;i++) {
    await step(i === 0 ? 780 : 460);
    await frame('03-coast-'+i);
  }
  if ((await state()).phase === 'Possession' && (await state()).attacker === 0) {
    if (touch) await tap('#btn-touch-shoot'); else await page.keyboard.press('KeyJ');
    await step(1250);
  }
  for (let i = 0; i < 24 && (await state()).phase === 'QuestionReady'; i++) await step(100);
  await frame('04-attempt');
  const final = await state();
  assert.equal(final.phase,'Duel');
  checkClock(final);
  if (process.argv.includes('--resolve')) {
    const banks = 'content/approved-packs';
    const files = (await readdir(banks)).filter(f => f.endsWith('.json'));
    const questions = (await Promise.all(files.map(async f => JSON.parse(await readFile(banks+'/'+f,'utf8')).questions))).flat();
    if (viewport === 'landscape') {
      // Exercise the actual longest approved answer set while the responsive panel is visible.
      const length = q => q.stem.length + q.options.reduce((a,o) => a+o.text.length,0);
      const stress = questions.filter(q=>q.course===course).sort((a,b)=>length(b)-length(a))[0];
      const layout = await page.evaluate(({stem,options})=>{
        const nodes = [document.querySelector('#q-stem-text'),...document.querySelectorAll('#q-options-grid .opt-text')];
        const saved = nodes.map(e=>e.textContent);
        nodes.forEach((e,i)=>{e.textContent = i ? options[i-1].text : stem;});
        const panel = document.querySelector('.question-panel').getBoundingClientRect();
        const footer = document.querySelector('.question-footer-status').getBoundingClientRect();
        const body = document.querySelector('.question-scroll-body');
        const result = {visible:footer.bottom<=panel.bottom && footer.top>=panel.top,scrollable:body.scrollHeight>=body.clientHeight};
        nodes.forEach((e,i)=>{e.textContent=saved[i];});
        return result;
      },stress);
      assert.ok(layout.visible && layout.scrollable,'Long landscape questions retain their status footer');
    }
    const question = questions.find(q => q.id === final.questionId);
    assert.ok(question);
    const correct = question.options.find(o => o.id===question.correctOptionId).text;
    await step(Math.max(0,final.duel.readingMs-final.duel.elapsedMs)+50);
    const options = await page.locator('#q-options-grid .opt-text').allTextContents();
    const index = options.findIndex(o => o.trim()===correct.trim());
    assert.ok(index>=0);
    if(touch) await tap('#btn-opt-'+index); else await page.keyboard.press('Digit'+(index+1));
    for(let i=0;i<40 && (await state()).phase!=='Feedback';i++) await step(500);
    assert.equal((await state()).phase,'Feedback');
    await frame('05-feedback');
    if (viewport === 'landscape') {
      const box = await page.locator('.feedback-card').boundingBox();
      assert.ok(box.x >= width * .46 && box.y >= 48,'Landscape feedback preserves the court and score');
    }
    await tap('#btn-next-possession');
    await step(100);
    assert.equal((await state()).phase,'Possession');
    await frame('06-next');
  }
  assert.deepEqual(errors,[]);
  assert.ok(!Object.values(assets).some(code => code >= 400));
  const report={url:url.href,viewport,attack,errors,assets,checkpoints};
  await writeFile(out+'/playtest.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify({viewport,attack,errors,phases:checkpoints.map(c=>c.phase),out}));
} finally { await browser.close(); }
