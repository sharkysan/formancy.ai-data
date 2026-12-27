import { createDataClient } from '@formancy/data-client'
import type { DataClient } from '@formancy/data-client'
import { describe, expect, test, vi } from 'vitest'
import { hearWrites, WRITES } from './hear-writes.js'

/*
 * Every write the page sends, heard where it is sent (0217): the client a
 * form's parts are given tells of each, so that an Undo offered for a save
 * ends with whatever is done next, whichever part of the page did it.
 */

/** What a client that is asked to write answers, and what was heard of it. */
function heard(answer: () => Promise<unknown>): { client: DataClient; said: string[]; sent: ReturnType<typeof vi.fn> } {
  const said: string[] = []
  const sent = vi.fn(answer)
  const fake = Object.fromEntries([...WRITES, 'read'].map((name) => [name, sent])) as unknown as DataClient
  return { client: hearWrites(fake, { sent: () => said.push('sent'), answered: (done) => said.push(done ? 'done' : 'not done') }), said, sent }
}

const UPDATE = { record: 'k1:7', version: '3', answers: { notes: 'typed' } }

describe('every write the page sends', () => {
  // What the client's other calls are, each a read or a view of the
  // person's own: a write added to the client and to neither list fails
  // here, where it would otherwise leave an Undo offered for a save that is
  // no longer the last thing done.
  test('is one of these, and nothing else of the client’s is', () => {
    const reads = [
      'forms',
      'form',
      'read',
      'list',
      'count',
      'exportRecords',
      'reconcile',
      'reconcileChosen',
      'checkLines',
      'linesAnswer',
      'reconcileLines',
      'query',
      'resolve',
      'saveView',
      'removeView',
    ]
    expect([...WRITES, ...reads].sort()).toEqual(Object.keys(createDataClient({ token: () => 'unused' })).sort())
  })

  // Each is heard as it goes and as it is answered, and its request and its
  // answer are the caller's, untouched.
  test('is heard going and answered, and is otherwise the client’s own', async () => {
    const stored = { ok: true, value: { record: 'k1:7', version: '4', answers: {} } }
    for (const name of WRITES) {
      const { client, said, sent } = heard(async () => stored)
      const write = client[name] as unknown as (...given: unknown[]) => Promise<unknown>
      expect(await write('order', UPDATE), name).toBe(stored)
      expect(sent.mock.calls, name).toEqual([['order', UPDATE]])
      expect(said, name).toEqual(['sent', 'done'])
    }
  })

  // A refusal did nothing, so the save before it is still the last thing
  // done and may still be taken back; an answer that was lost may have been
  // stored, and an Undo after it could take back the wrong one.
  test('was done where it was stored or its answer was lost, and not where it was refused', async () => {
    const refused = heard(async () => ({ ok: false, status: 409, code: 'stale', message: 'It has changed.' }))
    await refused.client.update('order', UPDATE)
    expect(refused.said).toEqual(['sent', 'not done'])
    const lost = { ok: false, status: 0, code: 'unknown-outcome', message: 'Lost.', record: 'k1:7', version: '3', origin: 'transport' }
    for (const each of [
      { ...lost, operation: 'update' },
      { ...lost, operation: 'action' },
      { ...lost, operation: 'delete-chosen' },
      { ...lost, operation: 'create-lines', writeId: 'w' },
    ]) {
      const { client, said } = heard(async () => each)
      await client.update('order', UPDATE)
      expect(said, each.operation).toEqual(['sent', 'done'])
    }
  })

  // A call that throws -- the host's token could not be read -- is no longer
  // out: counted for good, it would hold Undo back until the page is left.
  test('is over where the client threw', async () => {
    const { client, said } = heard(async () => {
      throw new Error('no token')
    })
    await expect(client.update('order', UPDATE)).rejects.toThrow('no token')
    expect(said).toEqual(['sent', 'not done'])
  })

  // A read asks and does nothing.
  test('is not a read', async () => {
    const { client, said } = heard(async () => ({ ok: true }))
    await client.read('order', 'k1:7')
    expect(said).toEqual([])
  })
})
