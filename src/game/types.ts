export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CarState {
  position: Vec3;
  velocity: Vec3;
  heading: number;
  boost: number;
  grounded: boolean;
}

export interface BallState {
  position: Vec3;
  velocity: Vec3;
}

export interface ControlInput {
  throttle: number;
  steer: number;
  boost: boolean;
  jump: boolean;
}

export type Team = 'player' | 'ai';
