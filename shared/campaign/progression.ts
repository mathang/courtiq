import type { AiDifficultyId } from '../config/balance';
import type { CampaignRivalStyle } from '../rules/aiOpponent';

export const FINAL_DUNK_LEVEL = 12;
export const CAMPAIGN_KEY = 'courtiq.campaign.v1';
export type GearSlot = 'jersey' | 'shoes' | 'hair';
export interface CampaignBoss {
  week: number; index: number; name: string; difficulty: AiDifficultyId;
  style: CampaignRivalStyle; appearancePreset: number;
}
const rivals = [
  ['Scout','Pace','First Light'], ['Vale','Dot','Gatekeeper'], ['Cruz','Pivot','Switch'],
  ['Flux','Banks','Torque'], ['Gauge','Delta','Calibre'], ['Pulse','Tempo','Redline'],
  ['Surge','Twitch','Voltage'], ['Reef','Forge','Atlas'], ['Echo','Trace','Vector'],
  ['Dash','Relay','Overdrive'], ['Onyx','Talon','Eclipse'], ['Nova','Comet','Supernova'],
];
export const CAMPAIGN_OPPONENTS: readonly CampaignBoss[] = rivals.flatMap((names, i) => names.map((name, index) => ({
  week: i + 1, index, name, difficulty: (i < 3 ? ['beginner','beginner','intermediate'] : i < 7 ?
    ['beginner','intermediate','advanced'] : ['intermediate','advanced','advanced'])[index] as AiDifficultyId,
  style: (['driver','shooter','stopper'] as const)[(i + index) % 3], appearancePreset: (i * 3 + index + 4) % 8,
})));
export function campaignOpponent(week: number, index: number): CampaignBoss | undefined {
  return CAMPAIGN_OPPONENTS.find(b => b.week === week && b.index === index);
}
export const CAMPAIGN_DUNKS = ["360 Windmill","720 Windmill","Forward Somersault","Twisting Somersault","Double Somersault","Triple Somersault","Double-Twist Double Flip","Barrel-Roll Double Flip","Triple-Twist Double Flip","Twisting Triple Flip","Triple-Twist Triple Flip","Meteor Dunk"].map((name,i) => ({week:i+1,name}));
export function getCampaignDunk(week: number) {return CAMPAIGN_DUNKS.find(d => d.week === week);}
const shades = [
  ['Coral','#fb775d'],['Lagoon','#16c4ca'],['Lilac','#b79af9'],['Sunrise','#ffb83e'],
  ['Cobalt','#638dff'],['Mint','#67e3b5'],['Plum','#ac6bc7'],['Flame','#e84748'],
  ['Lemon','#e7d658'],['Ice','#96d6fa'],['Rose','#fa84c7'],['Silver','#c4c9d1'],
];
export const COSMETICS = shades.flatMap(([name,colour], i) => (['jersey','shoes','hair'] as const).map(slot => ({
  id: slot+'-'+i, name:name+' '+({jersey:'jersey',shoes:'high-tops',hair:'hairstyle'})[slot], slot,colour,
})));
export interface CampaignProgress { version: 1; items:string[]; equipped:Partial<Record<GearSlot,string>>; equippedDunkWeek:number;}
export function newCampaign():CampaignProgress {return {version:1,items:[],equipped:{},equippedDunkWeek:0};}
export function canChallenge(progress:CampaignProgress,boss:CampaignBoss) {
  return boss.week>=1 && boss.week<=12 && boss.index>=0 && boss.index<3 && (boss.week-1)*3+boss.index <= progress.items.length;
}
export function equipItem(progress:CampaignProgress,id:string):CampaignProgress {
  const item=COSMETICS.find(c=> c.id===id && progress.items.includes(id));
  return item ? {...progress,equipped:{...progress.equipped,[item.slot]:id}} : progress;
}
export function equipDunk(progress:CampaignProgress,week:number):CampaignProgress {
  return Number.isInteger(week)&&week>=0&&week<=Math.floor(progress.items.length/3) ? {...progress,equippedDunkWeek:week} : progress;
}
export function recordWin(progress:CampaignProgress,boss:CampaignBoss,won:boolean,rng=Math.random) {
  const fresh=won && (boss.week-1)*3+boss.index===progress.items.length;
  const remaining=COSMETICS.filter(i=>!progress.items.includes(i.id));
  const cosmetic=fresh ? remaining[Math.min(remaining.length-1,Math.floor(rng()*remaining.length))] : undefined;
  const dunk=cosmetic && boss.index===2 ? getCampaignDunk(boss.week):undefined;
  const earned=cosmetic ? equipItem({...progress,items:[...progress.items,cosmetic.id]},cosmetic.id):progress;
  return {progress:dunk ? equipDunk(earned,dunk.week):earned,cosmetic,dunk};
}
export function loadCampaign(storage?:Pick<Storage,'getItem'>):CampaignProgress {
  try {
    const raw=JSON.parse((storage??localStorage).getItem(CAMPAIGN_KEY)??'null');
    if (raw?.version!==1 || !Array.isArray(raw.items)) return newCampaign();
    const items:string[]=[];
    for(const id of raw.items){if(items.includes(id)||!COSMETICS.some(c=>c.id===id))break;items.push(id);}
    let result:CampaignProgress={...newCampaign(),items};
    for(const item of COSMETICS){if(raw.equipped?.[item.slot]===item.id)result=equipItem(result,item.id);}
    return equipDunk(result,raw.equippedDunkWeek);
  } catch {return newCampaign();}
}
export function saveCampaign(progress:CampaignProgress,storage?:Pick<Storage,'setItem'>) {
  try {(storage??localStorage).setItem(CAMPAIGN_KEY,JSON.stringify(progress));} catch { /* Session play still works. */ }
}
export function campaignLook(p:CampaignProgress) { return Object.fromEntries(COSMETICS.filter(c=>p.equipped[c.slot]===c.id).map(c=>[c.slot,c.colour])); }
export function bossLook(b:CampaignBoss) {
  const i=(b.week-1)*3+b.index;return {jersey:shades[i%12][1],shoes:shades[(i+3)%12][1],hair:shades[(i+8)%12][1]};
}