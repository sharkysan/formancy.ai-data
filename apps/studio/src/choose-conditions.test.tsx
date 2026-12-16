import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import type { ProposalRequest } from './api.js'
import { goTo, signIn } from './test-studio.js'
import type { User } from './test-studio.js'
import { client, ORDER, orderBundle, readOnly } from './test-review.js'
import { startPlane, TOKENS } from './test-server.js'
import type { TestPlane } from './test-server.js'

/**
 * A lookup's condition on the rows it offers to pick (0189), which nothing
 * in the studio declares yet: a request sent by another client of the
 * deployment's names it. A published form generated again from the Drift
 * step is taken up with its stored request, the condition included, and
 * every proposal the studio asks for after that carries it -- against the
 * real server behind a fake `fetch`, as every suite here runs.
 */
let plane: TestPlane

beforeEach(async () => {
  plane = await startPlane()
})

afterEach(async () => {
  cleanup()
  await plane.close()
})

const ACTIVE = [{ column: 'active', value: 'true' }]

/** The order with its customer lookup offering only active customers, as a request another client sends. */
const OFFERING_ACTIVE: ProposalRequest = { ...ORDER, lookups: [{ foreignKey: 'fk_order_customer', display: ['name'], onlyWhere: ACTIVE }] }

/** The last proposal the studio asked the server for. */
function lastProposal(): ProposalRequest {
  return plane.requests.filter((request) => request.method === 'POST' && request.path === '/v1/form-proposals').at(-1)?.body as ProposalRequest
}

/** Each lookup of the last proposal, its foreign key and its condition. */
const conditions = () => lastProposal().lookups.map((lookup) => [lookup.foreignKey, lookup.onlyWhere])

/** Version 1 of the order regenerated from the Drift step and taken up as the draft, on the Presentation step. */
async function takeUp(user: User): Promise<void> {
  const drift = await goTo(user, 'Drift')
  await user.type(within(drift).getByLabelText('Form id'), 'sales-order')
  await user.click(within(drift).getByRole('button', { name: 'Check drift' }))
  await within(drift).findByRole('region', { name: 'Version 1 of sales-order, against the database now' })
  await user.click(within(drift).getByRole('button', { name: 'Regenerate, keeping your presentation' }))
  const regenerated = await within(drift).findByRole('region', { name: 'Regenerated from version 1' })
  await user.click(within(regenerated).getByRole('button', { name: 'Continue to presentation' }))
  await screen.findByRole('main', { name: 'Presentation' })
}

describe("a lookup's condition the studio did not declare", () => {
  // The draft taken up holds the condition in its choice; generating from
  // Choose, and generating again from Policy once a pin changed, each ask
  // for it again, and the Generate step shows the generator's note saying
  // what the lookup offers. Watched failing with `proposalFor` rebuilding a
  // lookup choice without `onlyWhere`: the proposal named no condition, the
  // note was gone, and the next version would have offered every customer,
  // inactive ones included, with nothing said.
  test('is kept by Generate in Choose and by Generate again when a published form is generated again', async () => {
    const bundle = await orderBundle(plane, { ...readOnly(), lookups: { customer: [] } }, OFFERING_ACTIVE)
    const published = await client(plane, TOKENS.admin).publish('sales-order', null, bundle)
    if (!published.ok) throw new Error(`${published.message} ${(published.problems ?? []).join('; ')}`)
    const user = await signIn(plane)
    await takeUp(user)

    const choose = await goTo(user, 'Choose')
    await user.click(within(choose).getByRole('button', { name: 'Generate the form' }))
    const generated = await screen.findByRole('main', { name: 'Generate' })
    expect(conditions()).toEqual([['fk_order_customer', ACTIVE]])
    expect(within(generated).getByText(/^Offers only the customer rows whose active is yes to pick;/)).toBeDefined()

    const policy = await goTo(user, 'Policy')
    await user.click(within(policy).getByRole('button', { name: 'Add a row filter' }))
    await user.selectOptions(within(policy).getByLabelText('Column of row filter 1'), 'status')
    await user.click(within(policy).getByRole('button', { name: 'Generate again with these pins' }))
    await screen.findByRole('main', { name: 'Generate' })
    expect(lastProposal().pinned).toEqual(['status'])
    expect(conditions()).toEqual([['fk_order_customer', ACTIVE]])
  })
})
