import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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


/** One draw for the interlocking steel net. The top links stay anchored to the rim. */
export function makeSteelNet(radius: number) {
  const link = new THREE.TorusGeometry(1, .18, 5, 14);
  const parts: THREE.BufferGeometry[] = [];
  for (let column = 0; column < 12; column++) {
    for (let row = 0; row < 11; row++) {
      const depth = row / 10;
      const angle = column * Math.PI / 6 + (column % 2 === 0 ? 1 : -1) * Math.sin(depth * Math.PI * 2) * .19;
      const ringRadius = radius * (1 - .46 * Math.sin(depth * 1.62));
      const piece = link.clone();
      piece.scale(.0145,.031,.015);
      piece.rotateZ((column % 2 === 0 ? 1 : -1) * Math.cos(depth * Math.PI * 2) * .26);
      piece.rotateY(angle + (row % 2 === 0 ? 0 : 1.10));
      piece.translate(Math.sin(angle)*ringRadius, -.017-.044*row, Math.cos(angle)*ringRadius);
      parts.push(piece);
    }
  }
  const geometry = mergeGeometries(parts);
  parts.forEach(piece => piece.dispose());
  link.dispose();
  const pulse = {value:0};
  const mat = new THREE.MeshStandardMaterial({color:0xc6d4d4,metalness:.50,roughness:.34,emissive:0x33484e,emissiveIntensity:.24});
  mat.onBeforeCompile = shader => {
    shader.uniforms.chainPulse = pulse;
    shader.vertexShader = 'uniform float chainPulse;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       float depth=clamp(-position.y/.48,0.,1.);
       float wave=sin((1.-chainPulse)*17.-depth*4.)*chainPulse*depth;
       transformed.xz*=1.+.45*wave;
       transformed.y+=.073*max(0.,wave);
       transformed.x+=.051*wave*depth;`);
  };
  return {mesh:new THREE.Mesh(geometry,mat),pulse};
}
