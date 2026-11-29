// The Stability sentence (leadText of web/js/summary/stability.js): which side it names as least stable.

import test from 'node:test';
import assert from 'node:assert/strict';

// pct1 formats with d3.format('.1f'), which writes Number#toFixed; enough of d3 for the sentence
globalThis.window ??= {};
window.d3 ??= { format: (spec) => { assert.equal(spec, '.1f'); return (v) => v.toFixed(1); } };
const { leadText } = await import('../../web/js/summary/stability.js');

const side = (label, cv, overall, isBase = false) => ({ label, cv, overall, isBase });
const secs = ['cpu', 'disk'];

test('leadText names the side with the highest overall CV and its noisiest section', () => {
  const t = leadText([side('b', { cpu: 1, disk: 2 }, 1.5, true), side('x', { cpu: 9, disk: 3 }, 6)], secs);
  assert.equal(t, 'x is the least stable overall (median CV 6.0%); its noisiest section is CPU (9.0%).');
});

test('leadText adds the noisiest cell when it belongs to another side', () => {
  const t = leadText([side('b', { cpu: 20, disk: 1 }, 1, true), side('x', { cpu: 5, disk: 4 }, 4.5)], secs);
  assert.equal(t, 'x is the least stable overall (median CV 4.5%); its noisiest section is CPU (5.0%). Noisiest single cell: b (baseline) in CPU, median CV 20.0%.');
});

test('leadText: sides equal at the one decimal shown are tied, not ranked on a hidden digit', () => {
  const t = leadText([side('b', { cpu: 1 }, 1, true), side('x', { cpu: 4.04 }, 4.04), side('y', { cpu: 4.02 }, 4.02)], ['cpu']);
  assert.equal(t, 'x and y are tied as the least stable overall (median CV 4.0%). Noisiest single cell: x in CPU, median CV 4.0%.');
  // 4.05 is 4.0499... in binary: toFixed (and so pct1) writes 4.0, so it ties with 4.0
  const u = leadText([side('x', { cpu: 4.05 }, 4.05), side('y', { cpu: 4 }, 4)], ['cpu']);
  assert.match(u, /^x and y are tied/);
  const v = leadText([side('x', { cpu: 4.1 }, 4.1), side('y', { cpu: 4 }, 4)], ['cpu']);
  assert.match(v, /^x is the least stable/);
});

test('leadText without overall figures falls back to the noisiest cell; without any CV says so', () => {
  assert.equal(leadText([side('x', { cpu: 3 }, null)], ['cpu']), 'Noisiest: x in CPU, median CV 3.0%.');
  assert.match(leadText([side('x', { cpu: null }, null)], ['cpu']), /no stability data/);
});
