/**
 * The second press of the double press now under way, wherever it lands: it
 * moves no focus, and its click does nothing. For a press that opens a
 * question and hands it the keyboard: the browser scrolls the question into
 * view, so by the second press anything may be under the pointer -- bare
 * paper, which takes the keyboard from the question, or Save. And for one
 * that takes a step of the record's state (0220): once it is stored, another
 * step may be offered in the same place.
 *
 * Told by the count the browser itself gives a press (`detail`), so nothing
 * is timed here. It watches the next press alone: where that one is a press
 * of its own, `detail` 1, or once it has passed over the second, nothing is
 * watched any more, and a word is chosen by a double press as ever. Returns
 * how to stop watching before then.
 */
export function passOverSecondPress(): () => void {
  const watching = new AbortController()
  const once = { capture: true, once: true, signal: watching.signal }
  // On the document and in the capture phase, before either renderer hears of it.
  document.addEventListener(
    'mousedown',
    (press) => {
      if (press.detail <= 1) return
      press.preventDefault()
      document.addEventListener(
        'click',
        (click) => {
          if (click.detail <= 1) return
          click.preventDefault()
          click.stopPropagation()
        },
        once,
      )
    },
    once,
  )
  return () => watching.abort()
}
