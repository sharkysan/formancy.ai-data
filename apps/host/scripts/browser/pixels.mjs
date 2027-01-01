// The host gate's screenshot of the page, for the pixels a grid painted
// (measure.mjs's `painted`). Playwright's `page.screenshot` is that picture
// in Chromium and Firefox. In WebKit it is not: before the picture,
// Playwright 1.63's WebKit injects `<style>body {}</style>` to sync
// animations (`shouldToggleStyleSheetToSyncAnimations`), in its utility
// world, and `style-src 'self'` refuses that style -- heard as
// `style-src-elem refused inline (the page:5)` from the first state a grid
// is drawn, which is when the gate first reads pixels (0261). The
// injection is turned off for that picture, and the animations the gate
// already waits to finish are finished again here, so the picture is of a
// page that held still.

/**
 * A PNG of `page`'s viewport, CSS pixels, animations finished and the caret
 * hidden, under the page's policy: Playwright's screenshot, without the
 * style WebKit would otherwise inject.
 */
export async function picture(page) {
  const browser = page.context().browser()
  if (browser?.browserType().name() !== 'webkit') {
    return page.screenshot({ scale: 'css', animations: 'disabled', caret: 'hide' })
  }
  const connection = page._connection
  if (typeof connection?.toImpl !== 'function') {
    throw new Error('Playwright no longer gives the page implementation the WebKit screenshot needs, so the gate cannot read pixels under the policy')
  }
  const delegate = connection.toImpl(page).delegate
  if (typeof delegate?.shouldToggleStyleSheetToSyncAnimations !== 'function') {
    throw new Error('Playwright no longer names WebKit’s animation-sync stylesheet, so the gate cannot read pixels under the policy')
  }
  const toggle = delegate.shouldToggleStyleSheetToSyncAnimations
  delegate.shouldToggleStyleSheetToSyncAnimations = () => false
  try {
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => null))))
    return await page.screenshot({ scale: 'css', animations: 'disabled', caret: 'hide' })
  } finally {
    delegate.shouldToggleStyleSheetToSyncAnimations = toggle
  }
}
