import type { FastifyBaseLogger } from 'fastify'
import { validateBundle } from './bundle.js'
import type { PublishedBundle } from './bundle.js'
import type { ConfigurationStore } from './config-store.js'
import { CONFIGURATION_ID } from './config-store.js'

/** A form id is a configuration id: lower case, so it means one thing on every filesystem (0013). */
export const FORM_ID = CONFIGURATION_ID

export type Published =
  | { ok: true; version: number; bundle: PublishedBundle }
  | { ok: false; status: 404; code: 'unknown-form' | 'unknown-version'; message: string }
  | { ok: false; status: 500; code: 'corrupt-bundle'; message: string }

/**
 * The newest published version of a form, validated again on the way out of
 * the store (0019). One function for both planes, because "a hand-edited
 * version is never served" is one decision and two copies of it could drift.
 *
 * The problems go to the operator's log; the caller learns only that the
 * version is not served.
 */
export async function loadPublished(store: ConfigurationStore, id: string, log: FastifyBaseLogger): Promise<Published> {
  const unknown = { ok: false, status: 404, code: 'unknown-form', message: `No form is called ${id}.` } as const
  if (!FORM_ID.test(id)) return unknown
  const version = await store.latest(id)
  if (version === null) return unknown
  return checked(store, id, version, log)
}

/**
 * One published version of a form, by number, validated as `loadPublished`
 * validates the newest (0030): the versions list and a restore read through
 * here, so an older version edited by hand is never served or restored.
 */
export async function loadVersion(store: ConfigurationStore, id: string, version: number, log: FastifyBaseLogger): Promise<Published> {
  if (!FORM_ID.test(id) || (await store.latest(id)) === null) return { ok: false, status: 404, code: 'unknown-form', message: `No form is called ${id}.` }
  return checked(store, id, version, log)
}

async function checked(store: ConfigurationStore, id: string, version: number, log: FastifyBaseLogger): Promise<Published> {
  const document = await store.read(id, version)
  if (document === undefined) return { ok: false, status: 404, code: 'unknown-version', message: `${id} has no version ${String(version)}.` }
  const validation = validateBundle(document)
  if (!validation.ok) {
    log.error({ form: id, version, problems: validation.problems }, 'a published bundle failed validation')
    return { ok: false, status: 500, code: 'corrupt-bundle', message: `Version ${String(version)} of ${id} no longer validates and is not served.` }
  }
  // Published under its own id alone (publishing.ts), and served so: a
  // directory renamed or copied, or one a file system finds under a second
  // name, as Windows finds `order.` at `order`, would be a form the trail
  // and a person's views know by another name.
  if (validation.bundle.form.id !== id) {
    log.error({ form: id, version, holds: validation.bundle.form.id }, 'a stored version is another form')
    return { ok: false, status: 500, code: 'corrupt-bundle', message: `Version ${String(version)} of ${id} is not a version of ${id} and is not served.` }
  }
  return { ok: true, version, bundle: validation.bundle }
}
