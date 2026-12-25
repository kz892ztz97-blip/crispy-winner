import { describe, expect, it } from 'vitest';
import {
  createBallState,
  createCarState,
  detectGoal,
  getAiInput,
  resolveCarBallCollision,
  resolveCarCollision,
  updateBall,
  updateCar,
} from './physics';
import type { Team } from './types';

describe('match simulation', () => {
  it('permet à l’IA de marquer contre un adversaire immobile', () => {
    const player = createCarState(0, 14, Math.PI);
    const ai = createCarState(0, -14, 0);
    const ball = createBallState();
    const neutralInput = { throttle: 0, steer: 0, boost: false, jump: false };
    let goal: Team | null = null;

    for (let index = 0; index < 1800 && goal === null; index += 1) {
      updateCar(player, neutralInput, 1 / 60);
      updateCar(ai, getAiInput(ai, ball), 1 / 60);
      resolveCarCollision(player, ai);
      updateBall(ball, 1 / 60);
      resolveCarBallCollision(player, ball);
      resolveCarBallCollision(ai, ball);
      goal = detectGoal(ball);
    }

    expect(goal).toBe('ai');
  });
});
