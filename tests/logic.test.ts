import { describe, expect, it } from 'vitest';
import { applyMove, canMove, createLevel, difficulty, isSolved } from '../src/logic';

describe('rules', () => {
  it('only moves onto an empty box or the same part', () => {
    const board = [[0, 1], [1], [0], [], [2, 2, 2, 2]];
    expect(canMove(board, 0, 1)).toBe(true);
    expect(canMove(board, 0, 2)).toBe(false);
    expect(canMove(board, 0, 3)).toBe(true);
    expect(canMove(board, 0, 4)).toBe(false);
  });
});

describe('difficulty', () => {
  it('stays easy for levels 1-2, then steps up and never gets easier', () => {
    expect(difficulty(1)).toEqual(difficulty(2));
    expect(difficulty(2).tier).toBe(0);
    expect(difficulty(3).tier).toBe(1);
    expect(difficulty(3).types).toBeGreaterThan(difficulty(2).types);
    let last = difficulty(1);
    for (let level = 2; level <= 60; level++) {
      const d = difficulty(level);
      expect(d.types).toBeGreaterThanOrEqual(last.types);
      expect(d.empties).toBeLessThanOrEqual(last.empties);
      expect(d.moveFactor).toBeLessThanOrEqual(last.moveFactor);
      expect(d.candidates).toBeGreaterThanOrEqual(last.candidates);
      expect(d.types + d.empties).toBeLessThanOrEqual(8); // fits on screen
      last = d;
    }
  });
});

describe('levels', () => {
  it('can be won within the move limit, quickly enough', () => {
    let slowest = 0;
    const lengths: number[] = [];
    for (let level = 1; level <= 45; level++) {
      const started = performance.now();
      const { board, solution, moveLimit } = createLevel(level);
      slowest = Math.max(slowest, performance.now() - started);
      lengths.push(moveLimit);
      let current = board;
      for (const move of solution) {
        expect(canMove(current, ...move)).toBe(true);
        current = applyMove(current, move);
      }
      expect(isSolved(current)).toBe(true);
      expect(solution.length).toBeLessThanOrEqual(moveLimit);
    }
    console.log('move limits by level:', lengths.join(' '));
    console.log('slowest level (ms):', Math.round(slowest));
    expect(slowest).toBeLessThan(3000);
  }, 120000);
});
