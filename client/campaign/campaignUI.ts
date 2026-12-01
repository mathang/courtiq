import { clearPlayerPortrait, drawPortrait, renderPlayerPortrait } from './portrait';
import type { CampaignLook } from '../game/characters/campaignLook';
import { characterForAppearance } from '../../shared/config/appearance';
import { COURSE_INFO, COURSE_WEEKS, type CourseCode } from '../../shared/content/courses';
import {
  CAMPAIGN_OPPONENTS, CAMPAIGN_DUNKS, COSMETICS, canChallenge,
  type CampaignBoss, type CampaignCosmetic, type CampaignProgress, type GearSlot,
} from '../../shared/campaign/progression';

interface Options {
  course: () => CourseCode;
  getProgress: () => CampaignProgress;
  getDunks: () => { unlocked: number; debut: number };
  getAthlete: () => { pseudonym: string; appearancePreset: number; look: CampaignLook };
  weekTitle: (week: number) => string;
  onPlay: (week: number, bossIndex: number) => void;
  onSetGear: (slot: GearSlot, itemId: string | null) => void;
  onReturnToLobby: () => void;
}

interface ChallengeResult {
  week: number;
  boss: CampaignBoss;
  won: boolean;
  cosmetic?: CampaignCosmetic;
  dunkName?: string;
}

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const opponentsPerWeek = 3;
const rivalsInAnAtlas = 9;
const descriptions = { driver: 'Drives to the rim', shooter: 'Plays the perimeter', stopper: 'Defends closely', coach: 'No. 15 · Perfect from deep unless blocked' } as const;

function makeButton(label: string, action: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', action);
  return button;
}

export class CampaignUI {
  private week = 1;
  private view: 'map' | 'locker' | 'matchup' = 'map';
  private rival: CampaignBoss | null = null;
  private reward: CampaignCosmetic | null = null;

  constructor(private options: Options) {
    el('btn-open-campaign').onclick = () => this.open();
    const dialog = el<HTMLDialogElement>('campaign-dialog');
    el('btn-close-campaign').onclick = () => dialog.close();
    dialog.addEventListener('close', () => {
      if (!dialog.open) clearPlayerPortrait(el('campaign-portrait-student'));
    });
    el('btn-equip-reward').onclick = () => this.resolveReward(true);
    el('btn-keep-look').onclick = () => this.resolveReward(false);
    el('btn-campaign-locker').onclick = () => this.showView('locker');
    el('btn-campaign-map').onclick = () => this.showView('map');
    el<HTMLSelectElement>('campaign-week-select').onchange = e => {
      this.week = Number((e.target as HTMLSelectElement).value);
      this.refresh();
    };
    el('btn-result-campaign').onclick = () => { this.options.onReturnToLobby(); this.open(); };
    el('btn-matchup-back').onclick = () => {
      const index = this.rival?.index;
      this.showView('map');
      el('campaign-opponents').querySelector<HTMLButtonElement>(`[data-boss-index="${index}"]`)?.focus();
    };
    el('btn-matchup-play').onclick = () => {
      const rival = this.rival;
      if (!rival || !canChallenge(this.options.getProgress(), rival)) return;
      el<HTMLDialogElement>('campaign-dialog').close();
      this.options.onPlay(rival.week, rival.index);
    };
    this.refresh();
  }

  open(): void {
    this.selectCurrentWeek();
    const dialog = el<HTMLDialogElement>('campaign-dialog');
    if (!dialog.open) dialog.showModal();
  }

  selectCurrentWeek(): void {
    this.week = Math.min(COURSE_WEEKS, 1 + Math.floor(this.options.getProgress().items.length / opponentsPerWeek));
    this.showView('map');
  }

  clearResult(): void {
    el('campaign-result').classList.add('hidden');
    this.reward = null;
    el('campaign-earned-reward').hidden = true;
  }

  showResult({ week, boss, won, cosmetic, dunkName }: ChallengeResult): void {
    el('campaign-result').classList.remove('hidden');
    el('campaign-result-week').textContent = `${this.options.course()} · Week ${week} · ${boss.name}`;
    el('campaign-result-title').textContent = won ? `Victory against ${boss.name}` : 'Rematch available';
    el('campaign-result-detail').textContent = dunkName ? `New dunk: ${dunkName}. It will be your next dunk.`
      : won ? '' : `Review your answers, then challenge ${boss.name} again.`;
    this.reward = cosmetic ?? null;
    el('campaign-earned-reward').hidden = !cosmetic;
    if (cosmetic) {
      el('campaign-reward-actions').hidden = false;
      el('campaign-reward-swatch').style.backgroundColor = cosmetic.colour;
      el('campaign-reward-message').textContent = `You unlocked ${cosmetic.name}`;
    }
  }

  private resolveReward(equip: boolean): void {
    if (!this.reward) return;
    const { id, name, slot } = this.reward;
    if (equip) this.options.onSetGear(slot, id);
    this.reward = null;
    el('campaign-reward-message').textContent = equip ? `${name} equipped.` : `${name} saved in your locker.`;
    el('campaign-reward-actions').hidden = true;
    el('btn-result-campaign').focus();
  }

  private showView(view: 'map' | 'locker'): void {
    if (this.view === 'matchup') clearPlayerPortrait(el('campaign-portrait-student'));
    this.view = view;
    this.rival = null;
    this.refresh();
  }

  private showMatchup(rival: CampaignBoss): void {
    this.rival = rival;
    this.view = 'matchup';
    this.refresh();
    el('campaign-matchup-title').focus();
  }

  private renderMatchup(rival: CampaignBoss): void {
    const course = this.options.course();
    const athlete = this.options.getAthlete();
    const character = characterForAppearance(athlete.appearancePreset);
    const ordinal = (rival.week - 1) * opponentsPerWeek + rival.index;
    el('campaign-matchup-week').textContent = `${course} · Week ${rival.week}`;
    el('campaign-matchup-court').textContent = COURSE_INFO[course].court;
    el('campaign-matchup-student').textContent = athlete.pseudonym;
    el('campaign-matchup-character').textContent = character.label;
    el('campaign-matchup-number').textContent = `No. ${athlete.look.jerseyNumber ?? 9}`;
    el('campaign-matchup-rival').textContent = rival.name;
    el('campaign-matchup-style').textContent = descriptions[rival.style];
    void renderPlayerPortrait(el('campaign-portrait-student'), athlete, 'matchup');
    if (rival.style === 'coach') {
      drawPortrait(el('campaign-portrait-rival'), 'players', 2, 2);
    } else {
      drawPortrait(el('campaign-portrait-rival'), `rivals-${Math.floor(ordinal / rivalsInAnAtlas) + 1}`, 3, ordinal % rivalsInAnAtlas);
    }
  }

  refresh(): void {
    const focus = document.activeElement;
    const focusAttr = ['data-week', 'data-item-id', 'data-boss-index'].find(attr => focus?.hasAttribute(attr));
    const focusValue = focusAttr ? focus?.getAttribute(focusAttr) : undefined;
    const progress = this.options.getProgress();
    const wins = progress.items.length;
    const total = CAMPAIGN_OPPONENTS.length;
    const nextWeek = Math.min(COURSE_WEEKS, 1 + Math.floor(wins / opponentsPerWeek));
    const course = this.options.course();
    const title = `${course} campaign`;

    el('campaign-entry-title').textContent = title;
    el('campaign-heading').textContent = title;
    el('campaign-entry-status').textContent = wins === total ? 'Season complete' : `Week ${nextWeek} · ${wins}/${total} wins`;
    el('campaign-total').textContent = `${wins} of ${total}`;
    const bar = el<HTMLProgressElement>('campaign-progress');
    bar.max = total;
    bar.value = wins;
    el('campaign-view-tabs').classList.toggle('hidden', this.view === 'matchup');
    for (const view of ['map', 'locker', 'matchup'] as const) {
      el('campaign-' + view).classList.toggle('hidden', view !== this.view);
      if (view !== 'matchup') el('btn-campaign-' + view).setAttribute('aria-pressed', String(view === this.view));
    }
    if (this.view === 'map') this.renderMap(progress, nextWeek);
    if (this.view === 'locker') this.renderLocker(progress);
    if (this.view === 'matchup' && this.rival && el<HTMLDialogElement>('campaign-dialog').open) {
      this.renderMatchup(this.rival);
    }
    if (focusAttr && focusValue && focus && !focus.isConnected) {
      el('campaign-' + this.view).querySelector<HTMLElement>(`[${focusAttr}="${CSS.escape(focusValue)}"]`)?.focus({ preventScroll: true });
    }
  }

  private renderMap(progress: CampaignProgress, nextWeek: number): void {
    const select = el<HTMLSelectElement>('campaign-week-select');
    const nav = el('campaign-week-list');
    select.replaceChildren();
    nav.replaceChildren();
    for (let week = 1; week <= COURSE_WEEKS; week++) {
      const label = `Week ${week} · ${this.options.weekTitle(week)}`;
      select.add(new Option(label, String(week)));
      const button = makeButton(`Week ${week}`, () => { this.week = week; this.refresh(); });
      button.dataset.week = String(week);
      button.title = label;
      button.setAttribute('aria-current', week === this.week ? 'step' : 'false');
      button.setAttribute('aria-pressed', String(week === this.week));
      nav.append(button);
    }
    select.value = String(this.week);
    el('campaign-week-number').textContent = `Week ${this.week}`;
    el('campaign-week-title').textContent = this.options.weekTitle(this.week);
    const weekStart = (this.week - 1) * opponentsPerWeek;
    const wins = progress.items.length;
    const won = Math.min(opponentsPerWeek, Math.max(0, wins - weekStart));
    el('campaign-week-status').textContent = this.week > nextWeek
      ? 'Clear the previous week to challenge these opponents.'
      : `${won} of ${opponentsPerWeek} opponents defeated`;
    const opponents = el('campaign-opponents');
    opponents.replaceChildren();
    for (const boss of CAMPAIGN_OPPONENTS.slice(weekStart, weekStart + opponentsPerWeek)) {
      const overallIndex = weekStart + boss.index;
      const ready = canChallenge(progress, boss);
      const row = document.createElement('li');
      row.className = 'campaign-opponent' + (overallIndex === wins ? ' is-next' : '');
      const mark = document.createElement('span');
      mark.className = 'campaign-boss-marker';
      mark.textContent = overallIndex < wins ? '✓' : String(boss.index + 1);
      mark.setAttribute('aria-hidden', 'true');
      const info = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = boss.name;
      const hint = document.createElement('small');
      hint.textContent = descriptions[boss.style] + ' · ' + boss.difficulty;
      info.append(name, hint);
      const action = !ready ? 'Locked' : overallIndex < wins ? 'Replay' : 'Challenge';
      const button = makeButton(action, () => this.showMatchup(boss));
      button.className = 'campaign-action';
      button.disabled = !ready;
      button.dataset.bossIndex = String(boss.index);
      button.setAttribute('aria-label', `${action} · ${boss.name}`);
      row.append(mark, info, button);
      opponents.append(row);
    }
    const dunk = CAMPAIGN_DUNKS[this.week - 1];
    el('campaign-dunk-name').textContent = dunk.name;
    el('campaign-dunk-label').textContent = this.options.getDunks().unlocked >= this.week
      ? 'In your dunk rotation' : 'Win this week to unlock';
  }

  private renderLocker(progress: CampaignProgress): void {
    const list = el('campaign-locker-items');
    list.replaceChildren();
    el('campaign-locker-summary').textContent = progress.items.length
      ? `${progress.items.length} gear items earned in ${this.options.course()}`
      : 'Beat your first opponent to earn gear.';
    const gear = progress.items.map(id => COSMETICS.find(item => item.id === id)!);
    for (const [category, label] of [['shoes', 'Shoes'], ['jersey', 'Jerseys'], ['hair', 'Hair']] as const) {
      const items = gear.filter(item => item.slot === category);
      if (!items.length) continue;
      const buttons = this.addLockerGroup(list, label);
      for (const item of items) {
        const equipped = progress.equipped[category] === item.id;
        const button = makeButton(item.name, () => this.options.onSetGear(category, equipped ? null : item.id));
        button.dataset.itemId = item.id;
        button.className = 'campaign-gear';
        const swatch = document.createElement('span');
        swatch.className = 'campaign-swatch';
        swatch.style.backgroundColor = item.colour;
        button.prepend(swatch);
        button.setAttribute('aria-pressed', String(equipped));
        buttons.append(button);
      }
    }
    const { unlocked, debut } = this.options.getDunks();
    if (!unlocked) return;
    const signatures = this.addLockerGroup(list, 'Signature dunks · Shared across courses');
    for (const dunk of CAMPAIGN_DUNKS.slice(0, unlocked)) {
      const chip = document.createElement('span');
      chip.className = 'campaign-signature' + (dunk.week === debut ? ' is-debut' : '');
      chip.dataset.dunkWeek = String(dunk.week);
      chip.textContent = dunk.name + (dunk.week === debut ? ' · Up next' : '');
      signatures.append(chip);
    }
  }

  private addLockerGroup(list: HTMLElement, label: string): HTMLDivElement {
    const section = document.createElement('section');
    section.className = 'campaign-gear-group';
    const heading = document.createElement('h4');
    heading.textContent = label;
    const body = document.createElement('div');
    body.className = 'campaign-gear-list';
    section.append(heading, body);
    list.append(section);
    return body;
  }
}
