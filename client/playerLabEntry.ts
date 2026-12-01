import { CHARACTERS } from '../shared/config/appearance';

const host = document.getElementById('player-stage')!;
const canvas = document.createElement('canvas');
if (canvas.getContext('webgl2', { alpha: true, antialias: true })) {
  host.append(canvas);
  void import('./playerLab');
} else {
  host.classList.add('portrait-preview');
  host.removeAttribute('tabindex');
  host.removeAttribute('aria-label');
  for (const node of document.querySelectorAll<HTMLElement>('[data-webgl-only]')) node.hidden = true;
  document.getElementById('asset-status')!.textContent = 'Portrait preview · 3D motion requires WebGL';
  const athlete = document.querySelector<HTMLSelectElement>('#player-character')!;
  const palette = document.querySelector<HTMLSelectElement>('#player-look')!;
  const image = document.createElement('img');
  host.append(image);
  function updatePortrait() {
    const character = CHARACTERS[Number(athlete.value)];
    const suffix = Number(palette.value) ? '-' + palette.value : '';
    image.src = '/assets/player/portrait-' + character.key + suffix + '.png';
    image.alt = character.label + ' · ' + palette.selectedOptions[0].text;
  }
  athlete.addEventListener('change', updatePortrait);
  palette.addEventListener('change', updatePortrait);
  updatePortrait();
}
