import { screen, within } from '@testing-library/react'
import { gridSection } from './test-host.js'
import type { User } from './test-host.js'
import { EDGES } from './test-plane.js'
import type { Plane } from './test-plane.js'
import type { Sent } from './test-fetch.js'

/*
 * How the page's suites drive a run of a CSV file's lines on the host page
 * (0185): Import CSV in the Records panel's head, the region by the name
 * its heading gives each step, a file chosen at its input as a person
 * chooses one, and the lines routes read off the wire. Found by role and
 * accessible name; what the wire carried, by path.
 */

/** How long the server, and the page's next step, may take. */
export const STEPS = { timeout: 15_000 }

/** Import CSV in the Records panel's head. */
export const importButton = (): HTMLElement => within(gridSection('Records')).getByRole('button', { name: 'Import CSV' })

/** The run's polite live region, beside Import CSV: the status it names. */
export const spokenLine = (): HTMLElement => within(gridSection('Records')).getByRole('status', { name: 'Import CSV' })

/** The region once its heading says `name`. */
export const linesRegion = (name: string | RegExp): Promise<HTMLElement> => screen.findByRole('region', { name }, STEPS)

/** `text` chosen at the region's file input as `name`, as a person chooses a file. */
export async function chooseFile(user: User, text: string, name = 'orders.csv'): Promise<void> {
  await user.upload(screen.getByLabelText('CSV file'), new File([text], name, { type: 'text/csv' }))
}

/**
 * A file the page saved chosen at the region's file input, under `name`:
 * its bytes, since a file the client made from a response is Node's Blob,
 * which jsdom's File would take as the text "[object Blob]".
 */
export async function chooseBlob(user: User, blob: Blob, name: string): Promise<void> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  await user.upload(screen.getByLabelText('CSV file'), new File([bytes], name, { type: 'text/csv' }))
}

/** The token of tenant 1's customer Muster AG on the order form `formId`, as its lookup answers a create: what a file's `Customer (key)` column holds. */
export async function musterKey(plane: Plane, formId: string): Promise<string> {
  const definition = await plane.clerk.form(formId)
  if (!definition.ok) throw new Error(definition.message)
  const source = definition.value.form.model.fields.find((field) => field.key === 'customer')?.optionsSource ?? ''
  const found = await plane.clerk.query(formId, source, { operation: 'create', search: 'Muster' })
  if (!found.ok || found.value.rows[0] === undefined) throw new Error('no customer to order for')
  return found.value.rows[0].token
}

/** A file of `count` orders for the customer `key`, headed as Download CSV heads those columns, each noted `notes`, its amount its place. */
export function ordersFile(key: string, count: number, notes: string): string {
  const quoted = `"${key.replaceAll('"', '""')}"`
  const lines = Array.from({ length: count }, (_, index) => `${quoted},${EDGES.orderDate},${String(index + 1)}.5,${notes}`)
  return ['Customer (key),Order date,Amount,Notes', ...lines].join('\r\n')
}

/** The requests to a lines route -- `check-lines`, `create-lines` or `create-lines-answer` -- of those `sent` since `from`. */
export const linesSent = (sent: readonly Sent[], from: number, route: 'check-lines' | 'create-lines' | 'create-lines-answer'): Sent[] =>
  sent.slice(from).filter((request) => request.method === 'POST' && request.path.endsWith(`/records/${route}`))

/** The line numbers a lines request carried, in order. */
export const linesOf = (request: Sent | undefined): number[] =>
  ((JSON.parse(request?.body ?? '{}') as { lines?: Array<{ line: number }> }).lines ?? []).map(({ line }) => line)

/** How many lists of `formId`'s records were sent of those `sent` since `from`: the grid read again. */
export const listsSince = (sent: readonly Sent[], from: number, formId: string): number =>
  sent.slice(from).filter((request) => request.method === 'POST' && request.path === `/v1/forms/${formId}/records/list`).length
