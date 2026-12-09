import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TipSwatch } from '@/features/progress/charts';

describe('chart tooltip swatches (Workshop PR 3 review P3)', () => {
  it('draws a patterned bar fill as an SVG swatch in that series colour, never a CSS url() background', () => {
    const html = renderToStaticMarkup(createElement(TipSwatch, { paint: 'url(#he-series-r1-2)' }));
    expect(html).toContain('<svg');
    expect(html).toContain('data-swatch="2"');
    expect(html).toContain('var(--c-chart-3)');
    expect(html).not.toContain('background');
  });
  it('keeps a plain colour as a square', () => {
    const html = renderToStaticMarkup(createElement(TipSwatch, { paint: '#a93623' }));
    expect(html).toContain('data-swatch="plain"');
    expect(html).toContain('background:#a93623');
  });
});
