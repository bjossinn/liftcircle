/**
 * Lose fat (product owner, Workshop PR 4, 1.0.20): with 3+ picked days, 1 day (2 from 5 picked days) becomes an easy
 * activity day on non-adjacent days; lifting stays the core; other goals' plans are byte-for-byte what 1.0.19 built.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { EXERCISES } from '@/data/exercises';
import { consecutivePairs, fatLossEasyDays, generateProgram, planAnswers } from '@/domain/program/generator';
import { localizeGeneratedList } from '@/domain/program/localize';
import { defaultAnswers, withTrainingDays } from '@/features/onboarding/draft';
import { defaultAccountState } from '@/state/defaults';
import type { Experience, Goal, ProgramVersion } from '@/domain/types';
import GOLDEN from './fixtures/programGoldenPR4.json';

const DAYS: Record<number, number[]> = { 2: [1, 4], 3: [1, 3, 5], 5: [1, 2, 3, 5, 6], 7: [0, 1, 2, 3, 4, 5, 6] };
const answers = (goal: Goal, n: number, experience: Experience = 'intermediate') =>
  withTrainingDays({ ...defaultAnswers(defaultAccountState(), 'en-GB'), goal, experience }, DAYS[n]);
const gen = (goal: Goal, n: number, experience: Experience = 'intermediate') => generateProgram(answers(goal, n, experience), EXERCISES, { startDate: '2026-11-02' });
const kindOn = (v: ProgramVersion, kind: string) =>
  v.schedule.filter((s) => v.templates.find((t) => t.id === s.templateId)?.kind === kind).map((s) => s.weekday);
const nonLifting = (v: ProgramVersion) => v.schedule.filter((s) => v.templates.find((t) => t.id === s.templateId)?.kind !== 'lifting');

describe('lose fat: easy activity days', () => {
  it('2 days: both stay lifting days (too few to give one up)', () => {
    const v = gen('lose_fat', 2);
    expect(kindOn(v, 'lifting')).toEqual([1, 4]);
    expect(nonLifting(v)).toEqual([]);
  });

  it('3 days (Mon, Wed, Fri): Wednesday is easy cardio, Monday and Friday lift', () => {
    const v = gen('lose_fat', 3);
    expect(kindOn(v, 'lifting')).toEqual([1, 5]);
    expect(kindOn(v, 'cardio')).toEqual([3]);
    const easy = v.templates.find((t) => t.kind === 'cardio')!;
    expect(easy).toMatchObject({ id: 'act:cardio', name: 'Easy cardio', cardio: { activity: 'walk', intensity: 'easy' } });
    expect(easy.cardio!.notes).toMatch(/Brisk walk, bike or row/);
  });

  it('5 days: 2 non-adjacent easy days, 3 lifting; an experienced lifter gets one conditioning-intervals day', () => {
    const v = gen('lose_fat', 5);
    const easy = nonLifting(v).map((s) => s.weekday);
    expect(easy).toHaveLength(2);
    expect(consecutivePairs(easy)).toEqual([]);
    expect(kindOn(v, 'lifting')).toHaveLength(3);
    const ids = nonLifting(v).map((s) => s.templateId).sort();
    expect(ids).toEqual(['act:cardio', 'act:conditioning']);
  });

  it('5 days for someone new: both easy days are easy cardio (no intervals)', () => {
    const v = gen('lose_fat', 5, 'new');
    expect(nonLifting(v).map((s) => s.templateId)).toEqual(['act:cardio', 'act:cardio']);
  });

  it('7 days: 2 non-adjacent easy days, 5 lifting days', () => {
    const v = gen('lose_fat', 7);
    const easy = nonLifting(v).map((s) => s.weekday);
    expect(easy).toHaveLength(2);
    expect(consecutivePairs(easy)).toEqual([]);
    expect(kindOn(v, 'lifting')).toHaveLength(5);
    expect(v.schedule).toHaveLength(7);
  });

  it('the plan explains it (EN/IS), and the split is resolved for the lifting days that remain', () => {
    const v = gen('lose_fat', 3);
    expect(v.rationale.join('\n')).toContain('For fat loss, lifting stays the core (2 days) and 1 of your days is easy cardio');
    expect(localizeGeneratedList(v.rationale, 'is').join('\n')).toContain('Til að missa fitu eru styrktaræfingar kjarninn (2 dagar)');
    const pa = planAnswers(answers('lose_fat', 3));
    expect(pa.liftingDaysPerWeek).toBe(2);
    expect(pa.preferredLiftingWeekdays).toEqual([1, 5]);
  });

  it('applies only when every picked day would be lifting and no lifting weekdays were chosen', () => {
    const a = answers('lose_fat', 5);
    expect(fatLossEasyDays({ ...a, preferredLiftingWeekdays: [1, 2, 3] }, DAYS[5])).toEqual([]);
    expect(fatLossEasyDays({ ...a, liftingDaysPerWeek: 3 }, DAYS[5])).toEqual([]);
  });
});

describe('other goals are unchanged', () => {
  it('build_muscle, strength, general_fitness and endurance plans equal the 1.0.19 output (2, 3, 5, 7 days; new and intermediate)', () => {
    for (const goal of ['build_muscle', 'strength', 'general_fitness', 'endurance'] as Goal[])
      for (const experience of ['new', 'intermediate'] as Experience[])
        for (const n of [2, 3, 5, 7]) {
          const key = `${goal}/${experience}/${n}`;
          const a = answers(goal, n, experience);
          expect(planAnswers(a), key).toBe(a); // the very same answers object: nothing is adjusted
          const hash = createHash('sha256').update(JSON.stringify(gen(goal, n, experience))).digest('hex');
          expect(hash, key).toBe((GOLDEN as Record<string, string>)[key]);
        }
  });
});
