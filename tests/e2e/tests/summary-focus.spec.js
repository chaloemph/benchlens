// The keyboard focus survives a Summary re-render for every block, not only the board (summary/index.js).

import { test, expect, pickComparisons, sidesQuery } from './helpers.js';

const focusedIn = (page, slot) => page.evaluate((id) => {
  const a = document.activeElement;
  const el = document.getElementById(id);
  return a && el.contains(a) ? [...el.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')].indexOf(a) : -1;
}, slot);

test('summary: focus returns to the same control after a re-render, in blocks other than the board', async ({ page, request }) => {
  const [cmp] = await pickComparisons(request);
  await page.goto(`?view=summary&${sidesQuery(cmp)}`);
  await expect(page.locator('#sum-verdicts details.sum-table')).toBeAttached();
  await expect(page.locator('#sum-stability svg.sum-stab-chart')).toBeVisible();
  const rerender = async () => {
    await page.evaluate(() => window.dispatchEvent(new Event('statechange')));
    await page.waitForFunction(() => document.querySelector('#sum-verdicts details.sum-table').dataset.seen !== '1');
  };

  // a "Show as table" summary (verdicts) and a chart point (stability): neither has an id
  const summary = page.locator('#sum-verdicts details.sum-table > summary');
  await summary.focus();
  const at = await focusedIn(page, 'sum-verdicts');
  expect(at).toBeGreaterThanOrEqual(0);
  await page.locator('#sum-verdicts details.sum-table').evaluate((d) => { d.dataset.seen = '1'; });
  await rerender();
  await expect.poll(() => focusedIn(page, 'sum-verdicts')).toBe(at);
  await expect(summary).toBeFocused();

  const dot = page.locator('#sum-stability svg.sum-stab-chart [tabindex="0"]').first();
  if (await dot.count()) {
    await dot.focus();
    const dotAt = await focusedIn(page, 'sum-stability');
    await page.locator('#sum-verdicts details.sum-table').evaluate((d) => { d.dataset.seen = '1'; });
    await rerender();
    await expect.poll(() => focusedIn(page, 'sum-stability')).toBe(dotAt);
  }

  // the user moved on to the navigation: a re-render does not pull the focus back
  await page.locator('nav a[data-view="runs"]').focus();
  await page.locator('#sum-verdicts details.sum-table').evaluate((d) => { d.dataset.seen = '1'; });
  await rerender();
  await expect(page.locator('nav a[data-view="runs"]')).toBeFocused();
});
