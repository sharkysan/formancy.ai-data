import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * What this repository says of the name (0219): the README and the live
 * demo's foot, in the one sentence formancy.ai's TRADEMARK.md has. That the
 * registers say it too nobody can check from here.
 */
const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(join(repo, path), 'utf8')

/** The sentence, whatever quotes and line breaks its page writes it with. */
const SENTENCE = /["“]formancy["”] is a trademark of\s+Daniel Bacher,\s+registered in\s+Switzerland\s+and applied for in the European Union\./

/** The name with a sign beside it, in a product's name or alone, as git's extended expressions write it. */
const SIGNED = 'formancy( (data|report|health))?("|”|\'|’|`|\\*){0,2} ?(®|\\(R\\)|&reg;|&#174;)'

/** The files git holds that match `pattern`, whatever its letters' case: git answers 1 where there is none. */
function filesWith(pattern) {
  const { status, stdout, stderr } = spawnSync('git', ['grep', '-lIiE', pattern, '--', '.', ':!scripts/trademark.test.mjs'], { cwd: repo, encoding: 'utf8' })
  if (status !== 0 && status !== 1) throw new Error(`git grep: ${stderr}`)
  return stdout.split('\n').filter((path) => path !== '')
}

describe('whose the name is', () => {
  // Reworded in one place, the two would say of one mark that it is
  // registered where it is and where it is not.
  test('is said in one sentence by the README and by the demo', () => {
    for (const path of ['README.md', 'apps/host/src/host.tsx']) expect(read(path), path).toMatch(SENTENCE)
  })

  // The sign says "registered" to a reader anywhere, which is false in every
  // country but one, and in some an offence.
  test('is said by no sign beside the name, in any file git holds', () => {
    expect(filesWith(SIGNED)).toEqual([])
    // And it looks: the name alone is in many.
    expect(filesWith('formancy').length).toBeGreaterThan(100)
  })
})
