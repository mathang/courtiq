import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.env.COURTIQ_URL ?? 'http://127.0.0.1:4173';
const out = 'output/player-profile';
const key = 'courtiq.player-profile.v1';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await mkdir(out, { recursive: true });

try {
  for (const touch of [false, true]) {
    const size = touch ? 'phone' : 'desktop';
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1360, height: 900 },
      hasTouch: touch, isMobile: touch,
    });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    const click = selector => touch ? page.locator(selector).tap() : page.locator(selector).click();
    const saved = () => page.evaluate(name => JSON.parse(localStorage.getItem(name)), key);
    const preview = '#player-editor-stage[data-rendered="player"]';
    await page.goto(url);
    await click('#btn-customise-player');
    await page.locator(preview + ' canvas').waitFor();
    await page.selectOption('#profile-athlete', '1');
    await page.selectOption('#select-appearance', '2');
    await page.selectOption('#profile-hairStyle', 'braid');
    await page.selectOption('#profile-hair', '#ad612f');
    await page.selectOption('#profile-headband', 'none');
    await click('[data-profile-panel="uniform"]');
    await page.selectOption('#profile-jerseyPattern', 'pinstripe');
    await page.selectOption('#profile-jersey', '#23acaf');
    await page.selectOption('#profile-shorts', '#272a32');
    await page.selectOption('#profile-shoes', '#f7f3e8');
    await page.selectOption('#profile-armSleeve', '#d33e57');
    await page.locator('#profile-number').fill('27');
    await click('#btn-turn-player');
    await page.locator(preview + '[data-framing="back"] canvas').waitFor();
    const back = await page.locator(preview + ' canvas').evaluate(canvas => canvas.toDataURL());
    await click('#btn-turn-player');
    await page.locator(preview + '[data-framing="front"] canvas').waitFor();
    const front = await page.locator(preview + ' canvas').evaluate(canvas => canvas.toDataURL());
    assert.notEqual(front, back);
    assert.ok(front.length > 10000, 'The preview should contain the rendered 3D model');
    const horizontalOverflow = await page.locator('.player-editor-body').evaluate(node => node.scrollWidth - node.clientWidth);
    assert.ok(horizontalOverflow < 3, 'The player editor must fit the viewport');
    await page.locator('.player-editor-body').evaluate(node => { node.scrollTop = 0; });
    await page.screenshot({ path: out + '/' + size + '-editor.png' });
    await click('#btn-save-player');
    await page.locator('#player-editor').waitFor({ state: 'hidden' });
    const profile = await saved();
    assert.deepEqual(profile, {
      version: 1, appearancePreset: 6, hairStyle: 'braid', hair: '#ad612f', jersey: '#23acaf',
      jerseyPattern: 'pinstripe', shorts: '#272a32', shoes: '#f7f3e8', headband: 'none',
      armSleeve: '#d33e57', jerseyNumber: 27,
    });

    await page.reload();
    assert.equal(await page.locator('#lobby-character-picker [data-character="1"]').getAttribute('aria-pressed'), 'true');
    await click('#btn-open-campaign');
    await click('#campaign-opponents button:enabled');
    const card = '#campaign-portrait-student[data-rendered="player"][data-framing="matchup"] canvas';
    await page.locator(card).waitFor();
    const original = await page.locator(card).evaluate(canvas => canvas.toDataURL());
    assert.equal(await page.locator('#campaign-matchup-character').innerText(), 'Sky');
    assert.equal(await page.locator('#campaign-matchup-number').innerText(), 'No. 27');
    await click('#btn-matchup-customise');
    await page.selectOption('#profile-hair', '#e777a6');
    await click('#btn-cancel-player-editor');
    assert.deepEqual(await saved(), profile);
    assert.equal(await page.locator(card).evaluate(canvas => canvas.toDataURL()), original);
    await page.screenshot({ path: out + '/' + size + '-matchup.png' });
    await click('#btn-matchup-play');
    await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).phase === 'Possession');
    const actualLook = await page.evaluate(() => JSON.parse(window.render_game_to_text()).presentation.campaign.looks[0]);
    const {version, appearancePreset, ...look} = profile;
    assert.deepEqual(actualLook, look);
    await click('#btn-return-lobby');
    await click('[data-course="SPX100"]');
    await click('#btn-start-solo');
    await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).phase === 'Possession');
    const switched = await page.evaluate(() => JSON.parse(window.render_game_to_text()));
    assert.equal(switched.course, 'SPX100');
    assert.deepEqual(switched.presentation.campaign.looks[0], look);
    assert.deepEqual(errors, []);
    console.log(size, 'saved appearance, front/back preview, matchup, cancelled changes and both courts');
    await page.close();
  }

  const page = await browser.newPage();
  await page.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type.startsWith('webgl') ? null : context.call(this, type, ...args);
    };
  });
  await page.goto(url);
  await page.locator('#btn-customise-player').click();
  await page.locator('#player-editor-stage[data-rendered="fallback"]').waitFor();
  await page.selectOption('#profile-hair', '#7452ad');
  await page.locator('[data-profile-panel="uniform"]').click();
  await page.locator('#profile-number').fill('32');
  await page.locator('#btn-save-player').click();
  await page.locator('#btn-start-solo').click();
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).phase === 'Possession');
  const fallback = await page.evaluate(() => JSON.parse(window.render_game_to_text()).presentation.campaign.looks[0]);
  assert.equal(fallback.jerseyNumber, 32);
  assert.equal(fallback.hair, '#7452ad');
  console.log('2D fallback accepts and stores the same profile');

  const labErrors = [];
  page.on('pageerror', error => labErrors.push(error.message));
  await page.goto(new URL('/player-lab.html', url).href);
  const portrait = page.locator('#player-stage img');
  await portrait.waitFor();
  await page.selectOption('#player-character', '1');
  await page.selectOption('#player-look', '2');
  await portrait.evaluate(image => image.decode());
  assert.match(await portrait.getAttribute('src'), /portrait-sky-2[.]png$/);
  assert.equal(await portrait.evaluate(image => image.naturalWidth), 128);
  assert.ok(await page.locator('[data-motion="run"]').isHidden());
  assert.deepEqual(labErrors, []);
  console.log('Player Lab uses the selected portrait without WebGL');
} finally {
  await browser.close();
}
