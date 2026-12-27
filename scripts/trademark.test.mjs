import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * What this repository says of the name (0219): the README, in the one
 * sentence formancy.ai's TRADEMARK.md has, and the live demo's foot, which
 * says the same without the owner (0240): the legal notice it links names
 * them. That the registers say it too nobody can check from here.
 */
const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (path) => readFileSync(join(repo, path), 'utf8')

/** The sentence, whatever quotes and line breaks its page writes it with: the owner, where it names one, and where the name is what. */
const SENTENCE = /["“]formancy["”] is a trademark(?: of\s+(?<owner>[^,]+),)?\s+(?<where>registered in\s+[^.]+)\./
const said = (path) => SENTENCE.exec(read(path))?.groups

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
  test('is said of the same countries by the README and by the demo', () => {
    const where = said('README.md')?.where?.replaceAll(/\s+/g, ' ')
    expect(where).toBe('registered in Switzerland and applied for in the European Union')
    expect(said('apps/host/src/host.tsx')?.where).toBe(where)
  })

  // Whoever tries the demo has no use for a private person's name on every
  // page of it; the legal notice the foot links has to have it.
  test('is said with its owner by the README, and by no page of the apps', () => {
    const owner = said('README.md')?.owner ?? ''
    expect(owner).toMatch(/^\S+ \S+$/)
    expect(filesWith(owner).filter((path) => /^apps\/[^/]+\/(?:src|public|index\.html)/.test(path) && !/\.test\.tsx?$/.test(path))).toEqual([])
  })

  // The sign says "registered" to a reader anywhere, which is false in every
  // country but one, and in some an offence.
  test('is said by no sign beside the name, in any file git holds', () => {
    expect(filesWith(SIGNED)).toEqual([])
    // And it looks: the name alone is in many.
    expect(filesWith('formancy').length).toBeGreaterThan(100)
  })
})
