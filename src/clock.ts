// Simulation seconds per real second at normal speed.
export const PACE = 0.7;
export const seconds = (time: number, speed = 1) => time / (PACE * speed);
export const perSecond = (rate: number) => rate * PACE;
