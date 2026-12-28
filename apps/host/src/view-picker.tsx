import { useRef, useState } from 'react'
import type { KeyboardEvent, ReactElement } from 'react'
import type { ListFilterTerm, ListSortTerm, ListView } from '@formancy/data-client'
import { useAfterRender } from './after-render.js'
import { t } from './say.js'
import { ServerDid } from './server-did.js'
import { viewMatching } from './views.js'

/*
 * A grid's views (0105, 0196): one row of buttons before the filter, a
 * toolbar named Views -- "All records", the views the server offered this
 * person for the form's list, in its order, then the person's own (0126),
 * each named "Your view" and its name for the ear and drawn in italics for
 * the eye -- and, last, "Your own filter and sort" while the section's
 * filter and sort are no view. Not drawn when the server offered none and
 * the person keeps none.
 *
 * The button pressed (aria-pressed) is what the section's filter and sort
 * are (views.ts): "All records" when both are empty, a view when they are
 * exactly that view's, and otherwise "Your own filter and sort". So a
 * condition the person applies, or a header they sort by, presses it at
 * once, and the view's own conditions put back press the view again.
 *
 * The row is one Tab stop, as a toolbar is, on the button pressed. The
 * Left and Right arrows move the keyboard along the row, wrapping at its
 * ends, and Home and End to them; none of them sends anything, since a
 * choice is a press and never a key that moves (0105's rule, which the
 * select and Show view kept with a draft). While the keyboard is in the row the stop goes
 * with it, so Tab leaves the row from where it is; once it has left, the
 * stop is the button pressed again. A click, Enter or Space on a button not
 * pressed puts its view's filter and sort into the section together --
 * neither, for "All records" -- so the grid asks for one first page
 * (record-grid.tsx); on the button pressed it sends nothing. The keyboard
 * stays on the button pressed.
 *
 * While the filter and the sort are the person's own, "Name of your view"
 * and Save as view keep them under that name, on the server (0126); while
 * they are one of the person's views, Remove your view lets it go. What the
 * server answered is said on the row's line: done, the keyboard goes to the
 * button pressed then -- the view saved, or "Your own filter and sort" for
 * the view removed -- or to the name box, where no row is left; refused,
 * it stays where it was, with the name as typed. A second press while the
 * first is on its way sends nothing.
 */

const ALL = 'all'
const OWN = 'own'
/** A view the server offered is keyed by this and its name. */
const OFFERED = 'view:'
/** A view of the person's own is keyed by this and its name. */
const MINE = 'mine:'

/** What the line says; `said`, the how-manyth view the server kept or removed, drawn in teal for a moment (0146). */
type Said = { kind: 'answer' | 'refused'; text: string; said?: number }

/** A button of the row: what it is called, whether its view is the person's, and what a press lists by -- nothing for "Your own filter and sort", which is pressed whenever it is drawn. */
interface Choice {
  key: string
  name: string
  mine: boolean
  lists: { filter: ListFilterTerm[]; sort: ListSortTerm[] } | null
}

/** Where `key` moves the keyboard from the `at`th of `count` buttons: along the row, wrapping at its ends, or to an end; null for any other key. */
function moved(key: string, at: number, count: number): number | null {
  if (key === 'ArrowRight') return (at + 1) % count
  if (key === 'ArrowLeft') return (at - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

interface ViewPickerProps {
  /** What the name box's and the line's ids start with: one row of views per grid. */
  idBase: string
  /** The views the server offered this person (`list.views`), in its order. */
  views: readonly ListView[]
  /** The person's own views of the form (`list.own`, then what a save or a remove answered), in their order. */
  own: readonly ListView[]
  /** The section's filter and sort, as the grid lists by them. */
  filter: readonly ListFilterTerm[]
  sort: readonly ListSortTerm[]
  /** A view pressed, or "All records": the filter and the sort the section is to list by, together. */
  onPick: (filter: ListFilterTerm[], sort: ListSortTerm[]) => void
  /** The filter and the sort kept as the person's view of this name: null once kept, else the sentence it was refused with. */
  onSave: (name: string) => Promise<string | null>
  /** The person's view of this name let go: null once gone, else the sentence it was refused with. */
  onRemove: (name: string) => Promise<string | null>
  /** What the name box offers while it is empty, and Save keeps the view under: the conditions in words. */
  named?: string
}

/** A grid's views in the two parts a frame places: the row of buttons, and what is done with a view of the person's own, with the line that says how it went. */
export interface ViewParts {
  row: ReactElement | null
  own: ReactElement
}

/** Both parts in one place, under each other: every grid's but the Records grid's, whose frame places them (0210). */
export function ViewPicker(props: ViewPickerProps): ReactElement | null {
  const parts = useViewPicker(props)
  return parts === null ? null : (
    <div className="view-picker">
      {parts.row}
      {parts.own}
    </div>
  )
}

export function useViewPicker({ idBase, views, own, filter, sort, onPick, onSave, onRemove, named = '' }: ViewPickerProps): ViewParts | null {
  const offered = viewMatching(views, filter, sort)
  const mine = offered === null ? viewMatching(own, filter, sort) : null
  const yours = offered === null && mine === null && (filter.length > 0 || sort.length > 0)
  /** The button the section's filter and sort press. */
  const pressed = offered !== null ? `${OFFERED}${offered.name}` : mine !== null ? `${MINE}${mine.name}` : yours ? OWN : ALL
  const choices: Choice[] = [
    { key: ALL, name: t('All records'), mine: false, lists: { filter: [], sort: [] } },
    ...views.map((view) => ({ key: `${OFFERED}${view.name}`, name: view.name, mine: false, lists: view })),
    ...own.map((view) => ({ key: `${MINE}${view.name}`, name: view.name, mine: true, lists: view })),
    ...(yours ? [{ key: OWN, name: t('Your own filter and sort'), mine: false, lists: null }] : []),
  ]
  /** The button the keyboard is on while it is in the row, null once it has left: the row's Tab stop goes with it, and is the button pressed otherwise. */
  const [focused, setFocused] = useState<string | null>(null)
  const stop = focused !== null && choices.some((choice) => choice.key === focused) ? focused : pressed
  const [name, setName] = useState('')
  const [said, setSaid] = useState<Said | null>(null)
  const sending = useRef(false)
  const kept = useRef(0)
  const [busy, setBusy] = useState(false)
  const rowRef = useRef<HTMLDivElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const after = useAfterRender()
  const choosing = views.length > 0 || own.length > 0
  if (!choosing && !yours && said === null) return null

  /** Left or Right, Home or End: the keyboard moved along the row, and nothing sent. A key with a modifier is the browser's -- Alt with an arrow goes back. */
  function move(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const buttons = Array.from(event.currentTarget.querySelectorAll('button'))
    const at = buttons.findIndex((button) => button === event.target)
    const to = at < 0 ? null : moved(event.key, at, buttons.length)
    if (to === null) return
    event.preventDefault()
    buttons[to]?.focus()
  }

  /** `send` once at a time, its answer said, and the keyboard taken to the button pressed then or, without a row, to the name box. */
  async function answer(send: () => Promise<string | null>, done: string): Promise<void> {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    const refused = await send()
    sending.current = false
    setBusy(false)
    if (refused !== null) {
      setSaid({ kind: 'refused', text: refused })
      return
    }
    kept.current += 1
    setSaid({ kind: 'answer', text: done, said: kept.current })
    setName('')
    // Found once drawn: the button pressed is the answer's -- the view saved, or "Your own filter and sort" for one removed.
    after(() => (rowRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ?? nameRef.current)?.focus())
  }

  return {
    row: !choosing ? null : (
      <div
        ref={rowRef}
        role="toolbar"
        aria-label={t('Views')}
        className="view-row"
        onKeyDown={move}
        onBlur={(event) => {
          // The keyboard has left the row: its stop is the button pressed again.
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null)
        }}
      >
        {choices.map((choice) => (
          <button
            key={choice.key}
            type="button"
            className={choice.mine ? 'button view-mine' : 'button'}
            aria-pressed={choice.key === pressed}
            tabIndex={choice.key === stop ? 0 : -1}
            onFocus={() => setFocused(choice.key)}
            onClick={() => {
              if (choice.key === pressed || choice.lists === null) return
              // What was said of a view saved or removed is over with the next one: on the everyday page it would hold a row (0210).
              setSaid(null)
              onPick(choice.lists.filter, choice.lists.sort)
            }}
          >
            {choice.mine ? <span className="view-whose">{t('Your view')}</span> : null}
            {/* The space stands outside the span: a name can be computed from each element's text trimmed, which made it "Your viewRush". */}
            {choice.mine ? ` ${choice.name}` : choice.name}
          </button>
        ))}
      </div>
    ),
    own: (
      <>
        {yours ? (
          <form
            className="view-choose"
            onSubmit={(event) => {
              event.preventDefault()
              // An empty box is the conditions in words, which it offers.
              const given = name.trim() === '' ? named.trim() : name.trim()
              void answer(() => onSave(given), t('Saved your view “{name}”.', { name: given }))
            }}
          >
            <label htmlFor={`${idBase}-name`}>{t('Name of your view')}</label>
            <input
              id={`${idBase}-name`}
              ref={nameRef}
              type="text"
              autoComplete="off"
              spellCheck={false}
              aria-describedby={`${idBase}-said`}
              placeholder={named === '' ? undefined : named}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <button type="submit" className="button" aria-disabled={busy ? 'true' : undefined} aria-describedby={`${idBase}-said`}>
              {t('Save as view')}
            </button>
          </form>
        ) : mine !== null ? (
          <button
            type="button"
            className="button"
            aria-disabled={busy ? 'true' : undefined}
            aria-describedby={`${idBase}-said`}
            onClick={() => void answer(() => onRemove(mine.name), t('Removed your view “{name}”.', { name: mine.name }))}
          >
            {t('Remove your view')}
          </button>
        ) : null}
        {/* Named, as Download's line is, so the grid's own line stays the section's first status with no name. */}
        <p role="status" id={`${idBase}-said`} className="status view-said" data-kind={said?.kind} aria-label={t('Your views')}>
          {said?.said === undefined ? (said?.text ?? '') : <ServerDid said={said.said}>{said.text}</ServerDid>}
        </p>
      </>
    ),
  }
}
