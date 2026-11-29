# Review: M8 follow-ups F40 to F42 (after 0.2.1)

Reviewer: L. Integration branch `integration/m8-followups-2`, from main ee2cb87 (the 0.2.1 release, pull request
#19). The task branch starts from the release commit 40e70a8 (the same tree as ee2cb87) and was merged with
`--no-ff` (b8811d8), without conflicts.

| Branch | Commit | What |
|---|---|---|
| `m8/f-c-cli-focus-price` | a19848b | F40: `benchlens export html --profile NAME --w WEIGHTS`; `opening_setting()` in `crates/server/src/export.rs` shared by the endpoint and the CLI; new `crates/cli/tests/export_html_opening.rs`; `tests/export/run.sh` and `offline.mjs` check CLI exports made with the flags; guide and api.md |
| | 3e7e676 | F41: the unused `data-focus-key` fallback of the focus restore is removed from `summary/index.js` |
| | 6b639a6 | F42: `chartHeight(width)` in `summary/common.js` (300 px at 300 px wide and below, 340 px from 640, linear between), used by the price and scaling charts; e2e sweep across 480 px that counts draws |

Six commits from L follow (listed under "Fixes"). Verdict: **accepted with fixes**.

## Checklist

- **No change in `crates/rules`, `compare.rs`, WASM, golden files: yes.** `git diff main` is empty for
  `crates/rules`, `crates/core/src/compare.rs`, `crates/wasm`, `web/wasm` and `tests/golden`.
  `scripts/test-wasm.sh` matches 336 verdicts in 6 pairs.
- **API change: none.** `GET /api/export.html` takes the same parameters with the same checks and messages; only
  its validation moved into a named function. The CLI gains two optional flags (additive).
- **All score maths in `score.js`: yes.** `chartHeight` is layout, not a score.
- **`textContent` only: yes.** No new DOM text.
- **Docs describe the code: yes, after fixes.** Help text, guide and api.md agree with the code; the guide's
  pasted export sizes were stale and are re-measured.

## F40: `benchlens export html --profile` / `--w`

- **Validation shared, no copy: yes.** `opening_setting(what, value, max)` and `MAX_PROFILE` (32) /
  `MAX_WEIGHTS` (200) are public in `benchlens_server::export`. The endpoint maps its `Err` to a 400, the CLI to
  an `anyhow` error; the character rule and limits exist once. The endpoint's message is unchanged
  (`profile: letters, digits and : , . _ - only, at most 32 characters`); the CLI names the flag (`--profile: …`).
- **Empty is absent: yes, in both paths.** `opening_setting` returns `None` for an empty value, so the
  endpoint's former `filter(|v| !v.is_empty())` is no longer needed and the CLI gets the same rule. The CLI test
  shows `--profile "" --w ""` gives the same data as no flags.
- **Errors clear, no file written: yes.** Both flags are checked before the comparison is collected and long
  before `fs::write`, so a bad value exits non-zero with the message and leaves no file. The test covers
  `</script>`, a space, and over-long values of each flag and asserts the output path does not exist.
- **Output without the flags unchanged: yes.** The CLI sets `profile` / `w` only from the flags; with neither,
  both are `None` and are skipped in the JSON, as before. The test checks the data has no `profile` / `w` keys.
- **Help text: matches.** It lists the known profiles, says the value is passed as the endpoint's `profile` /
  `w`, and states the allowed characters and length. Like the endpoint, the CLI does not check that the name is
  a known profile or that the weights parse: the page treats them like a URL's (Balanced with a note), as
  decided for F38. `--w` without `--profile custom` is allowed for the same reason (the page ignores it).
- **Fixed: weak error assertion.** The test accepted any message containing `w` or `profile`; it now requires
  `<flag>: letters, digits` for each case.
- **Fixed (open point c): the offline check of a `--profile` export.** `offline.mjs --opens=…` skipped the
  profile-radio check when no radio was found, so a missing control passed. It is now required: the checked
  `input[name="sum-profile"]` must be the exported profile, and with `--opens-w` each weight input
  (`#sum-w-<section>`) must show the exported weight. The scores were already compared with score.js for that
  profile.
- **Fixed (open point b): guide sizes.** Re-running the guide's commands on this branch prints 856 KB for both
  the plain export and the `--profile db` one (the bytes the flag adds are below 1 KB); the plain example said
  849 KB, from before 0.2.1. Gzipped it is about 258 KB (the guide said 255).

## F41: drop `data-focus-key`

- **Right.** No block sets `data-focus-key` (`git grep` finds no other use), so the branch could never match.
- **Slot-index fallback still correct: yes.** The restore order is now: by id; else, only for an element that
  had no id, by its index among the slot's focusable elements. Every control a re-render is triggered from (the
  profile radios `sum-profile-*`, the weight inputs `sum-w-*`) has an id. Elements without an id (a "Show as
  table" summary, a chart point) are reached by index; a re-render keeps the structure of a slot, so the index
  points at the same control. The one case where the focus is on an id-less element when the render starts is
  Tab from a weight input to the next control (the state is set one task later); the custom inputs are kept, so
  the count before it does not change. An element that had an id that is gone after the render is not replaced
  by whatever sits at its old index, as before.
- The board, focus and resize e2e tests pass unchanged.

## F42: continuous chart height

- **Continuous: yes.** `chartHeight` is linear between (300, 300) and (640, 340), clamped outside, rounded to
  whole pixels: one width step of 8 px (the redraw threshold) moves the height by at most 1 px. The price chart
  clamps its width to 300..640, so its height covers the whole ramp; scaling starts at 280 (300 px high) and has
  no upper width clamp (340 px high from 640).
- **Scaling too (open point a): accepted.** It had the same `W < 480 ? 300 : 340` step and redraws through the
  same `watchWidth`, so it had the same theoretical loop; the same fix is right.
- **No redraw loop: yes, as far as the height goes.** A redraw needs an 8 px change of the box width after
  120 ms of quiet. A scrollbar toggle (about 15 px) now changes a chart's height by at most 2 px instead of up
  to 40 px, so the page height near the viewport edge has a 2 px window per chart instead of 40. A remaining
  window that small is the same for any content that reflows with the width (wrapping text, the viewBox-scaled
  price chart above 640 px), so no A-B-A width guard was added.
- **Test: not flaky after a fix.** The sweep steps the viewport by 8 px and waits (`expect.poll`) for each
  redraw; the A-B-A part waits 250 ms per resize (more than the 120 ms debounce) and then checks no draw
  happens while the size is steady. One dependence was there: the sweep assumes 8 px of viewport is 8 px of
  box, which fails if the page's scrollbar appears or goes during the sweep (8 - 15 px is under the threshold,
  no redraw, the poll times out). **Fixed:** the test sets `html { overflow-y: scroll }` before measuring, so
  the scrollbar is always there (or never, with overlay scrollbars) whatever its width. It also now requires at
  least one draw in the A-B-A part (it accepted 0).

## Open point d: F41 in the earlier review

`docs/reviews/m8-followups.md` lists F41 as open. That file records the state of pull request #18 and is left
as it was; F41's closure is recorded here (table below).

## Fixes (`review(f2)` commits)

- cb25ed6: F40. The CLI error test requires `<flag>: letters, digits` in the message.
- 9b2cfea: F40. `offline.mjs --opens` requires the profile radio, and checks each weight input with `--opens-w`.
- 37faab1: F42. The height e2e forces a steady scrollbar and requires at least one draw.
- 016b44e: F40. Guide export sizes re-measured (856 KB; about 258 KB gzipped).
- 016a176: CHANGELOG `[Unreleased]`: Added (F40), Changed, internal (F41), Fixed (F42).
- daeb314: CI flake (first CI run of this pull request). `summary-resize.spec.js` (from F35, not changed by this
  set) read `svg.parentElement` of a chart SVG that a redraw had just replaced, so `parentElement` was null. The
  helper now gives NaN for a detached SVG, the polls try again, and the direct reads wait for an attached one.
  Passed 5 of 5 with `--repeat-each=5` locally, and the whole suite again.

## Checks (on `integration/m8-followups-2`)

| Suite | Result |
|---|---|
| `cargo fmt --check` | pass |
| `cargo clippy --all-targets -- -D warnings` | pass |
| `cargo test --all` | pass (150 tests, 0 failures) |
| `scripts/test-wasm.sh` | pass (336 verdicts in 6 pairs match) |
| `node --test tests/score/` (with `CI=1`) | pass (52 tests, 0 skipped) |
| `python3 tools/score_check.py` | agrees (58 numbers, tolerance 1e-09) |
| `scripts/e2e.sh` (whole suite, release build of this branch) | **pass: 95 browser and API tests, then `tests/export/run.sh` ok** (including the `--profile db` and `--profile custom --w` exports). The F42 test also passed 6 of 6 with `--repeat-each=6`. Chromium ran with its NSS libraries unpacked into a scratch folder |

## Follow-ups

| ID | Follow-up | Where | Status |
|---|---|---|---|
| F40 | `benchlens export html` (CLI) could not set the profile and weights the file opens with | `crates/cli/src/export.rs`, `crates/server/src/export.rs` | **closed**: `--profile` / `--w`, validation shared with the endpoint (a19848b, cb25ed6, 9b2cfea, 016b44e) |
| F41 | `data-focus-key`, the second fallback of the focus restore, was set by no block (listed as open in `m8-followups.md`) | `web/js/summary/index.js` | **closed**: dropped; id, then slot index (3e7e676) |
| F42 | Price chart height stepped at 480 px wide; theoretical scrollbar-toggle redraw loop | `web/js/summary/common.js`, `price.js`, `scaling.js` | **closed**: `chartHeight` continuous in the width, price and scaling (6b639a6, 37faab1) |

No new follow-ups.

## Version

The changes since 0.2.1 are two additive CLI flags (no existing command changes its output), an internal
cleanup and a layout fix. No API or database change. **Suggestion: 0.2.2**, following 0.2.1, which also
carried small backward-compatible additions (two optional endpoint parameters). Make it **0.3.0** instead if
new CLI flags should mean a minor release. Either way, the release commit dates the `[Unreleased]` section and
rebuilds `web/wasm` as before.
