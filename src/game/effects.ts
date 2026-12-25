import * as THREE from 'three';
import type { Vec3 } from './types';

function createParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class GameEffects {
  readonly group = new THREE.Group();
  private readonly particleCount = 90;
  private readonly particlePositions: Float32Array;
  private readonly particleVelocities: Float32Array;
  private readonly particleGeometry = new THREE.BufferGeometry();
  private readonly particleMaterial = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.34,
    map: createParticleTexture(),
    alphaTest: 0.01,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly particles: THREE.Points;
  private particleLife = 0;
  private readonly trailCount = 24;
  private readonly trailPositions: Float32Array;
  private readonly trailGeometry = new THREE.BufferGeometry();
  private readonly trailMaterial = new THREE.PointsMaterial({
    color: 0x8ee7ff,
    size: 0.28,
    map: createParticleTexture(),
    alphaTest: 0.01,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly trail: THREE.Points;

  constructor() {
    this.particlePositions = new Float32Array(this.particleCount * 3);
    this.particleVelocities = new Float32Array(this.particleCount * 3);
    this.particleGeometry.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    this.particles = new THREE.Points(this.particleGeometry, this.particleMaterial);
    this.particles.frustumCulled = false;
    this.particles.visible = false;
    this.trailPositions = new Float32Array(this.trailCount * 3);
    this.trailGeometry.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    this.trail = new THREE.Points(this.trailGeometry, this.trailMaterial);
    this.trail.frustumCulled = false;
    this.group.add(this.particles, this.trail);
  }

  burst(position: Vec3, color: number): void {
    this.particleLife = 1;
    this.particleMaterial.color.set(color);
    this.particleMaterial.opacity = 1;
    this.particles.visible = true;
    for (let index = 0; index < this.particleCount; index += 1) {
      const offset = index * 3;
      const angle = Math.random() * Math.PI * 2;
      const horizontalSpeed = 2 + Math.random() * 7;
      this.particlePositions[offset] = position.x;
      this.particlePositions[offset + 1] = position.y;
      this.particlePositions[offset + 2] = position.z;
      this.particleVelocities[offset] = Math.cos(angle) * horizontalSpeed;
      this.particleVelocities[offset + 1] = 3 + Math.random() * 7;
      this.particleVelocities[offset + 2] = Math.sin(angle) * horizontalSpeed;
    }
    this.particleGeometry.attributes.position.needsUpdate = true;
  }

  reset(position: Vec3): void {
    this.particleLife = 0;
    this.particles.visible = false;
    this.trailMaterial.opacity = 0;
    for (let index = 0; index < this.trailCount; index += 1) {
      const offset = index * 3;
      this.trailPositions[offset] = position.x;
      this.trailPositions[offset + 1] = position.y;
      this.trailPositions[offset + 2] = position.z;
    }
    this.trailGeometry.attributes.position.needsUpdate = true;
  }

  update(deltaSeconds: number, ballPosition: Vec3, ballSpeed: number, emitting: boolean): void {
    if (this.particleLife > 0) {
      this.particleLife = Math.max(0, this.particleLife - deltaSeconds * 1.15);
      this.particleMaterial.opacity = this.particleLife;
      for (let index = 0; index < this.particleCount; index += 1) {
        const offset = index * 3;
        this.particleVelocities[offset + 1] -= 12 * deltaSeconds;
        this.particlePositions[offset] += this.particleVelocities[offset] * deltaSeconds;
        this.particlePositions[offset + 1] += this.particleVelocities[offset + 1] * deltaSeconds;
        this.particlePositions[offset + 2] += this.particleVelocities[offset + 2] * deltaSeconds;
      }
      this.particleGeometry.attributes.position.needsUpdate = true;
      if (this.particleLife === 0) {
        this.particles.visible = false;
      }
    }

    if (emitting && ballSpeed > 10) {
      for (let index = this.trailCount - 1; index > 0; index -= 1) {
        const offset = index * 3;
        const previous = (index - 1) * 3;
        this.trailPositions[offset] = this.trailPositions[previous];
        this.trailPositions[offset + 1] = this.trailPositions[previous + 1];
        this.trailPositions[offset + 2] = this.trailPositions[previous + 2];
      }
      this.trailPositions[0] = ballPosition.x;
      this.trailPositions[1] = ballPosition.y;
      this.trailPositions[2] = ballPosition.z;
      this.trailMaterial.opacity = Math.min(0.5, ballSpeed / 55);
      this.trailGeometry.attributes.position.needsUpdate = true;
    } else {
      this.trailMaterial.opacity = Math.max(0, this.trailMaterial.opacity - deltaSeconds * 1.8);
    }
  }
}
