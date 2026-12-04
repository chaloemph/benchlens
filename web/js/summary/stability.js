// Summary block: Stability. A Cleveland dot chart: one row per section, one dot per side (the baseline
// included) at the median CV in %, lower is better, x from 0. A shaded band marks the median `noise` threshold of
// the section, so a dot inside it is as steady as the verdict rule's own noise. The CVs and the noise band come
// from score.js (ctx.scores.base / sides[].stability, ctx.scores.noise = medianNoise); this file only draws them. Sides whose CVs are all null were measured once and are listed,
// never drawn at 0.

import { h, clear, showTip, hideTip } from '../ui.js';
import { SECTIONS } from '../score.js';
import { sectionName, pct1 } from '../format.js';
import { tableFallback } from './table.js';
import { blockTitle, watchWidth, countsText as counts } from './common.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** The sides as chart series: baseline first, with `cv` per section, `overall` (the one median CV of the side) and whether it was measured once. */
export function seriesOf(scores) {
  const mk = (label, cv, sections, isBase, overall) => ({
    label, cv, sections, isBase, overall,
    measuredOnce: !SECTIONS.some((s) => isNum(cv[s])),
  });
  return [mk(scores.base.label, scores.base.stability, null, true, scores.base.cv),
    ...scores.sides.map((s) => mk(s.label, s.stability, s.sections, false, s.cv))];
}

const nameOf = (s) => s.label + (s.isBase ? ' (baseline)' : '');

// Sides are compared on the overall figure as the sentence shows it (one decimal, pct1), so two sides that read
// "4.0%" are named as tied rather than one of them winning on a digit nobody sees.
const shown = (v) => v.toFixed(1); // what d3.format(".1f") in pct1 writes

/**
 * The sentence above the chart. The least stable side is the one with the highest overall median CV (every side
 * tied at that figure, to the 0.1 shown, is named); it adds that side's noisiest section, and the noisiest single
 * cell of the chart when that is another one. `secs` are the sections drawn. Without any CV there is nothing to
 * compare.
 */
export function leadText(drawn, secs) {
  let top = null;
  for (const s of drawn) for (const sec of secs) if (isNum(s.cv[sec]) && (!top || s.cv[sec] > top.v)) top = { s, sec, v: s.cv[sec] };
  if (!top) return 'No side has repeated measurements, so there is no stability data to compare.';
  const cell = (c) => `${nameOf(c.s)} in ${sectionName(c.sec)}, median CV ${pct1(c.v)}`;
  const ranked = drawn.filter((s) => isNum(s.overall));
  const worst = ranked.length ? Math.max(...ranked.map((s) => s.overall)) : null;
  const least = ranked.filter((s) => shown(s.overall) === shown(worst));
  if (!least.length) return `Noisiest: ${cell(top)}.`;
  let text;
  if (least.length === 1) {
    const s = least[0];
    let own = null;
    for (const sec of secs) if (isNum(s.cv[sec]) && (!own || s.cv[sec] > own.v)) own = { sec, v: s.cv[sec] };
    text = `${nameOf(s)} is the least stable overall (median CV ${pct1(s.overall)})`;
    if (own) text += `; its noisiest section is ${sectionName(own.sec)} (${pct1(own.v)})`;
  } else {
    const names = least.map(nameOf);
    text = `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} are tied as the least stable overall (median CV ${pct1(worst)})`;
  }
  text += '.';
  if (!(least.length === 1 && least[0] === top.s)) text += ` Noisiest single cell: ${cell(top)}.`;
  return text;
}

/** Tooltip / table text of one dot. */
function describe(series, sec) {
  const parts = [pct1(series.cv[sec])];
  if (series.sections) {
    const s = series.sections[sec];
    parts.push(`${s.n} results`, counts(s.counts));
  }
  return parts;
}

const SYMBOLS = ['symbolCircle', 'symbolSquare', 'symbolTriangle', 'symbolCross', 'symbolStar', 'symbolWye'];
const symbolFor = (i) => (i === 0 ? 'symbolDiamond' : SYMBOLS[(i - 1) % SYMBOLS.length]);
const slotClass = (i) => (i === 0 ? 'sum-stab-base' : 'sum-stab-c' + ((i - 1) % 6));

export function render(el, ctx) {
  const d3 = window.d3;
  const { scores } = ctx;
  const series = seriesOf(scores);
  const noise = scores.noise;
  const drawn = series.filter((s) => !s.measuredOnce);
  const once = series.filter((s) => s.measuredOnce);
  const secs = SECTIONS.filter((sec) => drawn.some((s) => isNum(s.cv[sec])));

  const head = [blockTitle('Stability')];
  head.push(h('p', { class: 'sum-stab-lead', text: leadText(drawn, secs) }));
  head.push(h('p', { class: 'muted', text: 'Median CV (spread between repeated runs) of the results behind each section score; lower is steadier. Shaded band: median noise threshold of the section. Summary only, verdicts are unchanged.' }));
  const missing = SECTIONS.filter((sec) => !secs.includes(sec));
  if (secs.length && missing.length) {
    head.push(h('p', { class: 'muted sum-stab-missing', text: `Not shown: ${missing.map(sectionName).join(', ')}: no side has repeated measurements there (measured once), so there is no spread to show.` }));
  }
  clear(el, head);

  if (secs.length) {
    const lane = 15;
    const rowH = drawn.length * lane + 14;
    const wrap = h('div', { class: 'chart sum-stab-wrap' });
    el.append(wrap);
    const drawChart = () => {
      wrap.replaceChildren();
      const W = Math.max(280, wrap.clientWidth || 600);
      const svg = d3.select(wrap).append('svg').attr('class', 'sum-stab-chart').attr('role', 'img')
        .attr('aria-label', 'Median CV in percent per section and side, lower is steadier');
      const probe = svg.append('text').attr('class', 'lbl');
      let lw = 0;
      for (const sec of secs) { probe.text(sectionName(sec)); lw = Math.max(lw, probe.node().getComputedTextLength()); }
      probe.remove();
      const mg = { l: Math.min(Math.ceil(lw) + 12, Math.floor(W * 0.3)), r: 14, t: 8, b: 34 };
      const H = mg.t + secs.length * rowH + mg.b;
      svg.attr('viewBox', `0 0 ${W} ${H}`).attr('width', W).attr('height', H);
      const maxV = d3.max([...drawn.flatMap((s) => secs.map((sec) => s.cv[sec])), ...secs.map((sec) => noise[sec])].filter(isNum)) || 1;
      const x = d3.scaleLinear().domain([0, maxV * 1.08]).range([mg.l, W - mg.r]).nice();
      const ticks = Math.max(2, Math.floor((W - mg.l - mg.r) / 70));
      svg.append('g').attr('class', 'grid').selectAll('line').data(x.ticks(ticks)).join('line')
        .attr('x1', x).attr('x2', x).attr('y1', mg.t).attr('y2', H - mg.b);
      svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - mg.b})`)
        .call(d3.axisBottom(x).ticks(ticks).tickFormat((v) => v + '%')).call((g) => g.select('.domain').remove());
      svg.append('text').attr('class', 'lbl sum-stab-axis').attr('x', (mg.l + W - mg.r) / 2).attr('y', H - 4)
        .attr('text-anchor', 'middle').text('Median CV (%), lower is steadier');

      secs.forEach((sec, k) => {
        const top0 = mg.t + k * rowH;
        if (isNum(noise[sec])) {
          svg.append('rect').attr('class', 'sum-stab-band').attr('x', x(0)).attr('y', top0 + 1)
            .attr('width', Math.max(0, x(noise[sec]) - x(0))).attr('height', rowH - 2)
            .append('title').text(`${sectionName(sec)}: within noise up to ${pct1(noise[sec])}`);
          svg.append('line').attr('class', 'sum-stab-bandedge').attr('x1', x(noise[sec])).attr('x2', x(noise[sec]))
            .attr('y1', top0 + 1).attr('y2', top0 + rowH - 1);
        }
        svg.append('text').attr('class', 'lbl').attr('x', 0).attr('y', top0 + rowH / 2 + 4).text(sectionName(sec));
        svg.append('line').attr('class', 'sum-stab-sep').attr('x1', 0).attr('x2', W).attr('y1', top0 + rowH).attr('y2', top0 + rowH);
        drawn.forEach((s, i) => {
          if (!isNum(s.cv[sec])) return;
          const y = top0 + 7 + lane * i + lane / 2;
          const sym = d3.symbol(d3[symbolFor(series.indexOf(s))], 70);
          const text = `${s.label}${s.isBase ? ' (baseline)' : ''}: ${sectionName(sec)}, median CV ${describe(s, sec).join(', ')}`;
          const dot = svg.append('path').attr('class', 'sum-stab-dot ' + slotClass(series.indexOf(s)))
            .attr('d', sym()).attr('transform', `translate(${x(s.cv[sec])},${y})`)
            .attr('tabindex', 0).attr('role', 'img').attr('aria-label', text);
          const lines = [`${s.label}${s.isBase ? ' (baseline)' : ''}`, `${sectionName(sec)}: median CV ${pct1(s.cv[sec])}`, ...describe(s, sec).slice(1)];
          dot.on('mousemove', (ev) => showTip(ev, lines)).on('mouseleave', hideTip)
            .on('focus', (ev) => showTip(ev, lines)).on('blur', hideTip);
        });
      });
    };
    drawChart();
    watchWidth(wrap, drawChart);

    // legend: marker shape + line style as well as colour
    const legend = h('div', { class: 'legend sum-stab-legend' });
    series.forEach((s, i) => {
      if (s.measuredOnce) return;
      const sw = d3.create('svg').attr('width', 14).attr('height', 14).attr('viewBox', '-7 -7 14 14').attr('aria-hidden', 'true');
      sw.append('path').attr('class', 'sum-stab-dot ' + slotClass(i)).attr('d', d3.symbol(d3[symbolFor(i)], 60)());
      legend.append(h('span', {}, sw.node(), s.label + (s.isBase ? ' (baseline)' : '')));
    });
    const band = d3.create('svg').attr('width', 18).attr('height', 14).attr('aria-hidden', 'true');
    band.append('rect').attr('class', 'sum-stab-band').attr('x', 0).attr('y', 1).attr('width', 15).attr('height', 12);
    band.append('line').attr('class', 'sum-stab-bandedge').attr('x1', 15).attr('x2', 15).attr('y1', 1).attr('y2', 13);
    legend.append(h('span', {}, band.node(), 'within noise'));
    el.append(legend);
  }

  if (once.length) {
    el.append(h('ul', { class: 'sum-stab-once' }, ...once.map((s) =>
      h('li', { text: `${s.label}${s.isBase ? ' (baseline)' : ''}: measured once: no stability data` }))));
  }

  const cell = (s, sec) => {
    if (s.measuredOnce) return 'measured once';
    return isNum(s.cv[sec]) ? describe(s, sec).filter((_, i) => i !== 1).join(', ') : 'no data';
  };
  el.append(tableFallback({
    label: 'Median CV in percent per section and side',
    columns: ['Section', 'Noise band (median threshold)', ...series.map((s) => `${s.label}${s.isBase ? ' (baseline)' : ''}: median CV`)],
    rows: SECTIONS.map((sec) => [sectionName(sec), isNum(noise[sec]) ? pct1(noise[sec]) : 'no data', ...series.map((s) => cell(s, sec))]),
  }));
}
