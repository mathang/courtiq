import {
  appearanceFor, characterForAppearance, paletteForAppearance,
} from '../../shared/config/appearance';
import {
  HAIR_COLOURS, HAIR_STYLES, JERSEY_PATTERNS, KIT_COLOURS, normalisePlayerProfile, type PlayerProfile,
} from '../../shared/config/playerProfile';
import { COSMETICS, type CampaignProgress, type GearSlot } from '../../shared/campaign/progression';
import { playerLook } from '../game/characters/campaignLook';
import { clearPlayerPortrait, renderPlayerPortrait } from './portrait';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const fields = {
  hairStyle: { choices: HAIR_STYLES, base: 'Original cut', slot: 'hair' },
  hair: { choices: HAIR_COLOURS, base: 'Natural colour', slot: 'hair' },
  jersey: { choices: KIT_COLOURS, base: 'Team gold', slot: 'jersey' },
  jerseyPattern: { choices: JERSEY_PATTERNS, base: 'Team design', slot: 'jersey' },
  shorts: { choices: KIT_COLOURS, base: 'Team shorts' },
  shoes: { choices: KIT_COLOURS, base: 'Original high-tops', slot: 'shoes' },
  headband: { choices: [['none', 'None'], ...KIT_COLOURS], base: 'Team headband' },
  armSleeve: { choices: [['none', 'None'], ...KIT_COLOURS], base: 'Team sleeve' },
} satisfies Record<string, { choices: ReadonlyArray<readonly [string, string]>; base: string; slot?: GearSlot }>;
type Field = keyof typeof fields;

const gearSlots = ['hair', 'jersey', 'shoes'] as const;

interface Options {
  profile: () => PlayerProfile;
  equipped: () => CampaignProgress['equipped'];
  name: () => string;
  save: (profile: PlayerProfile, replacedGear: ReadonlySet<GearSlot>) => void;
}

export class PlayerEditor {
  private dialog = el<HTMLDialogElement>('player-editor');
  private stage = el('player-editor-stage');
  private form = el<HTMLFormElement>('player-editor-form');
  private jerseyNumber = el<HTMLInputElement>('profile-number');
  private draft = normalisePlayerProfile();
  private equipped: CampaignProgress['equipped'] = {};
  private replacedGear = new Set<GearSlot>();
  private back = false;

  constructor(private readonly options: Options) {
    for (const id of ['btn-customise-player', 'btn-matchup-customise', 'btn-locker-customise']) {
      el(id).addEventListener('click', () => this.open());
    }
    for (const id of ['btn-close-player-editor', 'btn-cancel-player-editor']) {
      el(id).addEventListener('click', () => this.dialog.close());
    }
    this.dialog.addEventListener('close', () => {
      if (!this.dialog.open) clearPlayerPortrait(this.stage);
    });

    for (const button of this.form.querySelectorAll<HTMLButtonElement>('[data-profile-panel]')) {
      button.addEventListener('click', () => this.showPanel(button.dataset.profilePanel ?? 'appearance'));
    }
    el('btn-turn-player').addEventListener('click', () => {
      this.back = !this.back;
      this.preview();
    });
    el<HTMLSelectElement>('profile-athlete').addEventListener('change', () => this.readAppearance());
    el<HTMLSelectElement>('select-appearance').addEventListener('change', () => this.readAppearance());
    this.jerseyNumber.addEventListener('input', () => {
      if (!this.jerseyNumber.validity.valid) return;
      this.draft.jerseyNumber = this.jerseyNumber.value === '' ? null : this.jerseyNumber.valueAsNumber;
      this.preview();
    });
    for (const key of Object.keys(fields) as Field[]) {
      const field = fields[key];
      const control = el<HTMLSelectElement>('profile-' + key);
      control.add(new Option(field.base, ''));
      for (const [value, label] of field.choices) control.add(new Option(label, value));
      control.addEventListener('change', () => {
        this.draft = normalisePlayerProfile({ ...this.draft, [key]: control.value });
        const slot = 'slot' in field ? field.slot : undefined;
        if (slot) this.useCustomGear(slot);
        else this.preview();
      });
    }
    for (const slot of gearSlots) {
      el('profile-clear-' + slot).addEventListener('click', () => this.useCustomGear(slot));
    }
    this.form.addEventListener('submit', event => {
      event.preventDefault();
      this.options.save(this.draft, this.replacedGear);
      this.dialog.close();
    });
  }

  private open(): void {
    if (this.dialog.open) return;
    this.draft = { ...this.options.profile() };
    this.equipped = { ...this.options.equipped() };
    this.replacedGear = new Set();
    this.back = false;
    el<HTMLSelectElement>('profile-athlete').value = String(characterForAppearance(this.draft.appearancePreset).id);
    el<HTMLSelectElement>('select-appearance').value = String(paletteForAppearance(this.draft.appearancePreset));
    for (const key of Object.keys(fields) as Field[]) {
      el<HTMLSelectElement>('profile-' + key).value = this.draft[key];
    }
    this.jerseyNumber.value = this.draft.jerseyNumber?.toString() ?? '';
    this.showPanel('appearance');
    this.updateGearLabels();
    this.preview();
    this.dialog.showModal();
  }

  private showPanel(panel: string): void {
    for (const button of this.form.querySelectorAll<HTMLButtonElement>('[data-profile-panel]')) {
      button.setAttribute('aria-pressed', String(button.dataset.profilePanel === panel));
    }
    el('profile-panel-appearance').hidden = panel !== 'appearance';
    el('profile-panel-uniform').hidden = panel !== 'uniform';
  }

  private readAppearance(): void {
    this.draft.appearancePreset = appearanceFor(
      Number(el<HTMLSelectElement>('profile-athlete').value), Number(el<HTMLSelectElement>('select-appearance').value),
    );
    this.preview();
  }

  private useCustomGear(slot: GearSlot): void {
    if (this.equipped[slot]) {
      delete this.equipped[slot];
      this.replacedGear.add(slot);
    }
    this.updateGearLabels();
    this.preview();
  }

  private updateGearLabels(): void {
    for (const slot of gearSlots) {
      const item = COSMETICS.find(entry => entry.id === this.equipped[slot]);
      el('profile-earned-' + slot).hidden = !item;
      el('profile-label-' + slot).textContent = item ? item.name + ' equipped' : '';
    }
  }

  private preview(): void {
    const turn = el('btn-turn-player');
    turn.textContent = this.back ? 'Show front' : 'Show back';
    turn.setAttribute('aria-pressed', String(this.back));
    const number = this.draft.jerseyNumber ?? 9;
    el('player-editor-name').textContent = this.options.name();
    el('player-editor-number').textContent = String(number).padStart(2, '0');
    void renderPlayerPortrait(this.stage, {
      pseudonym: this.options.name(), appearancePreset: this.draft.appearancePreset,
      look: playerLook(this.draft, this.equipped),
    }, this.back ? 'back' : 'front');
  }
}
