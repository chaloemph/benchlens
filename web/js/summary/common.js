// Shared by the Summary blocks: the block heading and the texts every block writes the same way (score, verdict
// counts, "incomplete", profile name), so one side reads the same in every block. No maths here (score.js).

import { h } from '../ui.js';
import { sectionName } from '../format.js';
import { PROFILES } from '../score.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** The heading of a block: the same element, level and class in every block. */
export const blockTitle = (text) => h('h2', { class: 'sum-title', text });

/** A score (summary) as text: one decimal, "no score" when there is none. */
export const fmtScore = (v) => (isNum(v) ? v.toFixed(1) : 'no score');

/** "better 23 · worse 37 · within noise 5" from `{better, worse, not_clear}`. */
export const countsText = (c) => `better ${c.better} · worse ${c.worse} · within noise ${c.not_clear}`;

/** "incomplete: no Web, Disk results" for the `incomplete` list of overallScore, or ''. */
export function incompleteText(incomplete) {
  return incomplete && incomplete.length ? 'incomplete: no ' + incomplete.map(sectionName).join(', ') + ' results' : '';
}

/** Name of a profile of weightsFor: "Balanced", "Database", ..., "Custom". */
export const profileName = (profile) => (Object.hasOwn(PROFILES, profile) ? PROFILES[profile].label : 'Custom');

// Redraw on width change. Charts are sized from the width of their box when drawn, so every chart block hands
// its box and a draw function to `watchWidth`; one ResizeObserver per box, debounced. `stopWatching` (called
// by index.js before each render, and by main.js when the view is left) disconnects all of them.
const watchers = new Set();
const RESIZE_DELAY = 120; // ms of quiet before a redraw
const RESIZE_STEP = 8;    // px: smaller changes are not worth a redraw

/** Call `draw()` again, debounced, whenever the width of `box` changes by 8 px or more. */
export function watchWidth(box, draw) {
  if (typeof ResizeObserver !== 'function') return;
  let width = box.clientWidth;
  let timer = null;
  const stop = () => { clearTimeout(timer); ro.disconnect(); watchers.delete(stop); };
  const ro = new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!box.isConnected) { stop(); return; }
      const w = box.clientWidth;
      if (w === 0 || Math.abs(w - width) < RESIZE_STEP) return; // hidden, or hardly changed
      width = w;
      // a redraw replaces the chart: a focused point (tabindex) gets the focus back at the same place
      const pts = () => [...box.querySelectorAll('[tabindex]')];
      const at = box.contains(document.activeElement) ? pts().indexOf(document.activeElement) : -1;
      draw();
      if (at >= 0 && document.activeElement === document.body) pts()[at]?.focus({ preventScroll: true });
    }, RESIZE_DELAY);
  });
  ro.observe(box);
  watchers.add(stop);
}

/** Disconnect every observer of `watchWidth` (a new render replaces the charts; the view was left). */
export function stopWatching() {
  for (const stop of [...watchers]) stop();
}
