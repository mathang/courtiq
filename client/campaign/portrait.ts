import * as THREE from 'three';
import { characterForAppearance } from '../../shared/config/appearance';
import type { CampaignLook } from '../game/characters/campaignLook';
import { PlayerCharacter3D } from '../game/characters/playerCharacter';

interface PortraitSubject {
  pseudonym: string;
  appearancePreset: number;
  look: CampaignLook;
}

export function drawPortrait(plate: HTMLElement, atlas: string, columns: number, tile: number): void {
  plate.style.setProperty('--portrait-art', `url("/assets/matchup/${atlas}.webp")`);
  plate.style.backgroundSize = `${columns * 100}% ${columns * 100}%`;
  const offset = 100 / (columns - 1);
  plate.style.backgroundPosition = `${tile % columns * offset}% ${Math.floor(tile / columns) * offset}%`;
  plate.dataset.portrait = `${atlas}-${tile}`;
}

let studio: { scene: THREE.Scene; renderer: THREE.WebGLRenderer } | null | undefined;
function getStudio() {
  if (studio !== undefined) return studio;
  try {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xdcefff, 0x65514e, 1.65));
    const key = new THREE.DirectionalLight(0xffe6cb, 2.85);
    key.position.set(3, 4, 5);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xb0daff, .75);
    fill.position.set(-3, 1.5, 4);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0x5ddad9, 2.5);
    rim.position.set(-2, 2.5, -3);
    scene.add(rim);
    studio = { scene, renderer };
  } catch {
    studio = null;
  }
  return studio;
}

const latest = new WeakMap<HTMLElement, object>();

export function clearPlayerPortrait(plate: HTMLElement): void {
  latest.delete(plate);
  plate.replaceChildren();
  delete plate.dataset.rendered;
  delete plate.dataset.framing;
}

/** Render the same mesh, rig and materials used on court, with a studio pose and camera. */
export async function renderPlayerPortrait(
  plate: HTMLElement, subject: PortraitSubject, framing: 'matchup' | 'front' | 'back',
): Promise<void> {
  if (plate.dataset.rendered !== 'player') {
    drawPortrait(plate, 'players', 2, characterForAppearance(subject.appearancePreset).id);
  }
  const request = {};
  latest.set(plate, request);
  const view = getStudio();
  const fallback = () => {
    plate.replaceChildren();
    drawPortrait(plate, 'players', 2, characterForAppearance(subject.appearancePreset).id);
    plate.dataset.rendered = 'fallback';
    delete plate.dataset.framing;
  };
  if (!view || view.renderer.getContext().isContextLost()) {
    fallback();
    return;
  }
  const player = new PlayerCharacter3D(0, subject.appearancePreset, subject.look);
  try {
    await player.ready;
    if (latest.get(plate) !== request) return;
    if (player.assetState !== 'ready' || view.renderer.getContext().isContextLost()) {
      fallback();
      return;
    }
    const full = framing !== 'matchup';
    const back = framing === 'back';
    const half = full ? 1.12 : .365;
    const width = full ? 600 : 760;
    const height = full ? 720 : 760;
    const halfWidth = half * width / height;
    const center = full ? 1.04 : 1.735;
    const camera = new THREE.OrthographicCamera(-halfWidth, halfWidth, half, -half, .1, 10);
    camera.position.set(.08, center + (full ? .14 : .05), 3.6);
    camera.lookAt(0, center, 0);
    player.posePortrait(subject.pseudonym, back ? Math.PI + .37 : full ? -.32 : .22, back);
    view.scene.add(player.root);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return;
    view.renderer.setSize(width, height, false);
    view.renderer.render(view.scene, camera);
    context.drawImage(view.renderer.domElement, 0, 0);
    plate.replaceChildren(canvas);
    plate.style.removeProperty('background-size');
    plate.style.removeProperty('background-position');
    plate.style.removeProperty('--portrait-art');
    plate.dataset.portrait = `players-${characterForAppearance(subject.appearancePreset).id}`;
    plate.dataset.rendered = 'player';
    plate.dataset.framing = framing;
  } catch {
    if (latest.get(plate) === request) fallback();
  } finally {
    view.scene.remove(player.root);
    player.dispose();
  }
}
