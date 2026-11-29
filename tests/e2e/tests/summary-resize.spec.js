// Summary charts redraw when the width of their container changes (one shared helper, summary/common.js
// watchWidth): the SVG of the stability and verdicts blocks is as wide as its box at every viewport width.

import { test, expect, pickComparisons, sidesQuery } from './helpers.js';

const svgWidth = (page, sel) => page.locator(sel).evaluate((svg) => ({
  attr: Number(svg.getAttribute('width')),
  box: svg.parentElement.getBoundingClientRect().width,
  view: Number(svg.getAttribute('viewBox').split(' ')[2]),
}));

test('summary: stability and verdicts charts follow the viewport width', async ({ page, request }) => {
  const [cmp] = await pickComparisons(request);
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto(`?view=summary&${sidesQuery(cmp)}`);
  const stab = '#sum-stability svg.sum-stab-chart';
  const verd = '#sum-verdicts .sum-verdicts-side svg';
  await expect(page.locator(stab)).toBeVisible();
  await expect(page.locator(verd).first()).toBeVisible();
  const wide = { stab: await svgWidth(page, stab), verd: await svgWidth(page, verd) };

  await page.setViewportSize({ width: 520, height: 900 });
  await expect.poll(async () => (await svgWidth(page, stab)).attr, { message: 'stability redraws narrower' }).toBeLessThan(wide.stab.attr);
  await expect.poll(async () => (await svgWidth(page, verd)).attr, { message: 'verdicts redraw narrower' }).toBeLessThan(wide.verd.attr);
  for (const sel of [stab, verd]) {
    const n = await svgWidth(page, sel);
    expect(n.view).toBe(n.attr);                 // drawn for this width, not scaled down from the old one
    expect(n.attr).toBeLessThanOrEqual(Math.ceil(n.box));
  }

  await page.setViewportSize({ width: 1100, height: 900 });
  await expect.poll(async () => (await svgWidth(page, stab)).attr).toBe(wide.stab.attr);
  await expect.poll(async () => (await svgWidth(page, verd)).attr).toBe(wide.verd.attr);
});

test('summary: leaving the view stops the redraws and the charts are back on return', async ({ page, request }) => {
  const [cmp] = await pickComparisons(request);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto(`?view=summary&${sidesQuery(cmp)}`);
  await expect(page.locator('#sum-stability svg.sum-stab-chart')).toBeVisible();
  await page.click('nav a[data-view="compare"]');
  await expect(page.locator('#view-compare')).toBeVisible();
  await page.setViewportSize({ width: 700, height: 900 });
  await page.waitForTimeout(400);
  await page.click('nav a[data-view="summary"]');
  await expect(page.locator('#sum-stability svg.sum-stab-chart')).toBeVisible();
  expect(errors).toEqual([]);
});

test('summary: a focused chart point keeps the focus when its chart redraws for a new width', async ({ page, request }) => {
  const [cmp] = await pickComparisons(request);
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto(`?view=summary&${sidesQuery(cmp)}`);
  const stab = '#sum-stability svg.sum-stab-chart';
  await expect(page.locator(stab)).toBeVisible();
  const dots = page.locator(`${stab} [tabindex="0"]`);
  test.skip(await dots.count() < 2, 'no stability points to focus in these sides');
  await dots.nth(1).focus();
  const before = Number(await page.locator(stab).getAttribute('width'));
  await page.setViewportSize({ width: 600, height: 900 });
  await expect.poll(async () => Number(await page.locator(stab).getAttribute('width'))).toBeLessThan(before);
  await expect(dots.nth(1)).toBeFocused();
});
