import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { createSnapshot } from '@formancy/data-core'
import type { MetadataSnapshot } from '@formancy/data-core'
import type { ProposalRequest } from './api.js'
import { goTo, signIn } from './test-studio.js'
import type { User } from './test-studio.js'
import { client, ORDER, orderBundle, readOnly } from './test-review.js'
import { OWNER_SNAPSHOT, startPlane, TOKENS } from './test-server.js'
import type { TestPlane } from './test-server.js'

/**
 * A lookup narrowed by a field of its record (0191), which nothing in the
 * studio declares yet: a request sent by another client of the
 * deployment's names it. The order's approver, its field employee, offers only the employees
 * managed by the order's creator. A published form generated again from
 * the Drift step is taken up with its stored request, the narrowing
 * included, and every proposal the studio asks for after that carries it;
 * and a regeneration that had to leave a narrowing out says so -- against
 * the real server behind a fake `fetch`, as every suite here runs.
 */
let plane: TestPlane

beforeEach(async () => {
  plane = await startPlane()
})

afterEach(async () => {
  cleanup()
  await plane.close()
})

const BY_CREATOR = [{ column: 'manager_id', by: 'created_by' }]

/** The order with its approver narrowed by its creator, as a request another client sends. */
const NARROWED: ProposalRequest = { ...ORDER, lookups: [{ foreignKey: 'fk_order_approved_by', display: ['name'], narrowedBy: BY_CREATOR }] }

/** The last proposal the studio asked the server for. */
function lastProposal(): ProposalRequest {
  return plane.requests.filter((request) => request.method === 'POST' && request.path === '/v1/form-proposals').at(-1)?.body as ProposalRequest
}

/** Each lookup of the last proposal, its foreign key and its narrowing. */
const narrowings = () => lastProposal().lookups.map((lookup) => [lookup.foreignKey, lookup.narrowedBy])

/** The captured database after `alter table sales.employee drop column manager_id`, which takes its foreign key with it. */
function withoutManager(): MetadataSnapshot {
  const { fingerprint: _, ...contents } = structuredClone(OWNER_SNAPSHOT)
  for (const object of contents.objects) {
    if (object.ref.name === 'employee') {
      object.columns = object.columns.filter((column) => column.name !== 'manager_id')
      object.foreignKeys = object.foreignKeys.filter((key) => key.name !== 'fk_employee_manager')
    }
    if (object.referencedBy !== undefined) object.referencedBy = object.referencedBy.filter((key) => key.name !== 'fk_employee_manager')
  }
  return createSnapshot(contents)
}

/** Version 1 of the order, narrowed, published as another client would. */
async function publishNarrowed(): Promise<void> {
  const bundle = await orderBundle(plane, { ...readOnly(), lookups: { employee: [] } }, NARROWED)
  const published = await client(plane, TOKENS.admin).publish('sales-order', null, bundle)
  if (!published.ok) throw new Error(`${published.message} ${(published.problems ?? []).join('; ')}`)
}

/** Version 1 of the order regenerated from the Drift step: the regeneration's region. */
async function regenerate(user: User): Promise<HTMLElement> {
  const drift = await goTo(user, 'Drift')
  await user.type(within(drift).getByLabelText('Form id'), 'sales-order')
  await user.click(within(drift).getByRole('button', { name: 'Check drift' }))
  await within(drift).findByRole('region', { name: 'Version 1 of sales-order, against the database now' })
  await user.click(within(drift).getByRole('button', { name: 'Regenerate, keeping your presentation' }))
  return within(drift).findByRole('region', { name: 'Regenerated from version 1' })
}

describe('a lookup narrowed by its record the studio did not declare', () => {
  // The draft taken up holds the narrowing in its choice; generating from
  // Choose, and generating again from Policy once a pin changed, each ask
  // for it again, and the Generate step shows the generator's note saying
  // what the lookup offers. Watched failing with `proposalFor` rebuilding
  // a lookup choice without `narrowedBy`: the proposal named none, the
  // note was gone, and the next version would have offered every
  // employee as approver, with nothing said.
  test('is kept by Generate in Choose and by Generate again when a published form is generated again', async () => {
    await publishNarrowed()
    const user = await signIn(plane)
    const regenerated = await regenerate(user)
    expect(within(regenerated).queryByRole('list', { name: 'Narrowings left out' })).toBeNull()
    await user.click(within(regenerated).getByRole('button', { name: 'Continue to presentation' }))
    await screen.findByRole('main', { name: 'Presentation' })

    const choose = await goTo(user, 'Choose')
    await user.click(within(choose).getByRole('button', { name: 'Generate the form' }))
    const generated = await screen.findByRole('main', { name: 'Generate' })
    expect(narrowings()).toEqual([['fk_order_approved_by', BY_CREATOR]])
    expect(within(generated).getByText(/^Offers only the employee rows whose manager_id equals the record's created_by to pick,/)).toBeDefined()

    const policy = await goTo(user, 'Policy')
    await user.click(within(policy).getByRole('button', { name: 'Add a row filter' }))
    await user.selectOptions(within(policy).getByLabelText('Column of row filter 1'), 'status')
    await user.click(within(policy).getByRole('button', { name: 'Generate again with these pins' }))
    await screen.findByRole('main', { name: 'Generate' })
    expect(lastProposal().pinned).toEqual(['status'])
    expect(narrowings()).toEqual([['fk_order_approved_by', BY_CREATOR]])
  })

  // The employee's manager_id dropped: the regeneration keeps the approver
  // and leaves its narrowing out, so the draft offers every employee. Said
  // with the sentence that refused it, beside the lookups left out, or a
  // person would publish a wider list than the published one unawares.
  // Watched failing with the list not drawn: nothing named the narrowing
  // left out.
  test('a narrowing a regeneration left out is listed, with the sentence that refused it', async () => {
    await publishNarrowed()
    plane.databases.set('fixture', withoutManager())
    const user = await signIn(plane)
    const regenerated = await regenerate(user)
    const listed = within(within(regenerated).getByRole('list', { name: 'Narrowings left out' })).getAllByRole('listitem')
    expect(listed.map((item) => item.textContent)).toEqual(['fk_order_approved_by: employee has no column manager_id to narrow it by'])
    expect(within(regenerated).queryByRole('list', { name: 'Lookups left out' })).toBeNull()
  })
})
