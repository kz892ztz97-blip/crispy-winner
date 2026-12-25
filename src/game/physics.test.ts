import { describe, expect, it } from 'vitest';
import { BALL_RADIUS, BOOST_PADS, FIELD_HALF_LENGTH, FIELD_HALF_WIDTH, FIXED_TIME_STEP, TARGET_FPS } from './constants';
import { advanceClock, formatTime, getWinner } from './match';
import {
  createBallState,
  createCarState,
  detectGoal,
  getAiInput,
  resolveCarBallCollision,
  updateBall,
  updateBoostPads,
  updateCar,
} from './physics';

const neutralInput = { throttle: 0, steer: 0, boost: false, jump: false };

describe('car physics', () => {
  it('accélère dans la direction de la voiture', () => {
    const car = createCarState(0, 0, 0);
    updateCar(car, { ...neutralInput, throttle: 1 }, 1 / 60);
    expect(car.velocity.z).toBeGreaterThan(0);
    expect(car.position.z).toBeGreaterThan(0);
  });

  it('consomme et recharge le nitro', () => {
    const car = createCarState(0, 0, 0);
    updateCar(car, { ...neutralInput, throttle: 1, boost: true }, 0.5);
    expect(car.boost).toBeLessThan(100);
    const remainingBoost = car.boost;
    updateCar(car, neutralInput, 0.5);
    expect(car.boost).toBeGreaterThan(remainingBoost);
  });

  it('tourne seulement lorsque la voiture roule', () => {
    const stationary = createCarState(0, 0, 0);
    updateCar(stationary, { ...neutralInput, steer: 1 }, 1 / 60);
    expect(stationary.heading).toBe(0);

    const moving = createCarState(0, 0, 0);
    moving.velocity.z = 8;
    updateCar(moving, { ...neutralInput, steer: 1 }, 1 / 60);
    expect(moving.heading).toBeGreaterThan(0);
  });

  it('saute puis retombe au sol', () => {
    const car = createCarState(0, 0, 0);
    updateCar(car, { ...neutralInput, jump: true }, 1 / 60);
    expect(car.grounded).toBe(false);
    expect(car.position.y).toBeGreaterThan(0);
    for (let index = 0; index < 120; index += 1) {
      updateCar(car, neutralInput, 1 / 60);
    }
    expect(car.grounded).toBe(true);
    expect(car.position.y).toBe(0);
  });
});

describe('ball physics', () => {
  it('rebondit contre les parois latérales', () => {
    const ball = createBallState();
    ball.position.x = FIELD_HALF_WIDTH - BALL_RADIUS + 0.1;
    ball.velocity.x = 8;
    updateBall(ball, 1 / 60);
    expect(ball.position.x).toBeLessThanOrEqual(FIELD_HALF_WIDTH - BALL_RADIUS);
    expect(ball.velocity.x).toBeLessThan(0);
  });

  it('détecte un but dans chaque camp', () => {
    const ball = createBallState();
    ball.position.z = -FIELD_HALF_LENGTH - 1;
    expect(detectGoal(ball)).toBe('player');
    ball.position.z = FIELD_HALF_LENGTH + 1;
    expect(detectGoal(ball)).toBe('ai');
  });

  it('ignore une sortie large du but', () => {
    const ball = createBallState();
    ball.position.x = 8;
    ball.position.z = -FIELD_HALF_LENGTH - 1;
    expect(detectGoal(ball)).toBeNull();
  });

  it('reçoit une impulsion lors d’un contact avec une voiture', () => {
    const car = createCarState(0, 0, 0);
    car.velocity.z = 10;
    const ball = createBallState();
    ball.position.x = 0;
    ball.position.y = 0.75;
    ball.position.z = 2;
    expect(resolveCarBallCollision(car, ball)).toBe(true);
    expect(ball.velocity.z).toBeGreaterThan(10);
  });
});

describe('AI and match', () => {
  it('oriente l’IA vers le ballon', () => {
    const car = createCarState(0, -10, 0);
    const ball = createBallState();
    ball.position.x = 4;
    ball.position.z = 0;
    const input = getAiInput(car, ball);
    expect(input.steer).toBeGreaterThan(0);
    expect(input.throttle).toBeGreaterThan(0);
  });

  it('utilise une cible de rendu et une physique à 120 Hz', () => {
    expect(TARGET_FPS).toBe(120);
    expect(FIXED_TIME_STEP).toBe(1 / 120);
  });

  it('formate le chrono et calcule le vainqueur', () => {
    expect(formatTime(120)).toBe('02:00');
    expect(formatTime(61.2)).toBe('01:02');
    expect(advanceClock(2, 3)).toBe(0);
    expect(getWinner({ player: 2, ai: 1 })).toBe('player');
    expect(getWinner({ player: 1, ai: 2 })).toBe('ai');
    expect(getWinner({ player: 1, ai: 1 })).toBe('draw');
  });
});

describe('boost pads', () => {
  it('recharge le nitro puis déclenche le respawn', () => {
    const pad = BOOST_PADS[2];
    const first = createCarState(pad.x, pad.z, 0);
    const second = createCarState(0, 20, 0);
    const timers = BOOST_PADS.map(() => 0);
    first.boost = 20;
    updateBoostPads(first, second, timers, 1 / 60);
    expect(first.boost).toBe(55);
    expect(timers[2]).toBeGreaterThan(0);
    updateBoostPads(first, second, timers, 1 / 60);
    expect(first.boost).toBe(55);
    first.position.x = 0;
    first.position.z = 0;
    updateBoostPads(first, second, timers, 5);
    expect(timers[2]).toBe(0);
  });
});
