import * as THREE from 'three';
import { COURT_GEOMETRY } from '../../../shared/config/balance';

const navy = '#112e40';
const chalk = '#f4f1da';
const gold = '#cc9c55';

function seeded(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

/** Quarter-sawn maple strips. Each sawn piece has its own end joint, grain and stain. */
function layMaple(ctx: CanvasRenderingContext2D) {
  const random = seeded(101);
  const width = 0.155;
  const shades = ['#dbb782', '#ddbc8c', '#d1b082', '#d9b78e', '#e3c396', '#dfbf93', '#d7b88a', '#d8b48c'];
  ctx.fillStyle = '#ae906e';
  ctx.fillRect(-7.5, -6.5, 15, 14);
  for (let x = -7.5; x < 7.5; x += width) {
    for (let z = -6.5 - random() * 1.7; z < 7.5; ) {
      const length = 1.05 + random() * 1.7;
      ctx.fillStyle = shades[Math.floor(random() * shades.length)];
      ctx.fillRect(x + 0.004, z + 0.004, width - 0.004, length - 0.006);
      ctx.strokeStyle = 'rgba(116,77,45,0.115)';
      ctx.lineWidth = 0.004;
      for (let j = 0; j < 4; j++) {
        const gx = x + 0.015 + random() * 0.123,
          bend = (random() - 0.5) * 0.05;
        ctx.beginPath();
        ctx.moveTo(gx, z + 0.015);
        ctx.bezierCurveTo(
          gx + bend,
          z + length * 0.26,
          gx - bend,
          z + length * 0.64,
          gx + bend * 0.22,
          z + length - 0.012
        );
        ctx.stroke();
      }
      if (random() < 0.19) {
        const gx = x + 0.025 + random() * 0.095,
          gz = z + length * 0.28;
        for (let r = 1; r <= 3; r++) {
          ctx.beginPath();
          ctx.moveTo(gx - r * 0.009, gz + 0.41 + r * 0.03);
          ctx.quadraticCurveTo(gx, gz - r * 0.05, gx + r * 0.009, gz + 0.41 + r * 0.03);
          ctx.stroke();
        }
      }
      z += length;
    }
  }
}

/** Original osprey insignia. Broad wing, hooked beak and an unbroken eye survive mipmapping. */
function paintOsprey(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(-0.04, 3.65);
  ctx.scale(0.88, 0.88);
  function shape(path: string, ink: string) {
    ctx.fillStyle = ink;
    ctx.fill(new Path2D(path));
  }
  const crest =
    'M-2.12 -.54 L-.46 -.23 Q-.22 -.72 .25 -.70 Q.81 -.70 1.15 -.37 L1.79 -.16 Q1.81 .03 1.56 .28 L1.47 .05 L.99 .10 Q.79 .19 .56 .48 L.15 .98 L-.05 .59 L-.57 .80 L-.43 .42 L-1.13 .49 L-.93 .22 L-1.61 .15 L-1.23 -.02 L-1.86 -.18 L-1.46 -.27 Z';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.12;
  ctx.strokeStyle = '#e7c989';
  ctx.stroke(new Path2D(crest));
  shape(crest, navy);
  shape('M-1.76 -.43 L-.49 -.15 L.02 -.28 L-.17 -.08 L-.67 .00 Z', '#658282');
  shape('M-1.24 -.21 L-.57 -.05 L-.19 -.13 L-.34 .04 L-.71 .08 Z', '#e0b669');
  shape('M-.12 -.38 Q.34 -.77 .89 -.43 L1.27 -.23 L.94 -.27 L.73 -.15 L.40 -.21 L-.04 .03 L.18 -.25 Z', chalk);
  shape('M.56 -.29 L1.12 -.27 L.81 -.13 L.61 -.17 Z', gold);
  shape('M.75 -.25 L.84 -.25 L.80 -.16 L.75 -.18 Z', '#071a25');
  shape('M1.09 -.24 L1.73 -.13 L1.61 .15 L1.53 -.01 L1.02 .01 Z', '#f1bd67');
  shape('M.13 .16 L.62 -.04 L.78 -.05 L.63 .06 L.28 .31 L.08 .54 L.10 .32 L-.17 .42 Z', '#b3c3b3');
  ctx.restore();
}

/** Baked diffuse falloff from opposing fixture banks. Gloss still follows the live view. */
function applyFixturePools(ctx: CanvasRenderingContext2D) {
  const field = document.createElement('canvas');
  field.width = 256;
  field.height = 224;
  const light = field.getContext('2d')!;
  const pixels = light.createImageData(field.width, field.height);
  function flood(x: number, z: number, cx: number, cz: number, dx: number, dz: number, angle: number) {
    const u = (x - cx) * Math.cos(angle) + (z - cz) * Math.sin(angle);
    const v = -(x - cx) * Math.sin(angle) + (z - cz) * Math.cos(angle);
    return Math.exp(-((u * u) / (dx * dx) + (v * v) / (dz * dz)));
  }
  for (let row = 0; row < field.height; row++) {
    const z = ((row + 0.5) * 16.8) / field.height - 8;
    for (let col = 0; col < field.width; col++) {
      const x = ((col + 0.5) * 18.4) / field.width - 9.2;
      const warm = flood(x, z, -2.4, 1.2, 4.2, 3.1, -0.78);
      const cool = flood(x, z, 3.6, 3.4, 3.4, 4.3, -0.78);
      const rim = flood(x, z, 1.35, -3.6, 4.7, 2.8, -0.58);
      const intensity = Math.min(1, 0.63 + 0.34 * warm + 0.23 * cool + 0.26 * rim);
      const i = (row * field.width + col) * 4;
      pixels.data[i] = 255 * intensity * (1 - 0.015 * cool);
      pixels.data[i + 1] = 255 * intensity * (1 - 0.013 * warm);
      pixels.data[i + 2] = 255 * intensity * (1 - 0.037 * warm);
      pixels.data[i + 3] = 255;
    }
  }
  light.putImageData(pixels, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(field, -9.2, -8, 18.4, 16.8);
  ctx.restore();
}

export function createIndoorHardwoodCanvas(size = 2048): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(canvas.width / 18.4, canvas.height / 16.8);
  ctx.translate(9.2, 8);
  ctx.fillStyle = navy;
  ctx.fillRect(-9.2, -8, 18.4, 16.8);
  ctx.fillStyle = '#1a4050';
  for (const x of [-8.92, 8.89]) ctx.fillRect(x, -8, 0.032, 16.8);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.fillStyle = '#174052';
    ctx.fill(new Path2D('M7.6 -8 L9.2 -8 L9.2 -6.13 L7.6 -4.42 Z'));
    ctx.fillStyle = gold;
    ctx.fill(new Path2D('M8.58 -8 L8.99 -8 L7.55 -6.53 L7.55 -6.93 Z'));
    ctx.restore();
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(-7.5, -6.5, 15, 14);
  ctx.clip();
  layMaple(ctx);
  const { paint, hoopX, hoopZ, threePointCornerM: corner, threePointRadiusM: radius } = COURT_GEOMETRY;
  const angle = Math.acos(corner / radius);
  const arc = new Path2D();
  arc.moveTo(hoopX + corner, -6.5);
  arc.arc(hoopX, hoopZ, radius, angle, Math.PI - angle);
  arc.lineTo(hoopX - corner, -6.5);
  ctx.fillStyle = 'rgba(224,172,94,.18)';
  ctx.fill(arc);
  // Translucent stain lets the maple grain and plank cuts show through the lane.
  ctx.fillStyle = 'rgba(17,55,71,.92)';
  ctx.fillRect(paint.minX, paint.minZ, paint.maxX - paint.minX, paint.maxZ - paint.minZ);
  ctx.save();
  ctx.beginPath();
  ctx.rect(paint.minX, paint.minZ, paint.maxX - paint.minX, paint.maxZ - paint.minZ);
  ctx.clip();
  ctx.lineWidth = 0.022;
  ctx.strokeStyle = 'rgba(110,162,161,.24)';
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(-2.45, -4.1 + i * 0.17);
    ctx.lineTo(-0.27, -5.15 + i * 0.17);
    ctx.lineTo(0.67, -4.86 + i * 0.17);
    ctx.lineTo(2.45, -6.12 + i * 0.17);
    ctx.stroke();
  }
  ctx.restore();
  paintOsprey(ctx);
  applyFixturePools(ctx);
  ctx.lineWidth = 0.101;
  ctx.strokeStyle = 'rgba(78,65,43,.43)';
  ctx.stroke(arc);
  ctx.strokeStyle = chalk;
  ctx.lineWidth = 0.07;
  ctx.stroke(arc);
  ctx.strokeRect(paint.minX, paint.minZ, 4.9, paint.maxZ - paint.minZ);
  for (const z of [-4.7, -3.7, -2.7, -1.7]) {
    ctx.fillStyle = chalk;
    ctx.fillRect(paint.minX - 0.16, z - 0.022, 0.16, 0.045);
    ctx.fillRect(paint.maxX, z - 0.022, 0.16, 0.045);
  }
  ctx.beginPath();
  ctx.arc(0, paint.maxZ, 1.8, 0, Math.PI);
  ctx.stroke();
  ctx.setLineDash([0.24, 0.21]);
  ctx.beginPath();
  ctx.arc(0, paint.maxZ, 1.8, Math.PI, 2 * Math.PI);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#edc16e';
  ctx.lineWidth = 0.061;
  ctx.beginPath();
  ctx.arc(hoopX, hoopZ, 1.25, 0, Math.PI);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = chalk;
  ctx.lineWidth = 0.083;
  ctx.strokeRect(-7.5, -6.5, 15, 14);
  ctx.strokeStyle = gold;
  ctx.lineWidth = 0.025;
  ctx.strokeRect(-7.58, -6.58, 15.16, 14.16);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 .41px Helvetica Neue, Arial, sans-serif';
  ctx.fillStyle = chalk;
  ctx.fillText('SUNSHINE COAST', -4.2, -7.15, 5.3);
  ctx.fillText('FIELDHOUSE', 4.2, -7.15, 4.4);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 8.18, 1.18);
    ctx.rotate((side * Math.PI) / 2);
    ctx.fillStyle = '#8ba9ac';
    ctx.font = '800 .24px Helvetica Neue, Arial, sans-serif';
    ctx.fillText('C O U R T  I Q     /     S P X 1 0 1', 0, 0);
    ctx.restore();
  }
  // The padded base is 0.86 m square and touches the deck at z=-7.38 m.
  // A dense contact core and broad feather extend just past its footprint.
  ctx.save();
  ctx.translate(0, -7.38);
  ctx.scale(1.03, 0.79);
  const penumbra = ctx.createRadialGradient(0, 0, 0.25, 0, 0, 1);
  penumbra.addColorStop(0, 'rgba(0,6,15,.92)');
  penumbra.addColorStop(0.42, 'rgba(0,6,15,.66)');
  penumbra.addColorStop(1, 'rgba(0,6,15,0)');
  ctx.fillStyle = penumbra;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
  return canvas;
}

export function createIndoorHardwood(): THREE.CanvasTexture {
  const map = new THREE.CanvasTexture(createIndoorHardwoodCanvas());
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** A small reflection probe for the varnish. Reflected fixtures move with the viewing angle. */
export function createIndoorLightProbe(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0, '#1c2932');
  sky.addColorStop(0.5, '#18242c');
  sky.addColorStop(1, '#40372b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 256, 128);
  for (const y of [26, 41]) {
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = '#f6ebcf';
      ctx.fillRect(x + 4, y, 15, 3);
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.mapping = THREE.EquirectangularReflectionMapping;
  return map;
}

/** Reflect the actual three-panel luminaires mounted on each gallery truss.
 * The reflected ray intersects their mounting plane, so highlights shift as the
 * broadcast camera cuts. The footprint broadens with distance in the varnish.
 */
export function reflectFieldhouseFixtures(material: THREE.MeshPhysicalMaterial) {
  const enabled = { value: 1 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fixtureReflection = enabled;
    shader.vertexShader =
      'varying vec3 hardwoodWorld;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\nhardwoodWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
    shader.fragmentShader =
      'varying vec3 hardwoodWorld;\nuniform float fixtureReflection;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        if (fixtureReflection > 0.5) {
          vec3 viewRay = normalize(cameraPosition - hardwoodWorld);
          vec3 bounce = vec3(-viewRay.x, viewRay.y, -viewRay.z);
          float reach = (8.59 - hardwoodWorld.y) / max(bounce.y, 0.045);
          vec2 ceiling = hardwoodWorld.xz + reach * bounce.xz;
          float row = clamp(floor((ceiling.y + 16.9) / 7.4), 0.0, 3.0);
          float rowZ = row < .5 ? -13.2 : (row < 1.5 ? -6.0 : (row < 2.5 ? 1.5 : 9.0));
          vec2 local = vec2(abs(ceiling.x) - 12.15, ceiling.y - rowZ);
          vec2 outside = max(abs(local) - vec2(.60, .23), vec2(0.));
          float spread = .38 + .032 * reach;
          float glint = exp(-dot(outside,outside)/(spread*spread));
          float edge = .085 + .47 * pow(1.0-clamp(viewRay.y,0.0,1.0),3.0);
          vec3 lamp = ceiling.x < 0.0 ? vec3(1., .84, .65) : vec3(.78, .92, 1.);
          outgoingLight += lamp * glint * edge * 1.15;
        }
        #include <opaque_fragment>`
      );
  };
  return enabled;
}
