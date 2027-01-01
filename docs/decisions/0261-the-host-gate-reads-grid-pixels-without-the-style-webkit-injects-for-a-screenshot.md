# 0261 — The host gate reads grid pixels without the style WebKit injects for a screenshot

- **Status:** accepted; extends [0258](0258-the-host-page-and-the-live-demo-keep-style-src-self-because-ag-grid-loads-static-css.md): the host page's browser gate reads the pixels a grid painted without putting a style into the page, so WebKit's run holds `style-src 'self'` as Chromium's and Firefox's do
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** the host page's browser gate in WebKit, which fails every state from the first grid onward when Playwright's screenshot injects that style. Watched failing in CI run 53141536125, job `gates / browser (webkit)`: 899 checks, each `style-src-elem refused inline (the page:5)`. Chromium and Firefox inject no such style, and their gates passed.

## Context

0258 put the host page under `style-src 'self'`. The host gate reads a grid's contrast from a screenshot (`painted` in `apps/host/scripts/browser/measure.mjs`), because AG Grid paints a row on a layer of its own. Playwright 1.63's `page.screenshot` in WebKit injects `<style>body {}</style>` to sync animations, in its utility world, then removes it. `style-src 'self'` refuses that style. Chromium and Firefox do not inject it. The studio's and the examples page's gates take no screenshot of a page under the policy, so their WebKit runs passed. The live demo's Chromium pass takes none of the host gate's pixel reads.

The refusal is the gate's, not the page's: AG Grid with a static theme injects no style, and a WebKit pass that drew the grid and ran axe heard nothing until the first screenshot.

## Decision

**The host gate's picture is Playwright's screenshot, with WebKit's animation-sync style turned off for that picture.** `apps/host/scripts/browser/pixels.mjs` asks Playwright for the page implementation, sets `shouldToggleStyleSheetToSyncAnimations` to false, finishes the document's animations, and takes the same screenshot as before. Chromium and Firefox keep `page.screenshot` unchanged. The page's policy is unchanged: `style-src 'self'`, and `script-src 'self'` with neither `'unsafe-inline'` nor `'unsafe-eval'`.

## Consequences

**What it buys.** WebKit's host gate measures the page under the policy nginx sends, as Chromium and Firefox already did.

**What it costs.**

- The WebKit picture depends on Playwright naming that toggle on the page implementation. A Playwright release that moves it fails the gate with a sentence saying so, rather than putting a style into the page.
- The gate finishes animations itself before a WebKit picture, which `measured` already did for every state.

## Alternatives considered

- **`'unsafe-inline'` in `style-src` again.** That is the allowance 0258 removed.
- **A hash of `body {}` in the policy.** The page does not need that style; the gate's screenshot does.
- **Ignore that refusal in the gate.** A real inline style refused in the same moment would be ignored with it.
- **`page.screenshot` with `animations: 'allow'` and `caret: 'initial'`.** Playwright still injects the style: the toggle is WebKit's, not those options'. Measured on 2027-01-01 in Playwright 1.63's WebKit 26.6.
