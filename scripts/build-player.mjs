/** Continuous skinned kit: body, singlet, shorts, sleeve and socks share one surface.
 * Material boundaries split triangles without adding overlapping clothing shells.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import {
  mergeGeometries,
  mergeVertices,
} from "three/addons/utils/BufferGeometryUtils.js";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { createBasketballAnimations } from './player-animations.mjs';
import { buildAthleteHair, tailorShoe } from './athlete-sculpt.mjs';
import { loadSkySource, geometryOnSharedRig } from './character-source.mjs';

const character = process.argv.includes('--character=sky') ? 'sky' : 'river';
const assetPath = character === 'sky'
  ? 'public/assets/player/athlete-sky.glb'
  : 'public/assets/player/streetball-player.glb';

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }
};
const bytes = await fs.readFile("assets/source/quaternius-superhero-male.glb");
const { scene } = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  "",
);
scene.updateMatrixWorld(true);
const original = scene.getObjectByName("SuperHero_Male"),
  skeleton = original.skeleton;
let sourceFingerprint = createHash('sha256').update(bytes).digest('hex');
if (character === 'sky') {
  const sky = await loadSkySource();
  for (const [target, sourceName] of [[original, 'Superhero_Female'], [scene.getObjectByName('Eyes'), 'Eyes'], [scene.getObjectByName('Eyebrows'), 'Eyebrows']]) {
    target.geometry = geometryOnSharedRig(sky.scene.getObjectByName(sourceName), target);
  }
  sourceFingerprint = createHash('sha256')
    .update(await fs.readFile('assets/source/Superhero_Female_FullBody.gltf'))
    .update(await fs.readFile('assets/source/Superhero_Female_FullBody.bin')).digest('hex');
}
const source = original.geometry.clone();
const parts = new Map(),
  materials = new Map();
for (const [name, color, roughness] of [
  ["Skin", "#a96c47", 0.68],
  ["Jersey", "#ffbd2d", 0.94],
  ["KitNavy", "#101e38", 0.94],
  ["TeamAccent", "#ffbd2d", 0.85],
  ["Ivory", "#f5f0e6", 0.82],
  ["Hair", "#251c19", 0.78],
  ["Brow", "#211713", 0.96],
  ["Shorts", "#101e38", 0.94],
  ["ShortsAccent", "#ffbd2d", 0.85],
  ["Headband", "#ffbd2d", 0.85],
  ["ArmSleeve", "#101e38", 0.94],
  ["Uniform", "#ffffff", 0.86],
  ["BandFabric", "#edbc46", 0.93],
  ["Eyes", "#f5eee7", 0.4],
  ["Pupils", "#251d19", 0.5],
  ["Sole", "#c9c3b6", 0.85],
])
  materials.set(
    name,
    new THREE.MeshStandardMaterial({ name, color, roughness }),
  );
for (const name of ['Uniform','Hair','BandFabric']) materials.get(name).vertexColors = true;
const uniformZones = ["KitNavy", "Shorts", "ShortsAccent", "Headband", "ArmSleeve"];
const clamp = THREE.MathUtils.clamp;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const positions = source.attributes.position;
const rest = Float32Array.from(positions.array);
// Ease the abdomen and thighs into fitted fabric without placing a second mesh above skin.
for (let i = 0; i < positions.count; i++) {
  const x = rest[i * 3],
    y = rest[i * 3 + 1],
    z = rest[i * 3 + 2];
  let nx = x,
    nz = z;
  if (y > 0.96 && y < 1.45 && Math.abs(x) < 0.255) {
    const fabric = smooth(0.96, 1.04, y) * (1 - smooth(1.38, 1.45, y));
    const radius = 0.155 + 0.08 * smooth(1.03, 1.34, y);
    const front = 0.136 * Math.sqrt(Math.max(0.05, 1 - (x / radius) ** 2));
    if (z > 0.015)
      nz = THREE.MathUtils.lerp(
        z,
        front,
        fabric * (character === 'sky' ? 0.82 : 0.45) * smooth(0.015, 0.07, z),
      );
  }
  const ax = Math.abs(x);
  // A singlet bridges the waist and falls away from the abdomen. The underlying
  // single surface keeps the hem attached to the shorts through a hard cut.
  if (ax < .265 && y >= .98 && y <= 1.52) {
    const cloth = smooth(.98,1.03,y) * (1-smooth(1.37,1.52,y));
    const sideWeight = smooth(.06,.17,ax);
    const ripple = .004*Math.sin(38*x+19*y) + .003*Math.sin(56*x-25*y);
    nx += Math.sign(x) * cloth * sideWeight * (character === 'sky' ? .023 : .018);
    nz += Math.sign(z+.012) * cloth * (.009 + ripple);
  }
  if (ax < .31 && y >= .60 && y < 1.03) {
    const thigh = smooth(.60,.69,y) * (1-smooth(.94,1.03,y));
    const legAxis = Math.sign(x)*.103;
    // Straight side seams and a lean seat allow the stance to read through the kit.
    // Keep a little ease near the hem without adding radius at the hip crease.
    const hem = smooth(.63,.66,y)*(1-smooth(.67,.78,y));
    nx += (x-legAxis)*(-.12*thigh+.04*hem);
    nz += (z+.030)*(-.19*thigh+.035*hem);
    const outer = smooth(.13,.225,ax);
    nx -= Math.sign(x)*outer*thigh*.010;
  }
  if (ax<.23 && y>.20 && y<.625) {
    const calf=smooth(.20,.36,y)*(1-smooth(.45,.625,y));
    nx += (x - Math.sign(x)*.105)*.12*calf;
    nz += (z+.034)*.08*calf;
  }
  // Adjust the base sculpt in head-local bands, leaving sockets and the animated neck rooted.
  if (y>1.585 && y<1.716 && ax<.102) {
    const jaw = smooth(1.585,1.613,y)*(1-smooth(1.638,1.664,y));
    const cheek = smooth(1.636,1.667,y)*(1-smooth(1.68,1.704,y));
    const side = smooth(.028,.065,ax), front = smooth(-.017,.06,z);
    nx += Math.sign(x)*side*front*(character === 'sky' ? -.0015*jaw+.0045*cheek : .006*jaw+.002*cheek);
    nz += front*((1-side)*jaw*(character==='sky'?.001:.0045)+side*cheek*.003);
  }
  positions.setXYZ(i, nx, y, nz);
}
const originalNormals=source.attributes.normal.clone();
source.computeVertexNormals();
for(let i=0;i<positions.count;i++) {
  const x=rest[i*3], y=rest[i*3+1];
  if(y>1.52 || y<.625 || Math.abs(x)>.31)
    source.attributes.normal.setXYZ(i,originalNormals.getX(i),originalNormals.getY(i),originalNormals.getZ(i));
}
const normals = source.attributes.normal,
  js = source.attributes.skinIndex,
  ws = source.attributes.skinWeight;
// Blend the central rise into the pelvis. An inner thigh following one leg exclusively
// can fold almost double when the two hips flex independently in a defensive crouch.
const pelvis = skeleton.bones.findIndex(b=>b.name==='pelvis');
for (let i=0;i<positions.count;i++) {
  const x=rest[i*3], y=rest[i*3+1];
  const strength=.40*smooth(.785,.905,y)*(1-smooth(.96,1.02,y))*(1-smooth(.036,.122,Math.abs(x)));
  if (!strength) continue;
  const weights=new Map([[pelvis,strength]]);
  for(let k=0;k<4;k++) {
    const b=js.getComponent(i,k), w=ws.getComponent(i,k)*(1-strength);
    weights.set(b,(weights.get(b)??0)+w);
  }
  const sorted=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,4), total=sorted.reduce((v,p)=>v+p[1],0);
  for(let k=0;k<4;k++){js.setComponent(i,k,sorted[k]?.[0]??0);ws.setComponent(i,k,(sorted[k]?.[1]??0)/total);}
}
const lerpArray = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
function sourceVertex(i) {
  return {
    p: [positions.getX(i), positions.getY(i), positions.getZ(i)],
    tex: [source.attributes.uv.getX(i), source.attributes.uv.getY(i)],
    r: Array.from(rest.slice(i * 3, i * 3 + 3)),
    n: [normals.getX(i), normals.getY(i), normals.getZ(i)],
    j: Array.from(js.array.slice(i * 4, i * 4 + 4)),
    w: Array.from(ws.array.slice(i * 4, i * 4 + 4)),
  };
}
function interpolate(a, b, t) {
  const influence = new Map();
  for (let i = 0; i < 4; i++) {
    influence.set(a.j[i], (influence.get(a.j[i]) ?? 0) + a.w[i] * (1 - t));
    influence.set(b.j[i], (influence.get(b.j[i]) ?? 0) + b.w[i] * t);
  }
  const pairs = [...influence]
    .filter(([, w]) => w > 1e-10)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 4);
  const total = pairs.reduce((s, [, w]) => s + w, 0);
  while (pairs.length < 4) pairs.push([0, 0]);
  const n = new THREE.Vector3(...lerpArray(a.n, b.n, t)).normalize().toArray();
  return {
    p: lerpArray(a.p, b.p, t),
    tex: a.tex && b.tex ? lerpArray(a.tex,b.tex,t) : undefined,
    r: lerpArray(a.r, b.r, t),
    n,
    j: pairs.map(([j]) => j),
    w: pairs.map(([, w]) => w / total),
  };
}
function clip(poly, field, positive = true) {
  const out = [];
  const sign = positive ? 1 : -1;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length],
      da = field(a.r) * sign,
      db = field(b.r) * sign;
    if (da >= 0) out.push(a);
    if (da < 0 !== db < 0)
      out.push(interpolate(a, b, clamp(da / (da - db), 0, 1)));
  }
  return out.filter(
    (v, i) =>
      i === 0 || v.p.some((x, c) => Math.abs(x - out[i - 1].p[c]) > 1e-9),
  );
}
const split = (poly, field) => [clip(poly, field), clip(poly, field, false)];
const bodyParts = new Map();
function emit(poly, material, frontSide) {
  if (poly.length < 3) return;
  if (material === "Jersey" && frontSide === undefined) {
    const [front, back] = split(poly, ([, , z]) => z + 0.02);
    emit(front, material, true);
    emit(back, material, false);
    return;
  }
  if (!bodyParts.has(material))
    bodyParts.set(material, {
      position: [],
      normal: [],
      uv: [],
      skinIndex: [],
      skinWeight: [],
    });
  const dst = bodyParts.get(material);
  for (let t = 1; t < poly.length - 1; t++)
    for (const v of [poly[0], poly[t], poly[t + 1]]) {
      dst.position.push(...v.p);
      dst.normal.push(...v.n);
      if (uniformZones.includes(material)) (dst.uv1 ??= []).push(...v.tex);
      dst.skinIndex.push(...v.j);
      dst.skinWeight.push(...v.w);
      const front = frontSide ?? v.r[2] > -0.02;
      // Continuous body UVs put artwork directly on the singlet, with no floating decal surface.
      if (material === 'Skin') {
        dst.uv.push(...v.tex);
        continue;
      }
      dst.uv.push(
        (front ? 0.25 : 0.75) + ((front ? 1 : -1) * v.r[0]) / 1.04,
        clamp((1.54 - v.r[1]) / 0.55, 0, 1),
      );
    }
}
function shirtField([x, y, z]) {
  const ax = Math.abs(x),
    front = z > -0.02;
  const neck = front
    ? 1.435 + 0.105 * clamp(ax / 0.1, 0, 1)
    : 1.5 + 0.035 * clamp(ax / 0.1, 0, 1);
  const armhole = 0.273 - 0.085 * smooth(1.365, 1.515, y);
  return Math.min(y - 0.995, neck - y, armhole - ax);
}
const pantsField = ([x, y]) => Math.min(y - 0.65, 0.995 - y, 0.3 - Math.abs(x));
const sockField = ([, y]) => Math.min(y - 0.105, 0.292 - y);
const sockStripe = ([, y]) =>
  Math.max(Math.min(y - 0.254, 0.262 - y), Math.min(y - 0.277, 0.285 - y));
const legSleeveField = ([x, y]) => Math.min(x, y - 0.34, 0.65 - y);
const bindPosition = name =>
  original.worldToLocal(skeleton.getBoneByName(name).getWorldPosition(new THREE.Vector3()));
const elbow = bindPosition("lowerarm_l");
const wrist = bindPosition("hand_l");
const forearm = wrist.clone().sub(elbow);
const forearmLength = forearm.length();
forearm.normalize();
const forearmSide = Math.sign(elbow.x);
function armSleeveField([x, y, z]) {
  const distance = (x - elbow.x) * forearm.x + (y - elbow.y) * forearm.y + (z - elbow.z) * forearm.z;
  return Math.min(forearmSide * x - .27, distance + forearmLength * .26, forearmLength * .89 - distance);
}
const headbandField = ([, y]) => Math.min(y - 1.742, 1.765 - y);
let retainedTriangles = 0;
for (let i = 0; i < source.index.count; i += 3) {
  let poly = [0, 1, 2].map((k) => sourceVertex(source.index.getX(i + k)));
  poly = clip(poly, ([, y]) => y - 0.105);
  if (poly.length < 3) continue;
  retainedTriangles++;
  let garment;
  [garment, poly] = split(poly, shirtField);
  if (garment.length) {
    const [inner, trim] = split(garment, (p) => shirtField(p) - 0.008);
    emit(inner, "Jersey");
    emit(trim, "KitNavy");
  }
  [garment, poly] = split(poly, pantsField);
  if (garment.length) {
    const [accent, navy] = split(garment, ([x, y]) =>
      Math.max(
        0.675 + 0.025*smooth(.16,.25,Math.abs(x)) - y,
        Math.abs(x) - (0.164 + 0.062 * smooth(0.65, 0.97, y)),
      ),
    );
    emit(accent, "ShortsAccent");
    emit(navy, "Shorts");
  }
  [garment, poly] = split(poly, sockField);
  if (garment.length) {
    const [stripe, white] = split(garment, sockStripe);
    emit(stripe, "KitNavy");
    emit(white, "Ivory");
  }
  [garment, poly] = split(poly, legSleeveField);
  emit(garment, "KitNavy");
  [garment, poly] = split(poly, armSleeveField);
  emit(garment, "ArmSleeve");
  [garment, poly] = split(poly, headbandField);
  emit(garment, "Headband");
  emit(poly, "Skin");
}
function geometry(data) {
  const g = new THREE.BufferGeometry();
  for (const [name, array] of Object.entries(data))
    g.setAttribute(
      name,
      name === "skinIndex"
        ? new THREE.Uint16BufferAttribute(array, 4)
        : new THREE.Float32BufferAttribute(
            array,
            name === "uv" || name === "uv1" ? 2 : name === "skinWeight" ? 4 : 3,
          ),
    );
  g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  return g;
}
function add(g, name, material, bone) {
  for (const key of Object.keys(g.attributes))
    if (!["position", "normal", "uv", "uv1", "color", "skinIndex", "skinWeight"].includes(key))
      g.deleteAttribute(key);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv)
    g.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(
        new Float32Array(g.attributes.position.count * 2),
        2,
      ),
    );
  if (!g.attributes.skinIndex) {
    const joint = skeleton.bones.findIndex((b) => b.name === bone),
      count = g.attributes.position.count;
    if (joint < 0) throw Error("Missing bone " + bone);
    g.setAttribute(
      "skinIndex",
      new THREE.Uint16BufferAttribute(
        Array.from({ length: count * 4 }, (_, i) => (i % 4 === 0 ? joint : 0)),
        4,
      ),
    );
    g.setAttribute(
      "skinWeight",
      new THREE.Float32BufferAttribute(
        Array.from({ length: count * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0)),
        4,
      ),
    );
  } else
    g.setAttribute(
      "skinIndex",
      new THREE.Uint16BufferAttribute(g.attributes.skinIndex.array, 4),
    );
  if (!parts.has(name)) parts.set(name, { material, geometries: [] });
  parts.get(name).geometries.push(g);
}
for (const [material, data] of bodyParts) {
  const g = geometry(data);
  const zone = uniformZones.indexOf(material);
  if (zone < 0) {
    add(g, "Body_" + material, material);
    continue;
  }
  // Use vertex colours for these untextured areas so independent gear still draws in one call.
  // The unused texture coordinates carry a region index through glTF optimisation.
  const tint = materials.get(material).color;
  const uv = g.attributes.uv;
  const colours = new THREE.Float32BufferAttribute(new Float32Array(uv.count * 3), 3);
  for (let vertex = 0; vertex < uv.count; vertex++) {
    uv.setXY(vertex, zone, 0);
    colours.setXYZ(vertex, tint.r, tint.g, tint.b);
  }
  g.setAttribute("color", colours);
  add(g, "Body_Uniform", "Uniform");
}
original.removeFromParent();
for (const [name, material] of [
  ["Eyebrows", "Brow"],
  ["Eyes", "Eyes"],
]) {
  const o = scene.getObjectByName(name);
  const detail = o.geometry.clone();
  if (name === 'Eyebrows') {
    const p=detail.attributes.position;
    for (const side of [-1,1]) {
      const bounds=new THREE.Box3();
      for(let i=0;i<p.count;i++) if(Math.sign(p.getX(i))===side) bounds.expandByPoint(new THREE.Vector3().fromBufferAttribute(p,i));
      const mid=bounds.getCenter(new THREE.Vector3());
      for(let i=0;i<p.count;i++) if(Math.sign(p.getX(i))===side) {
        const x=p.getX(i),y=p.getY(i);
        p.setXYZ(i,x,mid.y+(y-mid.y)*.69-.0007,p.getZ(i)-.0016);
      }
    }
    detail.computeVertexNormals();
  }
  add(detail, "Detail_" + material, material);
  o.removeFromParent();
}
function tube(points, radius, name, material, bone) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
  );
  add(
    new THREE.TubeGeometry(curve, points.length * 2, radius, 5, false),
    name,
    material,
    bone,
  );
}
function shoeLoft(rings, name, material, bone, cap = false, paint = false) {
  const p = [],
    n = [],
    uv = [],
    ix = [],
    s = 32;
  for (let r = 0; r < rings.length; r++)
    for (let i = 0; i <= s; i++) {
      const [y, rx, rz, x, z] = rings[r],
        a = (i / s) * Math.PI * 2;
      const forward = Math.sin(a), length = rz * (forward > 0 ? .94 : .97);
      const lastWidth = 1 - .12 * Math.max(0,-forward);
      const toeSpring = y < .097 ? smooth(.045,.157, z+forward*length)*.0085 : 0;
      p.push(x + Math.cos(a) * rx * lastWidth, y+toeSpring, z+forward*length);
      uv.push(i / s, r / (rings.length - 1));
      if (r < rings.length - 1 && i < s) {
        const j = r * (s + 1) + i;
        ix.push(j, j + s + 1, j + 1, j + 1, j + s + 1, j + s + 2);
      }
    }
  if (cap) {
    const [y, , , x, z] = rings[0],
      c = p.length / 3;
    p.push(x, y, z);
    uv.push(0.5, 0.5);
    for (let i = 0; i < s; i++) ix.push(c, i, i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  if (!paint) {
    add(g, name, material, bone);
    return;
  }
  const fixed = skeleton.bones.findIndex((b) => b.name === bone),
    painted = new Map(),
    center = rings[0][3];
  function collect(poly, key) {
    if (poly.length < 3) return;
    if (!painted.has(key))
      painted.set(key, {
        position: [],
        normal: [],
        uv: [],
        skinIndex: [],
        skinWeight: [],
      });
    const d = painted.get(key);
    for (let i = 1; i < poly.length - 1; i++)
      for (const v of [poly[0], poly[i], poly[i + 1]]) {
        d.position.push(...v.p);
        d.normal.push(...v.n);
        d.uv.push(0, 0);
        d.skinIndex.push(...v.j);
        d.skinWeight.push(...v.w);
      }
  }
  for (let i = 0; i < ix.length; i += 3) {
    const poly = ix
      .slice(i, i + 3)
      .map((k) => ({
        p: p.slice(k * 3, k * 3 + 3),
        r: p.slice(k * 3, k * 3 + 3),
        n: Array.from(g.attributes.normal.array.slice(k * 3, k * 3 + 3)),
        j: [fixed, 0, 0, 0],
        w: [1, 0, 0, 0],
      }));
    let [toe, rest] = split(poly, ([x, y, z]) => Math.min(z - (0.098 + 0.018 * Math.cos((x-center)*30)), 0.092 - y));
    collect(toe, "Ivory");
    let [accent, base] = split(rest, ([x, y, z]) =>
      Math.min(
        Math.abs(x - center) - 0.056,
        y - (0.073 - .18*z),
        (0.105 - .27*z) - y,
        0.037 - z,
        z + 0.091,
      ),
    );
    collect(accent, "TeamAccent");
    collect(base, "KitNavy");
  }
  for (const [mat, data] of painted)
    add(
      geometry(data),
      mat === "Ivory"
        ? "Shoe_Ivory"
        : mat === "TeamAccent"
          ? "Shoe_Accent"
          : name,
      mat,
    );
}
for (const sign of [-1, 1]) {
  const x = sign * 0.114,
    bone = sign > 0 ? "foot_l" : "foot_r";
  shoeLoft(
    [
      [0.004, 0.073, 0.161, x, 0.018],
      [0.021, 0.082, 0.171, x, 0.018],
      [0.029, 0.084, 0.171, x, 0.018],
    ],
    "Shoe_Sole",
    "Sole",
    bone,
    true,
  );
  shoeLoft(
    [
      [0.029, 0.084, 0.171, x, 0.018],
      [0.052, 0.084, 0.166, x, 0.016],
      [0.063, 0.079, 0.157, x, 0.009],
    ],
    "Shoe_Ivory",
    "Ivory",
    bone,
  );
  const upper = [
    [0.063, 0.079, 0.157, x, 0.009],
    [0.095, 0.077, 0.14, x, 0.001],
    [0.129, 0.066, 0.107, x, -0.019],
    [0.16, 0.054, 0.069, x, -0.047],
    [0.183, 0.048, 0.056, x, -0.06],
  ];
  shoeLoft(upper, "Shoe_Upper", "KitNavy", bone, false, true);
  // A small collar is part of the shoe and follows the same foot bone.
  shoeLoft(
    [
      [0.173, 0.05, 0.059, x, -0.057],
      [0.185, 0.048, 0.056, x, -0.06],
      [0.185, 0.043, 0.05, x, -0.06],
    ],
    "Shoe_Accent",
    "TeamAccent",
    bone,
  );
  function upperHeight(dx, z) {
    let height = 0.063;
    for (let i = 0; i < upper.length - 1; i++)
      for (let s = 0; s <= 30; s++) {
        const t = s / 30,
          a = upper[i],
          b = upper[i + 1],
          rx = THREE.MathUtils.lerp(a[1], b[1], t),
          rz = THREE.MathUtils.lerp(a[2], b[2], t),
          cz = THREE.MathUtils.lerp(a[4], b[4], t);
        if ((dx / rx) ** 2 + ((z - cz) / rz) ** 2 <= 1)
          height = THREE.MathUtils.lerp(a[0], b[0], t);
      }
    return height;
  }
  tailorShoe({x,sign,bone,upperHeight,tube});
}
buildAthleteHair(character,add);
let triangles = 0;
for (const [name, { material, geometries }] of parts) {
  const merged = mergeGeometries(geometries, false);
  if (!merged) throw Error("Merge failed " + name);
  const g = mergeVertices(merged, 1e-5);
  const m = new THREE.SkinnedMesh(g, materials.get(material));
  m.name = name;
  m.frustumCulled = false;
  m.userData = {
    surface: name.startsWith("Body_") ? "continuous-body" : "attached-detail",
  };
  if (material === "Uniform") m.userData.uniformZones = uniformZones;
  scene.add(m);
  m.bind(skeleton, original.bindMatrix);
  m.normalizeSkinWeights();
  triangles += g.index.count / 3;
  const j = g.attributes.skinIndex,
    w = g.attributes.skinWeight;
  for (let i = 0; i < w.count; i++)
    for (let k = 0; k < 4; k++)
      if (w.array[i * 4 + k] === 0) j.array[i * 4 + k] = 0;
}
const exported = new THREE.Scene();
exported.name = character === 'sky' ? 'CourtIQ_Sky' : 'CourtIQ_River';
exported.userData = {
  author: "CourtIQ integrated kit; Quaternius CC0 humanoid",
  units: "metres",
  forward: "+Z",
  up: "+Y",
  kitTopology: "single-source-surface",
  character,
  sourceSha256: sourceFingerprint,
};
for (const child of [...scene.children]) exported.add(child);
const animations = await createBasketballAnimations(exported);
const glb = await new GLTFExporter().parseAsync(exported, { binary: true, animations });
await fs.writeFile(assetPath, Buffer.from(glb));
if (process.argv.includes("--optimise")) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), "courtiq-player-"));
  try {
    const dedup = path.join(temp, "dedup.glb");
    execFileSync(
      "npx",
      [
        "--yes",
        "@gltf-transform/cli@4.5.1",
        "dedup",
        assetPath,
        dedup,
      ],
      { stdio: "inherit" },
    );
    execFileSync(
      "npx",
      [
        "--yes",
        "@gltf-transform/cli@4.5.1",
        "prune",
        dedup,
        assetPath,
        "--keep-attributes",
        "true",
      ],
      { stdio: "inherit" },
    );
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
}
console.log(
  JSON.stringify(
    {
      character,
      bytes: (await fs.stat(assetPath)).size,
      bones: skeleton.bones.length,
      triangles,
      meshes: parts.size,
      animations: animations.length,
      bodySourceTriangles: retainedTriangles,
      kitTopology: "single-source-surface",
    },
    null,
    2,
  ),
);
