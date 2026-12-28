import { askedLanguage, formInEach, inLanguage } from '@formancy/data-core'
import type { AskedLanguage } from '@formancy/data-core'
import type { FormSchema } from '@formancy/spec'
import type { FastifyRequest } from 'fastify'
import type { PublishedBundle } from '../bundle.js'

/*
 * The language a form's names are asked for in (0242), as a route meets it:
 * read where the request is, and applied once to what the store held, so
 * everything a route does after that reads a bundle as it always has.
 *
 * Asked for by the request and never read from a header: the browser sends
 * `Accept-Language` whether or not the page it is on speaks that language,
 * and a page in English with German labels is what nobody asked for.
 */

/** The language of a GET, from its query: `?language=de-CH`. */
export function queriedLanguage(request: FastifyRequest): AskedLanguage {
  return askedLanguage((request.query as { language?: unknown }).language)
}

/** `bundle` in the words of `language`, or as published where it has none in it: as every version before 0030 is, which has no presentation to keep them in. */
export function spoken(bundle: PublishedBundle, language: string | undefined): PublishedBundle {
  return bundle.format === 2 ? inLanguage(bundle, language) : bundle
}

/** The form a file of its records may be headed in the words of: as published, then in each further language it has words in. */
export function headings(bundle: PublishedBundle): [FormSchema, ...FormSchema[]] {
  return bundle.format === 2 ? formInEach(bundle) : [bundle.form]
}
