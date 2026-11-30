import { characterForAppearance, paletteForAppearance } from '../../shared/config/appearance';
import { APPEARANCE_PRESETS } from '../game/characters/legacyPlayerCharacter';
import type { CampaignLook } from '../game/characters/campaignLook';

function rgb(hex: number): [number, number, number] {
  return [hex >> 16 & 255, hex >> 8 & 255, hex & 255];
}

const path = '/assets/matchup/players.webp';
let loaded: Promise<HTMLImageElement> | undefined;

function portraitSheet(): Promise<HTMLImageElement> {
  if (!loaded) {
    const image = new Image();
    image.src = path;
    loaded = image.decode().then(() => image).catch(error => { loaded = undefined; throw error; });
  }
  return loaded;
}

/** Keep the generated facial features and shading while applying the kit and palette used on court. */
export async function matchPortrait(plate: HTMLElement, appearancePreset: number, look: CampaignLook): Promise<void> {
  const palette = paletteForAppearance(appearancePreset);
  const revision = [appearancePreset, look.hair, look.jersey].join(':');
  plate.dataset.palette = revision;
  plate.replaceChildren();
  if (!palette && !look.hair && !look.jersey) return;
  try {
    const sheet = await portraitSheet();
    if (plate.dataset.palette !== revision) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 288;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;
    const character = characterForAppearance(appearancePreset);
    const side = sheet.width / 2;
    context.drawImage(sheet, character.id * side, 0, side, side, 0, 0, canvas.width, canvas.height);
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    const current = APPEARANCE_PRESETS[palette];
    const skin = rgb(current.skinHex);
    const base = rgb(APPEARANCE_PRESETS[0].skinHex);
    const trims = look.jersey ? rgb(Number.parseInt(look.jersey.slice(1), 16)) : null;
    const hair = rgb(look.hair ? Number.parseInt(look.hair.slice(1), 16) : current.hairHex);
    for (let offset = 0; offset < frame.data.length; offset += 4) {
      const [r, g, b] = frame.data.subarray(offset, offset + 3);
      const y = Math.floor(offset / 4 / canvas.width) / canvas.height;
      const x = offset / 4 % canvas.width / canvas.width;
      const gold = r > 79 && r > b * 1.7 && g > r * .59;
      if (trims && gold && (y > .61 || y > .22 && y < .31)) {
        const shade = Math.min(1.26, (r * .29 + g * .66 + b * .05) / 155);
        for (let channel = 0; channel < 3; channel++) {
          frame.data[offset + channel] = frame.data[offset + channel] * .13 + trims[channel] * shade * .87;
        }
      } else if (palette && !gold && r > 62 && r > g * 1.16 && g > b * 1.13) {
        for (let channel = 0; channel < 3; channel++) frame.data[offset + channel] += (skin[channel] - base[channel]) * .63;
      } else if ((look.hair || palette) && x > .13 && x < .8 && y < .425 && r < 91 && r >= b * .91 && b < 53) {
        for (let channel = 0; channel < 3; channel++) frame.data[offset + channel] += (hair[channel] - 21) * .66;
      }
    }
    context.putImageData(frame, 0, 0);
    plate.append(canvas);
  } catch {
    // The locally bundled artwork remains visible while the palette layer is unavailable.
  }
}
