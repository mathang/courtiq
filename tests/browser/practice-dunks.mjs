// PW_CHANNEL=chrome node --import tsx tests/browser/practice-dunks.mjs
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { BUNDLED_QUESTION_PACKS } from '../../content/packRegistry.ts';
import { COURT_GEOMETRY } from '../../shared/config/balance.ts';
import { DUNK_STYLES, dunkContact } from '../../shared/rules/dunks.ts';

const base = process.env.COURTIQ_URL || 'http://127.0.0.1:4871/';
const out = process.env.REVIEW_OUT || 'output/specialty-dunks/playtest';
const actions = [
  { style: 'between-the-legs', mark: 'transfer' },
  { style: 'backboard-self-oop', mark: 'bank' },
  { style: 'two-hand-tomahawk', mark: 'cock' },
];
const questions = BUNDLED_QUESTION_PACKS.flatMap(pack => pack.questions);
const frameMs = 1000 / 60;

function readState(page) {
  return page.evaluate(() => JSON.parse(window.render_game_to_text()));
}

function step(page, ms) {
  return page.evaluate(n => window.advanceTime(n), ms);
}

async function openPractice(page, course, style) {
  const url = new URL(base);
  url.searchParams.set('course', course);
  url.searchParams.set('dunk', style);
  url.searchParams.set('difficulty', 'beginner');
  await page.goto(url.href);
  await page.waitForFunction(() => window.render_game_to_text &&
    JSON.parse(window.render_game_to_text()).playerModels.every(model => model === 'ready'));
  await step(page, 0);
  const select = page.getByLabel('Practice dunk', { exact: true });
  assert.equal(await select.inputValue(), style);
  assert.equal(await select.locator('option').count(), DUNK_STYLES.length + 1);
  await select.selectOption(style);
}

async function answerQuestion(page, duel) {
  const stem = (await page.locator('#q-stem-text').innerText()).trim();
  const question = questions.find(q => q.stem === stem);
  assert.ok(question, 'The demo question is in a bundled pack');
  const answer = question.options.find(o => o.id === question.correctOptionId).text;
  const choices = await page.locator('#q-options-grid .opt-text').allTextContents();
  const index = choices.findIndex(text => text.trim() === answer.trim());
  assert.ok(index >= 0, 'The correct answer is visible');
  await step(page, Math.max(0, duel.readingMs - duel.elapsedMs) + 40);
  await page.locator('#btn-opt-' + index).click();
}

async function playDemo(page, course, { style, mark }) {
  await openPractice(page, course, style);
  await page.getByRole('button', { name: 'Watch a possession' }).click();
  let state = await readState(page);
  for (let i = 0; i < 110 && state.phase === 'Possession'; i++) {
    await step(page, 60);
    state = await readState(page);
  }
  assert.equal(state.players[0].finishKind, 'dunk', style + ' drive ended as ' + state.phase);
  assert.equal(state.players[0].dunkStyle, style);
  const phases = new Set();
  let boardGap = Infinity;
  async function inspect() {
    const contact = dunkContact(state.players[0]);
    if (contact.phase === 'bank' && contact.hands === 'free') {
      boardGap = Math.min(boardGap, Math.abs(state.ball.z - COURT_GEOMETRY.backboardZ));
    }
    if (contact.phase === mark && !phases.has(mark)) {
      await page.screenshot({ path: out + '/' + course + '-' + style + '.jpg', quality: 86 });
    }
    phases.add(contact.phase);
  }
  for (let i = 0; i < 180 && state.phase === 'QuestionReady'; i++) {
    await inspect();
    await step(page, frameMs);
    state = await readState(page);
  }
  assert.equal(state.phase, 'Duel');
  await inspect();
  await answerQuestion(page, state.duel);
  state = await readState(page);
  for (let i = 0; i < 100 && state.phase === 'Duel'; i++) {
    await step(page, 100);
    state = await readState(page);
  }
  for (let i = 0; i < 180 && state.phase === 'Resolution'; i++) {
    await inspect();
    await step(page, frameMs);
    state = await readState(page);
  }
  assert.equal(state.phase, 'Feedback');
  assert.equal(state.players[0].finishOutcome, 'basket', course + ' ' + style + ' demo should score with an early correct answer');
  assert.ok(phases.has(mark), 'Missing ' + mark + ' in ' + style);
  if (style === 'backboard-self-oop') {
    assert.ok(boardGap < .23 && phases.has('toss') && phases.has('catch'), 'Ball strikes glass before catch');
    assert.equal(state.audio.counts.backboard, 1);
  }
  await page.locator('#fb-dunk-flight summary').click();
  assert.match(await page.locator('#fb-flight-peak').innerText(), /1.84 m peak rise/);
  await page.locator('#btn-next-possession').click();
  await step(page, 50);
  assert.equal((await readState(page)).phase, 'Possession');
  console.log(course, style, [...phases].join(' → '));
}

async function driveFromKeyboard(page, course, style) {
  await openPractice(page, course, style);
  await page.getByRole('button', { name: 'Start practice match' }).click();
  await step(page, 30);
  let state = await readState(page);
  if (state.possessionCountdownMs > 0) await step(page, state.possessionCountdownMs + 15);
  await page.keyboard.down('KeyL');
  await page.keyboard.down('KeyD');
  await step(page, 220);
  await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 62; i++) {
    await step(page, 40);
    state = await readState(page);
    if (state.phase !== 'Possession' || state.players[0].z < -.8) break;
  }
  await page.keyboard.press('KeyJ');
  await step(page, 75);
  state = await readState(page);
  assert.equal(state.players[0].finishKind, 'dunk');
  assert.equal(state.players[0].dunkStyle, style);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyL');
  console.log(course, 'keyboard drive', style);
}

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || 'chrome',
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  await mkdir(out, { recursive: true });
  for (const course of ['SPX100', 'SPX101']) {
    const phone = course === 'SPX101';
    const page = await browser.newPage({
      viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      hasTouch: phone, isMobile: phone,
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const action of actions) await playDemo(page, course, action);
    await driveFromKeyboard(page, course, phone ? 'between-the-legs' : 'two-hand-tomahawk');
    assert.deepEqual(errors, []);
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  await page.goto(new URL('player-lab.html', base).href);
  await page.waitForFunction(() => window.render_game_to_text && JSON.parse(window.render_game_to_text()).asset === 'ready');
  await page.locator('[data-motion="dunk"]').click();
  for (const { style } of actions) {
    await page.selectOption('#dunk-style', style);
    await step(page, 700);
    assert.equal((await readState(page)).dunkStyle, style);
  }
} finally {
  await browser.close();
}
