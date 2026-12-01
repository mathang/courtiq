import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = new URL(process.env.COURTIQ_URL || 'http://127.0.0.1:4871/');
url.searchParams.set('course','SPX101');
const out = process.env.REVIEW_OUT || 'output/arena-qa/graphics';
await mkdir(out,{recursive:true});
const browser = await chromium.launch({channel: process.env.PW_CHANNEL || 'chrome',
  args:process.platform === 'darwin' ? ['--use-angle=metal'] : []});
try {
  const page = await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  const errors = [], samples = [];
  page.on('pageerror',e=>errors.push(e.message));
  const state = () => page.evaluate(()=>JSON.parse(window.render_game_to_text()));
  const step = ms => page.evaluate(v=>window.advanceTime(v),ms);
  const views = () => page.locator('#venue-viewer [data-venue-view]:visible').evaluateAll(list=>list.map(el=>el.dataset.venueView));
  await page.goto(url.href);
  await page.waitForFunction(()=>window.render_game_to_text && JSON.parse(window.render_game_to_text()).playerModels.every(s=>s==='ready'));
  await step(0);
  for (const quality of ['high','low','fallback2d','high']) {
    if (!await page.locator('#btn-lobby-settings').isVisible()) await page.click('#lobby-options > summary');
    await page.click('#btn-lobby-settings');
    assert.ok(await page.locator('#chk-reduced-motion').isChecked());
    await page.selectOption('#select-quality-mode',quality);
    await page.click('#btn-close-settings');
    await step(50);
    const active = (await state()).presentation.rendering;
    assert.equal(active.mode,quality);
    samples.push(active);
    if (quality === 'fallback2d') {
      assert.ok(await page.locator('#btn-venue-cameras').isHidden());
      await page.click('#btn-start-solo');
      await step(180);
      assert.equal((await state()).phase,'Possession');
      await page.screenshot({path:out+'/tactical-hardwood.jpg'});
      await page.click('#btn-return-lobby');
      await step(50);
      await page.locator('#lobby-options').waitFor();
    } else {
      await page.click('#btn-venue-cameras');
      assert.deepEqual(await views(),['player','rival','arena','supporters','baseline']);
      await page.click('[data-venue-view="arena"]');
      await step(350);
      await page.screenshot({path:out+'/'+quality+'-arena.jpg'});
      await page.keyboard.press('Escape');
    }
  }
  assert.ok(samples[1].triangles < samples[0].triangles,'Low mode reduces geometry');
  await page.click('[data-course="SPX100"]');
  await page.click('#btn-venue-cameras');
  assert.deepEqual(await views(),['player','rival','surf','dolphins']);
  assert.ok(await page.locator('#venue-films-link').isVisible());
  assert.equal(await page.locator('#venue-films-link').getAttribute('href'), '/dunks/');
  await page.keyboard.press('Escape');
  await page.click('[data-course="SPX101"]');
  await page.click('#btn-venue-cameras');
  assert.equal(await page.locator('#venue-films-link').getAttribute('href'), '/dunks/arena/');
  assert.deepEqual(errors,[]);
  await writeFile(out+'/modes.json',JSON.stringify({url:url.href,errors,samples},null,2));
  console.log('Tested High → Low → 2D possession → High, reduced motion and both venues. Render samples',samples);
} finally { await browser.close(); }
