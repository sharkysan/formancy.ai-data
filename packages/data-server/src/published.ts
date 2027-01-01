import { sentence, updateWithoutReadProblems } from '@formancy/data-core'
import type { Sentence } from '@formancy/data-core'
import type { FastifyBaseLogger } from 'fastify'
import { validateBundle } from './bundle.js'
import type { PublishedBundle } from './bundle.js'
import type { ConfigurationStore } from './config-store.js'
import { CONFIGURATION_ID } from './config-store.js'

/** A form id is a configuration id: lower case, so it means one thing on every filesystem (0013). */
export const FORM_ID = CONFIGURATION_ID

export type Published =
  | { ok: true; version: number; bundle: PublishedBundle }
  | ({ ok: false; status: 404; code: 'unknown-form' | 'unknown-version' } & Sentence)
  | ({ ok: false; status: 500; code: 'corrupt-bundle' } & Sentence)

const unknownForm = (id: string) => ({ ok: false, status: 404, code: 'unknown-form', ...sentence('No form is called {id}.', { id }) }) as const

/**
 * The newest published version of a form, validated again on the way out of
 * the store (0019). One function for both planes, because "a hand-edited
 * version is never served" is one decision and two copies of it could drift.
 *
 * The problems go to the operator's log; the caller learns only that the
 * version is not served.
 */
export async function loadPublished(store: ConfigurationStore, id: string, log: FastifyBaseLogger): Promise<Published> {
  if (!FORM_ID.test(id)) return unknownForm(id)
  const version = await store.latest(id)
  if (version === null) return unknownForm(id)
  return checked(store, id, version, log)
}

/**
 * One published version of a form, by number, validated as `loadPublished`
 * validates the newest (0030): the versions list and a restore read through
 * here, so an older version edited by hand is never served or restored.
 */
export async function loadVersion(store: ConfigurationStore, id: string, version: number, log: FastifyBaseLogger): Promise<Published> {
  if (!FORM_ID.test(id) || (await store.latest(id)) === null) return unknownForm(id)
  return checked(store, id, version, log)
}

async function checked(store: ConfigurationStore, id: string, version: number, log: FastifyBaseLogger): Promise<Published> {
  const document = await store.read(id, version)
  if (document === undefined) return { ok: false, status: 404, code: 'unknown-version', ...sentence('{id} has no version {version}.', { id, version }) }
  const validation = validateBundle(document)
  if (!validation.ok) {
    log.error({ form: id, version, problems: validation.problems }, 'a published bundle failed validation')
    return { ok: false, status: 500, code: 'corrupt-bundle', ...sentence('Version {version} of {id} no longer validates and is not served.', { version, id }) }
  }
  // A stored form that grants update to a role that may not read stays
  // served; update is refused of a person who may not read (0257).
  if (updateWithoutReadProblems(validation.bundle.policy, validation.bundle.bindings).length > 0) {
    log.warn({ form: id, version }, 'a published form grants update to a role that may not read')
  }
  return { ok: true, version, bundle: validation.bundle }
}
