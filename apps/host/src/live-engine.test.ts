import { describe, expect, test } from 'vitest'
import { createFormEngine } from '@formancy/core'
import type { FormSchema } from '@formancy/spec'
import { liveEngine } from './live-engine.js'

const SCHEMA: FormSchema = {
  specVersion: '3',
  id: 'order',
  title: 'Order',
  model: { fields: [{ key: 'customer', type: 'text', label: 'Customer', required: true }] },
}

/** An engine over the form, refused `times` over. */
function refused(times: number): ReturnType<typeof createFormEngine> {
  const engine = createFormEngine({ schema: SCHEMA, formId: 'order' })
  for (let at = 0; at < times; at += 1) engine.applyServerErrors({ customer: ['required'] })
  return engine
}

describe('how often a form was refused, over the engines behind it', () => {
  // Both renderers' error summary takes the keyboard when the count rises.
  // An engine put behind the form that had been refused itself, or the count
  // begun again and the next refusal the same number, would take it from
  // somebody who refused nothing, or not take it when the save is refused.
  // Watched failing with the count of the engine behind now.
  test('does not change with the engine, and rises by one with the next refusal', () => {
    for (const [first, next] of [
      [1, 0],
      [0, 2],
      [2, 2],
    ] as const) {
      const live = liveEngine(refused(first))
      const heard: number[] = []
      live.engine.subscribe(() => heard.push(live.engine.refusals()))
      live.replace(refused(next))
      expect({ first, next, heard }).toEqual({ first, next, heard: [first] })
      live.engine.applyServerErrors({ customer: ['required'] })
      expect(live.engine.refusals()).toBe(first + 1)
    }
  })
})
