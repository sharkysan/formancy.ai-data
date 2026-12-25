// The states of a browser gate's pass, walked one after the other, and what
// a step that threw is told with: the state it was in, the requests the page
// had sent and not heard of again, and what the page's own status lines said.
//
// A step waits for something on the page, and when it never comes Playwright
// names what it waited for and nothing else. In WebKit on CI a read after a
// step that lost an answer on purpose timed out twice on 2026-12-24 and 25
// (runs 51679643754 and 51720403235), and neither log could say whether the
// request had left, had been answered, or what the page said meanwhile.

/** What is said of a step that threw: `unanswered`, each request with how long ago it was sent, and `lines`, the page's status lines and alerts. */
export function stuck(state, { unanswered, lines }) {
  const requests =
    unanswered.length === 0
      ? 'every request the page sent was answered or given up'
      : `unanswered: ${unanswered.map(({ method, path, ms }) => `${method} ${path}, sent ${String(Math.round(ms / 100) / 10)} s before`).join('; ')}`
  const said =
    lines === null
      ? 'the page could not be read'
      : lines.length === 0
        ? 'the page’s status lines were empty'
        : `the page said ${lines.map((line) => `“${line}”`).join(', ')}`
  return `in “${state}”: ${requests}; ${said}`
}

/** Every request `page` sends from now on that has neither been answered nor failed. */
function hearRequests(page, now) {
  const open = new Map()
  const heard = (request) => open.delete(request)
  page.on('request', (request) => open.set(request, now()))
  page.on('requestfinished', heard)
  page.on('requestfailed', heard)
  return () => [...open].map(([request, since]) => ({ method: request.method(), path: new URL(request.url()).pathname, ms: now() - since }))
}

/** What the page's status lines and alerts that are drawn say, in the order they stand, or null where the page answers nothing any more: a press that was refused says so in an alert. */
const statusLines = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[role="status"], [role="alert"]')]
      .filter((line) => line.getClientRects().length > 0)
      .flatMap((line) => line.textContent?.trim() || []),
  )

/**
 * Walks `states`, each a name and what a person does to reach it, in `page`,
 * handing each reached to `measured`. A step or a measure that throws is
 * thrown again with `stuck`'s sentence after its own words.
 */
export async function walkStates(page, states, measured, now = Date.now) {
  const unanswered = hearRequests(page, now)
  for (const [state, act] of states) {
    try {
      await act(page)
      await measured(page, state)
    } catch (thrown) {
      const at = { unanswered: unanswered(), lines: await statusLines(page).catch(() => null) }
      throw new Error(`${thrown instanceof Error ? thrown.message : String(thrown)}\n  ${stuck(state, at)}`, { cause: thrown })
    }
  }
}
