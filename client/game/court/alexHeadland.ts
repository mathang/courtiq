import * as THREE from 'three';

/** A coastal blacktop setting inspired by the Alexandra Headland foreshore. */
export function buildAlexHeadland(): THREE.Group {
  const world = new THREE.Group();
  world.name = 'Alex Headland foreshore';
  let seed = 9124;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(83, 28, 14), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      zenith: { value: new THREE.Color('#3788c7') },
      horizon: { value: new THREE.Color('#e0f4f4') },
      sunDirection: { value: new THREE.Vector3(-.55, .27, -.73).normalize() },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 direction;
      uniform vec3 zenith;
      uniform vec3 horizon;
      uniform vec3 sunDirection;
      void main() {
        vec3 d = normalize(direction);
        float h = pow(clamp(d.y * 2.5, 0., 1.), .65);
        float sun = max(0., dot(d, sunDirection));
        vec3 sky = mix(horizon, zenith, h) + vec3(.35,.25,.14) * pow(sun, 28.);
        gl_FragColor = vec4(sky, 1.);
        #include <colorspace_fragment>
      }
    `,
  }));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  world.add(sky);

  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(158, 80), new THREE.ShaderMaterial({
    uniforms: {
      deep: { value: new THREE.Color('#1676ad') },
      shallow: { value: new THREE.Color('#40bbba') },
      foam: { value: new THREE.Color('#e4ffff') },
    },
    vertexShader: `
      varying vec2 water;
      void main() {
        water = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 water;
      uniform vec3 deep;
      uniform vec3 shallow;
      uniform vec3 foam;
      void main() {
        float across = water.y + sin(water.x * .14) * 1.0;
        float wave = sin(across * 2.6 + sin(water.x * .47) * .8) * .5 + .5;
        float whitecap = pow(wave, 23.) * (.2 + .7 * smoothstep(.1, .7, sin(water.x * .9 + across)));
        vec3 base = mix(shallow, deep, smoothstep(-40., 27., water.y));
        gl_FragColor = vec4(mix(base, foam, whitecap * .7) + vec3(.012) * wave, 1.);
        #include <colorspace_fragment>
      }
    `,
  }));
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(0, -.87, -55);
  world.add(ocean);

  const sand = new THREE.Mesh(new THREE.PlaneGeometry(78, 12.6), new THREE.MeshStandardMaterial({
    color: 0xdab989, roughness: .96,
  }));
  sand.rotation.x = -Math.PI / 2;
  sand.rotation.z = -.035;
  sand.position.set(0, -.39, -13.4);
  sand.receiveShadow = true;
  world.add(sand);

  const verge = new THREE.Mesh(new THREE.PlaneGeometry(61, 27), new THREE.MeshStandardMaterial({
    color: 0x828359, roughness: .94,
  }));
  verge.rotation.x = -Math.PI / 2;
  verge.position.set(0, -.065, 2.4);
  verge.receiveShadow = true;
  world.add(verge);

  const concrete = new THREE.Mesh(new THREE.BoxGeometry(22, .06, 18.8), new THREE.MeshStandardMaterial({
    color: 0xad9d80, roughness: .92,
  }));
  concrete.position.set(0, -.04, .05);
  concrete.receiveShadow = true;
  world.add(concrete);

  // Sandstone blocks give the end of the beach a rocky promontory.
  const rockShape = new THREE.IcosahedronGeometry(1, 1);
  const rockMats = [0x827468, 0x9f8e76, 0x6c695b].map(color => new THREE.MeshStandardMaterial({ color, roughness: .96 }));
  for (let index = 0; index < 27; index++) {
    const rock = new THREE.Mesh(rockShape, rockMats[index % rockMats.length]);
    rock.position.set(13 + index * .62 + random() * 3, -.55 + random() * .4, -16 - index * .39 + random() * 2);
    rock.rotation.y = random() * Math.PI;
    rock.scale.set(1 + random() * 3.2, .5 + random() * 1.9, 1 + random() * 2.9);
    world.add(rock);
  }

  const timber = new THREE.MeshStandardMaterial({ color: 0x778181, roughness: .81 });
  for (const x of [-13, -10, -7, -4, -1, 2, 5, 8, 11, 14]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(.085, 1.1, .085), timber);
    post.position.set(x, .46, -9.7);
    world.add(post);
  }
  for (const y of [.43, .88]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(27.2, .075, .08), timber);
    rail.position.set(.5, y, -9.7);
    world.add(rail);
  }

  // Tiered coastal pines frame the court and keep the centre sightline open to the ocean.
  const trunk = new THREE.MeshStandardMaterial({ color: 0x635445, roughness: 1 });
  const greens = [0x425f49, 0x46634a, 0x566f50].map(color => new THREE.MeshStandardMaterial({ color, roughness: .94 }));
  const trunkShape = new THREE.CylinderGeometry(.08, .22, 1, 7);
  const tierShape = new THREE.ConeGeometry(1, 1, 9);
  for (const [x, z, height] of [[-14, -6, 8.8], [-10.4, -12, 7.7], [-19, -10, 9.8], [12.6, -8, 8.3], [19.5, -14, 7.1], [23, -13, 7.6]]) {
    const pole = new THREE.Mesh(trunkShape, trunk);
    pole.position.set(x, height * .5, z);
    pole.scale.y = height;
    world.add(pole);
    for (let layer = 0; layer < 7; layer++) {
      const tier = new THREE.Mesh(tierShape, greens[layer % greens.length]);
      const spread = height * (.26 - layer * .032);
      tier.scale.set(spread, height * (.19 - layer * .012), spread * .9);
      tier.position.set(x, height * (.40 + layer * .086), z);
      tier.rotation.y = layer * .68;
      world.add(tier);
    }
  }

  const foliage = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 1,
  }), 72);
  const shrub = new THREE.Object3D();
  for (let i = 0; i < foliage.count; i++) {
    const x = (random() - .5) * 40;
    shrub.position.set(x, -.16, -10.15 - random() * 2.4);
    shrub.scale.set(.24 + random() * .57, .20 + random() * .45, .28 + random() * .5);
    shrub.rotation.y = random() * Math.PI;
    shrub.updateMatrix();
    foliage.setMatrixAt(i, shrub.matrix);
    foliage.setColorAt(i, new THREE.Color([0x7b8552, 0x63765b, 0x9c9b62][i % 3]));
  }
  world.add(foliage);

  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 256;
  const ctx = signCanvas.getContext('2d')!;
  ctx.fillStyle = '#173d45';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = '#f4dba4';
  ctx.fillRect(28, 34, 968, 8);
  ctx.fillRect(28, 215, 968, 8);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8f4dd';
  ctx.font = '900 90px system-ui';
  ctx.fillText('ALEX HEADLAND', 512, 130);
  ctx.font = '700 40px system-ui';
  ctx.fillText('BLACKTOP  /  SPX100', 512, 187);
  const signTexture = new THREE.CanvasTexture(signCanvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 1.075), new THREE.MeshBasicMaterial({ map: signTexture, toneMapped: false }));
  sign.position.set(-5.3, 1.34, -9.62);
  world.add(sign);
  return world;
}
