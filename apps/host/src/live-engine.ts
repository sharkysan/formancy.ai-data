import type { FormEngine } from '@formancy/core'

/*
 * One engine for as long as a form is on the page, whose document can move
 * on under it (0220). An engine is built from a document and keeps it: the
 * choice a state field is drawn as could not follow the state its record is
 * saved in, and another engine is another form -- in Angular another
 * application -- with the keyboard, the scroll, a lookup's label and a half
 * typed search gone from the page, and asked for again.
 *
 * So the renderers, and everything on the page that reads a form, hold this
 * one, which hands each call to the engine behind it. `replace` puts another
 * behind it and tells every listener, as a change of every field would: each
 * reads its field's snapshot again, its definition among it, and draws what
 * differs. The two engines are the same form's: the same fields, in the
 * same order, of the same kinds, under the same element ids, since a
 * renderer chooses a field's control as it is first drawn.
 *
 * Written out method by method, so that one the engine gains is a type
 * error here and not a call that reaches the engine that was replaced.
 */

export interface LiveEngine {
  engine: FormEngine
  /** `next` behind the engine from now on: the same fields, of the same kinds. */
  replace(next: FormEngine): void
}

/** One listener, wherever it listens: how it is put on an engine, and how it is taken off the one behind now. */
interface Listening {
  on: (engine: FormEngine) => () => void
  off: () => void
  listener: () => void
}

export function liveEngine(first: FormEngine): LiveEngine {
  let now = first
  /** The refusals of the engines before, less those the one behind now came with: the form was refused as often as before, and a summary takes the keyboard by that count rising. */
  let earlier = 0
  const all = new Set<Listening>()
  function listen(listener: () => void, on: Listening['on']): () => void {
    const listening: Listening = { on, off: on(now), listener }
    all.add(listening)
    return () => {
      all.delete(listening)
      listening.off()
    }
  }
  const engine: FormEngine = {
    readOnly: first.readOnly,
    schema: () => now.schema(),
    fieldPaths: () => now.fieldPaths(),
    repeaterPaths: () => now.repeaterPaths(),
    repeaters: () => now.repeaters(),
    pages: () => now.pages(),
    value: () => now.value(),
    submission: () => now.submission(),
    rowCount: (path) => now.rowCount(path),
    addRow: (path) => now.addRow(path),
    canAddRow: (path) => now.canAddRow(path),
    removeRow: (path, index) => now.removeRow(path, index),
    canRemoveRow: (path) => now.canRemoveRow(path),
    moveRow: (path, from, to) => now.moveRow(path, from, to),
    rowId: (path, index) => now.rowId(path, index),
    pageOf: (path) => now.pageOf(path),
    getFieldSnapshot: (path) => now.getFieldSnapshot(path),
    setValue: (path, value) => now.setValue(path, value),
    touch: (path) => now.touch(path),
    subscribeField: (path, listener) => listen(listener, (behind) => behind.subscribeField(path, listener)),
    subscribe: (listener) => listen(listener, (behind) => behind.subscribe(listener)),
    visibleErrors: () => now.visibleErrors(),
    refusals: () => earlier + now.refusals(),
    settle: () => now.settle(),
    validate: () => now.validate(),
    submit: () => now.submit(),
    wizard: () => now.wizard(),
    applyServerErrors: (errors) => now.applyServerErrors(errors),
    firstInvalid: () => now.firstInvalid(),
    text: (value) => now.text(value),
    locale: () => now.locale(),
  }
  return {
    engine,
    replace(next) {
      earlier += now.refusals() - next.refusals()
      now = next
      // Every one moved before the first is told: what it does on hearing may reach another's field. The engine before goes with what listened to it.
      for (const listening of all) listening.off = listening.on(next)
      for (const listening of [...all]) if (all.has(listening)) listening.listener()
    },
  }
}
