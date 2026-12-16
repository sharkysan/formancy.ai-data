import { describe, expect, test } from 'vitest'
import type { GenerationRequest } from '../generate/types.js'
import type { ObjectMeta } from '../metadata.js'
import { addColumn, col, drift, dropColumn, EMPLOYEE_REF, INT32, ORDER, only, restrict, retype, snapshot, text } from './fixture.js'

/*
 * What drift review says of a lookup narrowed by its record (0190): the
 * order's employee lookup offers only the employees of the order's team,
 * comparing the employee's team with the order's. The employee's column is
 * read by every search and every check a person picks under, as a
 * condition's is (0189); the order's is a field of its own, whose change
 * reaches the lookup it narrows too.
 */

/** Both tables with a team: a whole number each, nullable. */
const teams = (objects: ObjectMeta[]) => {
  addColumn(objects, 'employee', col('team', 'int', INT32, { nullable: true }))
  addColumn(objects, 'order', col('team', 'int', INT32, { nullable: true }))
}
const BASE = snapshot(teams)
const NARROWED: GenerationRequest = {
  ...ORDER,
  lookups: [...ORDER.lookups, { foreignKey: 'fk_order_created_by', display: ['name'], narrowedBy: [{ column: 'team', by: 'team' }] }],
}
const narrowedDrift = (edit: (objects: ObjectMeta[]) => void) =>
  drift(
    (objects) => {
      teams(objects)
      edit(objects)
    },
    {},
    NARROWED,
    BASE,
  )

describe('diffSnapshots: a lookup narrowed by its record (0190)', () => {
  // The target's column a narrowing compares: gone, every search and every
  // check names a column that is not there; retyped, the record's value is
  // bound by the published type. Each blocks the lookup, as a condition's
  // column does. Watched failing with the narrowing's columns left out of
  // the target's: a dropped employee.team was no change at all.
  test("the target's narrowing column gone or retyped blocks the lookup", () => {
    expect(only(narrowedDrift((objects) => dropColumn(objects, 'employee', 'team')))).toMatchObject({
      kind: 'lookup-changed',
      severity: 'blocking',
      subject: { kind: 'column', object: EMPLOYEE_REF, name: 'team' },
      affects: ['employee'],
      message: expect.stringMatching(/^team of sales\.employee is gone, and the lookup is narrowed by its record by it\. /),
    })
    expect(only(narrowedDrift((objects) => retype(objects, 'employee', 'team', 'nvarchar(10)', text(10))))).toMatchObject({
      kind: 'lookup-changed',
      severity: 'blocking',
      subject: { kind: 'column', object: EMPLOYEE_REF, name: 'team' },
      message: expect.stringMatching(/reads it as its narrowing /),
    })
  })

  // Without SELECT on employee.team no search to pick and no check of a
  // pick can be made, as for a condition's column (0189): create and
  // update stop. Watched failing with the narrowing's columns left out of
  // what a lookup reads on its target: the loss was a note.
  test("losing SELECT on the target's narrowing column stops create and update", () => {
    const report = narrowedDrift((objects) => restrict(objects, 'employee', 'team', { select: false }))
    expect(only(report)).toMatchObject({ severity: 'blocking', affects: ['employee'] })
    expect(only(report).message).toMatch(/employee is narrowed by its record by it/)
    expect(report.writable).toMatchObject({ create: false, update: false })
  })

  // The order's team is the field team's column, and its drift is that
  // field's, as before 0190; the lookup it narrows reads its value too, so
  // a change that affects the field affects the lookup. Watched failing
  // before the report added a narrowed lookup to what a change affects:
  // the dropped order.team affected team alone.
  test('a change that affects a field narrowing a lookup affects the lookup too', () => {
    expect(only(narrowedDrift((objects) => dropColumn(objects, 'order', 'team')))).toMatchObject({
      kind: 'column-dropped',
      affects: ['team', 'employee'],
    })
  })
})
