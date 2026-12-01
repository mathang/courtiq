import * as THREE from 'three';

function texture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function makePostWrap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#173c40';
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 13; i++) {
    ctx.beginPath();
    ctx.moveTo(-16, 288 + i * 13);
    ctx.bezierCurveTo(84, 333 + i * 13, 160, 210 + i * 13, 272, 229 + i * 13);
    ctx.strokeStyle = i === 0 ? '#f3c36e' : '#357576';
    ctx.lineWidth = i === 0 ? 6 : 3;
    ctx.stroke();
  }
  ctx.fillStyle = '#f7e8c4';
  ctx.textAlign = 'center';
  ctx.font = 'italic 900 83px sans-serif';
  ctx.fillText('IQ', 128, 168);
  ctx.font = 'bold 23px sans-serif';
  ctx.fillText('BLACKTOP', 128, 205);
  for (const y of [22, 478]) {
    ctx.fillStyle = '#101f25';
    ctx.fillRect(0, y, 256, 11);
    ctx.fillStyle = '#d3ae73';
    for (let x = 2; x < 256; x += 9) ctx.fillRect(x, y + 4, 5, 1.5);
  }
  return texture(canvas);
}

/** Interlocked galvanised rings follow the existing tapered, deforming net surface. */
export function makeChainNet(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  for (let column = -1; column <= 12; column++) {
    for (let row = 0; row < 13; row++) {
      const t = row / 12;
      const sway = 16 * Math.sin(t * Math.PI * 3) * (column % 2 === 0 ? 1 : -1);
      ctx.save();
      ctx.translate(column * 64 + sway, t * 320);
      ctx.rotate(.25 * Math.cos(t * Math.PI * 3) * (column % 2 === 0 ? 1 : -1));
      const radius = row % 2 === 0 ? 7.2 : 3.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius, 17, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#394a50';
      ctx.lineWidth = 5.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-.65, -.7, radius, 17, 0, .65 * Math.PI, 1.94 * Math.PI);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#f4f7ee';
      ctx.stroke();
      ctx.restore();
    }
  }
  return texture(canvas);
}
