import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL(process.env.COURTIQ_URL ?? 'http://127.0.0.1:4173');
url.searchParams.set('course', 'SPX100');
url.searchParams.set('difficulty', 'hard');
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
try {
  const phone = process.argv.includes('--phone');
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: phone, hasTouch: phone,
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url.href);
  const step = ms => page.evaluate(value => window.advanceTime(value), ms);
  const state = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));
  await page.waitForFunction(() => window.render_game_to_text && JSON.parse(window.render_game_to_text()).playerModels.every(value => value === 'ready'));
  await step(0);
  assert.equal((await state()).course, 'SPX100');
  assert.equal(await page.locator('#select-ai-difficulty').inputValue(), 'advanced');
  await page.locator('#btn-start-solo').click();
  await step((await state()).possessionCountdownMs + 60);
  await page.keyboard.down('KeyD');
  await step(680);
  await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyW');
  await step(840);
  await page.keyboard.up('KeyW');
  assert.equal((await state()).phase, 'Possession');
  const frozen = (await state()).clockMs;
  await page.locator('#btn-open-settings').click();
  await step(1400);
  assert.equal((await state()).clockMs, frozen, 'Settings pauses the possession');
  for (const mode of ['low','fallback2d','high']) {
    await page.selectOption('#select-quality-mode', mode);
    await step(20);
    assert.equal((await state()).presentation.rendering.mode, mode);
  }
  await page.locator('#chk-reduced-motion').check();
  await page.locator('#btn-close-settings').click();
  await step(120);
  assert.ok((await state()).clockMs < frozen, 'Closing settings resumes the possession');
  assert.equal((await state()).presentation.camera.mode, 'steady');
  await page.keyboard.press('KeyJ');
  await step(1200);
  for (let i = 0; i < 24 && (await state()).phase === 'QuestionReady'; i++) await step(100);
  assert.equal((await state()).phase, 'Duel');
  assert.deepEqual(errors, []);
  console.log('Hard SPX100 entry, settings pause/resume, graphics modes, steady camera and question duel passed.');
} finally {
  await browser.close();
}
