import { expect, test } from 'vitest'
import { NEVER_STOPPED } from './signal.js'

// A save reads a record's rows whether or not its browser is still there
// (0031), and says so with this signal. One that said it was aborted would
// stop that read before it was sent, and one that called its listeners would
// stop it part-way: either way the save would be refused for nobody's reason.
test('never says it was aborted, and never calls a listener', () => {
  const calls: string[] = []
  const listener = (): void => void calls.push('aborted')
  NEVER_STOPPED.addEventListener('abort', listener, { once: true })
  NEVER_STOPPED.removeEventListener('abort', listener)
  expect(NEVER_STOPPED.aborted).toBe(false)
  expect(NEVER_STOPPED.reason).toBeUndefined()
  expect(calls).toEqual([])
})

// One value is shared by every save in the process: a caller that could mark
// it aborted would stop the reads of all the others.
test('cannot be changed by one of its callers', () => {
  expect(Object.isFrozen(NEVER_STOPPED)).toBe(true)
})
