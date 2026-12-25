import {
  ARENA_HEIGHT,
  BALL_RADIUS,
  BOOST_PADS,
  CAR_CENTER_HEIGHT,
  CAR_COLLISION_RADIUS,
  FIELD_HALF_LENGTH,
  FIELD_HALF_WIDTH,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
} from './constants';
import type { BallState, CarState, ControlInput, Team, Vec3 } from './types';

export function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

export function normalizeAngle(angle: number): number {
  let normalized = angle;
  while (normalized > Math.PI) {
    normalized -= Math.PI * 2;
  }
  while (normalized < -Math.PI) {
    normalized += Math.PI * 2;
  }
  return normalized;
}

export function createCarState(x: number, z: number, heading: number): CarState {
  return {
    position: { x, y: 0, z },
    velocity: { x: 0, y: 0, z: 0 },
    heading,
    boost: 100,
    grounded: true,
  };
}

export function createBallState(): BallState {
  return {
    position: { x: 0, y: BALL_RADIUS + 0.15, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
  };
}

export function resetCar(car: CarState, x: number, z: number, heading: number): void {
  car.position.x = x;
  car.position.y = 0;
  car.position.z = z;
  car.velocity.x = 0;
  car.velocity.y = 0;
  car.velocity.z = 0;
  car.heading = heading;
  car.boost = 100;
  car.grounded = true;
}

export function resetBall(ball: BallState): void {
  ball.position.x = 0;
  ball.position.y = BALL_RADIUS + 0.15;
  ball.position.z = 0;
  ball.velocity.x = 0;
  ball.velocity.y = 0;
  ball.velocity.z = 0;
}

function forwardFromHeading(heading: number): Pick<Vec3, 'x' | 'z'> {
  return { x: Math.sin(heading), z: Math.cos(heading) };
}

function limitHorizontalSpeed(velocity: Vec3, maximum: number, deltaSeconds: number): void {
  const speed = Math.hypot(velocity.x, velocity.z);
  if (speed <= maximum) {
    return;
  }
  const reducedSpeed = Math.max(maximum, speed - 20 * deltaSeconds);
  const scale = reducedSpeed / speed;
  velocity.x *= scale;
  velocity.z *= scale;
}

export function updateCar(car: CarState, input: ControlInput, deltaSeconds: number): void {
  const throttle = clamp(input.throttle, -1, 1);
  const steer = clamp(input.steer, -1, 1);
  const initialForward = forwardFromHeading(car.heading);
  const initialForwardSpeed = car.velocity.x * initialForward.x + car.velocity.z * initialForward.z;
  const boosting = input.boost && throttle > 0 && car.boost > 0;
  const acceleration = throttle >= 0 ? 21 * throttle : 16 * throttle;

  car.velocity.x += initialForward.x * acceleration * deltaSeconds;
  car.velocity.z += initialForward.z * acceleration * deltaSeconds;

  if (boosting) {
    car.velocity.x += initialForward.x * 31 * deltaSeconds;
    car.velocity.z += initialForward.z * 31 * deltaSeconds;
    car.boost = Math.max(0, car.boost - 30 * deltaSeconds);
  } else {
    car.boost = Math.min(100, car.boost + 7 * deltaSeconds);
  }

  const steeringDirection = initialForwardSpeed < -0.5 ? -1 : 1;
  const steeringStrength = clamp(Math.abs(initialForwardSpeed) / 3, 0, 1);
  const steeringGrip = car.grounded ? 1 : 0.35;
  car.heading = normalizeAngle(
    car.heading + steer * 2.65 * deltaSeconds * steeringStrength * steeringDirection * steeringGrip,
  );

  const forward = forwardFromHeading(car.heading);
  const right = { x: Math.cos(car.heading), z: -Math.sin(car.heading) };
  const forwardSpeed = car.velocity.x * forward.x + car.velocity.z * forward.z;
  let lateralSpeed = car.velocity.x * right.x + car.velocity.z * right.z;
  lateralSpeed *= Math.exp(-(car.grounded ? 7.5 : 0.45) * deltaSeconds);
  car.velocity.x = forward.x * forwardSpeed + right.x * lateralSpeed;
  car.velocity.z = forward.z * forwardSpeed + right.z * lateralSpeed;

  const drag = car.grounded ? (Math.abs(throttle) > 0.05 ? 0.32 : 1.35) : 0.08;
  const dragFactor = Math.exp(-drag * deltaSeconds);
  car.velocity.x *= dragFactor;
  car.velocity.z *= dragFactor;
  limitHorizontalSpeed(car.velocity, boosting ? 28 : throttle < 0 ? 10 : 19, deltaSeconds);

  if (input.jump && car.grounded) {
    car.velocity.y = 9.4;
    car.grounded = false;
  }

  car.velocity.y -= 24 * deltaSeconds;
  car.position.x += car.velocity.x * deltaSeconds;
  car.position.y += car.velocity.y * deltaSeconds;
  car.position.z += car.velocity.z * deltaSeconds;

  if (car.position.y <= 0) {
    car.position.y = 0;
    car.velocity.y = 0;
    car.grounded = true;
  }

  const horizontalLimit = FIELD_HALF_WIDTH - CAR_COLLISION_RADIUS;
  if (Math.abs(car.position.x) > horizontalLimit) {
    car.position.x = Math.sign(car.position.x) * horizontalLimit;
    car.velocity.x *= -0.25;
  }

  const lengthLimit = FIELD_HALF_LENGTH - CAR_COLLISION_RADIUS;
  if (Math.abs(car.position.z) > lengthLimit) {
    car.position.z = Math.sign(car.position.z) * lengthLimit;
    car.velocity.z *= -0.25;
  }
}

export function updateBall(ball: BallState, deltaSeconds: number): void {
  ball.velocity.y -= 24 * deltaSeconds;
  const airDrag = Math.exp(-0.08 * deltaSeconds);
  ball.velocity.x *= airDrag;
  ball.velocity.z *= airDrag;
  ball.position.x += ball.velocity.x * deltaSeconds;
  ball.position.y += ball.velocity.y * deltaSeconds;
  ball.position.z += ball.velocity.z * deltaSeconds;

  if (ball.position.y < BALL_RADIUS) {
    ball.position.y = BALL_RADIUS;
    if (ball.velocity.y < 0) {
      ball.velocity.y = Math.abs(ball.velocity.y) < 1.4 ? 0 : -ball.velocity.y * 0.72;
    }
    const groundFriction = Math.exp(-0.85 * deltaSeconds);
    ball.velocity.x *= groundFriction;
    ball.velocity.z *= groundFriction;
  }

  const ceilingLimit = ARENA_HEIGHT - BALL_RADIUS;
  if (ball.position.y > ceilingLimit) {
    ball.position.y = ceilingLimit;
    ball.velocity.y = -Math.abs(ball.velocity.y) * 0.65;
  }

  const widthLimit = FIELD_HALF_WIDTH - BALL_RADIUS;
  if (Math.abs(ball.position.x) > widthLimit && Math.abs(ball.position.z) < FIELD_HALF_LENGTH) {
    ball.position.x = Math.sign(ball.position.x) * widthLimit;
    ball.velocity.x = -ball.velocity.x * 0.82;
  }

  const inGoalMouth =
    Math.abs(ball.position.x) < GOAL_HALF_WIDTH - BALL_RADIUS * 0.15 &&
    ball.position.y < GOAL_HEIGHT - BALL_RADIUS * 0.1;
  const endLimit = FIELD_HALF_LENGTH - BALL_RADIUS;

  if (Math.abs(ball.position.z) > endLimit) {
    if (inGoalMouth) {
      const netLimit = FIELD_HALF_LENGTH + GOAL_DEPTH - BALL_RADIUS;
      if (Math.abs(ball.position.z) > netLimit) {
        ball.position.z = Math.sign(ball.position.z) * netLimit;
        ball.velocity.z = -ball.velocity.z * 0.35;
      }
      const netWidthLimit = GOAL_HALF_WIDTH - BALL_RADIUS;
      if (Math.abs(ball.position.x) > netWidthLimit) {
        ball.position.x = Math.sign(ball.position.x) * netWidthLimit;
        ball.velocity.x = -ball.velocity.x * 0.55;
      }
      if (Math.abs(ball.position.z) > FIELD_HALF_LENGTH && ball.position.y > GOAL_HEIGHT - BALL_RADIUS) {
        ball.position.y = GOAL_HEIGHT - BALL_RADIUS;
        ball.velocity.y = -Math.abs(ball.velocity.y) * 0.4;
      }
    } else {
      ball.position.z = Math.sign(ball.position.z) * endLimit;
      ball.velocity.z = -ball.velocity.z * 0.82;
    }
  }

  const speed = Math.hypot(ball.velocity.x, ball.velocity.y, ball.velocity.z);
  if (speed > 42) {
    const scale = 42 / speed;
    ball.velocity.x *= scale;
    ball.velocity.y *= scale;
    ball.velocity.z *= scale;
  }
}

export function detectGoal(ball: BallState): Team | null {
  const inMouth =
    Math.abs(ball.position.x) < GOAL_HALF_WIDTH &&
    ball.position.y < GOAL_HEIGHT &&
    ball.position.y > 0;
  if (!inMouth) {
    return null;
  }
  const goalLine = FIELD_HALF_LENGTH + BALL_RADIUS * 0.55;
  if (ball.position.z < -goalLine) {
    return 'player';
  }
  if (ball.position.z > goalLine) {
    return 'ai';
  }
  return null;
}

export function resolveCarBallCollision(car: CarState, ball: BallState): boolean {
  const center = {
    x: car.position.x,
    y: car.position.y + CAR_CENTER_HEIGHT,
    z: car.position.z,
  };
  const difference = {
    x: ball.position.x - center.x,
    y: ball.position.y - center.y,
    z: ball.position.z - center.z,
  };
  const minimumDistance = BALL_RADIUS + CAR_COLLISION_RADIUS;
  const distanceSquared = difference.x ** 2 + difference.y ** 2 + difference.z ** 2;
  if (distanceSquared >= minimumDistance ** 2) {
    return false;
  }

  let distance = Math.sqrt(distanceSquared);
  let normal = { ...difference };
  if (distance < 0.0001) {
    const forward = forwardFromHeading(car.heading);
    normal = { x: forward.x, y: 0.25, z: forward.z };
    distance = 1;
  }
  normal.x /= distance;
  normal.y /= distance;
  normal.z /= distance;

  const normalLength = Math.hypot(normal.x, normal.y, normal.z);
  normal.x /= normalLength;
  normal.y /= normalLength;
  normal.z /= normalLength;

  const overlap = minimumDistance - Math.sqrt(distanceSquared);
  ball.position.x += normal.x * overlap;
  ball.position.y += normal.y * overlap;
  ball.position.z += normal.z * overlap;

  const relativeVelocity = {
    x: ball.velocity.x - car.velocity.x,
    y: ball.velocity.y - car.velocity.y,
    z: ball.velocity.z - car.velocity.z,
  };
  const normalSpeed =
    relativeVelocity.x * normal.x + relativeVelocity.y * normal.y + relativeVelocity.z * normal.z;
  if (normalSpeed < 0) {
    const impulse = -(1 + 0.88) * normalSpeed;
    ball.velocity.x += normal.x * impulse;
    ball.velocity.y += normal.y * impulse;
    ball.velocity.z += normal.z * impulse;
  }
  return true;
}

export function resolveCarCollision(first: CarState, second: CarState): boolean {
  const difference = {
    x: second.position.x - first.position.x,
    z: second.position.z - first.position.z,
  };
  const minimumDistance = CAR_COLLISION_RADIUS * 2;
  const distanceSquared = difference.x ** 2 + difference.z ** 2;
  if (distanceSquared >= minimumDistance ** 2) {
    return false;
  }

  let distance = Math.sqrt(distanceSquared);
  let normal = { ...difference };
  if (distance < 0.0001) {
    normal = { x: 1, z: 0 };
    distance = 1;
  }
  normal.x /= distance;
  normal.z /= distance;

  const overlap = minimumDistance - Math.sqrt(distanceSquared);
  first.position.x -= normal.x * overlap * 0.5;
  first.position.z -= normal.z * overlap * 0.5;
  second.position.x += normal.x * overlap * 0.5;
  second.position.z += normal.z * overlap * 0.5;

  const relativeSpeed =
    (second.velocity.x - first.velocity.x) * normal.x +
    (second.velocity.z - first.velocity.z) * normal.z;
  if (relativeSpeed < 0) {
    const impulse = -(1 + 0.35) * relativeSpeed * 0.5;
    first.velocity.x -= normal.x * impulse;
    first.velocity.z -= normal.z * impulse;
    second.velocity.x += normal.x * impulse;
    second.velocity.z += normal.z * impulse;
  }
  return true;
}

export function getAiInput(car: CarState, ball: BallState): ControlInput {
  const distanceToBall = Math.hypot(ball.position.x - car.position.x, ball.position.z - car.position.z);
  const behindBall = car.position.z <= ball.position.z - 0.8;
  const side = car.position.x >= ball.position.x ? 1 : -1;
  const target = behindBall
    ? { x: ball.position.x, z: ball.position.z }
    : {
        x: clamp(ball.position.x + side * 3.5, -FIELD_HALF_WIDTH + 2, FIELD_HALF_WIDTH - 2),
        z: clamp(ball.position.z - 4.5, -FIELD_HALF_LENGTH + 2, FIELD_HALF_LENGTH - 2),
      };
  const difference = { x: target.x - car.position.x, z: target.z - car.position.z };
  const targetDistance = Math.hypot(difference.x, difference.z);
  const desiredHeading = Math.atan2(difference.x, difference.z);
  const headingDifference = normalizeAngle(desiredHeading - car.heading);
  const absoluteDifference = Math.abs(headingDifference);
  const throttle =
    absoluteDifference > 1.7
      ? 0.32
      : absoluteDifference > 0.75
        ? 0.55
        : clamp(targetDistance / 3, 0.45, 1);

  return {
    throttle,
    steer: clamp(headingDifference * 2.1, -1, 1),
    boost: behindBall && absoluteDifference < 0.16 && distanceToBall > 7 && car.boost > 15,
    jump: ball.position.y > 1.8 && distanceToBall < 4.5 && car.grounded,
  };
}

function tryCollectBoostPad(car: CarState, padIndex: number, timers: number[]): boolean {
  const pad = BOOST_PADS[padIndex];
  const radius = pad.large ? 1.5 : 1.05;
  const distance = Math.hypot(car.position.x - pad.x, car.position.z - pad.z);
  if (!car.grounded || distance > radius || car.boost >= 99.5) {
    return false;
  }
  car.boost = pad.large ? 100 : Math.min(100, car.boost + 35);
  timers[padIndex] = pad.large ? 6 : 4;
  return true;
}

export function updateBoostPads(first: CarState, second: CarState, timers: number[], deltaSeconds: number): void {
  for (let index = 0; index < timers.length; index += 1) {
    timers[index] = Math.max(0, timers[index] - deltaSeconds);
  }
  for (let index = 0; index < BOOST_PADS.length; index += 1) {
    if (timers[index] <= 0) {
      tryCollectBoostPad(first, index, timers) || tryCollectBoostPad(second, index, timers);
    }
  }
}
