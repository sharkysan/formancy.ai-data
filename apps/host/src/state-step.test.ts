import { describe, expect, test } from 'vitest'
import type { PublishedForm } from '@formancy/data-client'
import type { FormSchema } from '@formancy/spec'
import { withMoves } from './moves.js'
import { stepAnswer, stepLabel, stepLead, stepQuestion, stepSaid, stepsFrom } from './state-step.js'

/*
 * Which steps a record's state offers beside its field, and what each says
 * (0213), without a page: from the moves the server names for the person
 * (0127), the form as the page draws it and the record as stored.
 * step-region.test.tsx holds the page to it under both renderers, and
 * next-step.test.tsx against the real server.
 */

type Moves = NonNullable<PublishedForm['moves']>

const FORM: FormSchema = {
  specVersion: '5',
  id: 'order',
  title: 'Order',
  model: {
    fields: [
      { key: 'status', type: 'text', label: 'Status' },
      { key: 'stage', type: 'number', label: 'Stage' },
    ],
  },
}

const MOVES: Moves = {
  field: 'status',
  moves: [
    { from: null, to: 'draft' },
    { from: 'draft', to: 'placed' },
    { from: 'placed', to: 'shipped' },
    { from: 'placed', to: 'cancelled' },
  ],
  labels: [
    { state: 'shipped', label: 'Shipped' },
    { state: 'placed', label: 'Placed' },
  ],
}

/** The steps of a record stored at `status`, drawn as the page draws it from there. */
const at = (status: unknown, moves: Moves = MOVES) => stepsFrom(moves, withMoves(FORM, moves, typeof status === 'string' ? status : null), { status })

describe('the steps a state offers', () => {
  // One per move the person may make from where the record is, by its label
  // or as its column spells it, in the policy's order: a step from another
  // state, or the one a create starts in, would be refused on every press.
  test('are the moves from the state the record is stored in, by their labels', () => {
    expect(at('placed')).toEqual({
      field: 'status',
      from: 'Placed',
      steps: [
        { to: 'shipped', answer: 'shipped', label: 'Shipped', returns: false },
        { to: 'cancelled', answer: 'cancelled', label: 'cancelled', returns: false },
      ],
    })
    expect(at('draft')).toEqual({ field: 'status', from: 'draft', steps: [{ to: 'placed', answer: 'placed', label: 'Placed', returns: false }] })
  })

  // Whether the person may move it straight back: one they may is taken by
  // its one press (0220), so a step read wrongly as returning would ship an
  // order nobody was asked about, with no Undo after it (0217).
  test('know whether there is a move back', () => {
    const back: Moves = { ...MOVES, moves: [...MOVES.moves, { from: 'placed', to: 'draft' }, { from: 'cancelled', to: 'placed' }] }
    expect(at('draft', back)?.steps.map(({ to, returns }) => [to, returns])).toEqual([['placed', true]])
    expect(at('placed', { ...back, moves: back.moves.filter(({ to }) => to !== 'draft') })?.steps.map(({ to, returns }) => [to, returns])).toEqual([
      ['shipped', false],
      ['cancelled', true],
    ])
  })

  // Nothing to offer: no moves held by the policy, a state that goes
  // nowhere, a record in no state, and a state the person may not read.
  test('are none without a move from where the record is', () => {
    expect(stepsFrom(null, FORM, { status: 'placed' })).toBeNull()
    expect(at('shipped')).toBeNull()
    expect(at(null)).toBeNull()
    expect(at(undefined)).toBeNull()
  })

  // Three buttons in a row would be the select again, always open: with
  // more than two moves the select is the one way.
  test('are none where the record may go to more than two states', () => {
    const three: Moves = { ...MOVES, moves: [...MOVES.moves, { from: 'placed', to: 'held' }] }
    expect(at('placed', three)).toBeNull()
  })

  // A move back to the state the record is in moves nothing, and one named
  // twice is one button.
  test('leave out a move to the state it is in, and name each state once', () => {
    const twice: Moves = {
      field: 'status',
      moves: [
        { from: 'placed', to: 'placed' },
        { from: 'placed', to: 'shipped' },
        { from: 'placed', to: 'shipped' },
      ],
      labels: [],
    }
    expect(at('placed', twice)?.steps.map(({ to }) => to)).toEqual(['shipped'])
  })

  // After a save the form keeps the choice it was opened with (0127), so a
  // state only the next opening offers has no step: its answer would be
  // refused by the form as no option of its own.
  test('offer no state the drawn choice does not', () => {
    const drawnAtDraft = withMoves(FORM, MOVES, 'draft')
    expect(stepsFrom(MOVES, drawnAtDraft, { status: 'placed' })).toBeNull()
  })

  // A whole number held to moves keeps its box, which answers a number: a
  // step's text there would be another value to the field's codec.
  test('answer a whole number’s box with a number', () => {
    const stages: Moves = { field: 'stage', moves: [{ from: '1', to: '2' }], labels: [{ state: '2', label: 'Packed' }] }
    expect(stepsFrom(stages, withMoves(FORM, stages, '1'), { stage: 1 })).toEqual({
      field: 'stage',
      from: '1',
      steps: [{ to: '2', answer: 2, label: 'Packed', returns: false }],
    })
  })
})

describe('what a step says', () => {
  // The button, its question and its answer say whether typed work goes
  // with it: a person who reads "Mark as shipped" has not agreed to a save
  // of what they typed.
  test('names the state, and the save of typed work where there is some', () => {
    expect([stepLabel('Shipped', false), stepQuestion('Shipped', false), stepAnswer('Shipped', false)]).toEqual([
      'Mark as shipped',
      'Mark as shipped?',
      'Mark it as shipped',
    ])
    expect([stepLabel('Shipped', true), stepQuestion('Shipped', true), stepAnswer('Shipped', true)]).toEqual([
      'Save and mark as shipped',
      'Save and mark as shipped?',
      'Save and mark it as shipped',
    ])
  })

  // Said where the button was, once the record is stored there (0220), of
  // the state alone: what else went is on the line of the last save.
  test('says where the record is now, once it is stored', () => {
    expect([stepSaid('Shipped'), stepSaid('QA passed')]).toEqual(['Marked as shipped.', 'Marked as QA passed.'])
  })

  // The label's own words inside a sentence: its first letter small, but
  // never an abbreviation's, nor a letter that names a grade.
  test('writes the label in the middle of a sentence', () => {
    const labels = ['On its way', 'QA passed', 'A', 'in_transit', 'Überfällig']
    expect(labels.map((label) => stepLabel(label, false))).toEqual([
      'Mark as on its way',
      'Mark as QA passed',
      'Mark as A',
      'Mark as in_transit',
      'Mark as überfällig',
    ])
  })

  // What is at stake, before it is done: from where to where, that it is
  // saved at once, that they cannot move it back where they cannot -- said
  // of a move with a way back it would be untrue, since Undo takes that one
  // back (0217) -- and what else goes with it.
  test('says from where to where it goes, whether it can go back, and what is saved with it', () => {
    const shipped = { label: 'Shipped', returns: false }
    expect(stepLead('Status', 'Placed', shipped, false)).toBe(
      'Status goes from Placed to Shipped, and the record is saved at once. You cannot move it straight back.',
    )
    expect(stepLead('Status', 'Draft', { label: 'Placed', returns: true }, false)).toBe('Status goes from Draft to Placed, and the record is saved at once.')
    expect(stepLead('Status', 'Placed', shipped, true)).toBe(
      'Status goes from Placed to Shipped, and the record is saved at once. You cannot move it straight back. Your other changes to the record are saved with it.',
    )
  })
})
