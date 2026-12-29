import { describe, expect, test } from 'vitest'
import type { FormSchema } from '@formancy/spec'
import { answersToWrite, clearedSince, disableFields, formToWrite } from './writing.js'

/*
 * What a page draws of a published form and sends of what was typed (0246).
 * Pure: what the server makes of it is apps/host's vue-guide.test.ts's,
 * which fills the guide's form in over both databases.
 */
const field = (key: string) => ({ key, type: 'text' as const, label: key })
const FORM: FormSchema = {
  specVersion: '1',
  id: 'order',
  title: 'Order',
  model: { fields: [field('id'), field('customer'), field('notes'), field('amount')] },
  logic: { rules: [{ target: 'id', kind: 'disabled', cel: 'true' }] },
}
const PUBLISHED = { form: FORM, writable: { create: ['customer', 'notes', 'amount'], update: ['notes', 'amount'] } }
const disabledIn = (form: FormSchema): string[] => (form.logic?.rules ?? []).filter((rule) => rule.kind === 'disabled').map((rule) => rule.target)

describe('the form to write', () => {
  // A customer chosen on create only and drawn open on a saved order is changed by somebody, and the change is refused or lost (0122).
  test('has each field the write does not take disabled, once, and the published form as it was', () => {
    expect(disabledIn(formToWrite(PUBLISHED, 'create'))).toEqual(['id'])
    expect(disabledIn(formToWrite(PUBLISHED, 'update'))).toEqual(['id', 'customer'])
    expect(disabledIn(FORM)).toEqual(['id'])
    expect(disableFields(FORM, ['id'])).toBe(FORM)
  })

  // Offered to somebody who may only read, a form drawn open promises a save there is none of.
  test('is disabled whole where the person is not offered the write', () => {
    expect(disabledIn(formToWrite({ form: FORM, writable: { create: null, update: null } }, 'update'))).toEqual(['id', 'customer', 'notes', 'amount'])
  })
})

describe('the answers to write', () => {
  // A create refuses a value for a column the database numbers ("over-posting"), and a renderer submits a disabled field too.
  test('are those the write takes', () => {
    expect(answersToWrite(PUBLISHED, { id: '7', customer: 'k1:1', notes: 'x' })).toEqual({ customer: 'k1:1', notes: 'x' })
    expect(answersToWrite(PUBLISHED, { id: '7', customer: 'k1:2', notes: 'x' }, { answers: { id: '7', customer: 'k1:1' } })).toEqual({ notes: 'x' })
  })

  // An update leaves a column it is sent nothing for as it is: a choice the form took out since its list changed would be there again (0193).
  test('clear what the record held and the form no longer does, in an update alone', () => {
    const held = { answers: { id: '7', customer: 'k1:1', notes: 'old', amount: null } }
    expect(answersToWrite(PUBLISHED, { id: '7' }, held)).toEqual({ notes: null })
    expect(answersToWrite(PUBLISHED, {})).toEqual({})
    expect(clearedSince({ a: 1, b: 2, c: null }, { a: 3 }, () => true)).toEqual({ b: null })
  })
})
