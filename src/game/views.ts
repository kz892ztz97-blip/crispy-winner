import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ARENA_HEIGHT,
  BALL_RADIUS,
  BOOST_PADS,
  FIELD_HALF_LENGTH,
  FIELD_HALF_WIDTH,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
} from './constants';

export interface CarView {
  group: THREE.Group;
  boostFlames: THREE.Mesh[];
  wheels: THREE.Mesh[];
}

export interface ArenaView {
  group: THREE.Group;
  playerGoalLight: THREE.PointLight;
  aiGoalLight: THREE.PointLight;
  update: (elapsed: number, padTimers: number[]) => void;
  updateScoreboard: (text: string) => void;
}

interface BoxPlacement {
  size: readonly [number, number, number];
  position: readonly [number, number, number];
  rotationX?: number;
}

function createBox(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  return mesh;
}

function createBoxBatch(placements: BoxPlacement[], material: THREE.Material): THREE.Mesh {
  const geometries = placements.map((placement) => {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const position = new THREE.Vector3(...placement.position);
    const scale = new THREE.Vector3(...placement.size);
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(placement.rotationX ?? 0, 0, 0));
    geometry.applyMatrix4(new THREE.Matrix4().compose(position, rotation, scale));
    return geometry;
  });
  const geometry = mergeGeometries(geometries, false);
  for (const item of geometries) {
    item.dispose();
  }
  if (!geometry) {
    throw new Error('Unable to batch box geometry');
  }
  return new THREE.Mesh(geometry, material);
}

function createGlowSprite(color: number, scale: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  const red = (color >> 16) & 255;
  const green = (color >> 8) & 255;
  const blue = color & 255;
  if (context) {
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, `rgba(${red},${green},${blue},0.9)`);
    gradient.addColorStop(0.3, `rgba(${red},${green},${blue},0.42)`);
    gradient.addColorStop(1, `rgba(${red},${green},${blue},0)`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

function createGoal(sign: number, color: number): { group: THREE.Group; light: THREE.PointLight } {
  const group = new THREE.Group();
  const frameMaterial = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 2.1,
    metalness: 0.65,
    roughness: 0.22,
  });
  const frontZ = sign * FIELD_HALF_LENGTH;
  const backZ = sign * (FIELD_HALF_LENGTH + GOAL_DEPTH);
  const placements: BoxPlacement[] = [];
  for (const x of [-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH]) {
    for (const z of [frontZ, backZ]) {
      placements.push({ size: [0.18, GOAL_HEIGHT, 0.18], position: [x, GOAL_HEIGHT / 2, z] });
    }
  }
  placements.push(
    { size: [GOAL_HALF_WIDTH * 2 + 0.18, 0.18, 0.18], position: [0, GOAL_HEIGHT, frontZ] },
    { size: [GOAL_HALF_WIDTH * 2 + 0.18, 0.18, 0.18], position: [0, GOAL_HEIGHT, backZ] },
  );
  group.add(createBoxBatch(placements, frameMaterial));

  const netVertices: number[] = [];
  for (let x = -GOAL_HALF_WIDTH; x <= GOAL_HALF_WIDTH; x += 1) {
    netVertices.push(x, 0, backZ, x, GOAL_HEIGHT, backZ);
    netVertices.push(x, GOAL_HEIGHT, frontZ, x, GOAL_HEIGHT, backZ);
  }
  for (let y = 0; y <= GOAL_HEIGHT; y += 0.75) {
    netVertices.push(-GOAL_HALF_WIDTH, y, backZ, GOAL_HALF_WIDTH, y, backZ);
    netVertices.push(-GOAL_HALF_WIDTH, y, frontZ, -GOAL_HALF_WIDTH, y, backZ);
    netVertices.push(GOAL_HALF_WIDTH, y, frontZ, GOAL_HALF_WIDTH, y, backZ);
  }
  for (let z = FIELD_HALF_LENGTH; z <= FIELD_HALF_LENGTH + GOAL_DEPTH; z += 0.75) {
    const signedZ = sign * z;
    netVertices.push(-GOAL_HALF_WIDTH, GOAL_HEIGHT, signedZ, GOAL_HALF_WIDTH, GOAL_HEIGHT, signedZ);
  }
  const netGeometry = new THREE.BufferGeometry();
  netGeometry.setAttribute('position', new THREE.Float32BufferAttribute(netVertices, 3));
  group.add(
    new THREE.LineSegments(
      netGeometry,
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending }),
    ),
  );

  const glow = createGlowSprite(color, 11);
  glow.position.set(0, 2.8, frontZ);
  group.add(glow);
  const light = new THREE.PointLight(color, 32, 19, 2);
  light.position.set(0, 3.2, sign * (FIELD_HALF_LENGTH + 1));
  group.add(light);
  return { group, light };
}

function createCrowd(): THREE.Points {
  const positions: number[] = [];
  const colors: number[] = [];
  let seed = 117;
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const palette = [new THREE.Color(0x27c2ff), new THREE.Color(0xff7a45), new THREE.Color(0xdcecff)];
  for (let index = 0; index < 650; index += 1) {
    const side = index % 4;
    const along = (random() - 0.5) * 52;
    const height = 2.2 + random() * 6.5;
    if (side < 2) {
      const sign = side === 0 ? -1 : 1;
      positions.push(sign * (19 + random() * 3), height, along);
    } else {
      const sign = side === 2 ? -1 : 1;
      positions.push(along, height, sign * (27 + random() * 3));
    }
    const color = palette[Math.floor(random() * palette.length)];
    colors.push(color.r, color.g, color.b);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 0.9 }),
  );
}

function createScreen(team: string, color: number): { mesh: THREE.Mesh; update: (text: string) => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  const colorStyle = `#${color.toString(16).padStart(6, '0')}`;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const update = (text: string): void => {
    if (!context) {
      return;
    }
    const gradient = context.createLinearGradient(0, 0, 512, 128);
    gradient.addColorStop(0, '#07101f');
    gradient.addColorStop(0.5, colorStyle);
    gradient.addColorStop(1, '#07101f');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 512, 128);
    context.strokeStyle = 'rgba(255,255,255,0.65)';
    context.lineWidth = 4;
    context.strokeRect(5, 5, 502, 118);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#ffffff';
    context.font = '800 20px system-ui';
    context.fillText(team, 256, 30);
    context.font = '900 38px system-ui';
    context.fillText(text, 256, 82);
    texture.needsUpdate = true;
  };
  update('0 : 0   •   02:00');
  const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), material);
  return { mesh, update };
}

function createBoostPads(group: THREE.Group): (elapsed: number, timers: number[]) => void {
  const geometry = new THREE.CylinderGeometry(1, 1, 0.07, 6);
  const material = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xff9f1c,
    emissiveIntensity: 2.4,
    metalness: 0.45,
    roughness: 0.28,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, BOOST_PADS.length);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  group.add(mesh);
  const dummy = new THREE.Object3D();
  const update = (elapsed: number, timers: number[]): void => {
    for (let index = 0; index < BOOST_PADS.length; index += 1) {
      const pad = BOOST_PADS[index];
      const active = timers[index] <= 0;
      const baseScale = pad.large ? 1.25 : 0.72;
      const scale = active ? baseScale * (1 + Math.sin(elapsed * 4 + index) * 0.08) : 0;
      dummy.position.set(pad.x, 0.07, pad.z);
      dummy.rotation.set(0, elapsed * (pad.large ? 1.2 : 0.7) + index, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  update(0, BOOST_PADS.map(() => 0));
  return update;
}

export function createArena(): ArenaView {
  const group = new THREE.Group();
  const baseMaterial = new THREE.MeshStandardMaterial({ color: 0x080e1c, metalness: 0.65, roughness: 0.42 });
  const pitchMaterial = new THREE.MeshStandardMaterial({ color: 0x102c3a, metalness: 0.28, roughness: 0.68 });
  const base = createBox(38, 0.7, 54, baseMaterial, 0, -0.42, 0);
  base.receiveShadow = true;
  group.add(base);
  const pitch = createBox(FIELD_HALF_WIDTH * 2, 0.12, FIELD_HALF_LENGTH * 2, pitchMaterial, 0, -0.06, 0);
  pitch.receiveShadow = true;
  group.add(pitch);

  const stripePlacements: BoxPlacement[] = [];
  for (let index = -10; index <= 10; index += 2) {
    stripePlacements.push({ size: [FIELD_HALF_WIDTH * 2, 0.015, 2], position: [0, 0.008, index * 2] });
  }
  group.add(
    createBoxBatch(
      stripePlacements,
      new THREE.MeshStandardMaterial({ color: 0x174150, roughness: 0.75, metalness: 0.15 }),
    ),
  );

  const blueZone = new THREE.MeshBasicMaterial({
    color: 0x27c2ff,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
  });
  const orangeZone = new THREE.MeshBasicMaterial({
    color: 0xff7a45,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
  });
  group.add(createBox(30, 0.012, 8, blueZone, 0, 0.018, 18));
  group.add(createBox(30, 0.012, 8, orangeZone, 0, 0.018, -18));

  const linePlacements: BoxPlacement[] = [
    { size: [FIELD_HALF_WIDTH * 2, 0.025, 0.08], position: [0, 0.03, 0] },
  ];
  for (const sign of [-1, 1]) {
    linePlacements.push(
      { size: [FIELD_HALF_WIDTH * 2, 0.025, 0.08], position: [0, 0.03, sign * FIELD_HALF_LENGTH] },
      { size: [GOAL_HALF_WIDTH * 2, 0.025, 0.08], position: [0, 0.03, sign * 16] },
      { size: [0.08, 0.025, 6], position: [-GOAL_HALF_WIDTH, 0.03, sign * 19] },
      { size: [0.08, 0.025, 6], position: [GOAL_HALF_WIDTH, 0.03, sign * 19] },
      { size: [0.08, 0.025, FIELD_HALF_LENGTH * 2], position: [sign * FIELD_HALF_WIDTH, 0.03, 0] },
    );
  }
  group.add(
    createBoxBatch(
      linePlacements,
      new THREE.MeshBasicMaterial({ color: 0xa8e6f2, transparent: true, opacity: 0.68, depthWrite: false }),
    ),
  );

  const circle = new THREE.Mesh(
    new THREE.RingGeometry(4.86, 5, 48),
    new THREE.MeshBasicMaterial({ color: 0xa8e6f2, transparent: true, opacity: 0.68, side: THREE.DoubleSide }),
  );
  circle.rotation.x = -Math.PI / 2;
  circle.position.y = 0.035;
  group.add(circle);
  const centerSpot = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 16),
    new THREE.MeshBasicMaterial({ color: 0xd7fbff }),
  );
  centerSpot.rotation.x = -Math.PI / 2;
  centerSpot.position.y = 0.037;
  group.add(centerSpot);

  const wallPlacements: BoxPlacement[] = [];
  for (const sign of [-1, 1]) {
    wallPlacements.push({
      size: [0.18, ARENA_HEIGHT, FIELD_HALF_LENGTH * 2],
      position: [sign * (FIELD_HALF_WIDTH + 0.12), ARENA_HEIGHT / 2, 0],
    });
  }
  const endSegmentWidth = FIELD_HALF_WIDTH - GOAL_HALF_WIDTH;
  for (const sign of [-1, 1]) {
    for (const xSign of [-1, 1]) {
      wallPlacements.push({
        size: [endSegmentWidth, ARENA_HEIGHT, 0.18],
        position: [xSign * (GOAL_HALF_WIDTH + endSegmentWidth / 2), ARENA_HEIGHT / 2, sign * (FIELD_HALF_LENGTH + 0.12)],
      });
    }
    wallPlacements.push({
      size: [GOAL_HALF_WIDTH * 2, ARENA_HEIGHT - GOAL_HEIGHT, 0.18],
      position: [0, (ARENA_HEIGHT + GOAL_HEIGHT) / 2, sign * (FIELD_HALF_LENGTH + 0.12)],
    });
  }
  group.add(
    createBoxBatch(
      wallPlacements,
      new THREE.MeshStandardMaterial({
        color: 0x173a56,
        emissive: 0x071a2c,
        emissiveIntensity: 0.8,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  );

  const glowPlacements: BoxPlacement[] = [];
  for (const sign of [-1, 1]) {
    glowPlacements.push(
      { size: [0.12, 0.12, FIELD_HALF_LENGTH * 2], position: [sign * FIELD_HALF_WIDTH, ARENA_HEIGHT, 0] },
      { size: [FIELD_HALF_WIDTH * 2, 0.12, 0.12], position: [0, ARENA_HEIGHT, sign * FIELD_HALF_LENGTH] },
    );
  }
  group.add(
    createBoxBatch(glowPlacements, new THREE.MeshBasicMaterial({ color: 0x2f9dff, toneMapped: false })),
  );

  const playerGoal = createGoal(1, 0x27c2ff);
  const aiGoal = createGoal(-1, 0xff7a45);
  group.add(playerGoal.group, aiGoal.group);

  const standPlacements: BoxPlacement[] = [];
  for (const sign of [-1, 1]) {
    for (let level = 0; level < 3; level += 1) {
      standPlacements.push(
        {
          size: [2.2, 1, 58 - level * 2],
          position: [sign * (19.5 + level * 1.5), 0.6 + level * 1.2, 0],
        },
        {
          size: [36 - level * 2, 1, 2.2],
          position: [0, 0.6 + level * 1.2, sign * (27.5 + level * 1.5)],
        },
      );
    }
  }
  group.add(
    createBoxBatch(
      standPlacements,
      new THREE.MeshStandardMaterial({ color: 0x080d19, metalness: 0.5, roughness: 0.65 }),
    ),
  );
  group.add(createCrowd());

  const scoreboardUpdaters: ((text: string) => void)[] = [];
  for (const sign of [-1, 1]) {
    const screen = createScreen(sign === 1 ? 'BLUE ARMY' : 'ORANGE ARMY', sign === 1 ? 0x27c2ff : 0xff7a45);
    screen.mesh.position.set(0, 8.5, sign * 31);
    screen.mesh.rotation.y = sign === 1 ? Math.PI : 0;
    group.add(screen.mesh);
    scoreboardUpdaters.push(screen.update);
  }

  const update = createBoostPads(group);
  const updateScoreboard = (text: string): void => {
    for (const updateScreen of scoreboardUpdaters) {
      updateScreen(text);
    }
  };
  return { group, playerGoalLight: playerGoal.light, aiGoalLight: aiGoal.light, update, updateScoreboard };
}

export function createLighting(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(0x9fd8ff, 0x071022, 1.8));
  const keyLight = new THREE.DirectionalLight(0xf2f7ff, 2.8);
  keyLight.position.set(12, 26, 14);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -30;
  keyLight.shadow.camera.right = 30;
  keyLight.shadow.camera.top = 30;
  keyLight.shadow.camera.bottom = -30;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 70;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.03;
  scene.add(keyLight);
  const blueRim = new THREE.DirectionalLight(0x397cff, 1.6);
  blueRim.position.set(-18, 10, -20);
  scene.add(blueRim);
  const orangeRim = new THREE.DirectionalLight(0xff7a45, 0.85);
  orangeRim.position.set(18, 8, 20);
  scene.add(orangeRim);
}

export function createBallView(): THREE.Group {
  const group = new THREE.Group();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xf2f6ff, metalness: 0.18, roughness: 0.28 }),
  );
  ball.castShadow = true;
  ball.receiveShadow = true;
  group.add(ball);
  const panels = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS * 1.004, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0x173c56, wireframe: true, transparent: true, opacity: 0.34 }),
  );
  group.add(panels);
  const glow = createGlowSprite(0x8ee7ff, 3.4);
  glow.material.opacity = 0.24;
  group.add(glow);
  return group;
}

function createLabel(text: string, color: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    context.clearRect(0, 0, 256, 64);
    context.font = '700 30px system-ui';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
    context.fillText(text, 128, 34);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(3.2, 0.8, 1);
  sprite.position.y = 2.35;
  return sprite;
}

export function createCarView(color: number, isPlayer: boolean): CarView {
  const group = new THREE.Group();
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.22,
    metalness: 0.78,
    roughness: 0.2,
  });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: 0x070d17, metalness: 0.6, roughness: 0.32 });
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0x102c3d,
    emissive: 0x0b1c2c,
    metalness: 0.88,
    roughness: 0.1,
  });
  const body = createBoxBatch(
    [
      { size: [1.85, 0.46, 3.35], position: [0, 0.6, 0] },
      { size: [1.68, 0.2, 1.05], position: [0, 0.91, 0.92], rotationX: -0.12 },
    ],
    bodyMaterial,
  );
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  const cabin = createBox(1.38, 0.54, 1.5, glassMaterial, 0, 1.04, -0.38);
  cabin.castShadow = true;
  group.add(cabin);
  const darkParts = createBoxBatch(
    [
      { size: [1.9, 0.16, 0.25], position: [0, 0.43, 1.72] },
      { size: [1.9, 0.16, 0.25], position: [0, 0.43, -1.72] },
      { size: [1.8, 0.12, 0.38], position: [0, 1.12, -1.5] },
      { size: [0.12, 0.5, 0.16], position: [-0.65, 0.83, -1.42] },
      { size: [0.12, 0.5, 0.16], position: [0.65, 0.83, -1.42] },
      { size: [0.12, 0.18, 2.4], position: [-0.96, 0.38, 0] },
      { size: [0.12, 0.18, 2.4], position: [0.96, 0.38, 0] },
    ],
    darkMaterial,
  );
  darkParts.castShadow = true;
  group.add(darkParts);

  const wheels: THREE.Mesh[] = [];
  const wheelGeometry = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 12);
  for (const x of [-0.98, 0.98]) {
    for (const z of [-1.05, 1.05]) {
      const wheel = new THREE.Mesh(wheelGeometry, darkMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.43, z);
      wheels.push(wheel);
      group.add(wheel);
    }
  }

  group.add(
    createBoxBatch(
      [
        { size: [0.42, 0.16, 0.06], position: [-0.52, 0.72, 1.7] },
        { size: [0.42, 0.16, 0.06], position: [0.52, 0.72, 1.7] },
      ],
      new THREE.MeshBasicMaterial({ color: 0xd9f8ff, toneMapped: false }),
    ),
  );
  group.add(
    createBoxBatch(
      [
        { size: [0.38, 0.14, 0.06], position: [-0.55, 0.67, -1.72] },
        { size: [0.38, 0.14, 0.06], position: [0.55, 0.67, -1.72] },
      ],
      new THREE.MeshBasicMaterial({ color: 0xff3344, toneMapped: false }),
    ),
  );

  const boostFlames: THREE.Mesh[] = [];
  for (const x of [-0.48, 0.48]) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 1.15, 8),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(x, 0.62, -2.1);
    flame.visible = false;
    boostFlames.push(flame);
    group.add(flame);
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.25, 1.62, 32),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: isPlayer ? 0.68 : 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.045;
  group.add(ring);
  group.add(createLabel(isPlayer ? 'VOUS' : 'IA', color));
  return { group, boostFlames, wheels };
}
