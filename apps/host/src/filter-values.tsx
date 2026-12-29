import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactElement } from 'react'
import { recordKey } from '@formancy/data-client'
import type { FilterDays, LineField, LookupRow } from '@formancy/data-client'
import { choicesOf, shapeOf, takesSeveral } from './filter-draft.js'
import type { FilterDraft } from './filter-draft.js'
import { t } from './say.js'
import type { Text } from './say.js'
import type { LookupSearch } from './use-lookup-search.js'

/*
 * The controls of a column's filter panel (0205), by what the column's
 * values are (`shapeOf`): a box for a text or a uuid, From and To for a
 * number or a day, a box to tick for each value of a state, an enum or a
 * check's list (0206) and a radio for each of a boolean's,
 * a search for a lookup's records, each taken ticked under it; and, where the column holds NULLs, whether
 * it has a value. Each shows a draft and tells an edit of it; what a draft
 * means is filter-draft.ts's, and when it is applied the panel's.
 *
 * They are the page's own controls on its own ground, never the grid's: the
 * panel is drawn over the grid, not in it (filter-panel.tsx).
 */

export type Edit = (change: Partial<Omit<FilterDraft, 'kept'>>) => void

export interface FilterValuesProps {
  /** What every id in the panel starts with. */
  idBase: string
  field: LineField
  /** Whose clock a time's whole days are on; null for any other column. */
  days: FilterDays | null
  draft: FilterDraft
  /** The control a refusal is about, its words in the element `${idBase}-problem`. */
  refused: 'text' | 'from' | 'to' | null
  onEdit: Edit
  /** A lookup's search, and the records picked in this panel, which the page hears of once they are applied. */
  lookup: LookupSearch
  picked: readonly LookupRow[]
  onPick: (row: LookupRow) => void
}

/** From how many values on a column's are ticked all at once: fewer are ticked as fast. */
const MANY = 5

const DAYS = { utc: 'Whole days in UTC.', wall: 'Whole days as stored.' } as const satisfies Readonly<Record<FilterDays, Text>>

/** Whether an input method is composing a word, whose Enter and Esc are its own; 229 is what Safari reports for the last key of one. */
export const composing = (event: globalThis.KeyboardEvent): boolean => event.isComposing || event.keyCode === 229

/** What a control is described by: the clock its days are on, then its refusal; undefined for neither. */
const described = (idBase: string, days: FilterDays | null, refused: boolean): string | undefined =>
  [...(days === null ? [] : [`${idBase}-days`]), ...(refused ? [`${idBase}-problem`] : [])].join(' ') || undefined

export function FilterValues(props: FilterValuesProps): ReactElement {
  const { field, idBase, draft, refused, onEdit } = props
  const nullable = field.operators.includes('null')
  switch (shapeOf(field)) {
    case 'range':
      return (
        <>
          <Range {...props} />
          {nullable ? <Emptiness {...props} legend={t('Or only whether it has a value')} /> : null}
        </>
      )
    case 'text':
      return (
        <>
          <div className="field">
            <label htmlFor={`${idBase}-text`}>{field.operators.includes('contains') ? t('Contains') : t('Is')}</label>
            <input
              id={`${idBase}-text`}
              type="text"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={refused === 'text' || undefined}
              aria-describedby={described(idBase, null, refused === 'text')}
              value={draft.text}
              onChange={(event) => onEdit({ text: event.target.value })}
            />
          </div>
          {nullable ? <Emptiness {...props} legend={t('Or only whether it has a value')} /> : null}
        </>
      )
    case 'lookup':
      return (
        <>
          <LookupBox {...props} />
          {nullable ? <Emptiness {...props} legend={t('Or only whether it has a value')} /> : null}
        </>
      )
    case 'choice':
      return takesSeveral(field) ? (
        <>
          <Ticks {...props} />
          {nullable ? <Emptiness {...props} legend={t('Or only whether it has a value')} /> : null}
        </>
      ) : (
        <Choices {...props} nullable={nullable} />
      )
    case 'none':
      return <Emptiness {...props} legend={t('Has a value')} />
  }
}

function Range({ idBase, field, days, draft, refused, onEdit }: FilterValuesProps): ReactElement {
  const typed =
    field.input === 'date'
      ? ({ type: 'date' } as const)
      : ({ type: 'text', inputMode: field.input === 'integer' ? 'numeric' : 'decimal', autoComplete: 'off', spellCheck: false } as const)
  return (
    <>
      <div className="filter-range">
        {(['from', 'to'] as const).map((side) => (
          <div className="field" key={side}>
            <label htmlFor={`${idBase}-${side}`}>{side === 'from' ? t('From') : t('To')}</label>
            <input
              id={`${idBase}-${side}`}
              {...typed}
              aria-invalid={refused === side || undefined}
              aria-describedby={described(idBase, days, refused === side)}
              value={draft[side]}
              onChange={(event) => onEdit({ [side]: event.target.value })}
            />
          </div>
        ))}
      </div>
      {days === null ? null : (
        <p className="hint" id={`${idBase}-days`}>
          {t(DAYS[days])}
        </p>
      )}
    </>
  )
}

function Radio({ name, label, checked, onCheck }: { name: string; label: string; checked: boolean; onCheck: () => void }): ReactElement {
  return (
    <label className="filter-choice">
      <input type="radio" name={name} checked={checked} onChange={onCheck} />
      {label}
    </label>
  )
}

/** Whether the column has a value: any, none, or some. */
function Emptiness({ idBase, draft, onEdit, legend }: FilterValuesProps & { legend: string }): ReactElement {
  const name = `${idBase}-emptiness`
  return (
    <fieldset className="filter-choices">
      <legend>{legend}</legend>
      <Radio name={name} label={t('Any')} checked={draft.emptiness === null} onCheck={() => onEdit({ emptiness: null })} />
      <Radio name={name} label={t('Empty')} checked={draft.emptiness === 'null'} onCheck={() => onEdit({ emptiness: 'null' })} />
      <Radio name={name} label={t('Not empty')} checked={draft.emptiness === 'not-null'} onCheck={() => onEdit({ emptiness: 'not-null' })} />
    </fieldset>
  )
}

function Tick({ label, checked, onTick }: { label: string; checked: boolean; onTick: () => void }): ReactElement {
  return (
    <label className="filter-choice">
      <input type="checkbox" checked={checked} onChange={onTick} />
      {label}
    </label>
  )
}

/** `values` with `value` ticked, or no longer. */
const ticked = (values: readonly string[], value: string): readonly string[] =>
  values.includes(value) ? values.filter((each) => each !== value) : [...values, value]

/** The column's values, by their labels, one of which a row holds (0206): none ticked is any. */
function Ticks({ field, draft, onEdit }: FilterValuesProps): ReactElement {
  const choices = choicesOf(field)
  const all = choices.every(({ value }) => draft.values.includes(value))
  return (
    <fieldset className="filter-choices">
      <legend>{t('Is any of')}</legend>
      {choices.map(({ value, label }) => (
        <Tick key={value} label={label} checked={draft.values.includes(value)} onTick={() => onEdit({ values: ticked(draft.values, value) })} />
      ))}
      {choices.length < MANY ? null : (
        <button type="button" className="button quiet" onClick={() => onEdit({ values: all ? [] : choices.map(({ value }) => value) })}>
          {all ? t('Select none') : t('Select all')}
        </button>
      )}
    </fieldset>
  )
}

/** One of a yes or no, by its label, or any; and in the same row of choices whether it has one. */
function Choices({ idBase, field, draft, onEdit, nullable }: FilterValuesProps & { nullable: boolean }): ReactElement {
  const name = `${idBase}-choice`
  return (
    <fieldset className="filter-choices">
      <legend>{t('Is')}</legend>
      <Radio
        name={name}
        label={t('Any')}
        checked={draft.kept === null && draft.values.length === 0 && draft.emptiness === null}
        onCheck={() => onEdit({ values: [] })}
      />
      {choicesOf(field).map((choice) => (
        <Radio
          key={choice.value}
          name={name}
          label={choice.label}
          checked={draft.values.includes(choice.value)}
          onCheck={() => onEdit({ values: [choice.value] })}
        />
      ))}
      {nullable ? (
        <>
          <Radio name={name} label={t('Empty')} checked={draft.emptiness === 'null'} onCheck={() => onEdit({ emptiness: 'null' })} />
          <Radio name={name} label={t('Not empty')} checked={draft.emptiness === 'not-null'} onCheck={() => onEdit({ emptiness: 'not-null' })} />
        </>
      ) : null}
    </fieldset>
  )
}

/**
 * A lookup's records (0135): an ARIA 1.2 combobox that searches the lookup
 * as the person types and lists what it finds under it, in the panel, less
 * what is ticked. The record the arrows reach is taken by Enter, a record
 * pressed where it is pressed; either stands ticked under the box, which is
 * empty for the next (0206), and the panel applies what is ticked. One
 * unticked stays, to be ticked again, until the panel closes. A record
 * whose label another found shares shows its key beside it.
 */
function LookupBox({ idBase, field, draft, refused, onEdit, lookup, picked, onPick }: FilterValuesProps): ReactElement {
  const { refused: unanswered, search } = lookup
  const found = lookup.found.filter((row) => !draft.values.includes(row.token))
  const [unticked, setUnticked] = useState<readonly string[]>([])
  const standing = [...unticked.filter((token) => !draft.values.includes(token)), ...draft.values]
  const labelled = [...picked.map((row) => ({ value: row.token, label: row.label })), ...(field.values ?? [])]
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const list = useRef<HTMLUListElement>(null)
  const listed = open && found.length > 0
  useEffect(() => {
    if (listed && active >= 0) list.current?.children[active]?.scrollIntoView?.({ block: 'nearest' })
  }, [listed, active])
  function close(): void {
    setOpen(false)
    setActive(-1)
  }

  /** `values` ticked from here on, and every record that stood here still standing. */
  function tick(values: readonly string[], text = draft.text): void {
    setUnticked(standing)
    onEdit({ values, text })
  }

  function take(row: LookupRow): void {
    tick(takesSeveral(field) ? [...draft.values, row.token] : [row.token], '')
    onPick(row)
    search('')
    close()
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (composing(event.nativeEvent)) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((at) => (found.length === 0 ? -1 : (at + step + found.length) % found.length))
      return
    }
    if (!listed) return
    const row = active >= 0 ? found[active] : undefined
    if (event.key === 'Escape') {
      // The list first, and the panel by the next: it never hears this one.
      event.stopPropagation()
      event.preventDefault()
      close()
    } else if (event.key === 'Enter' && row !== undefined) {
      event.preventDefault()
      take(row)
    }
  }

  const shared = (row: LookupRow): boolean => found.some((other) => other !== row && other.label.toLowerCase() === row.label.toLowerCase())
  return (
    <div className="field">
      <label htmlFor={`${idBase}-text`}>{t('Find a record')}</label>
      <input
        id={`${idBase}-text`}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={listed}
        aria-controls={`${idBase}-records`}
        aria-activedescendant={listed && active >= 0 ? `${idBase}-record-${String(active)}` : undefined}
        aria-invalid={refused === 'text' || undefined}
        aria-describedby={described(idBase, null, refused === 'text' || unanswered !== null)}
        autoComplete="off"
        spellCheck={false}
        value={draft.text}
        onChange={(event) => {
          onEdit({ text: event.target.value })
          setOpen(true)
          setActive(-1)
          search(event.target.value)
        }}
        onKeyDown={keyDown}
        onBlur={close}
      />
      <ul
        ref={list}
        id={`${idBase}-records`}
        className="filter-options filter-records"
        role="listbox"
        aria-label={t('Records of {field}', { field: field.label })}
        hidden={!listed}
        // A press on the list, its scroll bar included, keeps the keyboard in the box.
        onMouseDown={(event) => event.preventDefault()}
      >
        {found.map((row, index) => (
          <li key={row.token} id={`${idBase}-record-${String(index)}`} role="option" aria-selected={index === active} onMouseDown={() => take(row)}>
            <span className="filter-option-label">{row.label}</span>
            {shared(row) ? <span className="filter-option-hint">{recordKey(row.token)}</span> : null}
          </li>
        ))}
      </ul>
      {standing.length === 0 ? null : (
        <fieldset className="filter-choices">
          <legend>{takesSeveral(field) ? t('Is any of|records') : t('Is')}</legend>
          {standing.map((token) => (
            <Tick
              key={token}
              label={labelled.find((each) => each.value === token)?.label ?? recordKey(token)}
              checked={draft.values.includes(token)}
              onTick={() => tick(takesSeveral(field) || draft.values.includes(token) ? ticked(draft.values, token) : [token])}
            />
          ))}
        </fieldset>
      )}
    </div>
  )
}
