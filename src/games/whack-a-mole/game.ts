import { canvasFont, recordScore, theme, type CarnivalGame } from '../../carnival';

const { width: WIDTH, height: HEIGHT } = theme.canvas;

export const ROUND_SECONDS = 30;
export const POINTS_PER_WHACK = 10;
export const COLUMNS = 3;
export const ROWS = 3;
export const HOLE_RADIUS = 46;
/** Seconds between pop-ups at the start of the round, and at the very end. */
export const SPAWN_INTERVAL = { start: 1.0, end: 0.35 } as const;
/** Seconds a mole stays up at the start of the round, and at the very end. */
export const UP_TIME = { start: 1.3, end: 0.6 } as const;
const BONK_SECONDS = 0.3;

export interface Hole {
  x: number;
  y: number;
}

export interface Mole {
  /** Index into HOLES. */
  hole: number;
  /** Seconds before it drops back down. */
  timeLeft: number;
}

export interface Bonk {
  hole: number;
  age: number;
}

export interface WhackAMoleState {
  moles: Mole[];
  bonks: Bonk[];
  /** Seconds since the round started. */
  elapsed: number;
  /** Seconds until the next mole pops up. */
  nextSpawn: number;
  score: number;
  phase: 'playing' | 'over';
}

export const HOLES: readonly Hole[] = Array.from({ length: ROWS * COLUMNS }, (_, i) => ({
  x: (WIDTH / COLUMNS) * ((i % COLUMNS) + 0.5),
  y: 140 + Math.floor(i / COLUMNS) * 120,
}));

export function createState(): WhackAMoleState {
  return { moles: [], bonks: [], elapsed: 0, nextSpawn: 0.5, score: 0, phase: 'playing' };
}

/** How far through the round we are, from 0 at the start to 1 at the end. */
function progress(elapsed: number): number {
  return Math.min(Math.max(elapsed / ROUND_SECONDS, 0), 1);
}

/** Moles pop up more often as the round goes on. */
export function spawnInterval(elapsed: number): number {
  const t = progress(elapsed);
  return SPAWN_INTERVAL.start + (SPAWN_INTERVAL.end - SPAWN_INTERVAL.start) * t;
}

/** Moles stay up for less time as the round goes on. */
export function upTime(elapsed: number): number {
  const t = progress(elapsed);
  return UP_TIME.start + (UP_TIME.end - UP_TIME.start) * t;
}

/** The hole under a point, or undefined if the point misses every hole. */
export function holeAt(x: number, y: number): number | undefined {
  const index = HOLES.findIndex((hole) => Math.hypot(x - hole.x, y - hole.y) <= HOLE_RADIUS);
  return index === -1 ? undefined : index;
}

/** Whacks at a point. Returns true if it hit a mole that was up. */
export function whack(state: WhackAMoleState, x: number, y: number): boolean {
  if (state.phase !== 'playing') return false;
  const hole = holeAt(x, y);
  const mole = state.moles.find((m) => m.hole === hole);
  if (!mole) return false;
  state.moles = state.moles.filter((m) => m !== mole);
  state.bonks.push({ hole: mole.hole, age: 0 });
  state.score += POINTS_PER_WHACK;
  return true;
}

/**
 * Advances the game by `dt` seconds. `random` returns a number in [0, 1) and
 * picks which empty hole the next mole pops out of.
 */
export function step(state: WhackAMoleState, dt: number, random: () => number = Math.random): void {
  if (state.phase !== 'playing') return;

  state.elapsed += dt;
  if (state.elapsed >= ROUND_SECONDS) {
    state.elapsed = ROUND_SECONDS;
    state.moles = [];
    state.phase = 'over';
    return;
  }

  for (const mole of state.moles) mole.timeLeft -= dt;
  state.moles = state.moles.filter((m) => m.timeLeft > 0);

  for (const bonk of state.bonks) bonk.age += dt;
  state.bonks = state.bonks.filter((b) => b.age < BONK_SECONDS);

  state.nextSpawn -= dt;
  if (state.nextSpawn <= 0) {
    state.nextSpawn += spawnInterval(state.elapsed);
    const empty = HOLES.map((_, i) => i).filter((i) => !state.moles.some((m) => m.hole === i));
    if (empty.length > 0) {
      const hole = empty[Math.floor(random() * empty.length)];
      state.moles.push({ hole, timeLeft: upTime(state.elapsed) });
    }
  }
}

function draw(ctx: CanvasRenderingContext2D, state: WhackAMoleState) {
  const { colors } = theme;

  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Booth awning.
  const stripe = WIDTH / 16;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? colors.stripeA : colors.stripeB;
    ctx.fillRect(i * stripe, 0, stripe, 40);
  }

  HOLES.forEach((hole, i) => {
    ctx.fillStyle = colors.wood;
    ctx.beginPath();
    ctx.ellipse(hole.x, hole.y + 20, HOLE_RADIUS, HOLE_RADIUS * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    const mole = state.moles.find((m) => m.hole === i);
    if (mole) {
      ctx.fillStyle = colors.muted;
      ctx.beginPath();
      ctx.arc(hole.x, hole.y, HOLE_RADIUS * 0.7, Math.PI, 0);
      ctx.lineTo(hole.x + HOLE_RADIUS * 0.7, hole.y + 20);
      ctx.lineTo(hole.x - HOLE_RADIUS * 0.7, hole.y + 20);
      ctx.fill();
      ctx.fillStyle = colors.background;
      ctx.beginPath();
      ctx.arc(hole.x - 11, hole.y - 8, 4, 0, Math.PI * 2);
      ctx.arc(hole.x + 11, hole.y - 8, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colors.stripeA;
      ctx.beginPath();
      ctx.arc(hole.x, hole.y + 2, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // The front lip of the hole, so the mole looks like it rises out of it.
    ctx.fillStyle = colors.surface;
    ctx.fillRect(hole.x - HOLE_RADIUS, hole.y + 20, HOLE_RADIUS * 2, 12);
  });

  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 3;
  for (const bonk of state.bonks) {
    const hole = HOLES[bonk.hole];
    ctx.globalAlpha = 1 - bonk.age / BONK_SECONDS;
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, 20 + bonk.age * 120, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body', 'bold');
  ctx.textAlign = 'left';
  ctx.fillText(`Score ${state.score}`, 16, HEIGHT - 20);
  ctx.textAlign = 'right';
  ctx.fillText(`Time ${Math.ceil(ROUND_SECONDS - state.elapsed)}`, WIDTH - 16, HEIGHT - 20);

  if (state.phase === 'over') {
    ctx.fillStyle = colors.background;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.accent;
    ctx.font = canvasFont('title', 'bold');
    ctx.fillText(`Time's up! You scored ${state.score}`, WIDTH / 2, HEIGHT / 2);
    ctx.fillStyle = colors.text;
    ctx.font = canvasFont('body');
    ctx.fillText('Click to play again', WIDTH / 2, HEIGHT / 2 + 40);
  }
}

export const whackAMole: CarnivalGame = {
  id: 'whack-a-mole',
  name: 'Whack-a-Mole',
  description:
    'Whack the moles before they duck back down. They get quicker as the clock runs out.',

  start(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    let state = createState();
    let scoreRecorded = false;

    const onDown = (event: PointerEvent) => {
      if (state.phase === 'over') {
        state = createState();
        scoreRecorded = false;
        return;
      }
      const rect = canvas.getBoundingClientRect();
      whack(
        state,
        ((event.clientX - rect.left) / rect.width) * WIDTH,
        ((event.clientY - rect.top) / rect.height) * HEIGHT,
      );
    };
    canvas.addEventListener('pointerdown', onDown);

    let frame = 0;
    let last = performance.now();
    const loop = (time: number) => {
      // Cap the step so a background tab doesn't skip the whole round.
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      step(state, dt);
      if (state.phase === 'over' && !scoreRecorded) {
        recordScore(whackAMole.id, state.score);
        scoreRecorded = true;
      }
      draw(ctx, state);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointerdown', onDown);
    };
  },
};

export default whackAMole;
