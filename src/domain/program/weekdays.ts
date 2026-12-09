/** Small weekday helpers shared by the generator and the (lightweight) plan-answers adjustment. 0 = Sunday. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const circDist = (a: number, b: number) => {
  const d = Math.abs(a - b) % 7;
  return Math.min(d, 7 - d);
};
export const orderKey = (days: number[]) => [...days].sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b));
export const sortWeekdays = orderKey;

export function consecutivePairs(days: number[]): [number, number][] {
  const set = new Set(days);
  if (set.size >= 7) return [...set].map((d) => [d, (d + 1) % 7] as [number, number]);
  return orderKey([...set])
    .filter((d) => set.has((d + 1) % 7))
    .map((d) => [d, (d + 1) % 7] as [number, number]);
}

export function subsets(items: number[], k: number): number[][] {
  const out: number[][] = [];
  const rec = (start: number, acc: number[]) => {
    if (acc.length === k) {
      out.push([...acc]);
      return;
    }
    for (let i = start; i < items.length; i++) rec(i + 1, [...acc, items[i]]);
  };
  rec(0, []);
  return out;
}
