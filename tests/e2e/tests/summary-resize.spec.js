// Summary charts redraw when the width of their container changes (one shared helper, summary/common.js
// watchWidth): the SVG of the stability and verdicts blocks is as wide as its box at every viewport width.

import { test, expect, pickComparisons, sidesQuery } from './helpers.js';

// A redraw replaces the SVG, so the one the locator found can be detached by the time it is read: then the
// result is NaN (a poll tries again) instead of an error.
const svgWidth = (page, sel) => page.locator(sel).first().evaluate((svg) => ({
  attr: svg.isConnected ? Number(svg.getAttribute('width')) : NaN,
  box: svg.parentElement ? svg.parentElement.getBoundingClientRect().width : NaN,
  view: Number(svg.getAttribute('viewBox').split(' ')[2]),
}));
/** svgWidth of an attached SVG (polls past a redraw in progress). */
async function attachedWidth(page, sel) {
  let n;
  await expect.poll(async () => (n = await svgWidth(page, sel)).box).not.toBeNaN();
  return n;
}

test('summary: stability and verdicts charts follow the viewport width', async ({ page, request }) => {
  const [cmp] = await pickComparisons(request);
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.goto(`?view=summary&${sidesQuery(cmp)}`);
  const stab = '#sum-stability svg.sum-stab-chart';
  const verd = '#sum-verdicts .sum-verdicts-side svg';
  await expect(page.locator(stab)).toBeVisible();
  await expect(page.locator(verd).first()).toBeVisible();
  const wide = { stab: await attachedWidth(page, stab), verd: await attachedWidth(page, verd) };

  await page.setViewportSize({ width: 520, height: 900 });
  await expect.poll(async () => (await svgWidth(page, stab)).attr, { message: 'stability redraws narrower' }).toBeLessThan(wide.stab.attr);
  await expect.poll(async () => (await svgWidth(page, verd)).attr, { message: 'verdicts redraw narrower' }).toBeLessThan(wide.verd.attr);
  for (const sel of [stab, verd]) {
    const n = await attachedWidth(page, sel);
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
