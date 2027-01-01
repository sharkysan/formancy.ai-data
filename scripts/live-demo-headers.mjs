// The headers the live demo's page is served with on formancy.ai (0070), in
// one place: scripts/live-demo.mjs writes them as the `_headers` file
// Workers Static Assets read from the root of the assets directory, and
// scripts/live-demo.test.mjs reads that file back as Cloudflare's
// documentation describes the format. They are the examples page's (0069,
// scripts/demo-headers.mjs): the host page's demo build loads AG Grid's
// static CSS and injects no style (0258), so the policy needs no allowance.
//
// The Worker's own answers -- the session, its refusals, its 404 -- are not
// covered by `_headers` (Cloudflare's static-assets documentation: the file
// is not applied to a response a Worker makes); the Worker sets its own
// (apps/live-demo/src/worker/answers.ts).

import { headerRules, headersFile, POLICY } from './demo-headers.mjs'

/** What the live demo's policy allows beyond the examples page's: nothing. */
export const LIVE_ALLOWED = Object.freeze({})

/**
 * The live demo's Content-Security-Policy: 0069's POLICY, unchanged.
 * `connect-src 'self'` covers the session and the runtime plane, which are
 * on the page's own origin.
 */
export const LIVE_POLICY = POLICY

/** The rules for the page served under `base` (`/data/demo/`): 0069's, with the live policy. */
export function liveHeaderRules(base) {
  return headerRules(base, LIVE_POLICY)
}

/** The rules as the `_headers` file the deploy stages. */
export function liveHeadersFile(base) {
  return headersFile(liveHeaderRules(base), 'scripts/live-demo.mjs from scripts/live-demo-headers.mjs (0070)')
}
