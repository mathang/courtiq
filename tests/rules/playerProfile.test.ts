import { describe, expect, it } from 'vitest';
import { playerLook } from '../../client/game/characters/campaignLook';
import { equipItem, newCampaign, unequipItem } from '../../shared/campaign/progression';
import { loadPlayerProfile, normalisePlayerProfile, savePlayerProfile, PLAYER_PROFILE_KEY } from '../../shared/config/playerProfile';

describe('custom player profiles', () => {
  it('saves independent choices and ignores invalid stored profile fields', () => {
    const profile = normalisePlayerProfile({
      version: 1, appearancePreset: 6, hairStyle: 'braid', hair: '#7452ad', jersey: '#3869d2',
      shorts: '#272a32', shoes: '#f7f3e8', jerseyNumber: 0, headband: 'none', armSleeve: '#d33e57',
    });
    let raw = '';
    savePlayerProfile(profile, { setItem: (key, value) => { expect(key).toBe(PLAYER_PROFILE_KEY); raw = value; } });
    expect(loadPlayerProfile({ getItem: () => raw })).toEqual(profile);
    expect(normalisePlayerProfile({ ...profile, hair: 'purple', appearancePreset: Infinity, jerseyNumber: 100 }))
      .toMatchObject({ hair: '', appearancePreset: 0, jerseyNumber: null, headband: 'none' });
    expect(loadPlayerProfile({ getItem: () => '{' })).toEqual(normalisePlayerProfile());
  });

  it('overlays only equipped reward slots and restores custom gear without losing the item', () => {
    const profile = normalisePlayerProfile({
      version: 1, hair: '#503023', hairStyle: 'swept', shoes: '#23acaf', jerseyNumber: 27,
    });
    const progress = { ...newCampaign(), items: ['hair-10'] };
    expect(playerLook(profile, progress.equipped)).toMatchObject({ hairStyle: 'swept', hair: '#503023' });
    const equipped = equipItem(progress, 'hair-10');
    expect(playerLook(profile, equipped.equipped)).toMatchObject({
      hair: '#fa84c7', rewardHair: 'puffs', hairStyle: undefined, shoes: '#23acaf', jerseyNumber: 27,
    });
    const custom = unequipItem(equipped, 'hair');
    expect(custom.items).toEqual(['hair-10']);
    expect(playerLook(profile, custom.equipped)).toMatchObject({ hairStyle: 'swept', hair: '#503023', rewardHair: undefined });
  });
});
