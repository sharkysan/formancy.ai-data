import type { FilterDays, FilterInput, FilterableField, LineField, ListFilterTerm, PublishedForm, StateMoves } from '@formancy/data-client'
import { fieldHeading, recordKey } from '@formancy/data-client'
import type { Known } from './known-records.js'
import { regional } from './region.js'
import { either, t } from './say.js'
import type { Text } from './say.js'

/*
 * What a grid's filter offers and says (0104), as data: the fields a list
 * may be filtered by, with their labels, the fields the filter line and the
 * headers' panels may name (0131, 0205), and the sentences that name a
 * condition, which the chips show. What a grid asks with its filter is
 * grid-datasource.ts's.
 *
 * Everything offered is the server's `list.filterable`: a field, the
 * operators it offers, what a value is typed as, and whose clock a
 * timestamp's days are on. A value is sent as the person typed it, never
 * checked or respelled here: whether it is one the column can hold is the
 * server's to say (`not-filterable`), in its own sentence.
 */

/** A field the filter offers: the server's offer, the field's label in the form, the values its select in the form is chosen from -- an enum's, a check's list -- and a lookup's records the grid has heard of (0135). */
export interface PanelField extends FilterableField {
  label: string
  choices?: ReadonlyArray<{ value: string; label: string }>
  records?: ReadonlyArray<{ value: string; label: string }>
}

/** `fields` with each lookup's records the grid has heard of (`known-records.ts`, 0135), by token and label: what the line reads and a chip says a record by. */
export function withRecords(fields: readonly PanelField[], known: Known): PanelField[] {
  return fields.map((field) =>
    field.input === 'lookup' ? { ...field, records: [...(known.get(field.field) ?? [])].map(([value, label]) => ({ value, label })) } : field,
  )
}

/**
 * The fields of `definition`'s list a person may filter by, in the server's
 * order, each with its label: the form's, or for a field through a lookup
 * (0139), which the form has none of, its lookup's and its column's. Whether a date input is a timestamp's, and
 * on whose clock its days are, is the offer's `days`, which only the
 * column's type knows: never guessed from the control the form draws.
 */
export function panelFields(definition: PublishedForm): PanelField[] {
  const headings = new Map(definition.form.model.fields.map((field) => [field.key, fieldHeading(field)]))
  const choices = new Map(definition.form.model.fields.map((field) => [field.key, chosenFrom(field)]))
  return (definition.list?.filterable ?? []).map((offer) => {
    const values = offer.related === undefined && offer.input !== 'lookup' ? (choices.get(offer.field) ?? []) : []
    return {
      ...offer,
      label:
        offer.related === undefined
          ? (headings.get(offer.field) ?? offer.field)
          : `${headings.get(offer.related.lookup) ?? offer.related.lookup} › ${offer.related.column}`,
      ...(values.length === 0 ? {} : { choices: values }),
    }
  })
}

/** The values a field's select is chosen from in the form -- an enum's, a check's list (0205) -- and none for any other control, or a lookup's, whose options the server holds. */
function chosenFrom(field: PublishedForm['form']['model']['fields'][number]): Array<{ value: string; label: string }> {
  if (field.type !== 'select') return []
  return (field.options ?? []).map(({ value, label }) => ({ value, label: typeof label === 'string' ? label : value }))
}

/**
 * The fields the filter line and the headers' panels may name: those the
 * form's filter offers (0123), each with its label, and the state field with its states
 * by the labels an administrator gave them (0129), in the presentation's
 * order, then any other state its moves name, as it is spelled; an enum or
 * a check-listed column with the values its field in the form is chosen
 * from (0205); and a lookup with the records the grid has heard of (0135).
 * A boolean's yes and no are the line's own.
 */
export function lineFields(fields: readonly PanelField[], moves: StateMoves | null): LineField[] {
  const states = moves === null ? [] : [...new Set([...moves.labels.map((entry) => entry.state), ...moves.moves.flatMap((move) => [move.from, move.to])])]
  const values = states.flatMap((state) =>
    state === null ? [] : [{ value: state, label: moves?.labels.find((entry) => entry.state === state)?.label ?? state }],
  )
  return fields
    .filter((field) => field.offered)
    .map(({ field, label, operators, input, records, choices }) => ({
      field,
      label,
      operators,
      input,
      ...(input === 'lookup'
        ? { values: records ?? [] }
        : field === moves?.field && values.length > 0
          ? { values }
          : choices !== undefined
            ? { values: choices }
            : {}),
    }))
}

/**
 * Whether a grid draws its filter: a field it offers, or a condition
 * applied -- a view's, on a field the administrator left out of it
 * (0123) -- which a chip says.
 */
export function panelShown(fields: readonly PanelField[], filter: readonly ListFilterTerm[]): boolean {
  return fields.some((field) => field.offered) || (fields.length > 0 && filter.length > 0)
}

/** `filter` with `term` in it: in place of its field's condition, or last. A field is named once (0104). */
export function withTerm(filter: readonly ListFilterTerm[], term: ListFilterTerm): ListFilterTerm[] {
  const at = filter.findIndex((given) => given.field === term.field)
  return at === -1 ? [...filter, term] : filter.map((given, index) => (index === at ? term : given))
}

/**
 * A view's name from its conditions, as the chips say them less a time's
 * days, which would read as a condition of their own, cut to the 80
 * characters a name may have (0126).
 */
export function viewName(filter: readonly ListFilterTerm[], fields: readonly PanelField[]): string {
  const said = filter
    .map((term) => {
      const field = fields.find((offered) => offered.field === term.field)
      return summaryOf(
        term,
        field === undefined
          ? undefined
          : {
              label: field.label,
              input: field.input,
              ...(field.records === undefined ? {} : { records: field.records }),
              ...(field.choices === undefined ? {} : { choices: field.choices }),
            },
      )
    })
    .join(', ')
  return said.length <= 80 ? said : `${said.slice(0, 79).trimEnd()}…`
}

/** A value as a condition's sentence quotes it: text in quotes, a boolean as yes or no, a day and an amount as the list beside it writes them (0245), anything else as typed. */
function quoted(value: string, input: FilterInput | null): string {
  if (input === 'boolean') return value === 'true' ? t('yes') : value === 'false' ? t('no') : value
  if (input === 'date' || input === 'decimal') return regional(value, input)
  return input === 'text' || input === 'uuid' ? t('“{value}”', { value }) : value
}

/** What a time's range is whole days on, said after it: the one place a condition is shown in words (0104). */
const DAYS = { utc: '{condition}, whole days in UTC', wall: '{condition}, whole days as stored' } as const satisfies Readonly<Record<FilterDays, Text>>

/** A range as a sentence, worded for what it bounds -- a day, or a number -- and for whether each bound leaves out its own value (0130). */
function rangeSaid(label: string, { exclusive, ...bounds }: Extract<ListFilterTerm, { op: 'range' }>, input: FilterInput | null): string {
  const day = input === 'date'
  const [from, to] = [bounds.from, bounds.to].map((bound) => (bound === null ? null : quoted(bound, input))) as [string | null, string | null]
  const after = exclusive === 'from' || exclusive === 'both'
  const before = exclusive === 'to' || exclusive === 'both'
  if (from !== null && to !== null) {
    const by = { label, from, to }
    if (after && before) return t(day ? '{label} is after {from} and before {to}' : '{label} is over {from} and under {to}', by)
    if (after) return t(day ? '{label} is after {from} and on or before {to}' : '{label} is over {from} and at most {to}', by)
    if (before) return t(day ? '{label} is on or after {from} and before {to}' : '{label} is at least {from} and under {to}', by)
    return t('{label} is between {from} and {to}', by)
  }
  if (from !== null) {
    if (day) return t(after ? '{label} is after {from}' : '{label} is on or after {from}', { label, from })
    return t(after ? '{label} is over {from}' : '{label} is at least {from}', { label, from })
  }
  const by = { label, to: to ?? '' }
  if (day) return t(before ? '{label} is before {to}' : '{label} is on or before {to}', by)
  return t(before ? '{label} is under {to}' : '{label} is at most {to}', by)
}

/** A condition as a sentence, by its field's label: what a chip says and its Remove names. */
export function summaryOf(
  term: ListFilterTerm,
  field: (Pick<PanelField, 'label' | 'input' | 'records' | 'choices'> & { days?: FilterDays | null }) | undefined,
): string {
  const label = field?.label ?? term.field
  const input = field?.input ?? null
  // A lookup's record by the label the grid heard for it, or its key where it heard none (0135, 0218); a value the field is chosen from by the form's word for it (0244).
  const named = (of: PanelField['choices'], value: string): string | undefined => of?.find((each) => each.value === value)?.label
  const said = (value: string): string =>
    input === 'lookup' ? t('“{value}”', { value: named(field?.records, value) ?? recordKey(value) }) : quoted(named(field?.choices, value) ?? value, input)
  switch (term.op) {
    case 'equals':
      return input === 'boolean'
        ? t('{label} is {value}|yes or no', { label, value: said(term.value) })
        : t('{label} is {value}', { label, value: said(term.value) })
    case 'any-of':
      return t('{label} is {value}', { label, value: either(term.values.map(said)) })
    case 'range': {
      const condition = rangeSaid(label, term, input)
      return field?.days === undefined || field.days === null ? condition : t(DAYS[field.days], { condition })
    }
    case 'contains':
      return t('{label} contains “{text}”', { label, text: term.text })
    case 'null':
      return t('{label} has no value', { label })
    case 'not-null':
      return t('{label} has a value', { label })
  }
}
