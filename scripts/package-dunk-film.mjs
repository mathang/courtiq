// After capturing the release videos, make the static film room playable online and offline.
// Run with node --import tsx scripts/package-dunk-film.mjs [recording-directory].
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { DUNK_STYLES } from '../shared/rules/dunks.ts';
import { CAMPAIGN_DUNKS } from '../shared/campaign/progression.ts';

const source = path.resolve(process.argv[2] ?? 'output/dunk-inspection');
const data = JSON.parse(await readFile(path.join(source, 'manifest.json'), 'utf8'));
const indoor = data.course === 'SPX101';
const dest = path.resolve(indoor ? 'public/dunks/arena' : 'public/dunks');
assert.ok(Number.isFinite(data.fps) && data.fps >= 24);
assert.equal(data.clips.length, DUNK_STYLES.length + CAMPAIGN_DUNKS.length);
assert.equal(new Set(data.clips.map(c => c.filename)).size, data.clips.length);
assert.equal(new Set(data.clips.map(c => c.slug)).size, data.clips.length);
const signatures = data.clips.filter(c => c.group === 'campaign');
assert.equal(signatures.length, CAMPAIGN_DUNKS.length);
for (const signature of CAMPAIGN_DUNKS) {
  assert.ok(signatures.some(c => c.week === signature.week && c.name === signature.name),signature.name);
}
const base = data.clips.filter(c => c.group === 'base');
for (const style of DUNK_STYLES) assert.ok(base.some(c => c.style===style),style);
for (const directory of ['clips','posters']) await mkdir(path.join(dest,directory),{recursive:true});
for (const clip of data.clips) {
  assert.match(clip.filename,/^[a-z0-9-]+\.mp4$/);
  assert.match(clip.slug,/^[a-z0-9-]+$/);
  const movie='clips/'+clip.filename, still='posters/'+clip.slug+'.jpg';
  assert.ok((await stat(path.join(source,movie))).size>20000,'Empty movie '+movie);
  assert.ok((await stat(path.join(source,still))).size>1000,'Empty poster '+still);
  await copyFile(path.join(source,movie),path.join(dest,movie));
  await copyFile(path.join(source,still),path.join(dest,still));
}
await copyFile('public/assets/fonts/BarlowCondensed-ExtraBoldItalic.ttf',path.join(dest,'film-title.ttf'));
await copyFile('public/assets/venues/courtiq-icon.png',path.join(dest,'courtiq-icon.png'));
await copyFile('public/assets/fonts/OFL.txt',path.join(dest,'FONT-LICENCE.txt'));
if (indoor) {
  await copyFile('public/dunks/trajectory.js',path.join(dest,'trajectory.js'));
  const html = await readFile('public/dunks/index.html', 'utf8');
  await writeFile(path.join(dest, 'index.html'), html
    .replace('CourtIQ · Alexandra Headland', 'CourtIQ · Campus Arena')
    .replace('SPX100 game renderer', 'SPX101 game renderer')
    .replace('Dunk film room · CourtIQ', 'Campus Arena dunk film room · CourtIQ'));
}
const clips=data.clips.map(({name,slug,filename,group,week,checkpoints,flight})=>{
  const {heightMultiplier,peakRiseM,verticalTakeoffMps,airtimeSec,distanceM,playbackRate}=flight;
  const flightData={heightMultiplier,peakRiseM,verticalTakeoffMps,airtimeSec,distanceM,playbackRate};
  for(const n of Object.values(flightData)) assert.ok(Number.isFinite(n)&&n>0);
  const {takeoff,apex,rim,landing}=checkpoints;
  assert.ok(takeoff<apex && apex<rim && rim<landing);
  const marks=Object.fromEntries(Object.entries(checkpoints).filter(([key])=>key!=='gather'));
  for(const frame of Object.values(marks)) assert.ok(Number.isInteger(frame)&&frame>=0&&frame<=landing);
  return {name,slug,filename,group,week,checkpoints:marks,flight:flightData};
});
await writeFile(path.join(dest,'recordings.js'),'window.dunkRecordings = '+JSON.stringify({fps:data.fps,clips},null,2)+';\n');
console.log('Packaged '+clips.length+' recordings and posters');
