import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const url = new URL(process.env.COURTIQ_COURSE === 'SPX101' ? 'dunks/arena/' : 'dunks/',process.env.COURTIQ_URL ?? 'http://127.0.0.1:4871/');
const browser=await chromium.launch({channel:process.env.PW_CHANNEL || undefined});
try {
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url.href);
  const buttons=page.locator('#library button'), video=page.locator('#clip');
  assert.equal(await buttons.count(),16);
  for (let i=0;i<16;i++) {
    const b=buttons.nth(i), slug=await b.getAttribute('data-slug');
    await b.click();
    await page.waitForFunction(() => {
      const v=document.querySelector('video');
      return v.readyState>=2 && !v.paused && v.currentTime>0 && v.videoWidth>0;
    });
    assert.equal(await video.evaluate(v=>v.videoWidth),1280);
    assert.equal(await b.getAttribute('aria-current'),'true');
    assert.equal(new URL(page.url()).hash,'#'+slug);
    assert.ok(await video.evaluate(v=>Number.isFinite(v.duration)&&v.duration>2));
    const poster=await video.evaluate(async v=>{
      const img=new Image();img.src=v.poster;await img.decode();return img.width;
    });
    assert.ok(poster>=320);
    assert.ok((await page.locator('#download').getAttribute('href')).endsWith('.mp4'));
  }
  await page.selectOption('#speed','0.25');
  assert.equal(await video.evaluate(v=>v.playbackRate),.25);
  await page.locator('#forward').click();
  await page.waitForFunction(()=>{const v=document.querySelector('video');return v.paused&&!v.seeking});
  const at=await video.evaluate(v=>v.currentTime);
  await page.locator('#forward').click();
  await page.waitForFunction(()=>!document.querySelector('video').seeking);
  assert.ok(Math.abs((await video.evaluate(v=>v.currentTime))-at-1/60)<.002);
  await page.reload();
  assert.equal(await page.locator('#title').innerText(),'Meteor Dunk');
  assert.deepEqual(errors,[]);
  console.log('16 recordings played and decoded at 1280×720; 16 posters, deep-link reload, quarter speed and 1/60 s step verified.');
} finally {await browser.close();}
