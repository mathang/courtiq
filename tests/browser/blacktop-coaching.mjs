import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = new URL(process.env.COURTIQ_URL ?? 'http://127.0.0.1:4173');
url.searchParams.set('course', 'SPX100');
url.searchParams.set('difficulty', 'hard');
const out = process.env.REVIEW_OUT ?? 'output/blacktop/coach-check';
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
try {
  const phone = process.argv.includes('--phone');
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: phone, hasTouch: phone,
  });
  const errors = [], tables = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (new URL(response.url()).pathname.endsWith('.knn')) tables.push(response);
  });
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
  await page.locator('#btn-coach-film').click();
  const frozen = (await state()).clockMs;
  await step(1400);
  assert.equal((await state()).clockMs, frozen);
  await page.locator('[data-read="up"]').click();
  await page.locator('#film-reveal').click();
  assert.match(await page.locator('#film-result').innerText(), /attacker moved|attacker held|actual/i);
  assert.match(await page.locator('#film-error').innerText(), /\d+\.\d{2} m/);
  assert.equal(tables.length, 0);
  await page.locator('#film-compare').click();
  await page.locator('#film-example-stat').waitFor({ state: 'visible' });
  assert.equal(tables.length, 1);
  assert.equal(tables[0].ok(), true);
  assert.match(await page.locator('#film-example-error').innerText(), /\d+\.\d{2} m/);
  await page.locator('#coach-film').screenshot({ path: out + (phone ? '/coach-film-phone.png' : '/coach-film.png') });
  await page.keyboard.press('Escape');
  await page.locator('#coach-film').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#settings-modal').isVisible(), false, 'Escape from the comparison must only close Coach film');
  await step(100);
  assert.ok((await state()).clockMs < frozen, 'Closing film resumes the possession clock');
  await page.locator('#btn-open-settings').click();
  for (const mode of ['low','fallback2d','high']) {
    await page.selectOption('#select-quality-mode', mode);
    await step(20);
    assert.equal((await state()).presentation.rendering.mode, mode);
  }
  await page.locator('#chk-reduced-motion').check();
  await page.locator('#btn-close-settings').click();
  await step(120);
  assert.equal((await state()).presentation.camera.mode, 'steady');
  await page.keyboard.press('KeyJ');
  await step(1200);
  assert.equal((await state()).phase, 'Duel');
  assert.deepEqual(errors, []);
  console.log('Hard SPX100 entry, forecast reveal and optional model, pause/resume, all graphics modes, steady camera and question duel passed.');
} finally {
  await browser.close();
}
