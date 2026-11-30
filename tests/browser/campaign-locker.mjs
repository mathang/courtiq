import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
const url=process.env.COURTIQ_URL??'http://127.0.0.1:4173';
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
await mkdir('output/locker',{recursive:true});
try {
  for(const touch of [false,true]){
    const page=await browser.newPage({viewport:touch?{width:390,height:844}:{width:1280,height:800},hasTouch:touch,isMobile:touch});
    const errors=[];page.on('pageerror',err=>errors.push(err.message));
    const click=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
    await page.goto(url);await click('#btn-open-campaign');
    await page.locator('#campaign-dialog').waitFor({state:'visible'});
    assert.equal(await page.locator('#campaign-week-select option').count(),12);
    assert.equal(await page.locator('#campaign-opponents button:enabled').count(),1);
    if(touch)await page.selectOption('#campaign-week-select','12');
    else await click('#campaign-week-list [data-week="12"]');
    assert.equal(await page.locator('#campaign-opponents button:disabled').count(),3);
    assert.ok((await page.locator('#campaign-dunk-name').textContent()).trim().length);
    await click('#btn-campaign-locker');assert.equal(await page.locator('#campaign-locker-items [data-item-id]').count(),0);
    await page.screenshot({path:'output/locker/'+(touch?'phone':'desktop')+'-empty.png'});
    await click('#btn-close-campaign');await page.locator('#campaign-dialog').waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);await page.close();
  }
}finally{await browser.close();}
