// @vitest-environment jsdom
/** Toasts (Workshop PR 4): an identical plain message already on screen is replaced, not stacked; others still stack. */
import { afterEach, expect, it } from 'vitest';
import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ToastProvider, useToast } from '@/components/toast';
import { LanguageProvider } from '@/i18n';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => act(() => root?.unmount()));

function Shower({ messages }: { messages: string[] }) {
  const toast = useToast();
  useEffect(() => messages.forEach((m) => toast.show(m)), []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

it('the same message three times shows once; a different one still stacks', async () => {
  const el = document.createElement('div');
  document.body.append(el);
  root = createRoot(el);
  await act(async () =>
    root!.render(createElement(LanguageProvider, { language: 'en', children: createElement(ToastProvider, null, createElement(Shower, { messages: ['Ready to work offline', 'Ready to work offline', 'Saved', 'Ready to work offline'] })) })),
  );
  const shown = [...el.querySelectorAll('[role="status"]')].map((e) => e.textContent?.replace('Dismiss', '').trim());
  expect(shown.filter((m) => m?.startsWith('Ready to work offline'))).toHaveLength(1);
  expect(shown.some((m) => m?.startsWith('Saved'))).toBe(true);
});
