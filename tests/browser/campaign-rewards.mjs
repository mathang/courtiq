import assert from 'node:assert/strict';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { dunkFlight } from '../../shared/rules/dunkFlight.ts';
import { newCampaign, campaignOpponent, recordWin, saveCampaign } from '../../shared/campaign/progression.ts';

// Model-generated progress lets this final-week visual regression start after the season.
const savedMap = new Map();
const storage = {getItem: key => savedMap.get(key) ?? null, setItem: (key, value) => savedMap.set(key, value)};
let progress = newCampaign();
for (let week = 1; week <= 12; week++) {
  for (let index = 0; index < 3; index++) {
    progress = recordWin(progress, campaignOpponent(week, index), true).progress;
  }
}
const baseUrl = process.env.COURTIQ_URL ?? 'http://127.0.0.1:4173';
const course = new URL(baseUrl).searchParams.get('course') || 'SPX101';
saveCampaign(progress, storage, course);
const [key, value] = [...savedMap][0];
const save = { key, value };

const out = process.env.REVIEW_OUT || 'output/campaign-finale';
await mkdir(out, { recursive: true });
const dir = 'content/approved-packs';
const bank = (await Promise.all((await readdir(dir)).filter(f => f.startsWith(course.toLowerCase()+'-') && f.endsWith('.json')).map(async f =>
  JSON.parse(await readFile(dir + '/' + f, 'utf8')).questions))).flat();
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL, args: process.platform === 'darwin'
  ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  let scored = false;
  for (let attempt = 0; attempt < 5 && !scored; attempt++) {
    const page = await browser.newPage({ viewport: { width: 1120, height: 740 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(({ save, attempt }) => {
      if (localStorage.getItem(save.key) === null) localStorage.setItem(save.key, save.value);
      let seed = 991 + attempt * 113;
      Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    }, { save, attempt });
    await page.goto(baseUrl);
    await page.waitForFunction(() => window.render_game_to_text &&
      JSON.parse(window.render_game_to_text()).playerModels.every(m => m === 'ready'));
    const step = ms => page.evaluate(n => window.advanceTime(n), ms);
    const state = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));
    await step(0);
    if (attempt === 0) {
      await page.locator('#btn-open-campaign').click();
      await page.locator('#btn-campaign-locker').click();
      const gear = page.locator('#campaign-locker-items [data-item-id]');
      assert.equal(await gear.count(), 36);
      assert.equal(await page.locator('[data-dunk-week]').count(), 12);
      const item = await page.locator('[data-item-id][aria-pressed="false"]').first().getAttribute('data-item-id');
      await page.locator('[data-item-id="' + item + '"]').click();
      assert.match(await page.locator('[data-dunk-week="12"]').innerText(), /Up next/);
      await page.locator('#btn-close-campaign').click();
      // Keep the user's selected save through reload; the init script seeds an empty browser only.
      await page.reload();
      await page.locator('#btn-open-campaign').click();
      await page.locator('#btn-campaign-locker').click();
      assert.equal(await page.locator('[data-item-id="' + item + '"]').getAttribute('aria-pressed'), 'true');
      assert.match(await page.locator('[data-dunk-week="12"]').innerText(), /Up next/);
      await page.screenshot({path: out + '/earned-locker.png'});
      await page.locator('#btn-close-campaign').click();
      await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).playerModels.every(m => m === 'ready'));
      await step(0);
    }
    await page.locator('#btn-start-solo').click();
    await step(30);
    const first = await state();
    assert.equal(first.players[0].campaignDunkUnlocked, 12);
    assert.equal(first.players[0].campaignDunkDebut, 12);
    if (first.possessionCountdownMs > 0) await step(first.possessionCountdownMs + 25);
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyL');
    await step(500);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('KeyL');
    const release = (await state()).players[0];
    assert.ok(Math.hypot(release.x, release.z + 5.25) < 6.75);
    await page.keyboard.press('KeyJ');
    await step(50);
    const gather = await state();
    if (gather.players[0].finishKind !== 'dunk') {
      await page.close();
      continue;
    }
    const flight = dunkFlight(gather.players[0]);
    assert.equal(flight.heightMultiplier, 5);
    for (let frame = 0; frame < Math.ceil(flight.holdElapsedSec / .075) + 6 && (await state()).phase === 'QuestionReady'; frame++) await step(75);
    const live = await state();
    assert.equal(live.phase, 'Duel');
    assert.equal(live.presentation.campaign.activeSignature, 12);
    assert.equal(live.players[0].campaignDunkDebut, 0);
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).nextDunkWeek, save.key), 0);
    assert.ok(live.presentation.campaign.meteor > 0.65, 'The player and ball should glow as one Meteor at the apex');
    assert.equal(live.audio.counts.meteor, 1, 'One ignition on takeoff');
    await page.screenshot({path: out + '/meteor.png'});
    const stem = (await page.locator('#q-stem-text').innerText()).trim();
    const q = bank.find(q => q.stem === stem);
    assert.ok(q);
    const wanted = q.options.find(o => o.id === q.correctOptionId).text;
    const choices = await page.locator('#q-options-grid .opt-text').allTextContents();
    const index = choices.findIndex(t => t.trim() === wanted.trim());
    assert.ok(index >= 0);
    await step(Math.max(0, live.duel.readingMs - live.duel.elapsedMs) + 25);
    await page.keyboard.press('Digit' + (index + 1));
    let current = await state();
    for (let n = 0; n < 100 && current.phase === 'Duel'; n++) {
      await step(160);
      current = await state();
    }
    let burst = false;
    for (let n = 0; n < Math.ceil(flight.landingResolutionSec / .045) + 20 && (current.phase === 'Resolution' || current.phase === 'Feedback'); n++) {
      await step(45);
      current = await state();
      if (current.phase === 'Resolution') assert.ok(await page.locator('#feedback-overlay').isHidden(), 'Keep the descent and landing visible');
      if (current.presentation.campaign.fireworks) {
        assert.equal(current.players[0].finishOutcome, 'basket', 'Backboard celebration requires a made dunk');
        await page.screenshot({path: out + '/fireworks.png'});
        await step(1550);
        assert.equal((await state()).presentation.campaign.fireworks, false);
        assert.equal((await state()).phase, 'Feedback');
        const summary = page.locator('#fb-dunk-flight summary');
        assert.ok(await summary.isVisible());
        assert.equal(await page.locator('#fb-dunk-flight').evaluate(el => el.open), false);
        await summary.click();
        assert.match(await page.locator('#fb-flight-peak').innerText(), /Meteor Dunk · 9.20 m peak rise · 5×/);
        assert.equal(await page.locator('#fb-flight-vertical').innerText(), flight.verticalTakeoffMps.toFixed(2)+' m/s');
        assert.equal(await page.locator('#fb-flight-forward').innerText(), flight.horizontalTakeoffMps.toFixed(2)+' m/s');
        assert.equal(await page.locator('#fb-flight-distance').innerText(), flight.distanceM.toFixed(2)+' m');
        assert.equal(await page.locator('#fb-flight-time').innerText(), flight.airtimeSec.toFixed(2)+' s');
        await page.screenshot({path: out + '/flight-stats.png'});
        await page.locator('#btn-next-possession').click();
        await step(30);
        assert.equal((await state()).phase, 'Possession');
        scored = burst = true;
        break;
      }
      if (current.phase === 'Feedback') break;
    }
    assert.deepEqual(errors, []);
    console.log('Finale shot', attempt + 1, { phase: (await state()).phase, score: (await state()).score, burst });
    await page.close();
  }
  assert.ok(scored, 'Expected a made inside-arc finale dunk and backboard fireworks');
} finally {
  await browser.close();
}
