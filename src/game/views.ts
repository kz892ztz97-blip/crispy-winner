import * as THREE from 'three';
import {
  ARENA_HEIGHT,
  BALL_RADIUS,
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

function createGoal(sign: number, color: number): { group: THREE.Group; light: THREE.PointLight } {
  const group = new THREE.Group();
  const frameMaterial = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 1.6,
    metalness: 0.65,
    roughness: 0.25,
  });
  const frontZ = sign * FIELD_HALF_LENGTH;
  const backZ = sign * (FIELD_HALF_LENGTH + GOAL_DEPTH);
  const postGeometry = new THREE.BoxGeometry(0.18, GOAL_HEIGHT, 0.18);

  for (const x of [-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH]) {
    for (const z of [frontZ, backZ]) {
      const post = new THREE.Mesh(postGeometry, frameMaterial);
      post.position.set(x, GOAL_HEIGHT / 2, z);
      post.castShadow = true;
      group.add(post);
    }
  }

  group.add(createBox(GOAL_HALF_WIDTH * 2 + 0.18, 0.18, 0.18, frameMaterial, 0, GOAL_HEIGHT, frontZ));
  group.add(createBox(GOAL_HALF_WIDTH * 2 + 0.18, 0.18, 0.18, frameMaterial, 0, GOAL_HEIGHT, backZ));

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
  const net = new THREE.LineSegments(
    netGeometry,
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.28 }),
  );
  group.add(net);

  const light = new THREE.PointLight(color, 28, 20, 2);
  light.position.set(0, 3.2, sign * (FIELD_HALF_LENGTH + 1));
  group.add(light);
  return { group, light };
}

function addWall(group: THREE.Group, mesh: THREE.Mesh): void {
  group.add(mesh);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(mesh.geometry),
    new THREE.LineBasicMaterial({ color: 0x3b8ec9, transparent: true, opacity: 0.32 }),
  );
  edges.position.copy(mesh.position);
  group.add(edges);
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
      positions.push(side === 0 ? -18.5 : 18.5, height, along);
    } else {
      positions.push(along, height, side === 2 ? -27 : 27);
    }
    const color = palette[Math.floor(random() * palette.length)];
    colors.push(color.r, color.g, color.b);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 0.85 }),
  );
}

export function createArena(): ArenaView {
  const group = new THREE.Group();
  const baseMaterial = new THREE.MeshStandardMaterial({ color: 0x080e1c, metalness: 0.65, roughness: 0.42 });
  const pitchMaterial = new THREE.MeshStandardMaterial({ color: 0x0c2430, metalness: 0.25, roughness: 0.72 });
  const base = createBox(38, 0.7, 54, baseMaterial, 0, -0.42, 0);
  base.receiveShadow = true;
  group.add(base);
  const pitch = createBox(FIELD_HALF_WIDTH * 2, 0.12, FIELD_HALF_LENGTH * 2, pitchMaterial, 0, -0.06, 0);
  pitch.receiveShadow = true;
  group.add(pitch);

  const stripeMaterial = new THREE.MeshStandardMaterial({ color: 0x10303c, roughness: 0.8 });
  for (let index = -5; index <= 5; index += 1) {
    if (index % 2 === 0) {
      group.add(createBox(FIELD_HALF_WIDTH * 2, 0.015, 2, stripeMaterial, 0, 0.008, index * 2));
    }
  }

  const lineMaterial = new THREE.MeshBasicMaterial({ color: 0x8dd9e8, transparent: true, opacity: 0.58 });
  group.add(createBox(FIELD_HALF_WIDTH * 2, 0.025, 0.08, lineMaterial, 0, 0.025, 0));
  for (const sign of [-1, 1]) {
    group.add(createBox(FIELD_HALF_WIDTH * 2, 0.025, 0.08, lineMaterial, 0, 0.025, sign * FIELD_HALF_LENGTH));
    group.add(createBox(GOAL_HALF_WIDTH * 2, 0.025, 0.08, lineMaterial, 0, 0.025, sign * 16));
    group.add(createBox(0.08, 0.025, 6, lineMaterial, -GOAL_HALF_WIDTH, 0.025, sign * 19));
    group.add(createBox(0.08, 0.025, 6, lineMaterial, GOAL_HALF_WIDTH, 0.025, sign * 19));
  }
  for (const sign of [-1, 1]) {
    group.add(createBox(0.08, 0.025, FIELD_HALF_LENGTH * 2, lineMaterial, sign * FIELD_HALF_WIDTH, 0.025, 0));
  }

  const circle = new THREE.Mesh(
    new THREE.RingGeometry(4.86, 5, 64),
    new THREE.MeshBasicMaterial({ color: 0x8dd9e8, transparent: true, opacity: 0.58, side: THREE.DoubleSide }),
  );
  circle.rotation.x = -Math.PI / 2;
  circle.position.y = 0.03;
  group.add(circle);
  const centerSpot = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 20),
    new THREE.MeshBasicMaterial({ color: 0xd7fbff }),
  );
  centerSpot.rotation.x = -Math.PI / 2;
  centerSpot.position.y = 0.032;
  group.add(centerSpot);

  const wallMaterial = new THREE.MeshStandardMaterial({
    color: 0x173a56,
    emissive: 0x071a2c,
    emissiveIntensity: 0.8,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (const sign of [-1, 1]) {
    addWall(
      group,
      createBox(0.18, ARENA_HEIGHT, FIELD_HALF_LENGTH * 2, wallMaterial, sign * (FIELD_HALF_WIDTH + 0.12), ARENA_HEIGHT / 2, 0),
    );
  }

  const endSegmentWidth = FIELD_HALF_WIDTH - GOAL_HALF_WIDTH;
  for (const sign of [-1, 1]) {
    for (const xSign of [-1, 1]) {
      addWall(
        group,
        createBox(
          endSegmentWidth,
          ARENA_HEIGHT,
          0.18,
          wallMaterial,
          xSign * (GOAL_HALF_WIDTH + endSegmentWidth / 2),
          ARENA_HEIGHT / 2,
          sign * (FIELD_HALF_LENGTH + 0.12),
        ),
      );
    }
    addWall(
      group,
      createBox(
        GOAL_HALF_WIDTH * 2,
        ARENA_HEIGHT - GOAL_HEIGHT,
        0.18,
        wallMaterial,
        0,
        (ARENA_HEIGHT + GOAL_HEIGHT) / 2,
        sign * (FIELD_HALF_LENGTH + 0.12),
      ),
    );
  }

  const playerGoal = createGoal(1, 0x27c2ff);
  const aiGoal = createGoal(-1, 0xff7a45);
  group.add(playerGoal.group, aiGoal.group);

  const standMaterial = new THREE.MeshStandardMaterial({ color: 0x080d19, metalness: 0.5, roughness: 0.65 });
  group.add(createBox(5, 2.2, 58, standMaterial, -20.5, 0.6, 0));
  group.add(createBox(5, 2.2, 58, standMaterial, 20.5, 0.6, 0));
  group.add(createBox(36, 2.2, 5, standMaterial, 0, 0.6, -29));
  group.add(createBox(36, 2.2, 5, standMaterial, 0, 0.6, 29));
  group.add(createCrowd());

  return { group, playerGoalLight: playerGoal.light, aiGoalLight: aiGoal.light };
}

export function createLighting(scene: THREE.Scene): void {
  const hemisphere = new THREE.HemisphereLight(0x9fd8ff, 0x071022, 1.65);
  scene.add(hemisphere);
  const keyLight = new THREE.DirectionalLight(0xf2f7ff, 3.2);
  keyLight.position.set(12, 26, 14);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -32;
  keyLight.shadow.camera.right = 32;
  keyLight.shadow.camera.top = 32;
  keyLight.shadow.camera.bottom = -32;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 70;
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x397cff, 1.4);
  rimLight.position.set(-18, 10, -20);
  scene.add(rimLight);
}

export function createBallView(): THREE.Group {
  const group = new THREE.Group();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 32, 24),
    new THREE.MeshStandardMaterial({ color: 0xf2f6ff, metalness: 0.18, roughness: 0.3 }),
  );
  ball.castShadow = true;
  ball.receiveShadow = true;
  group.add(ball);
  const panels = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS * 1.004, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x173c56, wireframe: true, transparent: true, opacity: 0.3 }),
  );
  group.add(panels);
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
    emissiveIntensity: 0.16,
    metalness: 0.72,
    roughness: 0.24,
  });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: 0x070d17, metalness: 0.55, roughness: 0.38 });
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0x102c3d,
    emissive: 0x0b1c2c,
    metalness: 0.85,
    roughness: 0.12,
  });

  const body = createBox(1.85, 0.5, 3.25, bodyMaterial, 0, 0.62, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  const hood = createBox(1.68, 0.2, 1.05, bodyMaterial, 0, 0.93, 0.92);
  hood.rotation.x = -0.12;
  hood.castShadow = true;
  group.add(hood);
  const cabin = createBox(1.42, 0.58, 1.5, glassMaterial, 0, 1.08, -0.38);
  cabin.castShadow = true;
  group.add(cabin);
  group.add(createBox(1.9, 0.18, 0.25, darkMaterial, 0, 0.46, 1.68));
  group.add(createBox(1.9, 0.18, 0.25, darkMaterial, 0, 0.46, -1.68));

  const wheels: THREE.Mesh[] = [];
  const wheelGeometry = new THREE.CylinderGeometry(0.42, 0.42, 0.34, 16);
  for (const x of [-0.98, 0.98]) {
    for (const z of [-1.05, 1.05]) {
      const wheel = new THREE.Mesh(wheelGeometry, darkMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.43, z);
      wheel.castShadow = true;
      wheels.push(wheel);
      group.add(wheel);
    }
  }

  const headlightMaterial = new THREE.MeshBasicMaterial({ color: 0xd9f8ff });
  group.add(createBox(0.42, 0.16, 0.06, headlightMaterial, -0.52, 0.72, 1.65));
  group.add(createBox(0.42, 0.16, 0.06, headlightMaterial, 0.52, 0.72, 1.65));

  const boostFlames: THREE.Mesh[] = [];
  for (const x of [-0.48, 0.48]) {
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 1.05, 12),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88 }),
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(x, 0.62, -2.05);
    flame.visible = false;
    boostFlames.push(flame);
    group.add(flame);
  }

  const underglow = new THREE.PointLight(color, 5, 5, 2);
  underglow.position.y = 0.35;
  group.add(underglow);

  if (isPlayer) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.3, 1.48, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.045;
    group.add(ring);
  }
  group.add(createLabel(isPlayer ? 'VOUS' : 'IA', color));
  return { group, boostFlames, wheels };
}
