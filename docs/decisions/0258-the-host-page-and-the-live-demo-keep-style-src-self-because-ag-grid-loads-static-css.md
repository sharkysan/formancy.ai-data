# 0258 — The host page and the live demo keep `style-src 'self'`, because AG Grid loads static CSS

- **Status:** accepted; amends [0083](0083-the-studio-and-the-host-page-are-served-under-a-content-security-policy-each.md) and [0070](0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md): the host page's and the live demo's policies are 0069's, with no `'unsafe-inline'` in `style-src`; extended by [0261](0261-the-host-gate-reads-grid-pixels-without-the-style-webkit-injects-for-a-screenshot.md): the host gate reads a grid's pixels without the style WebKit injects for a screenshot
- **Date:** 2027-01-01
- **Deciders:** Daniel Bacher
- **Verified by:** `scripts/web-policies.test.mjs`: the host page's policy is 0069's, and its `script-src` is `'self'` with neither `'unsafe-inline'` nor `'unsafe-eval'`; `scripts/live-demo.test.mjs`: the live demo's policy is 0069's; `apps/host/src/grid-theme.test.ts`: the page loads `ag-grid-community/css/ag-grid.css`, the grid asks for a `staticCssTheme`, and `styles/grid-theme.css` holds `ROOM_GRID` as AG Grid writes it to CSS. The host page's browser gate and the live demo's Chromium pass fail on anything the browser refuses under the policy. Watched failing with `'unsafe-inline'` put back in `HOST_ALLOWED`.

## Context

0083 and 0070 allowed `'unsafe-inline'` in `style-src` because AG Grid Community 37 applied its theme by injecting `<style>` elements. A nonce can be written into a static page -- nginx `sub_filter` with `$request_id` was measured doing so on 2027-01-01 -- but the live demo's HTML is a static asset the Worker does not rewrite, and a nonce would have to be made on every HTML response of both deploys.

AG Grid 37 also ships a static CSS theme: `staticCssTheme` and `ag-grid-community/css/ag-grid.css`. The grid injects no style. Theme parameters are CSS custom properties, which the static CSS inherits from an ancestor.

## Decision

**The host page loads AG Grid's static CSS and gives every grid a `staticCssTheme`.** `ROOM_GRID` stays the room's parameters; `styles/grid-theme.css` writes them as `--ag-*` on `.grid-bench`, which is also the popup parent. The everyday list's well is `.grid-bench.edgeless`, with no frame.

**The host page's policy and the live demo's are 0069's**, the same as the studio's and the examples page's. Scripts stay `'self'`, with neither `'unsafe-inline'` nor `'unsafe-eval'`. The checks that watched the old allowance being needed are gone: the journey already fails on any refusal under the policy the page is sent.

## Consequences

**What it buys.** A style injected into the host page or the live demo cannot restyle it. The two pages no longer need an allowance the studio never had.

**What it costs.**

- The host page's stylesheet grows by AG Grid's static CSS, which the Theming API used to inject.
- The room's parameters are written twice: once in `ROOM_GRID`, once in `styles/grid-theme.css`. `grid-theme.test.ts` fails when they disagree.
- An AG Grid upgrade that changes how a parameter is written to CSS, or that stops inheriting `--ag-*` from the well, is a change to that stylesheet and that test.

## Alternatives considered

- **A nonce per response.** nginx can inject one into a static page. The live demo's HTML is served as a static asset, and both browser gates, the pictures and the getting-started header check would have to carry a nonce that changes every request.
- **Keep `'unsafe-inline'`.** The review named it as the residual if a real fix was not feasible. It is feasible.
- **Hashes of AG Grid's injected styles.** They change with every grid upgrade, and 0083 already set that aside.
