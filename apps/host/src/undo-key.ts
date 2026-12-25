import { useEffect } from 'react'
import type { LastSave } from './last-save.js'

/*
 * Ctrl+Z, Cmd+Z on a Mac, outside a field: the last save's Undo (0217), from
 * wherever the keyboard is -- on Save, which has just been pressed, or on a
 * cell of the list. Left to the browser there, it puts back the text last
 * typed into a field, and the record stays saved: the opposite of what the
 * press asks for, and nothing on the page says so.
 *
 * In a field it is the browser's, for the typing in it, and so it is
 * anywhere while something typed is not saved: the typing is the last thing
 * done then. The keyboard stays where it is; the line says what came of it.
 */

/** What takes typing, and Ctrl+Z with it. */
const FIELDS = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])'

/** Whether `press` is Ctrl+Z or Cmd+Z, and not a field's own. */
const asksUndo = (press: KeyboardEvent): boolean =>
  (press.ctrlKey || press.metaKey) &&
  !press.shiftKey &&
  !press.altKey &&
  press.key.toLowerCase() === 'z' &&
  !press.defaultPrevented &&
  !(press.target instanceof Element && press.target.closest(FIELDS) !== null)

/** Ctrl+Z over the whole page while `last`'s line is on it: the line's Undo, where it offers one. */
export function useUndoKey(last: LastSave): void {
  useEffect(() => {
    const press = (event: KeyboardEvent): void => {
      if (!asksUndo(event) || last.now().offer !== 'undo' || last.typed()) return
      event.preventDefault()
      last.press('undo')
    }
    document.addEventListener('keydown', press)
    return () => {
      document.removeEventListener('keydown', press)
    }
  }, [last])
}
