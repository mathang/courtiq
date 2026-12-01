import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const url = new URL(process.env.COURTIQ_COURSE === 'SPX101' ? 'dunks/arena/' : 'dunks/',process.env.COURTIQ_URL ?? 'http://127.0.0.1:4871/');
const browser=await chromium.launch({channel:process.env.PW_CHANNEL || undefined});
try {
  const phone=process.env.REVIEW_DEVICE==='phone';
  const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:800},isMobile:phone,hasTouch:phone});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url.href);
  const buttons=page.locator('#library button'), video=page.locator('#clip');
  const count=await buttons.count();
  assert.equal(count,19);
  let phaseSeeks=0;
  let standardRise, standardFrames, priorRise=0;
  for (let i=0;i<count;i++) {
    const b=buttons.nth(i), slug=await b.getAttribute('data-slug');
    if(phone) {
      // Fire a selection even for the initial default, as tapping a different option would.
      if(i===0) await page.locator('#film-choice').selectOption({index:1});
      await page.locator('#film-choice').selectOption(slug);
    } else await b.click();
    await page.waitForFunction(() => {
      const v=document.querySelector('video');
      return v.readyState>=2 && !v.paused && v.currentTime>0 && v.videoWidth>0;
    });
    assert.equal(await video.evaluate(v=>v.videoWidth),1280);
    assert.equal(await b.getAttribute('aria-current'),'true');
    assert.equal(new URL(page.url()).hash,'#'+slug);
    assert.ok(await video.evaluate(v=>Number.isFinite(v.duration)&&v.duration>2));
    const clip=await page.evaluate(slug=>window.dunkRecordings.clips.find(c=>c.slug===slug),slug);
    const flight=clip.flight, marks=clip.checkpoints;
    assert.equal(await page.locator('#rise').innerText(),flight.peakRiseM.toFixed(2)+' m');
    assert.equal(await page.locator('#velocity').innerText(),flight.verticalTakeoffMps.toFixed(2)+' m/s');
    assert.equal(await page.locator('#airtime').innerText(),flight.airtimeSec.toFixed(2)+' s');
    assert.equal(await page.locator('#distance').innerText(),flight.distanceM.toFixed(2)+' m');
    const flightFrames=marks.landing-marks.takeoff;
    if(i===0) {standardRise=flight.peakRiseM;standardFrames=flightFrames;}
    if(clip.group==='base') assert.equal(flight.peakRiseM,standardRise);
    else assert.ok(flight.peakRiseM>priorRise);
    priorRise=flight.peakRiseM;
    if(slug==='meteor-dunk') {
      assert.ok(Math.abs(flight.peakRiseM/standardRise-5)<.00001);
      assert.ok(Math.abs(flightFrames/standardFrames-5)<.12,'Meteor is visibly in flight for five times as many frames');
    }
    const extras={
      'between-the-legs':['transfer'],'two-hand-tomahawk':['cock'],
      'backboard-self-oop':['toss','bank','catch'],'meteor-dunk':['merge','reform'],
    };
    const expected=['takeoff','apex','rim','landing',...(extras[slug]??[])];
    for(const mark of expected) assert.ok(Number.isInteger(marks[mark]),slug+' needs marker '+mark);
    assert.equal((await page.locator('[data-mark]').count()),Object.keys(marks).length);
    for(const mark of Object.keys(marks)) {
      phaseSeeks++;
      await page.locator('[data-mark="'+mark+'"]').click();
      await page.waitForFunction(()=>{const v=document.querySelector('video');return v.paused&&!v.seeking;});
      assert.ok(Math.abs((await video.evaluate(v=>v.currentTime))*60-marks[mark])<.9,'Clip reaches '+mark);
    }
    const poster=await video.evaluate(async v=>{
      const img=new Image();img.src=v.poster;await img.decode();return img.width;
    });
    assert.ok(poster>=320);
    assert.ok((await page.locator('#download').getAttribute('href')).endsWith('.mp4'));
  }
  await page.getByText('How the jump is measured', {exact:true}).click();
  await page.locator('[data-mark="apex"]').click();
  await page.waitForFunction(()=>document.querySelector('#flight-position').textContent.includes('9.20 m rise'));
  await page.locator('[data-mark="landing"]').click();
  await page.waitForFunction(()=>document.querySelector('#flight-position').textContent.startsWith('2.74 s in flight · 0.00 m rise'));
  await page.locator('[data-mark="rim"]').click();
  await page.waitForFunction(()=>{const v=document.querySelector('video');return v.paused&&!v.seeking;});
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
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Gallery overflows the screen');
  assert.deepEqual(errors,[]);
  console.log(count+' films and posters, '+phaseSeeks+' phase seeks, projectile metrics, graph, reload, quarter speed and frame stepping passed at '+(phone?'phone':'desktop')+' size.');
} finally {await browser.close();}
