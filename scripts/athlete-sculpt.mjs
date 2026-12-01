import * as THREE from "three";

const tau = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
function noise(x, y, z) {
  const a = Math.floor(x),
    b = Math.floor(y),
    c = Math.floor(z);
  const ease = (t) => t * t * (3 - 2 * t),
    fx = ease(x - a),
    fy = ease(y - b),
    fz = ease(z - c);
  const value = (i, j, k) => {
    const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const layer = (k) =>
    THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(value(a, b, k), value(a + 1, b, k), fx),
      THREE.MathUtils.lerp(value(a, b + 1, k), value(a + 1, b + 1, k), fx),
      fy,
    );
  return THREE.MathUtils.lerp(layer(c), layer(c + 1), fz);
}

// A close-fitting hairline rises over each temple and drops down the back of the head.
// The same parametric surface places curls and partings so the roots meet the scalp.
export function buildAthleteHair(character, add) {
  const sky = character === "sky";
  function surface(angle, t, raised = 0) {
    const front = Math.cos(angle),
      side = Math.sin(angle);
    const lower =
      (sky ? 1.34 : 1.26) + (0.72 * (1 - front)) / 2 + 0.1 * Math.abs(side);
    const polar = Math.max(0.006, lower * t);
    const wave = sky
      ? 0.0015 * Math.cos(angle * 21 + 1.4 * (1 - t))
      : 0.0004 * Math.sin(polar * 27 - angle * 2 + Math.sin(angle * 3));
    const lift = raised + wave;
    return new THREE.Vector3(
      side * Math.sin(polar) * ((sky ? 0.089 : 0.091) + lift),
      (sky ? 1.728 : 1.727) + Math.cos(polar) * ((sky ? 0.105 : 0.108) + lift),
      (sky ? -0.016 : -0.01) +
        front * Math.sin(polar) * ((sky ? 0.105 : 0.108) + lift),
    );
  }
  const p = [],
    uv = [],
    ix = [];
  const rings = sky ? 27 : 47,
    slices = sky ? 72 : 112;
  for (let j = 0; j <= rings; j++)
    for (let i = 0; i <= slices; i++) {
      const angle = (tau * i) / slices,
        t = j / rings;
      if (sky) p.push(...surface(angle, t).toArray());
      else {
        const at = surface(angle, t),
          nx = at.x * 150,
          ny = (at.y - 1.72) * 150,
          nz = at.z * 150;
        const tuft =
          noise(nx, ny, nz) * 0.008 +
          noise(nx * 2.35, ny * 2.35, nz * 2.35) * 0.0028;
        p.push(...surface(angle, t, tuft * Math.min(1, (1 - t) * 6)).toArray());
      }
      uv.push(i / slices, j / rings);
      if (j < rings && i < slices) {
        const a = j * (slices + 1) + i,
          b = a + slices + 1;
        ix.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  function addHair(geometry) {
    const a = geometry.getAttribute("position"),
      shades = new THREE.Float32BufferAttribute(
        new Float32Array(a.count * 3),
        3,
      );
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i),
        y = a.getY(i),
        z = a.getZ(i);
      const n = noise(x * 240, y * 225, z * 240);
      const shade = 0.66 + 0.68 * n;
      shades.setXYZ(i, shade, shade * 0.96, shade * 0.92);
    }
    geometry.setAttribute("color", shades);
    add(geometry, "Detail_Hair", "Hair", "Head");
  }
  addHair(g);
  const strand = (points, radius, segments = 18, sides = 5) =>
    addHair(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points),
        segments,
        radius,
        sides,
        false,
      ),
    );
  if (sky) {
    // Braided rows follow the curve from the hairline to the nape. Alternate crests
    // across each braid so the silhouette reads as interleaved hair, even in profile.
    for (let row = -4; row <= 4; row++) {
      const yaw = row * 0.28;
      for (const hand of [-1, 1]) {
        const points = [];
        for (let i = 0; i <= 22; i++) {
          const t = i / 22,
            pitch = 1.3 - t * 3.08;
          const blend = 0.55 + 0.45 * Math.cos((t * Math.PI) / 2);
          const across =
            Math.sin(yaw) * 0.087 * blend +
            hand * 0.0028 * Math.sin(t * 15 * Math.PI);
          const arc = Math.sqrt(clamp(1 - (across / 0.09) ** 2, 0.04, 1));
          points.push(
            new THREE.Vector3(
              across,
              1.728 +
                arc * 0.108 * Math.cos(pitch) +
                0.0015 * Math.cos(t * 15 * Math.PI),
              -0.016 + arc * 0.109 * Math.sin(pitch),
            ),
          );
        }
        strand(points, 0.0037, 32);
      }
    }
    const end = new THREE.Vector3(0, 1.625, -0.177);
    for (let lock = 0; lock < 3; lock++) {
      const points = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20,
          a = t * tau * 2.4 + (lock * tau) / 3;
        const r = 0.017 * (1 - 0.78 * t);
        points.push(
          new THREE.Vector3(
            Math.sin(a) * r,
            1.735 + (end.y - 1.735) * t,
            -0.119 + (end.z + 0.119) * t + Math.cos(a) * r,
          ),
        );
      }
      strand(points, 0.012, 25, 6);
    }
  }
  // A tapered sweatband wraps outside the hair instead of disappearing into the cap.
  const bandPos = [],
    bandUv = [],
    bandIx = [],
    shades = [];
  const rows = [
    [-0.01, -0.001, 0.66],
    [-0.009, 0.0011, 0.95],
    [-0.007, 0.0017, 1],
    [0.006, 0.0018, 1],
    [0.008, 0.001, 0.86],
    [0.009, -0.001, 0.65],
  ];
  for (let j = 0; j < rows.length; j++)
    for (let i = 0; i <= 80; i++) {
      const angle = (tau * i) / 80,
        front = Math.cos(angle),
        side = Math.sin(angle);
      const [offset, bulge, shade] = rows[j];
      const y = 1.751 - 0.01 * (1 - front) + offset;
      const y0 = sky ? 1.728 : 1.727;
      const circumference = Math.sqrt(1 - ((y - y0) / 0.11) ** 2);
      const x = side * ((sky ? 0.095 : 0.1) + bulge) * circumference;
      const z =
        (sky ? -0.016 : -0.01) +
        front * ((sky ? 0.114 : 0.117) + bulge) * circumference;
      bandPos.push(x, y, z);
      bandUv.push(i / 80, j / (rows.length - 1));
      shades.push(shade, shade, shade);
      const a = j * 81 + i;
      if (j < rows.length - 1 && i < 80)
        bandIx.push(a, a + 1, a + 81, a + 1, a + 82, a + 81);
    }
  const band = new THREE.BufferGeometry();
  band.setAttribute("position", new THREE.Float32BufferAttribute(bandPos, 3));
  band.setAttribute("uv", new THREE.Float32BufferAttribute(bandUv, 2));
  band.setAttribute("color", new THREE.Float32BufferAttribute(shades, 3));
  band.setIndex(bandIx);
  band.computeVertexNormals();
  add(band, "Sweatband", "BandFabric", "Head");
}

// Generate crossed laces, a debossed quarter panel and a ribbed heel. All detail
// is fitted to the existing shoe last and follows its foot bone as one surface group.
export function tailorShoe({ x, sign, bone, upperHeight, tube }) {
  const at = (dx, z, lift = 0.0026) => [x + dx, upperHeight(dx, z) + lift, z];
  for (let k = 0; k < 4; k++) {
    const z = -0.035 + 0.022 * k;
    for (const s of [-1, 1])
      tube(
        [
          at(0.032 * s, z),
          at(0.014 * s, z + 0.005, 0.0039),
          at(-0.014 * s, z + 0.013, 0.0039),
          at(-0.032 * s, z + 0.019),
        ],
        0.0021,
        "Shoe_Ivory",
        "Ivory",
        bone,
      );
  }
  const side = (dx, y, z) => [x + sign * dx, y, z];
  tube(
    [
      side(0.064, 0.065, 0.078),
      side(0.076, 0.071, 0.035),
      side(0.076, 0.093, -0.008),
      side(0.068, 0.115, -0.045),
      side(0.055, 0.134, -0.071),
    ],
    0.0029,
    "Shoe_Ivory",
    "Ivory",
    bone,
  );
  for (let i = 0; i < 4; i++) {
    const z = -0.101 + i * 0.013;
    tube(
      [
        side(0.062, 0.061, z + 0.01),
        side(0.064, 0.071, z + 0.004),
        side(0.061, 0.085, z - 0.005),
      ],
      0.0023,
      "Shoe_Accent",
      "TeamAccent",
      bone,
    );
  }
}
