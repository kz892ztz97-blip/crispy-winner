import type { Team } from './types';

export interface Scores {
  player: number;
  ai: number;
}

export function formatTime(seconds: number): string {
  const wholeSeconds = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(wholeSeconds / 60);
  const remainder = wholeSeconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${remainder.toString().padStart(2, '0')}`;
}

export function advanceClock(timeRemaining: number, deltaSeconds: number): number {
  return Math.max(0, timeRemaining - Math.max(0, deltaSeconds));
}

export function getWinner(scores: Scores): Team | 'draw' {
  if (scores.player === scores.ai) {
    return 'draw';
  }
  return scores.player > scores.ai ? 'player' : 'ai';
}
