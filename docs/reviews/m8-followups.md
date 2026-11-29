# Review: M8 follow-ups F33, F35 to F39 (after 0.2.0)

Reviewer: L. Integration branch `integration/m8-followups`, from main dcb7898 (the 0.2.0 release, pull request
#17). Both task branches start from the release commit bed44d2 (the same tree as dcb7898). They were merged with
`--no-ff`, FA first (2824442), then FB (093250d). Neither merge had a conflict. The two overlaps merged as
expected:

- `board.js`: FB removed the board's own focus code and FA changed the weight inputs.
- `stability.js`: FB wrapped the chart in `drawChart` and FA changed the sentence above it.

The merged files keep both changes.

| Branch | Commit | What |
|---|---|---|
| `m8/f-a-stability-weights` | 7ae3777 | F33: `overallStability()` in score.js, `scoresFor` carries `base.cv` / `sides[i].cv`, `leadText()` in stability.js names the least stable side overall with its noisiest section; score_check.py recomputes it |
| | 88f7e39 | F36: weight inputs `min 0, step 0.5`, no max; `checkWeights` takes any finite number from 0; contract and guide |
| `m8/f-b-blocks-export` | 1c4c7ff | F35: `watchWidth` / `stopWatching` in `summary/common.js` (one debounced ResizeObserver per chart box) used by price, scaling, stability and verdicts; `main.js` calls `leaveSummary()` |
| | 3e6cd77 | F37: focus restore for every block in `summary/index.js`; F38: `#sum-export-html` reuses Compare's `syncExport`, `GET /api/export.html` takes optional `profile` and `w`, `offline.js` applies them; F39: a link to a view the export does not carry opens `views[0]` |

Seven commits from L follow (listed under "Fixes"). Verdict: **accepted with fixes**.

## Checklist

- **No change in `crates/rules`, `compare.rs`, WASM, golden files: yes.** `git diff main` is empty for
  `crates/rules`, `crates/core/src/compare.rs`, `crates/wasm`, `web/wasm` and `tests/golden`.
  `scripts/test-wasm.sh` matches 336 verdicts in 6 pairs.
- **API change: one, and it is additive.** `GET /api/export.html` gained two optional query parameters. No
  response shape changed for existing callers (see F38).
- **All score maths in `score.js`: yes.** `overallStability` is in score.js. Picking the highest figure and
  the ties in `leadText` is wording, not maths.
- **`textContent` only: yes.** The new sentence, button and status line use `text` / `textContent`. Labels in
  the sentence come from the comparison as plain text.
- **Docs describe the code: yes, after fixes.** Contract (overall stability, weights), guide (Summary export,
  resize, focus, weights, the F39 fallback), api.md (the two parameters), web/README.md.

## F33: overall stability per side

- **Maths: right.**
  - A compared side takes the median of `cv_value` over `usedRows` (`cross_arch == false`, `base > 0`,
    `value > 0`), nulls skipped. These are the rows of the per-section stability.
  - The baseline collects the used rows of every compared side by metric id, first one wins, and takes the
    median of `cv_base`. This is exactly how `baseStability` counts each metric once.
  - `null` when no CV is left. score_check.py recomputes both figures independently, and they agree.
- **Fixed: rows outside the six sections.** `usedRows` does not filter by section. A row whose section has no
  score (`burnin.errors` is in the metric tables) would count in the overall figure but in no section, which
  is not "the rows used for the section score". The six-section filter is now in score.js and score_check.py,
  and the unit test has a burnin row. The fixtures have no such row with positive values, so no fixture number
  changes.
- **Ties: changed to the shown precision.** The sentence prints the figure with one decimal (`pct1`). With
  exact float equality, 4.04 and 4.02 named one side "least stable (4.0%)" over another that also reads 4.0%.
  `leadText` now compares `v.toFixed(1)`, the string `d3.format('.1f')` writes, so the tie rule and the text
  cannot disagree (4.05 is 4.0499... in binary, writes 4.0 and ties with 4.0). The e2e check uses the same rule.
  The noisiest-section and noisiest-cell picks stay exact: they name one cell and show its own value.
- **Nulls and edge cases: right.**
  - Sides measured once have `overall: null` and are left out of the ranking.
  - Without any overall figure the sentence falls back to "Noisiest: ...".
  - Without any CV it says there is no stability data.
  - The extra "Noisiest single cell" clause is skipped only when one side is least stable and holds the top
    cell. In that case the top cell is that side's noisiest section: both loops walk `secs` in the same order
    with a strict `>`.
- New node tests for the sentence (`tests/score/stability-lead.test.mjs`): a single side, the cell of another
  side, ties at one decimal, and the fallbacks.

## F35: redraw on width change

- **No observer leak: yes.**
  - `renderSummary` calls `stopWatching()` before every render, and `leaveSummary()` (from `main.js`, for any
    view but Summary) calls it too.
  - An observer whose box left the DOM stops itself on its next callback.
  - A superseded render can still attach observers to boxes that the next render empties. Those observers stop
    on their first callback (`!box.isConnected`), so they are short-lived, not a leak.
- **No redraw loop: yes.** A redraw happens only when the box width moves 8 px or more from the width of the
  last draw, after 120 ms of quiet. Drawing changes the height of a box, not its width. One theoretical case is
  left as F42 (the price chart's height depends on its width).
- **Hidden boxes: yes.** A width of 0 (hidden slot, view hidden) is ignored. When the box shows again at
  another width, the chart redraws.
- **Fixed: focus during a redraw.** A redraw replaces the SVG, so a keyboard user on a stability or verdicts
  point lost the focus to the page when the window changed width. `watchWidth` now notes the place of the
  focused `[tabindex]` element in the box and focuses the same place after the redraw, only if the focus went
  to `body`. New e2e test.

## F37: focus restore in every block

- **Does not steal focus: yes.**
  - The focus is noted only when it is inside a block slot. Focus elsewhere (nav, Compare's controls, the
    Export button) clears the pending restore.
  - After the render it is restored only when `document.activeElement` is `body`.
  - `leaveSummary()` drops a pending restore.
  - The e2e test moves the focus to the nav and checks that a re-render leaves it there.
- **Fixed: a move while loading.** The focus was noted only at the start of `renderSummary`. If the user moved
  to another control in the blocks while the comparison loaded, emptying the slots dropped that focus, and the
  restore went back to the first control. The focus is now noted again just before the slots are emptied.
  `rememberFocus` keeps the earlier note when the focus is already on `body`.
- **Typed weights survive: yes.** The board still keeps its custom-inputs node while the URL holds the `w` it
  produced, and it still sets the state one task later (`change()`), so the focus has landed when the render
  notes it. The board e2e passes: Tab from one weight box to the next applies the first and keeps the focus on
  the second, and the arrow keys move through the profiles.
- `data-focus-key` is a fallback that no block sets yet (F41).

## F38: Export HTML in the Summary, and the server change

- **Button: right.**
  - It is Compare's `syncExport` with the Summary's own ids. `onclick` is reassigned on every render, so there
    is no handler pile-up.
  - It sends `profile` and `w` only when the profile is not the default.
- **Validation: safe.**
  - `profile` and `w` are each read with `params::single`, so a repeated parameter is a 400. Only ASCII
    letters, digits and `: , . _ -` are allowed, at most 32 and 200 bytes, otherwise 400.
  - None of `< > & " '`, space, new line, U+2028 or U+2029 can get through.
  - Even if they could, the values go only into the `ExportData` JSON. `render_html` passes the whole
    serialised JSON through `json_for_script`, which writes `<`, `>`, `&`, U+2028 and U+2029 as `\uXXXX`. So
    the `</script>` escaping covers the new fields like every other one.
  - The values never go into an attribute or the title.
- **Old exports byte-identical: yes.**
  - Both fields are `Option` with `skip_serializing_if = "Option::is_none"` and come last in the struct.
  - Empty values are turned into `None`.
  - The CLI path sets `None`.
  - So without the parameters, or with them empty, the JSON has no new keys and the page is the same bytes.
- **Fixed: no Rust test covered the new parameters.** Two server tests were added:
  - The data has no `profile` / `w` keys without the parameters, and empty ones give the same data.
  - With the parameters, only the data element differs.
  - `</script>`, a quote, a space, a new line, repeated parameters and over-long values each get a 400. The
    longest values pass.
- **Re-validate `w` with the rules of `parseWeights` on the server? Decided no.** The server's job is to keep
  the page safe, and the character check does that. The page reads `w` with the same `parseWeights` as a URL,
  and an unknown profile or unreadable weights show Balanced with the board's note. Checking the weights again
  in Rust would copy the JS rules (section names, number syntax) into a second place that must track them. A
  bad `w` cannot produce a broken file, only the same note a bad link gives.
- **api.md: now matches.** It adds: each parameter at most once, empty is the same as absent, what the server
  checks and what the page does with a value it cannot use. A `profile` in the file's own URL wins together
  with that URL's `w` (`offline.js` checks only `profile`; the old text said "a `profile` / `w`").
- The CLI `benchlens export html` cannot set the opening profile (F40). A reader can still add `?profile=db`
  after the file name.

## F36: weight inputs

- **Inputs: right.** The inputs have `min 0`, `step 0.5` and no `max`. `checkWeights` takes any finite number
  from 0, so a link's `0.25` or `7` shows exactly as written and saves back unchanged.
- **Fixed: values a link cannot carry.**
  - `parseWeights` reads plain decimals only (`\d+(\.\d+)?`), but `String(v)` uses exponent form below 1e-6
    and from 1e21.
  - So a typed `0.0000001` or `1e21` was accepted, then written to the URL as `1e-7` / `1e+21`. The link was
    then refused, and the page fell back to Balanced with the "not valid" note.
  - `checkWeights` now refuses such a value with "use 0 or a number from 0.000001 to 10^20".
  - Round-trip tests run over a range of values, and the doc comment, which had been cut in half, is fixed.

## F39: fallback view in an export

**Right.** `start()` replaces an unknown view with `views[0]`. The export offers `['summary', 'compare',
'metric', 'hardware']`, so a `?view=runs` link opens the Summary. The server UI offers every view, so it is
unaffected. The e2e export spec opens a downloaded file with `?view=runs`.

## Fixes (`review(f)` commits)

- c6c5ef7: F33. Overall stability counts the six sections only (score.js, score_check.py). Ties are compared
  at the shown decimal. Node tests for `leadText`, a burnin row in the test, and contract wording.
- 3bee315: F36. `checkWeights` refuses weights that would be written in exponent form. Round-trip tests and the
  doc comment.
- 3ef2d9f: F35, F37. A focused chart point keeps the focus through a resize redraw. The focus is noted again
  before the slots are emptied. New e2e test.
- 0a81341: F38. Server tests for `profile` / `w` and the api.md wording.
- 1bc2ffe: F38. `cargo fmt` of those tests.
- 53134a9: CHANGELOG `[Unreleased]` entries for F33 and F35 to F39:
  - Added: the Summary Export button and the export.html parameters; overall stability.
  - Changed: the weight boxes.
  - Fixed: resize, focus, the export fallback.

## Checks (on `integration/m8-followups`)

| Suite | Result |
|---|---|
| `cargo fmt --check` | pass |
| `cargo clippy --all-targets -- -D warnings` | pass |
| `cargo test --all` | pass (148 tests, 0 failures) |
| `scripts/test-wasm.sh` | pass (336 verdicts in 6 pairs match) |
| `node --test tests/score/` (with `CI=1`) | pass (52 tests, 0 skipped) |
| `python3 tools/score_check.py` | agrees (58 numbers, tolerance 1e-09) |
| `scripts/e2e.sh` (whole suite, release build of this branch) | **pass: 94 browser and API tests, then `tests/export/run.sh` ok**. Chromium ran with its NSS libraries unpacked into a scratch folder |

## Follow-ups

| ID | Follow-up | Where | Status |
|---|---|---|---|
| F33 | The stability sentence named the noisiest cell, not the side with the highest median CV overall | `score.js`, `stability.js` | **closed**: `overallStability`, sentence names the least stable side (7ae3777, c6c5ef7) |
| F35 | Only the scaling chart redrew on width change | `web/js/summary/` | **closed**: `watchWidth` in `common.js` for price, scaling, stability, verdicts (1c4c7ff, 3ef2d9f) |
| F36 | Links accepted any weight, inputs only 0 to 5 in steps of 0.5 | `score.js`, `board.js` | **closed**: inputs take any weight a link can carry (88f7e39, 3bee315) |
| F37 | Only the board restored the keyboard focus after a re-render | `web/js/summary/index.js` | **closed**: every block (3e6cd77, 3ef2d9f) |
| F38 | No Export button in the Summary view | `web/index.html`, `summary/index.js`, `export.rs` | **closed**: button, `profile` / `w` on `/api/export.html` (3e6cd77, 0a81341) |
| F39 | An export fell back to Compare for a view it does not carry | `web/js/main.js` | **closed**: falls back to the first offered view, Summary (3e6cd77) |
| F40 | `benchlens export html` (CLI) cannot set the profile and weights the file opens with, as the endpoint now can; add `--profile` / `--w` with the same checks (low) | `crates/cli/src/export.rs` | open |
| F41 | `data-focus-key`, the second fallback of the focus restore, is set by no block; use it where the place among focusable elements is not stable (for example table rows that reorder with the profile) or drop it (low) | `web/js/summary/index.js` | open |
| F42 | The price chart is 300 px high below 480 px wide and 340 px above. In theory a page whose height sits at the viewport edge could toggle the scrollbar on each redraw and redraw again (debounced, 8 px threshold, not seen). Make the height continuous in the width, or ignore a width that returns to the one before the last (low) | `web/js/summary/price.js`, `common.js` | open |

## Version

The changes since 0.2.0 are fixes and small additions to the Summary view, plus one backward-compatible API
addition (two optional query parameters; without them the response is byte-identical). **Suggestion: 0.2.1.**
The 0.1.x patch releases also carried small additions. Make it **0.3.0** instead if any new API parameter
should mean a minor release. Either way, the release commit dates the `[Unreleased]` section and rebuilds
`web/wasm` as before.
