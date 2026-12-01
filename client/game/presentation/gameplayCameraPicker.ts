import { gameplayViews, type GameplayView } from '../camera/courtCamera';
import type { CourtIqRenderer } from '../engine';

const labels: Record<GameplayView, string> = {
  broadcast: 'Broadcast', sideline: 'Sideline', baseline: 'Baseline',
};

export class GameplayCameraPicker {
  private readonly trigger = document.querySelector<HTMLButtonElement>('#btn-game-camera')!;
  private readonly panel = document.querySelector<HTMLElement>('#game-camera-picker')!;
  private readonly choices = this.panel.querySelectorAll<HTMLButtonElement>('[data-game-camera]');
  private readonly notice = document.querySelector<HTMLElement>('#game-camera-notice')!;
  private readonly nativePopover = typeof this.panel.showPopover === 'function';
  private open = false;
  private timer = 0;

  constructor(private renderer: CourtIqRenderer, private save: () => void,
    private resetInput: () => void, private shortcutAvailable: () => boolean) {
    if (this.nativePopover) {
      this.panel.addEventListener('beforetoggle', e => this.setOpen((e as ToggleEvent).newState === 'open'));
    } else {
      this.panel.removeAttribute('popover');
      this.panel.hidden = true;
      this.trigger.addEventListener('click', () => {
        this.panel.hidden = this.open;
        this.setOpen(!this.open);
      });
      document.addEventListener('pointerdown', e => {
        if (this.open && !this.panel.contains(e.target as Node) && !this.trigger.contains(e.target as Node)) this.close();
      });
      document.addEventListener('keydown', e => {
        if (this.open && e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.close();
          this.trigger.focus();
        }
      });
    }
    for (const choice of this.choices) {
      choice.addEventListener('click', () => {
        this.select(choice.dataset.gameCamera as GameplayView);
        this.close();
        this.trigger.focus({preventScroll:true});
      });
    }
    window.addEventListener('resize', () => { if (this.open) this.place(); });
    this.sync();
  }

  get isOpen() { return this.open; }

  private setOpen(open: boolean) {
    this.open = open;
    this.trigger.setAttribute('aria-expanded', String(open));
    this.resetInput();
    if (open) {
      window.clearTimeout(this.timer);
      this.notice.classList.remove('visible');
      this.panel.querySelector('kbd')!.hidden = !this.shortcutAvailable();
      this.place();
      requestAnimationFrame(() => {
        if (this.open) this.panel.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
      });
    }
  }

  private close() {
    if (this.nativePopover) this.panel.hidePopover();
    else {
      this.panel.hidden = true;
      this.setOpen(false);
    }
  }

  private place() {
    const box = this.trigger.getBoundingClientRect();
    this.panel.style.top = Math.max(6, Math.min(box.bottom + 6, window.innerHeight - (this.panel.offsetHeight || 176) - 6)) + 'px';
    this.panel.style.right = Math.max(8, window.innerWidth - Math.max(box.right, 190)) + 'px';
  }

  sync() {
    this.trigger.hidden = !this.renderer.canViewCourtside;
    if (this.trigger.hidden && this.open) this.close();
    const current = this.renderer.gameplayView;
    this.trigger.setAttribute('aria-label', 'Camera angle, ' + labels[current]);
    this.trigger.title = 'Camera angle · ' + labels[current];
    for (const choice of this.choices) choice.setAttribute('aria-pressed', String(choice.dataset.gameCamera === current));
  }

  cycle() {
    const index = gameplayViews.indexOf(this.renderer.gameplayView);
    const next = gameplayViews[(index + 1) % gameplayViews.length];
    this.select(next);
    this.notice.textContent = labels[next] + ' camera';
    this.notice.classList.add('visible');
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.notice.classList.remove('visible'), 1100);
  }

  private select(view: GameplayView) {
    this.renderer.setGameplayView(view);
    this.sync();
    this.save();
  }
}
