import { describe,expect,it } from 'vitest';
import { CAMPAIGN_OPPONENTS, COSMETICS, canChallenge, equipDunk, equipItem, newCampaign, recordWin, loadCampaign, saveCampaign } from '../../shared/campaign/progression';
describe('campaign rewards',()=>{
  it('unlocks one unique item per first win and one dunk per three wins',()=>{
    let state=newCampaign();
    expect(CAMPAIGN_OPPONENTS).toHaveLength(36);
    expect(canChallenge(state,CAMPAIGN_OPPONENTS[1])).toBe(false);
    for(const boss of CAMPAIGN_OPPONENTS){
      expect(canChallenge(state,boss)).toBe(true);
      expect(recordWin(state,boss,false).progress).toBe(state);
      const next=recordWin(state,boss,true,()=>.63);
      expect(next.cosmetic).toBeDefined();expect(next.dunk?.week).toBe(boss.index===2?boss.week:undefined);
      state=next.progress;expect(recordWin(state,boss,true).progress).toBe(state);
    }
    expect(new Set(state.items).size).toBe(36);
    expect(state.equippedDunkWeek).toBe(12);
    expect(equipDunk(state,1).equippedDunkWeek).toBe(1);
  });
  it('restricts equipment and safely restores valid locally earned progress',()=>{
    let state=newCampaign();expect(equipDunk(state,12)).toBe(state);
    expect(equipItem(state,COSMETICS[3].id)).toBe(state);
    state=recordWin(state,CAMPAIGN_OPPONENTS[0],true).progress;
    let raw='';saveCampaign(state,{setItem:(_key,value)=>{raw=value;}});
    expect(loadCampaign({getItem:()=>raw})).toEqual(state);
    expect(loadCampaign({getItem:()=>'{'})).toEqual(newCampaign());
  });
});