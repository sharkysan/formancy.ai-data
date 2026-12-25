import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import type { DataClient, FormRecord, PublishedForm } from '@formancy/data-client'
import { RecordTree } from './record-tree.js'

/*
 * What the tree of a form's records (0110) calls one that has no name of its
 * own, over a client of no server; tree.test.tsx walks the tree on both
 * engines.
 */

afterEach(cleanup)

const definition = {
  form: {
    model: {
      fields: [
        { key: 'name', type: 'text', label: 'Name', required: true },
        { key: 'manager', type: 'select', label: 'Manager', optionsSource: 'employee.manager' },
      ],
    },
  },
} as unknown as PublishedForm

const ROWS: FormRecord[] = [
  { record: 'k1:1,7', version: '1', answers: { name: 'Ada', manager: null } },
  { record: 'k1:1,8', version: '1', answers: { name: '', manager: null } },
]

describe('a record in the tree', () => {
  // A record without a name was called by its token, `k1:1,8`, beside others
  // called Ada: it is its key, as a list shows it (0218), and opening it
  // still sends the token.
  test('is called by its name, or by its key where it has none, and opened by its token', async () => {
    const opened: string[] = []
    const client = { list: async () => ({ ok: true, value: { rows: ROWS, hasMore: false, next: null } }) } as unknown as DataClient
    render(
      <main>
        <h3 id="records">Records</h3>
        <RecordTree
          client={client}
          formId="employee"
          definition={definition}
          field="manager"
          labelledBy="records"
          openToken={null}
          onOpen={(token) => void opened.push(token)}
        />
      </main>,
    )
    expect((await screen.findAllByRole('treeitem')).map((item) => item.textContent)).toEqual(['Ada', '1, 8'])
    await userEvent.setup().click(screen.getByRole('treeitem', { name: '1, 8' }))
    expect(opened).toEqual(['k1:1,8'])
  })
})
