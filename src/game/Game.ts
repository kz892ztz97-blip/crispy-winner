import * as THREE from 'three';
import {
  FIXED_TIME_STEP,
  MATCH_DURATION,
  TEAM_COLORS,
} from './constants';
import { advanceClock, getWinner } from './match';
import type { Scores } from './match';
import {
  clamp,
  createBallState,
  createCarState,
  detectGoal,
  getAiInput,
  resetBall,
  resetCar,
  resolveCarBallCollision,
  resolveCarCollision,
  updateBall,
  updateCar,
} from './physics';
import type { BallState, ControlInput, Team } from './types';
import { createArena, createBallView, createCarView, createLighting } from './views';
import type { ArenaView, CarView } from './views';

const CONTROL_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyZ',
  'KeyQ',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'ShiftLeft',
  'ShiftRight',
]);

type GameStatus = 'ready' | 'playing' | 'paused' | 'ended';

export interface HudSnapshot {
  scores: Scores;
  timeRemaining: number;
  speed: number;
  boost: number;
}

export interface GameCallbacks {
  onHud?: (snapshot: HudSnapshot) => void;
  onStart?: () => void;
  onGoal?: (team: Team) => void;
  onEnd?: (winner: Team | 'draw', scores: Scores) => void;
  onPauseChange?: (paused: boolean) => void;
}

export class RocketGame {
  private readonly container: HTMLElement;
  private readonly callbacks: GameCallbacks;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 220);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly arena: ArenaView;
  private readonly playerView: CarView;
  private readonly aiView: CarView;
  private readonly ballView: THREE.Group;
  private readonly resizeObserver: ResizeObserver;
  private readonly player = createCarState(0, 14, Math.PI);
  private readonly ai = createCarState(0, -14, 0);
  private readonly ball: BallState = createBallState();
  private readonly keys = new Set<string>();
  private readonly desiredCameraPosition = new THREE.Vector3();
  private readonly desiredLookTarget = new THREE.Vector3();
  private readonly cameraLookTarget = new THREE.Vector3();
  private scores: Scores = { player: 0, ai: 0 };
  private status: GameStatus = 'ready';
  private timeRemaining = MATCH_DURATION;
  private accumulator = 0;
  private lastFrame = 0;
  private animationFrame = 0;
  private resetTimer = 0;
  private hudTimer = 0;
  private elapsed = 0;
  private goalFlash = 0;
  private flashTeam: Team = 'player';
  private playerBoosting = false;
  private aiBoosting = false;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: GameCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.scene.background = new THREE.Color(0x070b18);
    this.scene.fog = new THREE.FogExp2(0x070b18, 0.011);
    this.camera.position.set(0, 17, 30);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.id = 'game-canvas';
    this.renderer.domElement.setAttribute('aria-label', 'Arène de football automobile 3D');
    container.appendChild(this.renderer.domElement);

    createLighting(this.scene);
    this.arena = createArena();
    this.scene.add(this.arena.group);
    this.playerView = createCarView(TEAM_COLORS.player, true);
    this.aiView = createCarView(TEAM_COLORS.ai, false);
    this.ballView = createBallView();
    this.scene.add(this.playerView.group, this.aiView.group, this.ballView);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.resetPositions();
    this.resize();
    this.updateMeshes(0);
    this.emitHud();
    this.lastFrame = performance.now();
    this.animationFrame = requestAnimationFrame(this.frame);
  }

  start(): void {
    this.scores = { player: 0, ai: 0 };
    this.timeRemaining = MATCH_DURATION;
    this.accumulator = 0;
    this.resetTimer = 0;
    this.goalFlash = 0;
    this.keys.clear();
    this.resetPositions();
    this.status = 'playing';
    this.lastFrame = performance.now();
    this.callbacks.onStart?.();
    this.emitHud();
  }

  togglePause(): void {
    if (this.status === 'playing') {
      this.pause();
    } else if (this.status === 'paused') {
      this.resume();
    }
  }

  pause(): void {
    if (this.status !== 'playing') {
      return;
    }
    this.status = 'paused';
    this.keys.clear();
    this.playerBoosting = false;
    this.aiBoosting = false;
    this.callbacks.onPauseChange?.(true);
  }

  resume(): void {
    if (this.status !== 'paused') {
      return;
    }
    this.status = 'playing';
    this.keys.clear();
    this.lastFrame = performance.now();
    this.callbacks.onPauseChange?.(false);
  }

  setControl(code: string, pressed: boolean): void {
    if (!CONTROL_CODES.has(code)) {
      return;
    }
    if (pressed) {
      this.keys.add(code);
    } else {
      this.keys.delete(code);
    }
  }

  destroy(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.scene.traverse((object) => {
      const renderable = object as THREE.Mesh;
      renderable.geometry?.dispose();
      const material = renderable.material as THREE.Material | THREE.Material[] | undefined;
      const materials = Array.isArray(material) ? material : material ? [material] : [];
      for (const item of materials) {
        for (const value of Object.values(item)) {
          if (value instanceof THREE.Texture) {
            value.dispose();
          }
        }
        item.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private readonly frame = (time: number): void => {
    if (this.disposed) {
      return;
    }
    const deltaSeconds = Math.min(Math.max((time - this.lastFrame) / 1000, 0), 0.05);
    this.lastFrame = time;
    this.elapsed += deltaSeconds;

    if (this.status === 'playing') {
      if (this.resetTimer > 0) {
        this.resetTimer -= deltaSeconds;
        this.accumulator = 0;
        if (this.resetTimer <= 0) {
          this.resetPositions();
        }
      } else {
        this.accumulator += deltaSeconds;
        while (this.accumulator >= FIXED_TIME_STEP && this.resetTimer <= 0) {
          this.step(FIXED_TIME_STEP);
          this.accumulator -= FIXED_TIME_STEP;
        }
        if (this.resetTimer <= 0) {
          this.timeRemaining = advanceClock(this.timeRemaining, deltaSeconds);
          if (this.timeRemaining <= 0) {
            this.endMatch();
          }
        }
      }
    } else {
      this.accumulator = 0;
    }

    this.goalFlash = Math.max(0, this.goalFlash - deltaSeconds * 1.25);
    this.arena.aiGoalLight.intensity = 28 + (this.flashTeam === 'player' ? this.goalFlash * 85 : 0);
    this.arena.playerGoalLight.intensity = 28 + (this.flashTeam === 'ai' ? this.goalFlash * 85 : 0);
    this.hudTimer -= deltaSeconds;
    if (this.hudTimer <= 0) {
      this.emitHud();
      this.hudTimer = 0.08;
    }

    if (this.status === 'ready') {
      this.ballView.rotation.y += deltaSeconds * 0.45;
    }
    this.updateMeshes(deltaSeconds);
    this.updateCamera(deltaSeconds);
    this.renderer.render(this.scene, this.camera);
    this.animationFrame = requestAnimationFrame(this.frame);
  };

  private step(deltaSeconds: number): void {
    const playerInput = this.getPlayerInput();
    const aiInput = getAiInput(this.ai, this.ball);
    this.playerBoosting = playerInput.boost && playerInput.throttle > 0 && this.player.boost > 0;
    this.aiBoosting = aiInput.boost && aiInput.throttle > 0 && this.ai.boost > 0;

    updateCar(this.player, playerInput, deltaSeconds);
    updateCar(this.ai, aiInput, deltaSeconds);
    resolveCarCollision(this.player, this.ai);
    updateBall(this.ball, deltaSeconds);
    resolveCarBallCollision(this.player, this.ball);
    resolveCarBallCollision(this.ai, this.ball);

    const goal = detectGoal(this.ball);
    if (goal) {
      this.handleGoal(goal);
    }
  }

  private getPlayerInput(): ControlInput {
    const forward = this.keys.has('KeyW') || this.keys.has('KeyZ') || this.keys.has('ArrowUp');
    const backward = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const left = this.keys.has('KeyA') || this.keys.has('KeyQ') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    return {
      throttle: (forward ? 1 : 0) - (backward ? 1 : 0),
      steer: (left ? 1 : 0) - (right ? 1 : 0),
      boost: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      jump: this.keys.has('Space'),
    };
  }

  private handleGoal(team: Team): void {
    this.scores[team] += 1;
    this.resetTimer = 1.8;
    this.flashTeam = team;
    this.goalFlash = 1;
    this.ball.velocity.x = 0;
    this.ball.velocity.y = 0;
    this.ball.velocity.z = 0;
    this.player.velocity.x = 0;
    this.player.velocity.z = 0;
    this.ai.velocity.x = 0;
    this.ai.velocity.z = 0;
    this.playerBoosting = false;
    this.aiBoosting = false;
    this.callbacks.onGoal?.(team);
    this.emitHud();
  }

  private endMatch(): void {
    this.status = 'ended';
    this.keys.clear();
    this.playerBoosting = false;
    this.aiBoosting = false;
    this.callbacks.onEnd?.(getWinner(this.scores), { ...this.scores });
    this.emitHud();
  }

  private resetPositions(): void {
    resetCar(this.player, 0, 14, Math.PI);
    resetCar(this.ai, 0, -14, 0);
    resetBall(this.ball);
    this.playerBoosting = false;
    this.aiBoosting = false;
  }

  private updateMeshes(deltaSeconds: number): void {
    this.playerView.group.position.set(this.player.position.x, this.player.position.y, this.player.position.z);
    this.playerView.group.rotation.y = this.player.heading;
    this.aiView.group.position.set(this.ai.position.x, this.ai.position.y, this.ai.position.z);
    this.aiView.group.rotation.y = this.ai.heading;
    this.ballView.position.set(this.ball.position.x, this.ball.position.y, this.ball.position.z);

    if (deltaSeconds > 0) {
      this.ballView.rotation.x += (this.ball.velocity.z * deltaSeconds) / 1.05;
      this.ballView.rotation.z -= (this.ball.velocity.x * deltaSeconds) / 1.05;
      const playerSpeed = Math.hypot(this.player.velocity.x, this.player.velocity.z);
      const aiSpeed = Math.hypot(this.ai.velocity.x, this.ai.velocity.z);
      for (const wheel of this.playerView.wheels) {
        wheel.rotation.x -= (playerSpeed * deltaSeconds) / 0.42;
      }
      for (const wheel of this.aiView.wheels) {
        wheel.rotation.x -= (aiSpeed * deltaSeconds) / 0.42;
      }
    }

    const flameScale = 0.8 + Math.sin(this.elapsed * 42) * 0.2;
    for (const flame of this.playerView.boostFlames) {
      flame.visible = this.status === 'playing' && this.playerBoosting;
      flame.scale.y = flameScale;
    }
    for (const flame of this.aiView.boostFlames) {
      flame.visible = this.status === 'playing' && this.aiBoosting;
      flame.scale.y = flameScale;
    }
  }

  private updateCamera(deltaSeconds: number): void {
    if (this.status === 'ready') {
      const angle = this.elapsed * 0.14;
      this.desiredCameraPosition.set(Math.sin(angle) * 30, 17 + Math.sin(angle * 0.7) * 2, Math.cos(angle) * 30);
      this.camera.position.lerp(this.desiredCameraPosition, 1 - Math.exp(-deltaSeconds * 2));
      this.camera.lookAt(0, 1, 0);
      return;
    }

    const forward = { x: Math.sin(this.player.heading), z: Math.cos(this.player.heading) };
    const speed = Math.hypot(this.player.velocity.x, this.player.velocity.z);
    const distance = 8.4 + speed * 0.09;
    this.desiredCameraPosition.set(
      this.player.position.x - forward.x * distance,
      4.6 + this.player.position.y * 0.35,
      this.player.position.z - forward.z * distance,
    );
    this.desiredLookTarget.set(
      this.player.position.x + forward.x * (4.8 + speed * 0.1),
      1.15 + this.player.position.y * 0.5,
      this.player.position.z + forward.z * (4.8 + speed * 0.1),
    );
    const positionBlend = 1 - Math.exp(-deltaSeconds * 5.5);
    const targetBlend = 1 - Math.exp(-deltaSeconds * 8);
    this.camera.position.lerp(this.desiredCameraPosition, positionBlend);
    this.cameraLookTarget.lerp(this.desiredLookTarget, targetBlend);
    this.camera.lookAt(this.cameraLookTarget);
    const targetFov = 60 + clamp(speed / 28, 0, 1) * 8;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-deltaSeconds * 4));
    this.camera.updateProjectionMatrix();
  }

  private emitHud(): void {
    this.callbacks.onHud?.({
      scores: { ...this.scores },
      timeRemaining: this.timeRemaining,
      speed: Math.round(Math.hypot(this.player.velocity.x, this.player.velocity.z) * 7.2),
      boost: Math.round(this.player.boost),
    });
  }

  private resize(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (CONTROL_CODES.has(event.code)) {
      event.preventDefault();
    }
    if ((event.code === 'Escape' || event.code === 'KeyP') && !event.repeat) {
      event.preventDefault();
      this.togglePause();
      return;
    }
    if (event.code === 'Enter' && !event.repeat && (this.status === 'ready' || this.status === 'ended')) {
      event.preventDefault();
      this.start();
      return;
    }
    if (CONTROL_CODES.has(event.code) && this.status === 'playing') {
      this.keys.add(event.code);
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.pause();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.pause();
    }
  };
}
