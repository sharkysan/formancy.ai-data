import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import type { FormEngine } from '@formancy/core'
import { generateForm } from '@formancy/data-core'
import { previewEngine } from './engines.js'
import type { Renderer } from './engines.js'
import { AngularPane, ReactPane, VuePane } from './panes.js'
import { FIXTURE_SNAPSHOT } from './snapshot.js'
import { ANGULAR_ARRIVES } from './test-timing.js'

/**
 * What a person types into a generated form, under each renderer: a number
 * with a decimal comma, and Enter in a box (0247). Both are formancy's to do
 * and this repository's to rest on, so they are held over a form generated
 * here: a shipment, which has a whole number and floating-point columns.
 *
 * What the form holds is read from the engine, since a box shows what was
 * typed whatever was made of it.
 */
afterEach(cleanup)

const PANES = [
  ['React', 'react', ReactPane],
  ['Angular', 'angular', AngularPane],
  ['Vue', 'vue', VuePane],
] as const

const SHIPMENT = generateForm(FIXTURE_SNAPSHOT, {
  connection: 'fixture',
  root: { schema: 'sales', name: 'shipment' },
  formId: 'sales-shipment',
  title: 'Shipment',
  lookups: [],
})

const ORDER = generateForm(FIXTURE_SNAPSHOT, {
  connection: 'fixture',
  root: { schema: 'sales', name: 'order' },
  formId: 'sales-order',
  title: 'Order',
  lookups: [],
})

/** One generated form in one pane, drawn, and its engine. */
async function drawn(
  { name, renderer, Pane }: { name: string; renderer: Renderer; Pane: typeof ReactPane },
  generated = SHIPMENT,
): Promise<{ engine: FormEngine; box: (label: string) => HTMLInputElement; paper: HTMLElement }> {
  const engine = previewEngine(generated.form, renderer)
  render(<Pane tableId="t" table="sales.typed" engine={engine} sources={{}} />)
  const paper = await screen.findByRole('form', { name: `sales.typed, ${name} preview` })
  await within(paper).findByRole('button', { name: 'Validate' }, ANGULAR_ARRIVES)
  return { engine, paper, box: (label) => within(paper).getByLabelText<HTMLInputElement>(label) }
}

describe.each(PANES)('what is typed under %s', (name, renderer, Pane) => {
  const pane = { name, renderer, Pane }

  // Through formancy 0.20.0 a Chrome in English dropped the comma as it was
  // typed: 72,5 kg was stored as 725, and carrier 1,5 as carrier 15, with
  // nothing said. A number is what was typed, or it is refused.
  test('a decimal comma is the number that was typed, and a fraction of a whole number is refused', async () => {
    const user = userEvent.setup()
    const { engine, box } = await drawn(pane)
    await user.type(box('Weight kg'), '72,5')
    await user.type(box('Carrier code'), '1,5')
    await user.tab()
    await waitFor(() => expect(engine.value()).toMatchObject({ weight_kg: 72.5, carrier_code: 1.5 }))
    await user.click(screen.getByRole('button', { name: 'Validate' }))
    await waitFor(() => expect(computeAccessibleDescription(box('Carrier code'))).toContain('Enter a value in steps of 1.'))
    expect(box('Weight kg').getAttribute('aria-invalid')).not.toBe('true')
  })

  // An exact decimal is text held to its column's shape, so a comma in an
  // amount is refused and never read as another amount, before and since.
  test('an amount with a comma is refused, and stays as it was typed', async () => {
    const user = userEvent.setup()
    const { engine, box } = await drawn(pane, ORDER)
    await user.type(box('Amount'), '500,50')
    await user.click(screen.getByRole('button', { name: 'Validate' }))
    await waitFor(() => expect(computeAccessibleDescription(box('Amount'))).toContain('Enter it in the form this question asks for.'))
    expect(engine.value()).toMatchObject({ amount: '500,50' })
  })

  // A person who fills in a form with the keyboard ends it with Enter, which
  // did nothing here: the paper is a form, and its button was none that Enter
  // presses.
  test('Enter in a box does what the form’s button does', async () => {
    const user = userEvent.setup()
    const { box } = await drawn(pane)
    expect(box('Reference').getAttribute('aria-invalid')).not.toBe('true')
    await user.type(box('Carrier code'), '7{Enter}')
    await waitFor(() => expect(box('Reference').getAttribute('aria-invalid')).toBe('true'))
  })
})
