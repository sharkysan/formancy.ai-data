import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { cleanup, screen, within } from '@testing-library/react'
import type { FormTranslation } from '@formancy/data-core'
import { createAdminClient } from './api.js'
import type { Published } from './api.js'
import { generateOrder, goTo, signIn, writeOrderPolicy } from './test-studio.js'
import type { User } from './test-studio.js'
import { startPlane, TOKENS } from './test-server.js'
import type { TestPlane } from './test-server.js'

/**
 * A form's words in further languages (0242) in the studio, which has no
 * step to type them in yet: a version that has them -- imported, or
 * published by a program -- keeps them through everything an administrator
 * does here, and loses only those for what they took away. Against the real
 * server behind a fake `fetch`, which refuses a word for nothing the form
 * has.
 */
let plane: TestPlane

beforeEach(async () => {
  plane = await startPlane()
})

afterEach(async () => {
  cleanup()
  await plane.close()
})

const GERMAN: FormTranslation = {
  language: 'de',
  title: 'Auftrag',
  group: 'Verkauf',
  fields: [{ field: 'notes', label: 'Bemerkungen' }],
}

const admin = () => createAdminClient({ token: TOKENS.admin, fetch: plane.fetch })

async function latest(): Promise<Published> {
  const outcome = await admin().latest('sales-order')
  if (!outcome.ok) throw new Error(outcome.message)
  return outcome.value
}

/** The words in other languages as the latest version of the order form holds them. */
async function published(): Promise<unknown> {
  const { bundle } = await latest()
  return bundle.format === 2 ? bundle.presentation.translations : 'a format-1 bundle'
}

async function publishVersion(user: User, n: number): Promise<void> {
  const publish = await goTo(user, 'Publish')
  await user.click(await within(publish).findByRole('button', { name: `Publish version ${String(n)}` }))
  await within(publish).findByText(`Published version ${String(n)} of sales-order.`)
}

/** The form published here, then again by a program with German names; and that version regenerated as the draft. */
async function regenerated(user: User): Promise<void> {
  await generateOrder(user)
  await writeOrderPolicy(user)
  await publishVersion(user, 1)
  const { version, bundle } = await latest()
  if (bundle.format !== 2) throw new Error('a format-1 bundle')
  const named = await admin().publish('sales-order', version, { ...bundle, presentation: { ...bundle.presentation, translations: [GERMAN] } }, [])
  if (!named.ok) throw new Error(`${named.message} ${(named.problems ?? []).join('; ')}`)
  const drift = await goTo(user, 'Drift')
  await user.click(within(drift).getByRole('button', { name: 'Check drift' }))
  await within(drift).findByRole('region', { name: 'Version 2 of sales-order, against the database now' })
  await user.click(within(drift).getByRole('button', { name: 'Regenerate, keeping your presentation' }))
  await user.click(
    within(await within(drift).findByRole('region', { name: 'Regenerated from version 2' })).getByRole('button', { name: 'Continue to presentation' }),
  )
  await screen.findByRole('main', { name: 'Presentation' })
}

describe('a form’s words in another language, in the studio', () => {
  // The studio is where a form is published again, for a new column or a
  // label: German gone after that would be typed twice, and nobody would
  // have been told. Through Generate again too, which carries the draft a
  // second way. Watched failing with the words left out of the draft taken
  // up, and of the one generated again.
  test('are published again by a regeneration, and by Generate again', async () => {
    const user = await signIn(plane)
    await regenerated(user)
    await publishVersion(user, 3)
    expect(await published()).toEqual([GERMAN])
    const policy = await goTo(user, 'Policy')
    await user.click(within(policy).getByRole('button', { name: 'Add a row filter' }))
    await user.selectOptions(within(policy).getByLabelText('Column of row filter 2'), 'group')
    await user.click(within(policy).getByRole('button', { name: 'Generate again with these pins' }))
    await screen.findByRole('main', { name: 'Generate' })
    await writeOrderPolicy(user)
    await publishVersion(user, 4)
    expect(await published()).toEqual([GERMAN])
  })

  // What an administrator takes away here takes its German with it: a
  // publish refused for a word no step of the studio shows would leave them
  // nothing to do about it. Watched failing with every word sent: the
  // server refused the group's.
  test('lose what they were for where it was taken away here, and nothing else', async () => {
    const user = await signIn(plane)
    await regenerated(user)
    const presentation = screen.getByRole('main', { name: 'Presentation' })
    await user.click(within(within(presentation).getByRole('region', { name: 'Group' })).getByRole('button', { name: 'No group' }))
    await publishVersion(user, 3)
    expect(await published()).toEqual([{ language: 'de', title: 'Auftrag', fields: [{ field: 'notes', label: 'Bemerkungen' }] }])
  })
})
