export const FIELD_HALF_WIDTH = 15;
export const FIELD_HALF_LENGTH = 22;
export const GOAL_HALF_WIDTH = 5;
export const GOAL_HEIGHT = 4.5;
export const GOAL_DEPTH = 3;
export const ARENA_HEIGHT = 9;
export const BALL_RADIUS = 1.05;
export const CAR_COLLISION_RADIUS = 1.4;
export const CAR_CENTER_HEIGHT = 0.75;
export const MATCH_DURATION = 120;
export const TARGET_FPS = 120;
export const FIXED_TIME_STEP = 1 / TARGET_FPS;

export const TEAM_COLORS = {
  player: 0x27c2ff,
  ai: 0xff7a45,
} as const;

export const BOOST_PADS = [
  { x: -10, z: 0, large: true },
  { x: 10, z: 0, large: true },
  { x: -7, z: -10, large: false },
  { x: 7, z: -10, large: false },
  { x: -7, z: 10, large: false },
  { x: 7, z: 10, large: false },
  { x: -11, z: -18, large: false },
  { x: 11, z: -18, large: false },
  { x: -11, z: 18, large: false },
  { x: 11, z: 18, large: false },
] as const;
