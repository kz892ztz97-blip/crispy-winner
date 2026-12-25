import './style.css';
import { RocketGame } from './game/Game';
import type { HudSnapshot } from './game/Game';
import { formatTime } from './game/match';
import type { Scores } from './game/match';
import type { Team } from './game/types';

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Élément introuvable: ${id}`);
  }
  return element as T;
}

const container = getElement<HTMLDivElement>('game-container');
const startScreen = getElement<HTMLElement>('start-screen');
const pauseScreen = getElement<HTMLElement>('pause-screen');
const endScreen = getElement<HTMLElement>('end-screen');
const goalAnnouncement = getElement<HTMLDivElement>('goal-announcement');
const goalTeam = getElement<HTMLSpanElement>('goal-team');
const playerScore = getElement<HTMLElement>('player-score');
const aiScore = getElement<HTMLElement>('ai-score');
const matchTime = getElement<HTMLElement>('match-time');
const speedValue = getElement<HTMLElement>('speed-value');
const boostValue = getElement<HTMLElement>('boost-value');
const boostFill = getElement<HTMLDivElement>('boost-fill');
const endTitle = getElement<HTMLElement>('end-title');
const endScore = getElement<HTMLElement>('end-score');
let goalTimeout = 0;

function hideScreens(): void {
  startScreen.classList.remove('visible');
  pauseScreen.classList.remove('visible');
  endScreen.classList.remove('visible');
  goalAnnouncement.classList.remove('visible');
  window.clearTimeout(goalTimeout);
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

function updateHud(snapshot: HudSnapshot): void {
  playerScore.textContent = snapshot.scores.player.toString();
  aiScore.textContent = snapshot.scores.ai.toString();
  matchTime.textContent = formatTime(snapshot.timeRemaining);
  speedValue.textContent = snapshot.speed.toString();
  boostValue.textContent = snapshot.boost.toString();
  boostFill.style.transform = `scaleX(${snapshot.boost / 100})`;
  boostFill.classList.toggle('low', snapshot.boost < 20);
}

function showGoal(team: Team): void {
  goalTeam.textContent = team === 'player' ? 'VOUS MARQUEZ' : 'L’IA MARQUE';
  goalTeam.dataset.team = team;
  goalAnnouncement.classList.remove('visible');
  void goalAnnouncement.offsetWidth;
  goalAnnouncement.classList.add('visible');
  window.clearTimeout(goalTimeout);
  goalTimeout = window.setTimeout(() => goalAnnouncement.classList.remove('visible'), 1600);
}

function showEnd(winner: Team | 'draw', scores: Scores): void {
  endTitle.textContent = winner === 'draw' ? 'ÉGALITÉ' : winner === 'player' ? 'VICTOIRE' : 'DÉFAITE';
  endTitle.dataset.outcome = winner;
  endScore.textContent = `${scores.player} — ${scores.ai}`;
  endScreen.classList.add('visible');
}

const game = new RocketGame(container, {
  onHud: updateHud,
  onStart: hideScreens,
  onGoal: showGoal,
  onEnd: showEnd,
  onPauseChange: (paused) => pauseScreen.classList.toggle('visible', paused),
});

getElement<HTMLButtonElement>('start-button').addEventListener('click', () => game.start());
getElement<HTMLButtonElement>('replay-button').addEventListener('click', () => game.start());
getElement<HTMLButtonElement>('pause-restart-button').addEventListener('click', () => game.start());
getElement<HTMLButtonElement>('resume-button').addEventListener('click', () => game.resume());
getElement<HTMLButtonElement>('pause-button').addEventListener('click', () => game.togglePause());

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-control]')) {
  const code = button.dataset.control;
  if (!code) {
    continue;
  }
  const release = (): void => {
    game.setControl(code, false);
    button.classList.remove('active');
  };
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    game.setControl(code, true);
    button.classList.add('active');
  });
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
}

document.querySelector('.touch-controls')?.addEventListener('contextmenu', (event) => event.preventDefault());
window.addEventListener('beforeunload', () => game.destroy(), { once: true });
