import { describe,expect,it } from 'vitest';
import { CAMPAIGN_OPPONENTS, COSMETICS, canChallenge, clearDunkDebut, unlockedDunkWeek, completionCode, bossLook, equipItem, newCampaign, recordWin, loadCampaign, saveCampaign } from '../../shared/campaign/progression';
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
      expect(next.progress.equipped).toEqual(state.equipped);
      state=next.progress;expect(recordWin(state,boss,true).progress).toBe(state);
    }
    expect(new Set(state.items).size).toBe(36);
    expect(state.nextDunkWeek).toBe(12);
    expect(unlockedDunkWeek(state)).toBe(12);
    expect(clearDunkDebut(state, 11)).toBe(state);
    expect(clearDunkDebut(state, 12).nextDunkWeek).toBe(0);
  });
  it('restricts equipment and safely restores valid locally earned progress',()=>{
    let state=newCampaign();
    expect(equipItem(state,COSMETICS[3].id)).toBe(state);
    const win=recordWin(state,CAMPAIGN_OPPONENTS[0],true,()=>.9);
    expect(win.cosmetic).toMatchObject({ id: 'hair-10', name: 'Rose twin puffs', rewardHair: 'puffs' });
    expect(win.progress.equipped).toEqual({});
    state=equipItem(win.progress,win.cosmetic!.id);
    expect(state.equipped.hair).toBe('hair-10');
    let raw='';saveCampaign(state,{setItem:(_key,value)=>{raw=value;}});
    expect(loadCampaign({getItem:()=>raw})).toEqual(state);
    expect(loadCampaign({getItem:()=>'{'})).toEqual(newCampaign());
  });
  it('keeps the two ladders separate and migrates previously earned dunks', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    };
    const legacy = { version: 1, items: COSMETICS.slice(0, 6).map(item => item.id), equipped: {}, equippedDunkWeek: 1 };
    storage.setItem('courtiq.campaign.v1', JSON.stringify(legacy));
    const spx101 = loadCampaign(storage);
    expect(unlockedDunkWeek(spx101)).toBe(2);
    expect(spx101.nextDunkWeek).toBe(0);
    expect(loadCampaign(storage, 'SPX100').items).toEqual([]);
    saveCampaign(spx101, storage, 'SPX100');
    expect(loadCampaign(storage, 'SPX100')).toEqual(spx101);
    expect(storage.getItem('courtiq.campaign.v1')).toEqual(JSON.stringify(legacy));
    const alreadyShared = recordWin(
      { ...newCampaign(), items: COSMETICS.slice(0, 2).map(item => item.id) },
      CAMPAIGN_OPPONENTS[2], true, () => .5, 2,
    );
    expect(alreadyShared.dunk).toBeUndefined();
    expect(alreadyShared.progress.nextDunkWeek).toBe(0);
  });
  it('features coach Ross in No. 15 and supplies the two exact completion codes', () => {
    const coach = CAMPAIGN_OPPONENTS.at(-1)!;
    expect(coach).toMatchObject({ style: 'coach', name: 'Ross Clark', week: 12 });
    expect(bossLook(coach)).toMatchObject({ jerseyNumber: 15, heightScale: .86 });
    expect(completionCode('SPX100')).toBe('SPX100MAXXED');
    expect(completionCode('SPX101')).toBe('SPX101MAXXED');
  });
});
