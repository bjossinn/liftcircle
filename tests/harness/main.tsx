/**
 * Coach harness entry (e2e only, see vite.config.ts): the real app (router, Shell, coach screens, Dexie) with scripted
 * AI and coaching fakes. `?seed=1` stores a plan, today's workout and nutrition targets and fills the conversation with
 * older messages plus one of each action card (workout, week, meal plan, recipes).
 */
import { useEffect, useState, type ReactNode } from 'react';
import { LucideProvider } from 'lucide-react';
import { createRoot } from 'react-dom/client';
import './harness.css';
import { AppProvider, useApp } from '../../src/state/app';
import { ToastProvider } from '../../src/components/toast';
import { AppRouter } from '../../src/app/routes';
import { ICON_STROKE } from '../../src/components/Icon';
import { saveRecord } from '../../src/db/repo';
import { EXERCISES } from '../../src/data/exercises';
import { RECIPES } from '../../src/data/recipes';
import { createProgram } from '../../src/domain/program/program';
import { toMealPlanSuggestion, toRecipeSuggestions } from '../../src/domain/nutrition/aiActions';
import { addDays, startOfWeek, todayISO } from '../../src/lib/dates';
import type { Program, ProgramVersion, WorkoutSession } from '../../src/domain/types';
import type { AiChatMessage } from '../../src/backend/ai';
import { harness } from './fakes/ai';

const q = new URLSearchParams(location.search);
const PLAN_ID = 'harness-plan';

function version(): ProgramVersion {
  return {
    version: 1, createdAt: Date.now(), reason: 'harness', weeks: 8, reviewWeek: 8, rationale: [], warnings: [],
    templates: [{
      id: 'tA', name: 'Full body A', focus: 'Full body', kind: 'lifting', estimatedMinutes: 45,
      exercises: EXERCISES.slice(0, 2).map((e, i) => ({ id: `s${i}`, exerciseId: e.id, sets: 3, repMin: 8, repMax: 12, targetRir: 2, restSec: 90, warmup: '', priority: 1, alternatives: [] })),
    }],
    schedule: [{ weekday: 1, templateId: 'tA' }, { weekday: 4, templateId: 'tA' }],
  };
}

function seedHistory(today: string, weekStartsOn: 0 | 1, proteinG: number) {
  const at = (i: number) => new Date(Date.now() - (60 - i) * 60_000).toISOString();
  const msgs: AiChatMessage[] = [];
  const msg = (role: 'user' | 'assistant', content: string, extra: Partial<AiChatMessage> = {}) =>
    msgs.push({ id: `seed-${msgs.length}`, role, content, createdAt: at(msgs.length), status: 'sent', proposalId: null, grounding: role === 'assistant' ? ['Training'] : [], ...extra });
  for (let i = 0; i < 8; i++) {
    msg('user', `Older question ${i + 1}: how should I warm up before squats on a heavy day?`);
    msg('assistant', `Older answer ${i + 1}. Start with **two light sets**, then build up in three jumps. Keep rest short between warm-up sets and save your effort for the work sets.`, i === 7 ? { why: 'You logged squats twice this week and rated the last session hard.' } : {});
  }
  const ws = startOfWeek(today, weekStartsOn);
  const we = addDays(ws, 6);
  msg('user', 'Can you make today’s workout shorter?');
  msg('assistant', 'Here is a shorter version of today’s workout.', {
    sessionAdjustment: { kind: 'session_adjustment', id: 'h-adj', sessionId: 'harness-w1', change: 'shorten', minutes: 30, estimatedMinutes: 25, removeSets: [], dropExercises: [{ sessionExerciseId: 'x1', name: EXERCISES[1].name }], summary: '', warnings: [] },
  });
  msg('user', 'I can only train once more this week.');
  msg('assistant', 'This keeps one more session this week.', {
    weekPlan: {
      kind: 'week_adjustment', id: 'h-wp', baseProgramId: PLAN_ID, baseVersion: 1, managedBy: 'self', weekStart: ws, weekEnd: we, targetSessions: 1, completed: [],
      sessions: [{ templateId: 'tA', name: 'Full body A', date: today < we ? addDays(today, 1) : today, plannedDate: today }], skipped: [], adjustments: [], warnings: [], summary: '',
    },
  });
  const lunch = RECIPES.find((r) => r.meal === 'lunch')!;
  msg('user', 'Plan my lunches.');
  msg('assistant', 'A lunch plan for this week.', {
    mealPlan: toMealPlanSuggestion({
      kind: 'meal_plan', id: 'h-mp', weekStart: ws, weekEnd: we, targets: { proteinG, kcal: null }, summary: '', warnings: [],
      days: [{ date: today, items: [{ slot: 'lunch', recipeId: lunch.id, name: lunch.name, servings: 1, extras: [] }] }],
    }),
  });
  msg('user', 'Any quick high-protein recipes?');
  msg('assistant', 'Two quick ideas.', { recipes: toRecipeSuggestions({ kind: 'recipe_suggestions', id: 'h-rc', recipes: RECIPES.slice(0, 2).map((r, i) => ({ id: r.id, perServing: { kcal: 420 + i * 60, protein_g: 32 + i * 4, carbs_g: 45, fat_g: 12 } })) }) });
  return msgs;
}

function Seeder({ children }: { children: ReactNode }) {
  const { db, accountReady, account, updateAccount } = useApp();
  const [ready, setReady] = useState(q.get('seed') !== '1');
  useEffect(() => {
    if (ready || !accountReady) return;
    void (async () => {
      const proteinG = 140;
      const today = todayISO(account.settings.timeZone);
      harness.history = seedHistory(today, account.settings.weekStart, proteinG);
      // The stored state is written once per device, so applied changes (and Undo) survive a reload of /coach?seed=1.
      if (await db.programs.get(PLAN_ID)) return setReady(true);
      await updateAccount((a) => ({ ...a, settings: { ...a.settings, nutritionEnabled: true }, nutrition: { ...a.nutrition, mode: 'protein_only', proteinG } }));
      const p: Program = { ...createProgram(null, version(), addDays(today, -14), 'My plan', 'manual'), id: PLAN_ID, active: true };
      for (const other of await db.programs.toArray()) if (other.id !== PLAN_ID && other.active) await saveRecord('programs', { ...other, active: false }, db);
      await saveRecord('programs', p, db);
      await saveRecord('sessions', { id: 'harness-w1', name: 'Full body A', status: 'active', date: today, startedAt: Date.now(), exercises: EXERCISES.slice(0, 2).map((e, i) => ({ id: `x${i}`, exerciseId: e.id, order: i, sets: [0, 1, 2].map((k) => ({ id: `x${i}-${k}`, type: 'normal', completed: false })) })), createdAt: Date.now(), updatedAt: Date.now() } as unknown as WorkoutSession, db);
      setReady(true);
    })();
  }, [ready, accountReady, account, db, updateAccount]);
  return ready ? <>{children}</> : null;
}

createRoot(document.getElementById('root')!).render(
  <LucideProvider strokeWidth={ICON_STROKE}>
    <ToastProvider>
      <AppProvider>
        <Seeder>
          <AppRouter />
        </Seeder>
      </AppProvider>
    </ToastProvider>
  </LucideProvider>,
);
