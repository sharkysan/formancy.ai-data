import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import axe from 'axe-core'
import { computeAccessibleDescription, computeAccessibleName } from 'dom-accessibility-api'
import { ACCESSIBILITY_EXCLUSIONS, ACCESSIBILITY_TAGS, ACCESSIBILITY_UNMEASURABLE_IN_JSDOM } from '@formancy/conformance'
import { countSentence, createFormText, errorSentence } from '@formancy/core/words'
import type { FieldDef } from '@formancy/spec'
import { App } from './app.js'
import { generateExamples } from './examples.js'
import type { Example } from './examples.js'
import { FIXTURE_SNAPSHOT } from './snapshot.js'
import { answerable, paragraphs } from './test-accessible.js'
import { ANGULAR_ARRIVES } from './test-timing.js'
import { fieldHeading } from '@formancy/data-core'

/**
 * One generated document, two renderers, and the claim that they agree.
 *
 * DATA-08 is "generated forms render and validate equivalently in Angular and
 * React", and the way that claim fails is quiet: a bootstrap that throws, a
 * provider that goes missing, a control one renderer names differently. Each
 * leaves the React half looking perfect. So every assertion below is made of
 * BOTH panes, and what it looks at is found in the accessibility tree, by
 * role and accessible name (formancy.ai 0034) -- the markup is each package's
 * own on purpose, so anything structural would compare the wrong thing.
 *
 * What that means where the tree has less to offer, said rather than implied:
 * an input ARIA gives no role -- the date and the date-time -- is found by its
 * name alone (`answerable` says what that cannot see); a sentence is found as
 * a paragraph, by role, since a paragraph may not be named, and its words are
 * the assertion; an error is read as the control's accessible description. And
 * one test reads the DOM, because what it guards is not in the tree: duplicate
 * element ids, at the end of the file.
 *
 * The values come from the fixture's own edges, read from the snapshot rather
 * than retyped: the largest numeric(18,4) is what sales.order.amount's type
 * says it is.
 */
afterEach(cleanup)

const EXAMPLES = generateExamples(FIXTURE_SNAPSHOT)
const RENDERERS = ['React', 'Angular', 'Vue'] as const
type Renderer = (typeof RENDERERS)[number]

function example(table: string): Example {
  const found = EXAMPLES.find((candidate) => candidate.request.root.name === table)
  if (found === undefined) throw new Error(`no example for ${table}`)
  return found
}

function tableOf(subject: Example): string {
  return `${subject.request.root.schema}.${subject.request.root.name}`
}

/** A preview, by the name a screen reader moving by landmark hears. */
function pane(subject: Example, renderer: Renderer): HTMLElement {
  return screen.getByRole('region', { name: `${tableOf(subject)} ${renderer}` })
}

function labelsOf(subject: Example): string[] {
  return subject.generated.form.model.fields.map(fieldHeading)
}

/**
 * Mount the page and wait for every Angular preview to arrive.
 *
 * Angular bootstraps asynchronously, so for a moment the page has half its
 * forms. Waited for by the thing that proves it mounted -- a field, by name --
 * rather than by a timer, and the bootstrap's own alert is asserted absent.
 */
async function mounted(): Promise<void> {
  render(<App />)
  await waitFor(() => {
    for (const subject of EXAMPLES) {
      const first = labelsOf(subject)[0] ?? ''
      expect(within(pane(subject, 'Angular')).queryByLabelText(first), `the Angular ${tableOf(subject)} never rendered`).not.toBeNull()
    }
  }, ANGULAR_ARRIVES)
  for (const subject of EXAMPLES) expect(within(pane(subject, 'Angular')).queryByRole('alert')).toBeNull()
}

/**
 * Every control a person answers with in one preview, by its computed
 * accessible name, sorted -- read from the accessibility tree, so a field drawn
 * as a widget with a role is compared exactly as a native one is.
 */
function controlNames(subject: Example, renderer: Renderer): string[] {
  return answerable(pane(subject, renderer), labelsOf(subject))
    .map((control) => computeAccessibleName(control))
    .sort()
}

/** The one control in a pane with this accessible name. */
function control(subject: Example, renderer: Renderer, name: string): HTMLElement {
  const found = within(pane(subject, renderer)).getByLabelText(name)
  expect(computeAccessibleName(found)).toBe(name)
  return found
}

/**
 * What a person, or a screen reader, is told about a control's answer: whether
 * it is invalid, and what the renderer describes it with -- a field's count
 * where it has a limit, then its error (formancy.ai 0203).
 */
function verdict(element: HTMLElement): { invalid: boolean; describedAs: string } {
  return {
    invalid: element.getAttribute('aria-invalid') === 'true',
    describedAs: computeAccessibleDescription(element),
  }
}

/** The labels of the fields the generator made required. */
function requiredLabels(subject: Example): string[] {
  return subject.generated.form.model.fields.filter((field) => field.required === true).map(fieldHeading)
}

/** What one preview tells a person about each required field, by name. */
function requiredVerdicts(subject: Example, renderer: Renderer): Array<{ field: string; invalid: boolean; describedAs: string }> {
  return requiredLabels(subject).map((field) => ({ field, ...verdict(control(subject, renderer, field)) }))
}

/** English, as both previews speak it: the page hands neither renderer a locale. */
const TEXT = createFormText({ locale: '' })

/**
 * What a field empty and refused for `code` is described as: the sentence
 * both renderers say for the engine's code since formancy 0.8.0, which drew
 * the code itself through 0.7.0 (formancy.ai 0191), after the count of a
 * field with a limit (0203). Derived from `@formancy/core/words`, which both
 * renderers call, so "the same code" is the same sentence in both and is
 * never retyped here.
 */
function describedFor(field: FieldDef | undefined, code: string | null, value: unknown = ''): string {
  const count = field === undefined ? undefined : countSentence(TEXT, field, value)
  return [count, code === null ? undefined : errorSentence(TEXT, field, code)].filter((said) => said !== undefined).join(' ')
}

/** The generated field a label names, by the heading `requiredLabels` names it with. */
function fieldOf(subject: Example, label: string): FieldDef | undefined {
  return subject.generated.form.model.fields.find((field) => fieldHeading(field) === label)
}

/** Every required field invalid and described as `required`: what an empty submit must produce. */
function allRequired(subject: Example): Array<{ field: string; invalid: boolean; describedAs: string }> {
  return requiredLabels(subject).map((field) => ({ field, invalid: true, describedAs: describedFor(fieldOf(subject, field), 'required') }))
}

describe.each(EXAMPLES.map((subject) => [tableOf(subject), subject] as const))('%s', (_table, subject) => {
  // The founding claim at its plainest. A renderer that dropped a field type,
  // missed a label or named a control differently would make these two lists
  // differ -- and as an equality with the generated labels, a field the
  // generator emitted and NEITHER renderer drew fails too.
  test('both renderers render every generated field, by accessible name, and nothing else', async () => {
    await mounted()
    const expected = [...labelsOf(subject)].sort()
    expect(expected.length).toBeGreaterThan(3)
    for (const renderer of RENDERERS) {
      expect({ renderer, names: controlNames(subject, renderer) }).toEqual({ renderer, names: expected })
    }
  })

  // An empty answer to a required field is the commonest error there is, and
  // the two renderers must say so identically: the same fields, the same code.
  // Asserted for every field the generator made required, after each pane's
  // own submit, so the check runs the path a person takes.
  test('every required field left empty is "required" in both', async () => {
    await mounted()
    const user = userEvent.setup()
    expect(requiredLabels(subject).length).toBeGreaterThan(0)

    for (const renderer of RENDERERS) {
      await user.click(within(pane(subject, renderer)).getByRole('button', { name: 'Validate' }))
      await waitFor(() => {
        expect({ renderer, seen: requiredVerdicts(subject, renderer) }).toEqual({ renderer, seen: allRequired(subject) })
      })
    }
  })

  // axe is the floor and not the claim (it finds roughly half of what is
  // machine-detectable), and it is run in the configuration both renderers are
  // held to upstream, imported from @formancy/conformance rather than copied.
  // Twice: clean, and after a failed submit, because the error wiring --
  // aria-describedby to an element that appears -- is where it goes wrong.
  test('axe finds nothing in either preview, clean and after a failed submit', async () => {
    await mounted()
    const user = userEvent.setup()
    const options = {
      runOnly: { type: 'tag' as const, values: [...ACCESSIBILITY_TAGS] },
      rules: Object.fromEntries(
        [...Object.keys(ACCESSIBILITY_EXCLUSIONS), ...Object.keys(ACCESSIBILITY_UNMEASURABLE_IN_JSDOM)].map((rule) => [rule, { enabled: false }]),
      ),
    }
    const violations = async (renderer: Renderer): Promise<string[]> => {
      const results = await axe.run(pane(subject, renderer), options)
      return results.violations.map((violation) => `${renderer} ${violation.id}: ${violation.nodes[0]?.html ?? ''}`)
    }

    for (const renderer of RENDERERS) expect(await violations(renderer)).toEqual([])
    for (const renderer of RENDERERS) await user.click(within(pane(subject, renderer)).getByRole('button', { name: 'Validate' }))
    // Audited once every error is on the page AND wired to its control, which
    // is the state the second run exists for -- waited for as each control's
    // description, not as the word appearing somewhere in the pane.
    await waitFor(() => {
      for (const renderer of RENDERERS) {
        expect({ renderer, seen: requiredVerdicts(subject, renderer) }).toEqual({ renderer, seen: allRequired(subject) })
      }
    })
    for (const renderer of RENDERERS) expect(await violations(renderer)).toEqual([])
  })
})

describe('sales.order, at the edges the fixture inserts', () => {
  // numeric(18,4) holds eighteen digits and a JavaScript number fifteen to
  // seventeen, which is why the generator makes it text with an exact pattern
  // (0009). The claim worth having is that BOTH renderers accept the largest
  // value the column holds and refuse one fractional digit more, with the same
  // code -- a renderer that coerced to number would accept the first only after
  // rounding it, and one that skipped the pattern would accept the second.
  //
  // Validate first, because that is the path a person takes to see a verdict:
  // the released engine checks answers once the form has been submitted, and
  // on every change after that (`runValidation` in @formancy/core, at 0.3.0
  // to 0.15.0). Typed into an untouched form, both renderers rightly
  // show nothing yet, and this test would pass by checking nothing -- which is
  // how its first version failed, on the second value.
  test('the largest amount is valid in both, and one fractional digit more is "pattern" in both', async () => {
    await mounted()
    const user = userEvent.setup()
    const order = example('order')
    const amount = FIXTURE_SNAPSHOT.objects.find((object) => object.ref.name === 'order')?.columns.find((column) => column.name === 'amount')?.type
    if (amount?.kind !== 'decimal' || amount.precision === null || amount.scale === null) {
      throw new Error('sales.order.amount is not an exact decimal with a precision and scale')
    }
    expect([amount.precision, amount.scale]).toEqual([18, 4])
    const largest = `${'9'.repeat(amount.precision - amount.scale)}.${'9'.repeat(amount.scale)}`

    for (const renderer of RENDERERS) {
      const field = control(order, renderer, 'Amount')
      await user.click(within(pane(order, renderer)).getByRole('button', { name: 'Validate' }))
      await waitFor(() =>
        expect({ renderer, ...verdict(field) }).toEqual({ renderer, invalid: true, describedAs: describedFor(fieldOf(order, 'Amount'), 'required') }),
      )

      await user.clear(field)
      await user.type(field, largest)
      await user.tab()
      await waitFor(() =>
        expect({ renderer, ...verdict(field) }).toEqual({ renderer, invalid: false, describedAs: describedFor(fieldOf(order, 'Amount'), null, largest) }),
      )

      await user.clear(field)
      await user.type(field, `${largest}9`)
      await user.tab()
      await waitFor(() =>
        expect({ renderer, ...verdict(field) }).toEqual({
          renderer,
          invalid: true,
          describedAs: describedFor(fieldOf(order, 'Amount'), 'pattern', `${largest}9`),
        }),
      )
    }
  })

  // The lookup shows the customer's name, which a search can match, so the
  // generator draws it as a typeahead (0066), and the preview must draw what
  // every host draws: a box whose list is the host's source, opened from the
  // keyboard. A preview that drew the lookup as a plain select would show a
  // control no host draws for this form any more. Both renderers get the same
  // source, and each must offer both customers.
  //
  // One ArrowDown, then a wait for the list. The source is asked 250 ms after
  // the box is drawn (the renderers' debounce), and an ArrowDown before the
  // answer opens a list that stays hidden until the answer gives it options;
  // which option is active when it appears depends on that timing, so this
  // case asserts nothing about it. What a choice stores is panes.test.tsx's:
  // a typeahead's box shows the label, and only the engine holds the token.
  test('both renderers draw the customer as a typeahead whose list offers the two captured customers', async () => {
    await mounted()
    const user = userEvent.setup()
    const order = example('order')

    for (const renderer of RENDERERS) {
      const customer = within(pane(order, renderer)).getByRole('combobox', { name: 'Customer' })
      customer.focus()
      await user.keyboard('{ArrowDown}')
      const list = await within(pane(order, renderer)).findByRole('listbox', { name: 'Customer suggestions' })
      await waitFor(() => {
        const offered = within(list)
          .getAllByRole('option')
          .map((option) => computeAccessibleName(option))
        expect({ renderer, offered }).toEqual({ renderer, offered: ['Muster AG', 'Other Tenant GmbH'] })
      })
      await user.keyboard('{Escape}')
    }
  })
})

describe('a lookup with no rows on this page', () => {
  // Without a source, the released renderers draw a sentence where the chooser
  // would be -- the honest fallback, and the one an Angular host that forgot
  // the provider would show. Both renderers must show it, neither an empty
  // chooser, and the note beside the form must say the same thing.
  //
  // The sentence is a plain paragraph in both released renderers -- not a
  // status, not a note, and tied to no control, because there is no control
  // for it to describe. So it is found as a paragraph, by role, and must name
  // the source the document asked for: the one fact a host needs to fix it.
  test('is said in both renderers and in the note, never offered as an empty chooser', async () => {
    render(<App captured={[]} />)
    const order = example('order')
    const source = order.generated.bindings.fields.find((binding) => binding.kind === 'lookup')?.source
    if (source === undefined) throw new Error('the order has no lookup to leave without rows')
    await waitFor(() => {
      for (const renderer of RENDERERS) {
        expect(within(pane(order, renderer)).queryByLabelText('Order date'), `${renderer} never rendered`).not.toBeNull()
      }
    }, ANGULAR_ARRIVES)

    for (const renderer of RENDERERS) {
      const preview = pane(order, renderer)
      // No control of any role answers to the name, not only no combobox.
      expect(controlNames(order, renderer), `${renderer} offers a Customer control`).not.toContain('Customer')
      const said = paragraphs(preview).filter((sentence) => sentence.includes(`"${source}"`) && sentence.includes('has not provided'))
      expect({ renderer, said: said.length }).toEqual({ renderer, said: 1 })
    }
    const section = screen.getByRole('region', { name: tableOf(order) })
    expect(within(section).getByRole('note').textContent).toMatch(/has no source on this page/)
  })
})

describe("a new record starts with its column's constant default (0149)", () => {
  // sales.order.status defaults to 'draft' in the database and
  // sales.customer.active to true, and a form the page generates starts
  // with each, in both renderers, so what a person sees is what a save
  // stores. Read as each control's value, found by its role and accessible
  // name. Watched failing with the generator's defaults left out: both
  // renderers drew an empty Status and an unticked Active.
  test('a new order starts its Status at draft and a new customer has Active ticked, in both renderers', async () => {
    await mounted()
    const heading = (subject: Example, key: string): string => {
      const found = subject.generated.form.model.fields.find((field) => field.key === key)
      if (found === undefined) throw new Error(`${tableOf(subject)} has no field ${key}`)
      return fieldHeading(found)
    }
    const order = example('order')
    const customer = example('customer')
    for (const renderer of RENDERERS) {
      // A select of ck_order_status's values since 0152.
      const status = within(pane(order, renderer)).getByRole('combobox', { name: heading(order, 'status') })
      const active = within(pane(customer, renderer)).getByRole('checkbox', { name: heading(customer, 'active') })
      expect({ renderer, status: (status as HTMLSelectElement).value, active: (active as HTMLInputElement).checked }).toEqual({
        renderer,
        status: 'draft',
        active: true,
      })
    }
  })
})

describe('a column whose values a check lists is a select of them (0152)', () => {
  // ck_order_status lists draft, placed and shipped, and the captured
  // snapshot holds it as PostgreSQL spells it: both renderers draw Status as
  // a choice of exactly those values, each as the column holds it, besides
  // the empty choice a select starts with, so a person picks a value the
  // database takes rather than typing one it refuses on save. Found by role
  // and accessible name; an option by its role and name. Watched failing with
  // the generator's lists left unread: Status was a text box in both.
  test('both renderers draw Status as a choice of the values ck_order_status lists', async () => {
    await mounted()
    const order = example('order')
    const found = order.generated.form.model.fields.find((field) => field.key === 'status')
    if (found === undefined) throw new Error('sales.order has no status field')
    for (const renderer of RENDERERS) {
      const status = within(pane(order, renderer)).getByRole('combobox', { name: fieldHeading(found) })
      const offered = within(status)
        .getAllByRole('option')
        .map((option) => option.textContent?.trim() ?? '')
        .filter((name) => name !== '')
      expect({ renderer, offered }).toEqual({ renderer, offered: ['draft', 'placed', 'shipped'] })
    }
  })
})

describe('the page as a whole', () => {
  // Four engines over two documents on one page. Element ids are minted from
  // the form id, so two renderers of one document emit every id twice unless
  // each engine has its own namespace -- and then `label[for]` resolves to the
  // FIRST match, so the second renderer's fields lose their names entirely
  // (formancy.ai 0095). Asserted across the whole page, the only place the
  // collision exists.
  //
  // The one place this file reads the DOM rather than the accessibility tree,
  // on purpose: an id is not in the tree, and the defect is the collision
  // itself, before any name has been computed from it. formancy.ai's
  // two-renderers test reads ids the same way, for the same reason.
  test('no two elements share an id', async () => {
    await mounted()
    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id)
    expect([...new Set(ids.filter((id, at) => ids.indexOf(id) !== at))]).toEqual([])
  })
})
