import { describe, expect, it } from 'vitest';
import {
  HOLES,
  HOLE_RADIUS,
  POINTS_PER_WHACK,
  ROUND_SECONDS,
  UP_TIME,
  createState,
  holeAt,
  spawnInterval,
  step,
  upTime,
  whack,
} from './game';

describe('whack-a-mole', () => {
  it('starts with no moles, no score and a full clock', () => {
    const state = createState();
    expect(state.moles).toHaveLength(0);
    expect(state.score).toBe(0);
    expect(state.elapsed).toBe(0);
    expect(state.phase).toBe('playing');
  });

  it('has a grid of nine holes', () => {
    expect(HOLES).toHaveLength(9);
  });

  it('pops a mole up from an empty hole when the spawn timer runs out', () => {
    const state = createState();
    state.nextSpawn = 0.1;
    step(state, 0.2, () => 0);
    expect(state.moles).toEqual([{ hole: 0, timeLeft: upTime(state.elapsed) }]);
  });

  it('never pops two moles out of the same hole', () => {
    const state = createState();
    state.moles = [{ hole: 0, timeLeft: 5 }];
    state.nextSpawn = 0;
    step(state, 0.01, () => 0);
    expect(state.moles.map((m) => m.hole)).toEqual([0, 1]);
  });

  it('drops a mole back down when its time is up', () => {
    const state = createState();
    state.nextSpawn = 10;
    state.moles = [{ hole: 4, timeLeft: 0.5 }];
    step(state, 0.6);
    expect(state.moles).toHaveLength(0);
  });

  it('scores a whack on a mole that is up and knocks it down', () => {
    const state = createState();
    state.moles = [{ hole: 4, timeLeft: 1 }];
    expect(whack(state, HOLES[4].x, HOLES[4].y)).toBe(true);
    expect(state.score).toBe(POINTS_PER_WHACK);
    expect(state.moles).toHaveLength(0);
  });

  it('scores nothing for whacking an empty hole or the space between holes', () => {
    const state = createState();
    state.moles = [{ hole: 4, timeLeft: 1 }];
    expect(whack(state, HOLES[0].x, HOLES[0].y)).toBe(false);
    expect(whack(state, HOLES[4].x + HOLE_RADIUS + 5, HOLES[4].y)).toBe(false);
    expect(state.score).toBe(0);
    expect(state.moles).toHaveLength(1);
  });

  it('finds the hole under a point', () => {
    expect(holeAt(HOLES[7].x + 10, HOLES[7].y - 10)).toBe(7);
    expect(holeAt(0, 0)).toBeUndefined();
  });

  it('pops moles up more often, and for less time, as the round goes on', () => {
    expect(spawnInterval(ROUND_SECONDS)).toBeLessThan(spawnInterval(0));
    expect(spawnInterval(ROUND_SECONDS / 2)).toBeLessThan(spawnInterval(0));
    expect(upTime(0)).toBe(UP_TIME.start);
    expect(upTime(ROUND_SECONDS)).toBe(UP_TIME.end);
  });

  it('ends the round when the clock runs out, clearing the moles', () => {
    const state = createState();
    state.elapsed = ROUND_SECONDS - 0.01;
    state.moles = [{ hole: 2, timeLeft: 1 }];
    step(state, 0.05);
    expect(state.phase).toBe('over');
    expect(state.moles).toHaveLength(0);
  });

  it('ignores whacks after the round is over', () => {
    const state = createState();
    state.phase = 'over';
    state.moles = [{ hole: 4, timeLeft: 1 }];
    expect(whack(state, HOLES[4].x, HOLES[4].y)).toBe(false);
    expect(state.score).toBe(0);
  });
});
