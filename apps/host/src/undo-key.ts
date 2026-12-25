import { useEffect } from 'react'
import type { LastSave } from './last-save.js'

/*
 * Ctrl+Z, Cmd+Z on a Mac, outside a text field: the last save's Undo (0217),
 * from wherever the keyboard is -- on Save, which has just been pressed, on
 * a choice or a date, or on a cell of the list. Left to the browser there,
 * it puts back the text last typed into some field of the form, and the
 * record stays saved: the page then shows an undo that never happened. So
 * once something was saved here the key is the page's, and does nothing
 * where the line offers no Undo.
 *
 * In a text field it is the browser's, for the typing in it, and so it is
 * anywhere while something typed is not saved: the typing is the last thing
 * done then. The keyboard stays where it is; the line says what came of it.
 */

/** The inputs nobody types text into: the browser keeps no typing of theirs to put back. */
const NO_TEXT = new Set([
  'button',
  'checkbox',
  'color',
  'date',
  'datetime-local',
  'file',
  'image',
  'month',
  'radio',
  'range',
  'reset',
  'submit',
  'time',
  'week',
])

/** Whether `target` takes text, whose Ctrl+Z is its own. */
const takesText = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement
    ? !NO_TEXT.has(target.type)
    : target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)

const isUndo = (press: KeyboardEvent): boolean =>
  (press.ctrlKey || press.metaKey) && !press.shiftKey && !press.altKey && press.key.toLowerCase() === 'z' && !press.defaultPrevented

/** Ctrl+Z over the whole page while `last`'s line is on it. */
export function useUndoKey(last: LastSave): void {
  useEffect(() => {
    const press = (event: KeyboardEvent): void => {
      if (!isUndo(event) || takesText(event.target) || last.now().save === 0 || last.typed()) return
      event.preventDefault()
      last.press('undo')
    }
    document.addEventListener('keydown', press)
    return () => {
      document.removeEventListener('keydown', press)
    }
  }, [last])
}
