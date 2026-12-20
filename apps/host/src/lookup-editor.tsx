import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, ReactElement } from 'react'
import { getAt, parsePath } from '@formancy/core'
import type { FormEngine, Path } from '@formancy/core'
import { createFormText, errorSentence } from '@formancy/core/words'
import { fieldHeading } from '@formancy/data-client'
import type { LookupSource } from '@formancy/data-client'
import { acceptRemoteAnswer, capRemoteAnswer, optionsAnswers, optionsReadPath, resolvedLocale, sameOptionsAnswers } from '@formancy/spec'
import type { OptionsAnswers, RemoteCompleteness, RemoteOption } from '@formancy/spec'
import type { CellEditing } from './cell-editors.js'
import { AT_REST, failedSaid, keyed, leavingWith, refusedSaid, shownOptions, sideOf, statusOf, typed } from './lookup-cell.js'
import type { Leaving, Typing } from './lookup-cell.js'

/*
 * A lookup's cell in edit (0181): a combobox of the page's own over the
 * very source the record's form searches the lookup in -- the open
 * record's session's, so the grid and the form ask under one operation's
 * filter and for no other row -- drawn by AG Grid as a popup over the cell
 * (grid-options.tsx), whose box is exactly the cell's, its list hanging
 * below it or above it. What each key does, what leaving writes and what
 * is said is lookup-cell.ts's; this asks and draws.
 *
 * - **Asked as the form's typeahead asks**: 250 ms after the typing stops,
 *   a page of `maxRows`, the stored answer's label asked for once where the
 *   row does not draw it, each told the answers the field's `optionsReads`
 *   names, read from the open record's engine as the form's select reads
 *   them (`useAnswers`): a lookup narrowed by another field of its record
 *   offers the rows of the value the row holds now, and asks again when it
 *   changes (0191, 0193). Every request carries its own signal, aborted by
 *   the editor closing however its edit ends, and a search's by more typing
 *   too, so a search out when the cell is left stops in the database (0061).
 * - **A pick is the engine's at once** -- the form's typeahead shows it,
 *   one draft -- and its label, where the cell knows it, the row's
 *   (use-grid-edit.ts). A search that
 *   cannot be answered changes nothing and the grid's line says so; so
 *   does text that names no option, once the cell is left.
 * - **Its keyboard is its own**, as every editor's is (cell-editors.tsx):
 *   every key stops at the box, the active option is the box's
 *   `aria-activedescendant`, and a press on the list keeps the keyboard in
 *   the box. AG Grid ends the edit on a press outside the popup.
 * - **Drawn by its style attributes**, in the room's variables: the popup is
 *   in the grid's well, where no rule of the host's reaches (0047). Its
 *   list hangs on the side of the cell with room for it, within what the
 *   page shows of the cell -- the window and every scrolling panel around
 *   the well -- and is never taller than that room; it scrolls inside.
 */

/** How long a search waits for the typing to stop: the renderers' (`DEBOUNCE_MS` in @formancy/react and @formancy/angular 0.15.0). */
const DEBOUNCE_MS = 250

/** The tallest a list hangs, in CSS pixels, whatever the browser's font size. */
const LIST_MOST = 256

const COMPLETE: RemoteCompleteness = { kind: 'complete' }

/** The box: the cell's own size, the room's ground and text, an edge the room draws; `--invalid` where it is. */
function boxLook(invalid: boolean): CSSProperties {
  return {
    boxSizing: 'border-box',
    width: '100%',
    height: '100%',
    margin: 0,
    padding: '0 8px',
    font: 'inherit',
    color: 'var(--text)',
    background: 'var(--ground)',
    colorScheme: 'dark',
    border: invalid ? '2px solid var(--invalid)' : '2px solid var(--client)',
    borderRadius: '4px',
    // AG Grid's popup takes text selection away from what it holds; the box gives it back.
    userSelect: 'text',
    WebkitUserSelect: 'text',
  }
}

const ROOT_LOOK: CSSProperties = { position: 'relative', boxSizing: 'border-box', width: '100%', height: '100%', font: 'inherit' }

/**
 * The list and its status, hung off the box and placed by `place`: framed
 * only while it shows something, and always there, so that its status is a
 * live region before it has anything to say.
 */
function dropLook(shows: boolean): CSSProperties {
  return {
    position: 'absolute',
    left: 0,
    width: '100%',
    boxSizing: 'border-box',
    color: 'var(--text)',
    font: 'inherit',
    ...(shows
      ? { background: 'var(--ground)', border: '1px solid var(--edge-strong)', borderRadius: '8px', boxShadow: '0 8px 24px rgb(0 0 0 / 0.45)' }
      : { border: 0 }),
  }
}

const LIST_LOOK: CSSProperties = {
  position: 'relative',
  margin: 0,
  padding: '4px 0',
  listStyle: 'none',
  overflowY: 'auto',
  maxHeight: `${String(LIST_MOST)}px`,
}

/** An option: at least 24 pixels tall (WCAG 2.5.8); the active one in the violet tint the open row has, the stored one bold. */
function optionLook(active: boolean, chosen: boolean): CSSProperties {
  return {
    minHeight: '24px',
    padding: '6px 8px',
    cursor: 'pointer',
    overflowWrap: 'anywhere',
    background: active ? 'color-mix(in srgb, var(--client) 30%, var(--ground))' : 'transparent',
    fontWeight: chosen ? 600 : 400,
  }
}

/** The list's status: nothing, and no room, while it says nothing. */
const statusLook = (says: boolean): CSSProperties => ({ margin: 0, padding: says ? '4px 8px' : 0, color: 'var(--muted)', fontSize: '13px' })

/** The part of the window the page shows of what `element` holds: the window, narrowed by every ancestor that scrolls or clips. */
function seenFrom(element: HTMLElement): { top: number; bottom: number } {
  let top = 0
  let bottom = window.innerHeight
  for (let at = element.parentElement; at !== null; at = at.parentElement) {
    if (getComputedStyle(at).overflowY === 'visible') continue
    const box = at.getBoundingClientRect()
    top = Math.max(top, box.top)
    bottom = Math.min(bottom, box.bottom)
  }
  return { top, bottom }
}

/** The popup's box made the cell's, and the list hung on the side with room for it, no taller than that room. Nothing where nothing is laid out. */
function place(root: HTMLElement, drop: HTMLElement, list: HTMLElement, status: HTMLElement, cell: HTMLElement): void {
  if (cell.offsetHeight === 0) return
  root.style.width = `${String(cell.offsetWidth)}px`
  root.style.height = `${String(cell.offsetHeight)}px`
  const at = cell.getBoundingClientRect()
  const seen = seenFrom(root)
  const said = status.offsetHeight
  const { side, room } = sideOf({ below: seen.bottom - at.bottom - said, above: at.top - seen.top - said, wanted: LIST_MOST })
  list.style.maxHeight = `${String(Math.max(0, Math.floor(room)))}px`
  drop.style.top = side === 'below' ? '100%' : ''
  drop.style.bottom = side === 'above' ? '100%' : ''
}

/** The active option kept in view inside the list, by the list's own scroll: scrollIntoView would scroll the grid and the page too. */
function keepInView(list: HTMLElement, index: number): void {
  const option = list.children[index]
  if (!(option instanceof HTMLElement)) return
  if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop
  else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight)
    list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight
}

/**
 * The answers `field`'s list is told (formancy.ai 0252), worked out as the
 * React renderer's own select works them out: each field `reads` names,
 * read from `engine` at the path the entry names from `field`, the same
 * object until one of them changes, so a search is asked again only then.
 * `{}` for a lookup that reads nothing.
 */
function useAnswers(engine: FormEngine, reads: readonly string[] | undefined, field: string): OptionsAnswers {
  const store = useMemo(() => {
    const paths = new Map<string, Path>()
    for (const entry of reads ?? []) {
      const at = optionsReadPath(entry, field)
      if (at !== undefined) paths.set(at, parsePath(at))
    }
    const read = (at: string): unknown => getAt(engine.value(), paths.get(at) ?? parsePath(at))
    let last: OptionsAnswers | undefined
    return {
      snapshot: (): OptionsAnswers => {
        const next = optionsAnswers(reads, field, read)
        if (last === undefined || !sameOptionsAnswers(last, next)) last = next
        return last
      },
      subscribe: (listener: () => void): (() => void) => {
        const stops = [...paths.values()].map((path) => engine.subscribeField(path, listener))
        return () => {
          for (const stop of stops) stop()
        }
      },
    }
  }, [engine, reads, field])
  return useSyncExternalStore(store.subscribe, store.snapshot)
}

/** The combobox a lookup's cell is edited in, over the open record's engine and the source its form searches. */
export function LookupEditor({
  edit,
  field,
  engine,
  source,
  cell,
}: {
  edit: CellEditing
  field: string
  engine: FormEngine
  source: LookupSource
  cell: HTMLElement
}): ReactElement {
  const path = useMemo(() => parsePath(field), [field])
  const snapshot = useSyncExternalStore(
    (listener) => engine.subscribeField(path, listener),
    () => engine.getFieldSnapshot(path),
  )
  /** What the field held when the edit began: what Escape puts back. */
  const start = useRef(snapshot.value)
  const text = useMemo(() => createFormText({ locale: resolvedLocale(engine.schema(), engine.locale()) }), [engine])
  const label = fieldHeading(snapshot.def)
  const stored = typeof snapshot.value === 'string' && snapshot.value !== '' ? snapshot.value : null
  const [typing, setTyping] = useState<Typing>(AT_REST)
  const [rows, setRows] = useState<readonly RemoteOption[]>([])
  const [named, setNamed] = useState<ReadonlyMap<string, string>>(() => {
    const shown = edit.shown(field)
    return stored === null || shown === null ? new Map() : new Map([[stored, shown]])
  })
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [completeness, setCompleteness] = useState<RemoteCompleteness>(COMPLETE)
  const query = typing.query ?? ''
  const answers = useAnswers(engine, snapshot.def.optionsReads, field)

  // Rows asked for with other answers are no rows of this list: off it at once, as the form's select takes them (formancy.ai 0252).
  const [toldRows, setToldRows] = useState(answers)
  if (toldRows !== answers) {
    setToldRows(answers)
    setRows([])
    setCompleteness(COMPLETE)
  }

  // A search, as the form's typeahead asks one: after the typing stops, under its own signal.
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setBusy(true)
      setFailed(false)
      source
        .resolve({ kind: 'search', query, values: [], answers, limit: source.maxRows, signal: controller.signal })
        .then((answer) => {
          if (controller.signal.aborted) return
          const accepted = acceptRemoteAnswer(answer)
          if (accepted === undefined) throw new Error('The answer was not a page of options.')
          const settled = capRemoteAnswer(accepted, source.maxRows)
          setRows(settled.shown)
          setCompleteness(settled.completeness)
        })
        .catch(() => {
          if (controller.signal.aborted) return
          // Refused, past its deadline or lost: nothing changes, and the line says so (0022).
          setFailed(true)
          setRows([])
          setCompleteness(COMPLETE)
          edit.say(failedSaid(label, text))
        })
        .finally(() => {
          if (!controller.signal.aborted) setBusy(false)
        })
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [source, query, answers, edit, label, text])

  // The stored answer's label, asked for once where the row draws none.
  useEffect(() => {
    if (stored === null || named.has(stored)) return undefined
    const controller = new AbortController()
    source
      .resolve({ kind: 'labels', query: '', values: [stored], answers, limit: 1, signal: controller.signal })
      .then((answer) => {
        const row = acceptRemoteAnswer(answer)?.options.find((option) => option.value === stored)
        if (row !== undefined && !controller.signal.aborted) setNamed((was) => new Map(was).set(row.value, row.label))
      })
      .catch(() => {})
    return () => controller.abort()
  }, [source, stored, named, answers])

  const options = shownOptions(stored === null ? null : { value: stored, label: named.get(stored) ?? stored }, rows)
  const expanded = typing.open && options.length > 0
  const activeIndex = typing.active === null ? -1 : options.findIndex((option) => option.value === typing.active)
  const id = useId()
  const listId = `${id}-list`
  const optionId = (index: number): string => `${id}-option-${String(index)}`
  const said = statusOf(text, { open: typing.open, busy, failed, query, shown: options.length, completeness })
  const problems = snapshot.touched ? snapshot.errors.map((code) => errorSentence(text, snapshot.def, code, snapshot.messages)) : []

  const input = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const drop = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const status = useRef<HTMLParagraphElement>(null)
  const latest = useRef({ typing, options, stored, rows, named })
  latest.current = { typing, options, stored, rows, named }

  /**
   * `value` picked: the engine's answer, and its label the row's and the box's where it is known -- a page's or one asked for. The
   * stored answer listed before its label has come is listed by its token, which is no label: the row then asks for it on its save.
   */
  const pick = (value: string): void => {
    const now = latest.current
    const picked = now.rows.find((option) => option.value === value)?.label ?? now.named.get(value)
    if (picked !== undefined) setNamed((was) => new Map(was).set(value, picked))
    edit.pick(field, value, picked)
  }
  const pickRef = useRef(pick)
  pickRef.current = pick

  useEffect(() => {
    const element = input.current
    if (element === null) return undefined
    /** A key handed to the page, which ends or moves the edit: what it wrote is written. */
    let handed = false
    const write = (leaving: Leaving): void => {
      if (leaving.kind === 'pick') pickRef.current(leaving.value)
      else if (leaving.kind === 'clear') edit.put(field, null)
      else if (leaving.kind === 'refused') edit.say(refusedSaid(label, text))
    }
    const onKey = (event: KeyboardEvent): void => {
      // Every key is the editor's: AG Grid hears none while it edits.
      event.stopPropagation()
      const now = latest.current
      const outcome = keyed(
        now.typing,
        { key: event.key, shift: event.shiftKey },
        now.options.map((option) => option.value),
        now.stored,
      )
      if (outcome.kind === 'input') return
      event.preventDefault()
      if (outcome.kind === 'list') {
        setTyping(outcome.typing)
        return
      }
      if (outcome.kind === 'pick') {
        pickRef.current(outcome.value)
        setTyping(outcome.typing)
        return
      }
      handed = true
      if (outcome.key === 'cancel') edit.put(field, start.current)
      else write(outcome.leaving)
      edit.key(field, outcome.key)
    }
    const onLeave = (event: FocusEvent): void => {
      // As every editor's (cell-editors.tsx): the record's form's error summary taking the keyboard, or AG Grid putting it on this
      // editor's cell before a key ended the edit, gives it back -- only a key handed to the page, or a press elsewhere, ends an edit.
      const to = event.relatedTarget
      const summary = to instanceof Element && to.matches('[data-formancy-part="error-summary"]')
      if (!summary && (handed || to !== cell)) return
      event.stopPropagation()
      queueMicrotask(() => {
        if (element.isConnected) element.focus({ preventScroll: true })
      })
    }
    element.addEventListener('keydown', onKey)
    element.addEventListener('focusout', onLeave)
    // The popup AG Grid draws the editor in is a dialog with no name: it is named as the box is.
    element.closest('.ag-popup-editor')?.setAttribute('aria-label', edit.nameOf(field))
    element.focus({ preventScroll: true })
    return () => {
      element.removeEventListener('keydown', onKey)
      element.removeEventListener('focusout', onLeave)
      // Ended by no key of its own -- a press outside, the form's Save: left as the form's typeahead is left, nothing moved to picked.
      if (!handed) write(leavingWith({ ...latest.current.typing, active: null }, []))
      edit.closed(field)
    }
  }, [edit, field, cell, label, text])

  useLayoutEffect(() => {
    if (root.current !== null && drop.current !== null && list.current !== null && status.current !== null)
      place(root.current, drop.current, list.current, status.current, cell)
    if (list.current !== null && expanded && activeIndex !== -1) keepInView(list.current, activeIndex)
  })

  return (
    <div
      ref={root}
      style={ROOT_LOOK}
      // A press on the list -- an option, its padding, its scrollbar -- keeps the keyboard in the box.
      onMouseDown={(event) => {
        if (event.target !== input.current) event.preventDefault()
      }}
    >
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-label={edit.nameOf(field)}
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        {...(busy ? { 'aria-busy': true } : {})}
        {...(expanded && activeIndex !== -1 ? { 'aria-activedescendant': optionId(activeIndex) } : {})}
        {...(problems.length > 0 ? { 'aria-invalid': true, 'aria-describedby': `${id}-problems` } : {})}
        autoComplete="off"
        spellCheck={false}
        style={boxLook(problems.length > 0)}
        value={typing.query ?? (stored === null ? '' : (named.get(stored) ?? stored))}
        onChange={(event) => setTyping(typed(event.target.value))}
      />
      {problems.length === 0 ? null : (
        <span id={`${id}-problems`} hidden>
          {problems.join(' ')}
        </span>
      )}
      <div ref={drop} style={dropLook(expanded || said !== '')}>
        <ul ref={list} id={listId} role="listbox" tabIndex={-1} aria-label={text('options.suggestions', { label })} hidden={!expanded} style={LIST_LOOK}>
          {options.map((option, index) => (
            <li
              key={option.value}
              id={optionId(index)}
              role="option"
              aria-selected={option.value === stored}
              style={optionLook(index === activeIndex, option.value === stored)}
              onClick={() => {
                pick(option.value)
                setTyping(AT_REST)
              }}
            >
              {option.label}
            </li>
          ))}
        </ul>
        <p ref={status} role="status" style={statusLook(said !== '')}>
          {said}
        </p>
      </div>
    </div>
  )
}
