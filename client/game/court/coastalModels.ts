import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Point = [number, number, number];
const ball = new THREE.SphereGeometry(1, 12, 8);
const box = new THREE.BoxGeometry(1, 1, 1);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 8);
const axis = new THREE.Vector3(0, 1, 0);
const finish = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.82,
  side: THREE.DoubleSide,
});

/** Bakes original coloured model parts into one draw per moving assembly. */
export class CoastalModel {
  private parts: THREE.BufferGeometry[] = [];
  private faces: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private tint = new THREE.Color();
  private edge = new THREE.Vector3();
  private normal = new THREE.Vector3();
  part(
    shape: THREE.BufferGeometry,
    color: number,
    at: Point,
    scale: Point = [1, 1, 1],
    rotation: Point = [0, 0, 0],
  ) {
    const geometry = shape.index ? shape.toNonIndexed() : shape.clone();
    geometry.deleteAttribute('uv');
    geometry.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...at),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
        new THREE.Vector3(...scale),
      ),
    );
    const tint = new THREE.Color(color),
      count = geometry.getAttribute('position').count;
    const rgb = new Float32Array(count * 3);
    const paint = geometry.getAttribute('color');
    for (let i = 0; i < count; i++) {
      rgb[3 * i] = tint.r * (paint ? paint.getX(i) : 1);
      rgb[3 * i + 1] = tint.g * (paint ? paint.getY(i) : 1);
      rgb[3 * i + 2] = tint.b * (paint ? paint.getZ(i) : 1);
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    this.parts.push(geometry);
  }
  ellipsoid(color: number, at: Point, radii: Point, rotation: Point = [0, 0, 0]) {
    this.part(ball, color, at, radii, rotation);
  }
  block(color: number, at: Point, size: Point, rotation: Point = [0, 0, 0]) {
    this.part(box, color, at, size, rotation);
  }
  rod(color: number, a: Point, b: Point, radius: number) {
    const vector = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const length = vector.length();
    const angle = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(axis, vector.normalize()),
    );
    this.part(
      cylinder,
      color,
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      [radius, length, radius],
      [angle.x, angle.y, angle.z],
    );
  }
  face(color: number, a: Point, b: Point, c: Point) {
    this.edge.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.normal
      .set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
      .cross(this.edge)
      .negate()
      .normalize();
    this.faces.push(...a, ...b, ...c);
    this.tint.setHex(color);
    for (let i = 0; i < 3; i++) {
      this.normals.push(this.normal.x, this.normal.y, this.normal.z);
      this.colors.push(this.tint.r, this.tint.g, this.tint.b);
    }
  }
  mesh(name: string) {
    if (this.faces.length) {
      const triangles = new THREE.BufferGeometry();
      triangles.setAttribute('position', new THREE.Float32BufferAttribute(this.faces, 3));
      triangles.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
      triangles.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
      this.parts.push(triangles);
      this.faces.length = this.normals.length = this.colors.length = 0;
    }
    const geo = mergeGeometries(this.parts);
    this.parts.forEach((part) => part.dispose());
    this.parts.length = 0;
    const mesh = new THREE.Mesh(geo, finish);
    mesh.name = name;
    return mesh;
  }
}

export function makeSurfer(skin: number, jersey: number, deck: number) {
  const board = new CoastalModel();
  // A tapered outline and lifted nose are legible even at the broadcast distance.
  const rings = 13,
    sides = 10,
    verts: number[] = [],
    indices: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const u = i / rings,
      x = (u - 0.5) * 2.45;
    const width = 0.045 + 0.34 * Math.pow(Math.sin(Math.PI * u), 0.72) * (1.14 - 0.28 * u);
    for (let j = 0; j < sides; j++) {
      const angle = (2 * Math.PI * j) / sides;
      verts.push(x, 0.04 + 0.12 * Math.pow(u, 5) + 0.052 * Math.sin(angle), width * Math.cos(angle));
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides);
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  board.part(shape, deck, [0, 0, 0]);
  shape.dispose();
  board.block(0xfaf2d6, [0, 0.103, 0], [1.85, 0.015, 0.06]);
  board.block(0x263b42, [-0.58, 0.103, 0], [0.4, 0.016, 0.36]);
  const body = new CoastalModel(),
    suit = 0x173749;
  body.ellipsoid(jersey, [0.03, 0.86, 0], [0.23, 0.32, 0.16], [0, 0, -0.26]);
  body.ellipsoid(skin, [0.14, 1.34, 0], [0.135, 0.17, 0.13]);
  body.ellipsoid(0x35251d, [0.135, 1.44, -0.025], [0.14, 0.1, 0.13]);
  body.rod(skin, [0.09, 1.1, 0], [0.12, 1.23, 0], 0.072);
  const leg = (hip: Point, knee: Point, ankle: Point) => {
    body.rod(suit, hip, knee, 0.095);
    body.ellipsoid(suit, knee, [0.087, 0.09, 0.085]);
    body.rod(suit, knee, ankle, 0.065);
    body.ellipsoid(skin, [ankle[0] + 0.05, 0.088, ankle[2]], [0.14, 0.043, 0.07]);
  };
  leg([-0.08, 0.64, 0.075], [-0.4, 0.42, 0.16], [-0.49, 0.115, 0.075]);
  leg([0.08, 0.65, -0.075], [0.43, 0.42, -0.02], [0.34, 0.115, -0.13]);
  const arm = (shoulder: Point, elbow: Point, hand: Point) => {
    body.rod(jersey, shoulder, elbow, 0.069);
    body.rod(skin, elbow, hand, 0.047);
    body.ellipsoid(skin, hand, [0.073, 0.045, 0.053]);
  };
  arm([-0.03, 1.04, 0.12], [-0.28, 0.94, 0.31], [-0.57, 1.02, 0.4]);
  arm([0.13, 1.07, -0.12], [0.4, 1.14, -0.22], [0.65, 1.06, -0.29]);
  const rider = body.mesh('Surfer balancing through the turn'),
    root = new THREE.Group();
  root.add(board.mesh('Shortboard'), rider);
  return { root, rider };
}

export function makeDolphin() {
  const m = new CoastalModel(),
    back = 0x476f82,
    nose = 0x537e8e,
    belly = 0xb2ceca;
  // Elliptical rings run from the tailstock to the melon, then narrow into the beak.
  const profile = [
    [-1.21, 0.065, 0.07, 0.12],
    [-0.96, 0.115, 0.13, 0.1],
    [-0.65, 0.2, 0.22, 0.055],
    [-0.24, 0.265, 0.31, 0.015],
    [0.17, 0.29, 0.33, 0.01],
    [0.5, 0.24, 0.27, 0.025],
    [0.73, 0.17, 0.19, -0.015],
    [0.82, 0.1, 0.085, -0.105],
    [1.1, 0.072, 0.05, -0.1],
    [1.18, 0.015, 0.02, -0.09],
  ];
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const sides = 20;
  const underside = new THREE.Color(belly);
  for (let ring = 0; ring < profile.length; ring++) {
    const [x, w, h, y] = profile[ring];
    for (let k = 0; k < sides; k++) {
      const angle = (k * 2 * Math.PI) / sides,
        elevation = Math.sin(angle);
      positions.push(x, y + h * elevation, w * Math.cos(angle));
      const color = new THREE.Color(ring > 6 ? nose : back).lerp(
        underside,
        1 - THREE.MathUtils.smoothstep(elevation, -0.86, 0.03),
      );
      colors.push(color.r, color.g, color.b);
      if (ring === profile.length - 1) continue;
      const a = ring * sides + k,
        b = ring * sides + ((k + 1) % sides);
      indices.push(a, a + sides, b + sides, a, b + sides, b);
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  body.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  body.setIndex(indices);
  body.computeVertexNormals();
  m.part(body, 0xffffff, [0, 0, 0]);
  body.dispose();
  const fin: Point[] = [
    [0.13, 0.26, 0],
    [0.015, 0.4, 0],
    [-0.13, 0.56, 0],
    [-0.31, 0.65, 0],
    [-0.27, 0.5, 0],
    [-0.27, 0.37, 0],
    [-0.36, 0.24, 0],
  ];
  for (let i = 1; i < fin.length; i++)
    for (const half of [-1, 1]) m.face(back, [-0.13, 0.28, half * 0.057], fin[i - 1], fin[i]);
  for (const side of [-1, 1]) {
    m.face(back, [0.28, 0.0, 0.23 * side], [-0.18, -0.29, 0.56 * side], [-0.07, -0.04, 0.19 * side]);
    m.face(back, [-0.98, 0.08, 0.02 * side], [-1.44, 0.1, 0.52 * side], [-1.24, 0.15, 0.03 * side]);
    m.ellipsoid(0x11272f, [0.665, 0.067, 0.166 * side], [0.034, 0.034, 0.022]);
  }
  return m.mesh('Bottlenose dolphin');
}

export function makeCrab() {
  const body = new CoastalModel(),
    legs = [new CoastalModel(), new CoastalModel()];
  body.ellipsoid(0xd9512c, [0, 0.18, 0], [0.23, 0.105, 0.17]);
  body.ellipsoid(0xef7945, [0, 0.219, 0.012], [0.185, 0.076, 0.135]);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const limb = legs[(i + (side === 1 ? 1 : 0)) % 2],
        z = 0.08 - i * 0.09;
      limb.rod(0xc24c29, [side * 0.12, 0.15, z], [side * (0.3 + i * 0.021), 0.13, z - 0.04], 0.025);
      limb.rod(
        0xab4025,
        [side * (0.3 + i * 0.021), 0.13, z - 0.04],
        [side * (0.37 + i * 0.014), 0.025, z - 0.095],
        0.021,
      );
    }
    body.rod(0xc24c29, [side * 0.15, 0.16, 0.07], [side * 0.27, 0.24, 0.18], 0.038);
    body.ellipsoid(0xe54b25, [side * 0.29, 0.27, 0.21], [0.087, 0.065, 0.063]);
    body.face(
      0xf1824a,
      [side * 0.24, 0.28, 0.23],
      [side * 0.18, 0.36, 0.27],
      [side * 0.215, 0.265, 0.255],
    );
    body.rod(0x9f482d, [side * 0.09, 0.23, 0.085], [side * 0.105, 0.32, 0.135], 0.019);
    body.ellipsoid(0x182b30, [side * 0.105, 0.32, 0.135], [0.027, 0.027, 0.027]);
  }
  const root = new THREE.Group(),
    feet = legs.map((l) => l.mesh('Sand crab legs'));
  root.add(body.mesh('Sand crab carapace'), ...feet);
  return { root, feet };
}
