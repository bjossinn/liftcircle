import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { ScrollReset } from './ScrollReset';
import { BannerSlotProvider, InSlot, useBannerSlot } from './bannerSlot';
import { ownsTopInset, useChromeHeight, useKeyboardInsetVar, useKeyboardOpen } from '@/lib/chrome';
import { useLiveQuery } from 'dexie-react-hooks';
import { Dumbbell, Home, LineChart, MessageCircle, Users, WifiOff } from 'lucide-react';
import { useCoachingUnread } from '@/features/coaching/useCoachingUnread';
import clsx from 'clsx';
import { useApp } from '@/state/app';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { UpdateBanner } from '@/pwa/UpdateBanner';
import { HealthBanner, StorageHealthRunner, useHealth } from '@/pwa/HealthBanner';
import { SyncRunner, SyncStatusBanner } from '@/sync/SyncStatus';
import { PendingPostsRunner } from '@/social/pendingPosts';
import { AnalyticsRunner } from '@/analytics/analytics';
import { GuestImportPrompt } from '@/features/auth/GuestImportPrompt';
import { usePushScheduler } from '@/pwa/pushScheduler';
import { isFeatureEnabled, type FeatureFlag } from '@/config/featureFlags';
import { t as translate, useT, type MessageKey } from '@/i18n';

// The demo module bundles the program generator and the exercise catalogue to seed sample data;
// load it only when the demo is actually open so it stays out of the startup bundle.
// The Resume bar shows the localized session name, which needs the program text module: loaded only while a workout
// is active, so it stays out of the startup bundle.
const ResumeBarView = lazy(() => import('./ResumeBarView'));
const DemoBanner = lazy(() => import('@/features/settings/demo').then((m) => ({ default: m.DemoBanner })));

export interface MainTab {
  to: string;
  /** Display label in the current language. */
  label: string;
  labelKey: MessageKey;
  icon: typeof Home;
  end?: boolean;
  /** Only shown when this feature flag is on. */
  flag?: FeatureFlag;
  /** Other paths that belong to this tab (it stays highlighted there). */
  also?: RegExp;
}

/**
 * Four tabs: Today, Train, Coach, Progress (plus Feed when the socialFeed flag is on). Nutrition, Friends and Settings
 * are reached from Today (nutrition card / quick action) and Profile (header). The Coach tab opens the training
 * assistant; human coaching (/coaching…) belongs to the same tab.
 */
const ALL_TABS: Omit<MainTab, 'label'>[] = [
  { to: '/', labelKey: 'nav.today', icon: Home, end: true },
  { to: '/train', labelKey: 'nav.train', icon: Dumbbell },
  { to: '/coach', labelKey: 'nav.coach', icon: MessageCircle, also: /^\/coaching(\/|$)/ },
  { to: '/progress', labelKey: 'nav.progress', icon: LineChart },
  { to: '/feed', labelKey: 'nav.feed', icon: Users, flag: 'socialFeed' },
];

/** Main tabs, minus any whose feature flag is off (src/config/featureFlags.ts). */
export function mainTabs(): MainTab[] {
  return ALL_TABS.filter((t) => !t.flag || isFeatureEnabled(t.flag)).map((t) => ({ ...t, label: translate(t.labelKey) }));
}

/**
 * Break points for tab labels that are single long words, used only when the bar can't fit every whole word (see
 * TabBar: the five-tab Icelandic bar at 200 % on a 360 px phone). Then a word breaks only at these compound/syllable
 * boundaries, with a visible hyphen, never at an arbitrary letter.
 */
const TAB_BREAKS: Readonly<Record<string, string>> = {
  Framfarir: 'Fram\u00ADfarir',
  Fréttaveita: 'Frétta\u00ADveita',
  Æfingar: 'Æf\u00ADingar',
  Þjálfari: 'Þjálf\u00ADari',
};
export const tabLabelText = (label: string, tight = false): string => (tight && TAB_BREAKS[label]) || label;

/**
 * Whether the tab row can't fit every label's longest whole word (then it uses TAB_BREAKS). Checked before paint with
 * the plain labels, and again when the bar's width or the root text size changes, or the web font finishes loading.
 */
function useTightTabs(labels: string) {
  const ul = useRef<HTMLUListElement>(null);
  const [tight, setTight] = useState(false);
  const [probe, setProbe] = useState(0);
  useLayoutEffect(() => {
    const el = ul.current;
    if (!tight && el && el.scrollWidth > el.clientWidth + 1) setTight(true);
  }, [tight, probe, labels]);
  useEffect(() => {
    const el = ul.current;
    if (!el) return;
    let last = '';
    const recheck = () => {
      const key = `${el.clientWidth}|${getComputedStyle(document.documentElement).fontSize}`;
      if (key === last) return; // height-only changes (wrapping) don't need a new check
      last = key;
      setTight(false);
      setProbe((n) => n + 1);
    };
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(recheck);
    ro?.observe(el);
    void document.fonts?.ready.then(() => { last = ''; recheck(); });
    return () => ro?.disconnect();
  }, []);
  return { ul, tight };
}

/** Whether `tab` is the current tab for `pathname`. */
export function isTabActive(tab: Pick<MainTab, 'to' | 'end' | 'also'>, pathname: string): boolean {
  const own = tab.end ? pathname === tab.to : pathname === tab.to || pathname.startsWith(`${tab.to}/`);
  return own || !!tab.also?.test(pathname);
}

/** Routes that render full-screen without the tab bar. */
const FULLSCREEN = [/^\/train\/session\//, /^\/onboarding/, /^\/auth/, /^\/coaching\/messages\//, /^\/coaching\/ai$/];
/** The Coach tab's chat: its composer sits right above the tab bar, so no resume bar or extra bottom padding there. */
const CHAT_TAB = /^\/coach\/?$/;

export function Shell() {
  const { pathname } = useLocation();
  const { online, db } = useApp();
  const health = useHealth();
  const { t } = useT();
  const fullscreen = FULLSCREEN.some((r) => r.test(pathname));
  const chatTab = CHAT_TAB.test(pathname);
  // Layout contract (src/lib/chrome.ts): the top inset is applied once, by the route's own sticky header or by Shell.
  const ownTop = ownsTopInset(pathname);
  useKeyboardInsetVar();
  const keyboard = useKeyboardOpen();
  const { slot, setSlot, offlineShown, setOfflineShown } = useBannerSlot();
  const bannerNodes = (
    <>
      {!online && !offlineShown && (
        <div role="status" className="flex items-center justify-center gap-2 bg-surface-2 text-muted text-xs py-1.5">
          <WifiOff className="size-4" aria-hidden />
          {health.storage === 'unavailable' || health.storage === 'quota' ? t('nav.offline') : t('nav.offlineSaved')}
        </div>
      )}
      {db.isDemo && (
        <Suspense fallback={null}>
          <DemoBanner />
        </Suspense>
      )}
      <HealthBanner />
      <UpdateBanner />
      <SyncStatusBanner />
      <GuestImportPrompt />
    </>
  );
  // No first-launch theme picker: new users start on Match my phone and can change it in Settings → Appearance.
  return (
    <div className="min-h-dvh flex flex-col pl-safe pr-safe">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:p-2 focus:bg-surface">
        {t('nav.skipContent')}
      </a>
      {!ownTop && (
        <>
          <div className="pt-safe" data-testid="shell-top-inset" />
          {/* Status-bar scrim: once the spacer scrolls away, content (and sticky regions, `top-safe`) stays out of the notch. */}
          <div aria-hidden className="fixed top-0 inset-x-0 z-50 pt-safe bg-bg/95 pointer-events-none" />
        </>
      )}
      <ScrollReset />
      <SyncRunner />
      <StorageHealthRunner />
      <PendingPostsRunner />
      <AnalyticsRunner />
      <PushRunner />
      {ownTop ? <InSlot slot={slot}>{bannerNodes}</InSlot> : bannerNodes}
      <main
        id="main"
        tabIndex={-1}
        className={clsx('flex-1 focus:outline-none', !fullscreen && !chatTab && 'pb-[calc(var(--chrome-bottom)+1.5rem)]')}
      >
        <BannerSlotProvider setSlot={setSlot} setOfflineShown={setOfflineShown}>
          <Outlet />
        </BannerSlotProvider>
      </main>
      {/* Hidden while the on-screen keyboard is open, so a composer or field sits right on top of it. */}
      {!fullscreen && !chatTab && !keyboard && <ResumeBar />}
      {!fullscreen && !keyboard && <TabBar />}
    </div>
  );
}

/** Keeps this device's push subscription and scheduled reminders current (no-op unless push is on here). */
function PushRunner() {
  usePushScheduler();
  return null;
}

function TabBar() {
  const coachingUnread = useCoachingUnread();
  const { pathname } = useLocation();
  const { t: tr, tp } = useT();
  const tabs = mainTabs();
  const ref = useChromeHeight<HTMLElement>('tabbar');
  const { ul, tight } = useTightTabs(tabs.map((t) => t.label).join('|'));
  return (
    // Workshop tab bar: neutral opaque background, a top rule; the selected tab is accent ink with a 2 px indicator under
    // its label and aria-current (never colour alone). No pill behind the icon. Labels follow the text size (0.75rem, no cap)
    // and wrap only between words (two lines at most in practice); the bar measures its real height into --chrome-tabbar.
    // Tabs take equal shares, but a tab never gets narrower than its longest word (flex-basis 0, min-width auto), so at
    // large text a long label borrows width from short ones instead of breaking mid-word. If even that can't fit, the
    // row turns `tight` and long words may break at TAB_BREAKS. overflow-x-clip: while the web font is still loading
    // (wider fallback metrics) a frame of overflow must not widen the page.
    <nav ref={ref} aria-label={tr('nav.main')} data-testid="tab-bar" className="fixed bottom-0 inset-x-0 z-40 bg-bg border-t border-line pb-safe overflow-x-clip">
      <ul ref={ul} className="mx-auto max-w-2xl flex" data-tabs={tabs.length} data-tight={tight || undefined}>
        {tabs.map((t) => {
          const isActive = isTabActive(t, pathname);
          return (
            <li key={t.to} className="flex-1 basis-0">
              <Link
                to={t.to}
                aria-current={isActive ? 'page' : undefined}
                data-active={isActive || undefined}
                className={clsx('ease-ui flex flex-col items-center justify-center gap-0.5 min-w-0 min-h-14 pt-1.5 pb-1 px-[2px] text-[0.75rem] leading-4 text-center [overflow-wrap:normal] [word-break:normal] hyphens-manual font-medium', isActive ? 'text-accent' : 'text-muted hover:text-ink')}
              >
                <span className="relative flex items-center justify-center h-7 w-full max-w-12">
                  <t.icon className="size-6" aria-hidden />
                  {t.to === '/coach' && coachingUnread > 0 && <span className="absolute top-0 right-2 size-2 rounded-full bg-ember" aria-hidden />}
                </span>
                <span className="relative pb-1.5 max-w-full" data-testid="tab-label">
                  {tabLabelText(tr(t.labelKey), tight)}
                  {/* The selected indicator: a 2 px accent-ink bar under the label; it fades in (styles.css → .tab-bounce). */}
                  {isActive && <span data-testid="tab-indicator" className="tab-bounce absolute left-1/2 -translate-x-1/2 bottom-0 h-0.5 w-8 bg-accent" aria-hidden />}
                </span>
                {t.to === '/coach' && coachingUnread > 0 && <span className="sr-only">{tp('nav.unread', coachingUnread)}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Persistent "Resume workout" action while a session is active (the bar itself loads only when there is one). */
function ResumeBar() {
  const { db } = useApp();
  const nav = useNavigate();
  const active = useLiveQuery(() => db.sessions.where('status').equals('active').filter((s) => !s.deletedAt).first(), [db]);
  if (!active) return null;
  return (
    <Suspense fallback={null}>
      <ResumeBarView active={active} onOpen={() => nav(`/train/session/${active.id}`)} />
    </Suspense>
  );
}
