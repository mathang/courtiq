import { COURT_GEOMETRY } from '../../../shared/config/balance';
import type { CourtPoint2D } from '../../../shared/rules/block';
import type { AuthoritativeMatchEngine } from '../../../shared/rules/matchStateMachine';
import type { ForecastCheck } from '../../../shared/rules/movementForecast';
import './coachFilm.css';

type Direction = 'left' | 'right' | 'up' | 'down' | 'hold';
interface Clip { check: ForecastCheck; possession: number; clockMs: number }
const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const labels: Record<Direction, string> = { left: 'left', right: 'right', up: 'upcourt', down: 'back', hold: 'hold position' };
const responseText: Record<ForecastCheck['response'], string> = {
  'protect-rim': 'drop towards the basket',
  'cut-off': 'step across the driving lane',
  'close-out': 'close the gap to the shooter',
  'contain': 'hold a guarding gap',
  'recover': 'recover towards the basket',
};

function direction(from: CourtPoint2D, to: CourtPoint2D): Direction {
  const dx = to.x - from.x, dz = to.z - from.z;
  if (Math.hypot(dx, dz) < 0.25) return 'hold';
  if (Math.abs(dx) > Math.abs(dz)) return dx < 0 ? 'left' : 'right';
  return dz < 0 ? 'up' : 'down';
}

function plot(check: ForecastCheck, revealed: boolean, alternative: CourtPoint2D | null) {
  // Frame from observations alone so the crop never hints at the held-back endpoint.
  const scale = 25, width = 280, height = 230;
  const cx = Math.max(-3.8, Math.min(3.8, check.observed.x));
  const cz = Math.max(-3.2, Math.min(4.1, check.observed.z));
  const x = (m: number) => width / 2 + (m - cx) * scale;
  const z = (m: number) => height / 2 + (m - cz) * scale;
  const xy = (p: CourtPoint2D) => `${x(p.x)},${z(p.z)}`;
  const dot = (p: CourtPoint2D, r: number, klass: string) =>
    `<circle class="${klass}" cx="${x(p.x)}" cy="${z(p.z)}" r="${r}"/>`;
  const line = (a: CourtPoint2D, b: CourtPoint2D, klass: string) =>
    `<path class="${klass}" d="M ${xy(a)} L ${xy(b)}"/>`;
  const court = COURT_GEOMETRY, paint = court.paint;
  const hoop = { x: court.hoopX, z: court.hoopZ };
  get('film-markings').innerHTML = `
    <g class="film-lines">
      <rect x="${x(court.minX)}" y="${z(court.minZ)}" width="${(court.maxX - court.minX) * scale}" height="${(court.maxZ - court.minZ) * scale}"/>
      <path d="M ${x(paint.minX)} ${z(court.minZ)} V ${z(paint.maxZ)} H ${x(paint.maxX)} V ${z(court.minZ)}"/>
      ${dot({x: 0, z: paint.maxZ}, 1.8 * scale, 'film-lines')}
      ${dot(hoop, court.threePointRadiusM * scale, 'film-lines')}
      <path class="film-hoop" d="M ${x(-0.7)} ${z(court.backboardZ)} H ${x(0.7)}"/>
      ${dot(hoop, court.rimRadiusM * scale, 'film-hoop')}
    </g>`;
  const trail = check.trail;
  let strokes = `<polyline class="film-trace" points="${trail.map(xy).join(' ')}"/>`;
  strokes += trail.slice(0, -1).map(p => dot(p, 2.3, 'film-old')).join('');
  if (revealed) {
    strokes += line(check.observed, check.predicted, 'film-forecast-vector');
    strokes += line(check.observed, check.actual, 'film-actual-vector');
    strokes += line(check.guard, check.guardTarget, 'film-guard-vector');
    strokes += dot(check.guardTarget, 2.6, 'film-guard-target');
  }
  strokes += `<rect class="film-guard" x="${x(check.guard.x) - 4}" y="${z(check.guard.z) - 4}" width="8" height="8"/>`;
  strokes += dot(check.observed, 3.5, 'film-player');
  if (revealed) {
    const px = x(check.predicted.x), pz = z(check.predicted.z);
    strokes += dot(check.actual, 5.5, 'film-actual');
    strokes += `<path class="film-forecast" d="M ${px - 4} ${pz - 4} l 8 8 M ${px + 4} ${pz - 4} l -8 8"/>`;
  }
  if (revealed && alternative) {
    const px = x(alternative.x), pz = z(alternative.z);
    strokes += `<path class="film-example" d="M ${px} ${pz-6} l 6 6 -6 6 -6 -6 Z"/>`;
  }
  get('film-positions').innerHTML = strokes;
}

export class CoachFilm {
  private readonly dialog = get<HTMLDialogElement>('coach-film');
  private clips: Clip[] = [];
  private match: AuthoritativeMatchEngine | null = null;
  private lastSeen: ForecastCheck | null = null;
  private selected = 0;
  private guess: Direction | null = null;
  private revealed = false;
  private comparison: CourtPoint2D | null = null;
  private comparisonMessage = '';
  private loadingComparison = false;
  private readVersion = 0;
  get isOpen() { return this.dialog.open; }

  constructor(resetInput: () => void) {
    for (const id of ['btn-coach-film', 'btn-feedback-film']) {
      get(id).addEventListener('click', () => {
        this.selected = this.clips.length - 1;
        this.selectClip();
        resetInput();
        this.dialog.showModal();
      });
    }
    get('film-resume').addEventListener('click', () => this.dialog.close());
    this.dialog.addEventListener('close', resetInput);
    get('film-prev').addEventListener('click', () => { this.selected--; this.selectClip(); });
    get('film-next').addEventListener('click', () => { this.selected++; this.selectClip(); });
    get('film-compare').addEventListener('click', () => void this.compareReplay());
    get('film-reveal').addEventListener('click', () => {
      this.revealed = true;
      this.render();
      get('film-announcement').textContent = get('film-result').textContent + ' Forecast error ' + get('film-error').textContent + '. ' + get('film-decision').textContent;
      get('film-resume').focus({preventScroll:true});
    });
    for (const button of this.dialog.querySelectorAll<HTMLButtonElement>('[data-read]')) {
      button.addEventListener('click', () => {
        this.guess = button.dataset.read as Direction;
        this.render();
      });
    }
  }

  update(engine: AuthoritativeMatchEngine) {
    if (engine !== this.match) {
      this.match = engine;
      this.clips = [];
      this.lastSeen = null;
    }
    const available = engine.phase === 'Possession' || engine.phase === 'Feedback';
    get('btn-coach-film').classList.toggle('hidden', !available);
    get('btn-feedback-film').classList.toggle('hidden', engine.phase !== 'Feedback' || !this.clips.length);
    if (engine.phase !== 'Possession' || engine.scoreState.currentAttacker !== 0 || this.isOpen) return;
    const check = engine.getDefensiveForecast()?.lastCheck;
    if (!check || check === this.lastSeen) return;
    this.lastSeen = check;
    const [home, away] = engine.scoreState.possessionsCompleted;
    const possession = home + away + 1;
    const clockMs = engine.movementClockRemainingMs;
    const last = this.clips.at(-1);
    if (last && last.possession === possession && last.clockMs-clockMs < 500) return;
    // Sample when the history available to the defender shows movement. Keeping a stopped
    // outcome after a moving history lets a student see a wrong forecast after a fake.
    const first = check.trail[0] ?? check.observed;
    if (Math.hypot(first.x-check.observed.x, first.z-check.observed.z) < 0.08) return;
    this.clips.push({check, possession, clockMs});
    if (this.clips.length > 8) this.clips.shift();
  }

  private async compareReplay() {
    const clip = this.clips[this.selected], version = this.readVersion;
    if (!clip || !this.match || !this.revealed || this.loadingComparison) return;
    const level = this.match.aiDifficulty;
    this.loadingComparison = true;
    this.render();
    try {
      const {loadNeighbours} = await import('./coachNeighbours');
      const model = await loadNeighbours(level);
      if (version !== this.readVersion) return;
      this.comparison = model.forecast(clip.check);
      this.comparisonMessage = `The replay model searched ${model.count} labelled snapshots from simulated possessions. It combined the next movements of the five closest matches, giving more weight to closer matches. Which forecast fits your play better?`;
    } catch {
      if (version !== this.readVersion) return;
      this.comparisonMessage = 'The replay examples could not load. Try the comparison again.';
    } finally {
      if (version === this.readVersion) {
        this.loadingComparison = false;
        this.render();
        if (this.isOpen && this.comparison && !this.dialog.contains(document.activeElement)) {
          get('film-resume').focus({preventScroll: true});
        }
        get('film-announcement').textContent = this.comparison ?
          'Five-neighbour forecast error ' + get('film-example-error').textContent : this.comparisonMessage;
      }
    }
  }

  private selectClip() {
    this.readVersion++;
    this.comparison = null;
    this.comparisonMessage = '';
    this.loadingComparison = false;
    this.revealed = false;
    this.guess = null;
    get<HTMLDetailsElement>('film-research').open = false;
    get('film-announcement').textContent = '';
    this.render();
  }

  private render() {
    const clip = this.clips[this.selected];
    get('film-empty').hidden = !!clip;
    get('film-content').hidden = !clip;
    if (!clip) return;
    const c = clip.check, revealed = this.revealed;
    const ms = Math.round(c.horizonSec * 1000), delay = Math.round(c.reactionDelaySec * 1000);
    const seenDirection = direction(c.trail[0] ?? c.observed, c.observed);
    get('film-cut').textContent = 'POSSESSION ' + clip.possession + ' / ' + ms + ' MS FORECAST';
    get('film-prompt').textContent = revealed ? 'The defender’s read' : 'Where will the attacker go?';
    const lastMove = { up: 'moved upcourt', down: 'moved back', left: 'moved left', right: 'moved right', hold: 'held position' };
    const prompt = 'The attacker ' + lastMove[seenDirection] + '. Pick the main direction over the next ' + ms + ' ms.';
    get('film-instruction').textContent = revealed ? 'The defender saw a position ' + delay + ' ms old. Recent errors helped it weigh three possibilities — continuing, braking or bending towards the rim.' : prompt;
    get('film-map-description').textContent = 'Basket end is up. Recent attacker movement: ' + labels[seenDirection] + '. Defender is ' +
      (c.guard.x > c.observed.x ? 'right' : 'left') + ' of the attacker and ' + (c.guard.z < c.observed.z ? 'closer to' : 'farther from') + ' the basket end.';
    get('film-choices').hidden = revealed;
    for (const button of this.dialog.querySelectorAll<HTMLButtonElement>('[data-read]')) {
      button.setAttribute('aria-pressed', String(button.dataset.read === this.guess));
    }
    get('film-review').hidden = !revealed;
    get('film-reveal').hidden = revealed;
    for (const badge of this.dialog.querySelectorAll<HTMLElement>('[data-film-reveal]')) badge.hidden = !revealed;
    if (revealed) {
      const d = direction(c.observed, c.actual), prediction = direction(c.observed, c.predicted);
      get('film-result').textContent = (this.guess ? 'You picked “' + labels[this.guess] + '”. ' : '') + 'The model predicted “' + labels[prediction] + '”. The attacker ' + lastMove[d] + '.';
      get('film-error').textContent = c.errorM.toFixed(2) + ' m';
      get('film-baseline').textContent = c.baselineErrorM.toFixed(2) + ' m';
      get('film-decision').textContent = 'The blue line shows where the defender aimed to ' + responseText[c.response] + '. ' +
        (c.errorM + 0.01 < c.baselineErrorM ? 'The forecast finished closer than the hold-position baseline. Would you step across early or wait for the next read?' :
        c.errorM > c.baselineErrorM + 0.01 ? 'Assuming the attacker would stay put gave the smaller error on this read. Would you commit or give ground?' :
        'Both forecasts finished about the same distance from the actual endpoint. Would you hold your position?');
    }
    const compareButton = get<HTMLButtonElement>('film-compare');
    compareButton.hidden = !!this.comparison;
    compareButton.disabled = this.loadingComparison;
    compareButton.textContent = this.loadingComparison ? 'Loading example plays…' : 'Compare five similar plays';
    if (this.comparison) {
      get('film-example-error').textContent = Math.hypot(this.comparison.x-c.actual.x, this.comparison.z-c.actual.z).toFixed(2) + ' m';
    }
    get('film-example-key').hidden = !this.comparison;
    get('film-example-stat').hidden = !this.comparison;
    get('film-example-note').hidden = !this.comparisonMessage;
    get('film-example-note').textContent = this.comparisonMessage;
    plot(c, revealed, this.comparison);
    get('film-clip-count').textContent = 'Read ' + (this.selected+1) + ' of ' + this.clips.length;
    get<HTMLButtonElement>('film-prev').disabled = this.selected <= 0;
    get<HTMLButtonElement>('film-next').disabled = this.selected >= this.clips.length-1;
  }
}
