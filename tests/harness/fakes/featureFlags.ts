/** Harness: the real flags, plus a per-device override (localStorage 'harness.flags', JSON) so e2e can show five tabs. */
import * as real from '../../../src/config/featureFlags';
export * from '../../../src/config/featureFlags';

export function isFeatureEnabled(flag: real.FeatureFlag): boolean {
  try {
    const o = JSON.parse(localStorage.getItem('harness.flags') ?? '{}') as Partial<real.FeatureFlags>;
    if (typeof o[flag] === 'boolean') return o[flag];
  } catch { /* fall through */ }
  return real.isFeatureEnabled(flag);
}
