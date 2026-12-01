import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Where Shell's app-wide banners (offline, storage health, update, sync status, guest import, demo) go on routes that
 * own the top safe-area inset (src/lib/chrome.ts → TOP_INSET_OWNERS). Those routes render <ShellBannerSlot /> right under
 * their sticky header, so a banner never sits in the notch and the inset is still applied only once. Elsewhere Shell
 * renders the banners at the top of the page as before.
 */
interface SlotApi {
  setSlot: (el: HTMLElement | null) => void;
  setOfflineShown: (shown: boolean) => void;
}
const SlotCtx = createContext<SlotApi>({ setSlot: () => undefined, setOfflineShown: () => undefined });

export function useBannerSlot() {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [offlineShown, setOfflineShown] = useState(false);
  return { slot, setSlot, offlineShown, setOfflineShown };
}

export function BannerSlotProvider({ setSlot, setOfflineShown, children }: SlotApi & { children?: ReactNode }) {
  return <SlotCtx.Provider value={{ setSlot, setOfflineShown }}>{children}</SlotCtx.Provider>;
}

/**
 * A screen that explains being offline itself (the Coach chat's status line says why sending is unavailable): while it's
 * mounted, Shell leaves out its own offline strip, so the notice appears once.
 */
export function useOwnOfflineNotice(active = true) {
  const { setOfflineShown } = useContext(SlotCtx);
  useEffect(() => {
    if (!active) return;
    setOfflineShown(true);
    return () => setOfflineShown(false);
  }, [active, setOfflineShown]);
}

/** The page's place for Shell's banners (under its own sticky header). */
export function ShellBannerSlot() {
  const { setSlot } = useContext(SlotCtx);
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    setSlot(el);
    return () => setSlot(null);
  }, [el, setSlot]);
  return <div ref={setEl} data-testid="shell-banner-slot" />;
}

/** Shell: the banners in the page's slot (owning routes), or nothing until the page has mounted its slot. */
export function InSlot({ slot, children }: { slot: HTMLElement | null; children: ReactNode }) {
  return slot ? createPortal(children, slot) : null;
}
