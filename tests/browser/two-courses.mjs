import assert from 'node:assert/strict';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { campaignOpponent, campaignStorageKey, COSMETICS, newCampaign, recordWin, saveCampaign } from '../../shared/campaign/progression.ts';

const url = process.env.COURTIQ_URL ?? 'http://127.0.0.1:4173';
const out = 'output/two-courses';
await mkdir(out, { recursive: true });
const banks = {};
for (const file of await readdir('content/approved-packs')) {
  if (!file.endsWith('.json')) continue;
  const pack = JSON.parse(await readFile('content/approved-packs/' + file, 'utf8'));
  for (const question of pack.questions) banks[question.id] = question;
}
let progress = newCampaign();
for (let win = 0; win < 35; win++) {
  const boss = campaignOpponent(1 + Math.floor(win / 3), win % 3);
  const remaining = COSMETICS.filter(item => !progress.items.includes(item.id));
  const otherPrize = remaining.findIndex(item => item.id !== 'hair-10');
  progress = recordWin(progress, boss, true, () => (otherPrize + .1) / remaining.length).progress;
}
const save = {};
for (const course of ['SPX101', 'SPX100']) saveCampaign(progress, { setItem: (key, value) => { save[key] = value; } }, course);
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

try {
  for (const [course, touch] of [['SPX101', false], ['SPX100', true]]) {
    const page = await browser.newPage({ viewport: touch ? { width: 390, height: 844 } : { width: 1380, height: 880 },
      hasTouch: touch, isMobile: touch });
    const errors = [];
    const responses = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.url().includes('/assets/matchup/')) responses.push([response.url(), response.status()]);
    });
    await page.addInitScript(({ save }) => {
      for (const [key, value] of Object.entries(save)) {
        if (!localStorage.getItem(key)) localStorage.setItem(key, value);
      }
      Math.random = () => .19;
    }, { save });
    await page.goto(url);
    const state = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));
    const step = ms => page.evaluate(value => window.advanceTime(value), ms);
    const click = selector => touch ? page.locator(selector).tap() : page.locator(selector).click();
    await page.waitForFunction(() => window.render_game_to_text && JSON.parse(window.render_game_to_text()).playerModels.every(value => value === 'ready'));
    await step(0);
    await click('[data-course="' + course + '"]');
    assert.equal((await state()).course, course);
    assert.equal((await state()).court, touch ? 'Alex Headland Blacktop' : 'Campus Arena');
    assert.equal(await page.locator('#select-pack option').count(), 12);

    // Check two separately started practice matches with the same bank.
    const drawn = [];
    for (let round = 0; round < 2; round++) {
      await page.selectOption('#select-pack', { index: 1 });
      await click('#btn-start-solo');
      await step(30);
      if (touch) await click('#btn-touch-shoot');
      else await page.keyboard.press('KeyJ');
      await step(900);
      const current = await state();
      assert.equal(banks[current.questionId].week, 2);
      assert.equal(banks[current.questionId].course, course);
      drawn.push(current.questionId);
      if (round === 0) {
        // A reload must preserve the current weekly deck and its selected course.
        await page.reload();
        await page.waitForFunction(() => window.render_game_to_text);
        assert.equal((await state()).course, course);
        await step(0);
      } else {
        await click('#btn-return-lobby');
        await step(0);
      }
    }
    assert.notEqual(drawn[0], drawn[1]);
    if (touch) {
      await click('#btn-open-campaign');
      await page.selectOption('#campaign-week-select', '2');
      await click('#campaign-opponents [data-boss-index="0"]');
      await click('#btn-matchup-play');
      await step(30);
      await click('#btn-touch-shoot');
      await step(900);
      const challenge = await state();
      assert.equal(banks[challenge.questionId].week, 2);
      assert.equal(banks[challenge.questionId].course, course);
      assert.ok(!drawn.includes(challenge.questionId), 'Challenge and practice use the same weekly cycle');
      await click('#btn-return-lobby');
      await step(0);
    }

    await click('#lobby-character-picker [data-character="1"]');
    await click('#btn-open-campaign');
    await click('#campaign-opponents [data-boss-index="2"]');
    await page.locator('#campaign-matchup').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#campaign-matchup-rival').innerText(), 'Ross Clark');
    assert.equal(await page.locator('#campaign-matchup-character').innerText(), 'Sky');
    assert.equal(await page.locator('#campaign-portrait-rival').getAttribute('data-portrait'), 'players-2');
    assert.equal(await page.locator('#campaign-portrait-student').getAttribute('data-portrait'), 'players-1');
    await page.locator('#campaign-portrait-student[data-rendered="player"] canvas').waitFor();
    await page.locator('#campaign-matchup').screenshot({ path: out + '/' + course + '-matchup.png' });
    await click('#btn-matchup-back');
    assert.equal(await page.locator('#campaign-opponents [data-boss-index="2"]').evaluate(button => button === document.activeElement), true);
    await click('#campaign-opponents [data-boss-index="2"]');
    await click('#btn-matchup-play');
    await step(32);
    assert.equal((await state()).presentation.campaign.looks[1].jerseyNumber, 15);
    assert.equal((await state()).presentation.campaign.looks[1].heightScale, .86);
    assert.equal((await state()).players[1].pseudonym, 'Ross Clark');
    for (let n = 0; n < 30 && (await state()).phase !== 'MatchEnd'; n++) {
      let current = await state();
      if (current.possessionCountdownMs > 0) await step(current.possessionCountdownMs + 20);
      current = await state();
      if (current.phase === 'Possession' && current.attacker === 0) {
        // Release from the starting position and use an early correct answer.
        if (touch) await click('#btn-touch-shoot');
        else await page.keyboard.press('KeyJ');
        await step(60);
      }
      for (let i = 0; i < 35 && (await state()).phase === 'Possession'; i++) await step(400);
      for (let i = 0; i < 20 && (await state()).phase === 'QuestionReady'; i++) await step(100);
      current = await state();
      if (current.phase === 'Duel') {
        const { readingMs, elapsedMs, answerWindowMs } = current.duel;
        const question = banks[current.questionId];
        assert.equal(question.course, course);
        assert.equal(question.week, 12);
        const right = question.options.find(answer => answer.id === question.correctOptionId).text;
        const labels = await page.locator('#q-options-grid .opt-text').allTextContents();
        const answerIndex = labels.findIndex(label => label.trim() === right);
        assert.ok(answerIndex >= 0);
        await step(Math.max(0, readingMs - elapsedMs) + 35);
        if (touch) await click('#btn-opt-' + answerIndex);
        else await page.keyboard.press('Digit' + (answerIndex + 1));
        await step(answerWindowMs + 1500);
      }
      current = await state();
      if (current.phase === 'Feedback') {
        const proceed = page.locator('#btn-next-possession');
        if (await proceed.isEnabled()) await click('#btn-next-possession');
        else await step(2600);
        await step(20);
      }
    }
    const end = await state();
    assert.equal(end.phase, 'MatchEnd');
    assert.ok(end.score[0] > end.score[1], 'Expected an actual coach win. Score ' + end.score.join('–'));
    await step(980);
    assert.ok((await state()).presentation.campaign.coachSlump > .9, 'Coach slump should finish before fireworks');
    assert.match(await page.locator('#coach-defeat-line').innerText(), /teaching this course/);
    await step(1100);
    assert.equal((await state()).presentation.campaign.victoryFireworks, true);
    await page.screenshot({ path: out + '/' + course + '-victory.png' });
    await step(2450);
    assert.equal((await state()).presentation.campaign.victoryFireworks, false);
    assert.equal(await page.locator('#coach-completion-code').innerText(), course + 'MAXXED');
    assert.match(await page.locator('#coach-completion-email').getAttribute('href'), new RegExp('^mailto:rclark@usc.edu.au\\?subject=' + course + 'MAXXED'));
    const currentProgress = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), campaignStorageKey(course));
    const earned = await currentProgress();
    assert.ok(earned.items.includes('hair-10'));
    assert.equal(earned.equipped.hair, undefined, 'Reward stays in the locker until selected');
    assert.match(await page.locator('#campaign-reward-message').innerText(), /You unlocked Rose twin puffs/);
    await click(touch ? '#btn-equip-reward' : '#btn-keep-look');
    assert.equal((await currentProgress()).equipped.hair, touch ? 'hair-10' : undefined);
    assert.equal((await state()).presentation.campaign.looks[0].rewardHair, touch ? 'puffs' : undefined);
    assert.match(await page.locator('#campaign-reward-message').innerText(), touch ? /equipped/ : /saved in your locker/);
    await page.screenshot({ path: out + '/' + course + '-reward.png' });
    assert.deepEqual(errors, []);
    assert.ok(responses.some(([asset, status]) => asset.endsWith('players.webp') && [200, 304].includes(status)));
    console.log(course, 'played on', end.court, 'with two portraits, no repeated Week 2 draw, defeat, fireworks and', course + 'MAXXED', end.score);
    await page.close();
  }
} finally {
  await browser.close();
}
