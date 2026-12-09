/**
 * Suggested vs entered set values (product owner, Workshop PR 4): values the app fills in are marked `suggested` until
 * the person types them or completes the set; the logger shows them faint (tests/unit/designRefresh2 covers the UI).
 */
import { describe, expect, it } from 'vitest';
import * as ops from '@/domain/sessionOps';
import { markSuggested } from '@/domain/program/session';
import type { LoggedSet, WorkoutSession } from '@/domain/types';

const set = (id: string, v: Partial<LoggedSet> = {}): LoggedSet => ({ id, type: 'normal', weightKg: null, reps: null, completed: false, ...v });
const session = (sets: LoggedSet[]): WorkoutSession =>
  ({ id: 'w', createdAt: 0, updatedAt: 0, name: 'W', status: 'active', date: '2026-12-09', timeZone: 'UTC', startedAt: 0, pausedTotalMs: 0, exercises: [{ id: 'e', exerciseId: 'bench', order: 0, sets }] }) as WorkoutSession;
const sets = (s: WorkoutSession) => s.exercises[0].sets;

describe('suggested set values', () => {
  it('markSuggested marks exactly the pre-filled fields', () => {
    expect(markSuggested(set('a', { weightKg: 60, reps: 8 })).suggested).toEqual(['weight', 'reps']);
    expect(markSuggested(set('b', { durationSec: 30 })).suggested).toEqual(['duration']);
    expect(markSuggested(set('c')).suggested).toBeUndefined();
  });

  it('completing a set clears its suggestions; values carried to the next set are suggestions there', () => {
    const s0 = session([set('a', { weightKg: 60, reps: 8, suggested: ['weight', 'reps'] }), set('b')]);
    const { session: s1 } = ops.toggleSetComplete(s0, 'e', 'a', 1);
    expect(sets(s1)[0].suggested).toBeUndefined();
    expect(sets(s1)[1]).toMatchObject({ weightKg: 60, reps: 8, suggested: ['weight', 'reps'] });
  });

  it('Add set carries suggestions; Copy previous is the person’s choice (not a suggestion)', () => {
    const s0 = session([set('a', { weightKg: 60, reps: 8, completed: true }), set('b')]);
    const added = sets(ops.addSet(session([set('a', { weightKg: 60, reps: 8, completed: true })]), 'e')).at(-1)!;
    expect(added.suggested).toEqual(['weight', 'reps']);
    const copied = sets(ops.copyPreviousSet(s0, 'e', 'b'))[1];
    expect(copied).toMatchObject({ weightKg: 60, reps: 8 });
    expect(copied.suggested).toBeUndefined();
  });
});
