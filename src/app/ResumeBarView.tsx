import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import type { WorkoutSession } from '@/domain/types';
import { formatDuration } from '@/lib/dates';
import { useChromeHeight } from '@/lib/chrome';
import { workoutDisplayName } from '@/features/program/parts';
import { useT } from '@/i18n';

/**
 * The persistent "Resume workout" bar above the tab bar. It measures itself into --chrome-resume (src/lib/chrome.ts),
 * and shows the session name like Today does (workoutDisplayName: generated names localized, user-edited names verbatim).
 */
export default function ResumeBarView({ active, onOpen }: { active: WorkoutSession; onOpen: () => void }) {
  const { t } = useT();
  const ref = useChromeHeight<HTMLDivElement>('resume');
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const elapsed = ((active.pausedAt ?? now) - active.startedAt - active.pausedTotalMs) / 1000;
  return (
    <div ref={ref} data-testid="resume-bar" className="fixed inset-x-0 bottom-[var(--chrome-tabbar)] z-40 px-3 pb-2">
      <button onClick={onOpen} className="mx-auto max-w-2xl w-full flex items-center gap-3 rounded-xl ember-fill px-4 min-h-14 shadow-lg">
        <Play className="size-5" aria-hidden />
        <span className="font-semibold flex-1 text-left truncate">{t('nav.resume', { name: workoutDisplayName(active) })}</span>
        <span className="tabular text-sm font-medium">{active.pausedAt ? t('nav.paused') : formatDuration(elapsed)}</span>
      </button>
    </div>
  );
}
