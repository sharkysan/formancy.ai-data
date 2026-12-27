import type {
  ActionChoice,
  BrowseQuery,
  DriftChange,
  DriftReport,
  GeneratedForm,
  GenerationRequest,
  LookupChoice,
  MetadataSnapshot,
  ObjectRef,
  ReassignedKey,
  StampChoice,
} from '@formancy/data-core'
import type {
  Administration,
  Approval,
  BrowseAnswer,
  BundleV2,
  ConnectionTest,
  DraftQueue,
  DraftRead,
  DraftRejection,
  DraftSubmission,
  HostIdentity,
  Importation,
  PublishedBundle,
  Regeneration,
  Restoration,
} from '@formancy/data-server'

/**
 * The studio's whole vocabulary: the data server's administrator plane, and
 * `/v1/whoami` to show who a token says somebody is (0024).
 *
 * One function per route, and no route that is not one of these. The runtime
 * plane -- records and lookups -- is for the host application's people and is
 * not called from here, so publishing a form and writing a business record stay
 * different permissions all the way out to the screen (0020). Reading rows is
 * the administrator plane's browse alone, which a browse role grants (0099),
 * and which writes nothing.
 *
 * The response types are the server's own exports and data-core's, never
 * restated: a shape the server changes is a type error here before it is a
 * blank pane.
 */

/** Why the server, or the network, said no. `problems`, `current`, `changes`, `drift` and `keys` are carried when the server sends them. */
export interface Failure {
  ok: false
  /** The HTTP status, or 0 when nothing answered. */
  status: number
  /** The server's stable code (`forbidden`, `conflict`, `invalid-bundle`...), or the studio's own for a transport failure. */
  code: string
  /** A sentence, from the server when it sent one. */
  message: string
  /** Every reason a bundle cannot be published (422 `invalid-bundle`). */
  problems?: string[]
  /** The version somebody else published first (409 `conflict`). */
  current?: number | null
  /** The changes that block restoring a version (409 `incompatible`). */
  changes?: DriftChange[]
  /** The drift of a form that can no longer be generated (422 `cannot-generate`). */
  drift?: DriftReport
  /** The keys a publish or an import grants on that stood for something else in the version it replaces, not confirmed (422 `keys-reassigned`, 0039). */
  keys?: ReassignedKey[]
}

export type Outcome<T> = { ok: true; value: T } | Failure

/** What the studio asks the generator for: the body of `POST /v1/form-proposals`. */
export interface ProposalRequest {
  connection: string
  root: ObjectRef
  formId: string
  title: string
  lookups: LookupChoice[]
  pinned: string[]
  versionColumn?: string
  /** A rowversion root's touch column, as the administrator confirmed it (0155); a lookup's `together` rides on its choice. */
  touchColumn?: string
  /** The root's rows are versions of one thing, each valid from `from` until `to` (0113). */
  validity?: { from: string; to: string }
  /** The columns the server stamps, as the administrator confirmed them (0153). */
  stamps?: StampChoice[]
  /** The routines bound as actions over the open record, as the administrator mapped them (0159, 0163); a request naming one is discovered with the routines in scope (0161). */
  actions?: ActionChoice[]
}

/**
 * A proposal: the generator's form, bindings and notes, the snapshot to
 * publish them with, and the request as the server read it -- which a
 * format-2 bundle keeps, so the form can be generated again (0030).
 */
export type Proposal = GeneratedForm & { snapshot: MetadataSnapshot; generation: GenerationRequest }

/** A drift report, and the published version it was computed for. */
export type Drift = DriftReport & { version: number }

/** A published version. Format 1 is still served; narrow on `format` before reading a base or a presentation. */
export interface Published {
  version: number
  bundle: PublishedBundle
}

export interface AdminClient {
  whoami(): Promise<Outcome<HostIdentity>>
  connections(): Promise<Outcome<string[]>>
  test(connection: string): Promise<Outcome<ConnectionTest>>
  /** With `routines`, the routines in scope too, which a snapshot records only when asked (0158, 0163). */
  metadata(connection: string, routines?: boolean): Promise<Outcome<MetadataSnapshot>>
  propose(request: ProposalRequest): Promise<Outcome<Proposal>>
  /**
   * `keysConfirmed`: the keys of a regeneration's `keysReassigned` the person
   * kept, as it reported them; the server refuses grants on one it is not
   * told of (0039).
   */
  publish(formId: string, expectedBase: number | null, bundle: Bundle, keysConfirmed?: readonly ReassignedKey[]): Promise<Outcome<{ version: number }>>
  latest(formId: string): Promise<Outcome<Published>>
  drift(formId: string): Promise<Outcome<Drift>>
  /** Every published version of a form, ascending. */
  versions(formId: string): Promise<Outcome<number[]>>
  version(formId: string, version: number): Promise<Outcome<Published>>
  /** The newest version generated again from the database now, its presentation carried. Writes nothing. */
  regenerate(formId: string): Promise<Outcome<Regeneration>>
  /** Republish `version` as the next one, when drift against it blocks nothing. */
  restore(formId: string, version: number, expectedBase: number): Promise<Outcome<Restoration>>
  /**
   * Write another deployment's version file as the next version here (0062),
   * over `expectedBase`, the newest version here or `null` for none. The
   * file is sent as it was read: the server checks it as a publish, and
   * gates it on this deployment's database as a restore, and the studio
   * does neither for it. `keysConfirmed`: exactly the keys a refusal listed.
   */
  importVersion(formId: string, expectedBase: number | null, bundle: unknown, keysConfirmed?: readonly ReassignedKey[]): Promise<Outcome<Importation>>
  /**
   * Whether this deployment reviews publication (0065), whether this
   * caller publishes, and every operation the server refuses them, each
   * with its code and sentence: what the studio hides, and says why.
   */
  administration(): Promise<Outcome<Administration>>
  /**
   * Under review, a version submitted as a draft over `expectedBase`, for a
   * publisher other than its submitter to approve: the body a publish or an
   * import sends, checked as they are, and nothing written to the versions.
   */
  submitDraft(formId: string, expectedBase: number | null, bundle: unknown, keysConfirmed?: readonly ReassignedKey[]): Promise<Outcome<DraftSubmission>>
  /** The drafts waiting for review, each with what this caller may not do with it. */
  drafts(): Promise<Outcome<DraftQueue>>
  draft(formId: string, draft: number): Promise<Outcome<DraftRead>>
  /** The draft published as the next version, after the server has checked it again against the database now. */
  approveDraft(formId: string, draft: number): Promise<Outcome<Approval>>
  /** The draft rejected -- or, by its submitter, withdrawn. Nothing is published. */
  rejectDraft(formId: string, draft: number): Promise<Outcome<DraftRejection>>
  /** One page of a table or view's rows, as the connection's account reads them (0099). Needs a browse role; writes nothing. */
  browse(connection: string, query: BrowseQuery): Promise<Outcome<BrowseAnswer>>
}

/**
 * Whether the server sends `operation` through review for this caller
 * (0065): its sentence saying so, from the administration answer, or
 * `null` where the operation writes a version itself. Read from the
 * refusal's code, not from `review` alone, so a step submits a draft
 * exactly where the server would refuse it the direct way.
 */
export function reviewedBy(refuses: Administration['refuses'], operation: 'publish' | 'import'): string | null {
  const refused = refuses[operation]
  return refused?.code === 'review-required' ? refused.message : null
}

/**
 * What the studio publishes: the server's format-2 bundle (0030), the four
 * concerns of plan section 9 with the generated base and the presentation
 * chosen over it.
 */
export type Bundle = BundleV2

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The server's refusal body, read for what it says and nothing assumed. */
function failure(status: number, body: unknown): Failure {
  if (!isRecord(body) || typeof body['message'] !== 'string') {
    return { ok: false, status, code: 'unexpected', message: `The server answered ${String(status)} with something that is not the data server's answer.` }
  }
  const problems = body['problems']
  const current = body['current']
  const changes = body['changes']
  const drift = body['drift']
  const keys = body['keys']
  return {
    ok: false,
    status,
    code: typeof body['code'] === 'string' ? body['code'] : `http-${String(status)}`,
    message: body['message'],
    ...(Array.isArray(problems) ? { problems: problems.map(String) } : {}),
    ...(current === null || typeof current === 'number' ? { current } : {}),
    // The server's own drift types, as every success here is read: a shape it changes is its tests' to catch.
    ...(Array.isArray(changes) ? { changes: changes as DriftChange[] } : {}),
    ...(isRecord(drift) ? { drift: drift as unknown as DriftReport } : {}),
    ...(Array.isArray(keys) ? { keys: keys as ReassignedKey[] } : {}),
  }
}

/** A path segment from a name the server gave or the person typed: encoded, so it is one segment. */
const segment = encodeURIComponent

/** Whether `path` holds a name that addresses no route of its own: `fetch` resolves `.` and `..` before it sends, and an empty one is the route above. */
const elsewhere = (path: string): boolean => {
  const [route = ''] = path.split('?')
  return route
    .split('/')
    .slice(1)
    .some((part) => part === '' || part === '.' || part === '..')
}

/**
 * A client for one signed-in operator.
 *
 * The token is a closure variable and nothing else: not written to storage, a
 * cookie or the address, so it lives exactly as long as this tab's page does.
 * `fetch` is the browser's in the studio and the real server's, behind a fake,
 * in the suite.
 */
export function createAdminClient({ token, fetch, base = '' }: { token: string; fetch: typeof globalThis.fetch; base?: string }): AdminClient {
  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Outcome<T>> {
    if (elsewhere(path)) return { ok: false, status: 0, code: 'invalid-name', message: 'A name that is empty, "." or ".." cannot address a route.' }
    let response: Response
    try {
      response = await fetch(`${base}${path}`, {
        method,
        // The administrator plane never redirects; following one would carry the token to another route, or another host.
        redirect: 'manual',
        headers: {
          authorization: `Bearer ${token}`,
          accept: 'application/json',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
    } catch {
      return { ok: false, status: 0, code: 'network', message: 'The data server could not be reached from this page.' }
    }
    let parsed: unknown
    try {
      parsed = await response.json()
    } catch {
      parsed = undefined
    }
    if (!response.ok) return failure(response.status, parsed)
    if (parsed === undefined) return failure(response.status, undefined)
    return { ok: true, value: parsed as T }
  }

  return {
    whoami: () => call('GET', '/v1/whoami'),
    connections: async () => {
      const listed = await call<{ connections: string[] }>('GET', '/v1/connections')
      return listed.ok ? { ok: true, value: listed.value.connections } : listed
    },
    test: (connection) => call('POST', `/v1/connections/${segment(connection)}/test`),
    metadata: (connection, routines = false) => call('GET', `/v1/connections/${segment(connection)}/metadata${routines ? '?routines=true' : ''}`),
    propose: (request) => call('POST', '/v1/form-proposals', request),
    publish: (formId, expectedBase, bundle, keysConfirmed = []) =>
      call('POST', `/v1/forms/${segment(formId)}/versions`, { expectedBase, bundle, ...(keysConfirmed.length === 0 ? {} : { keysConfirmed }) }),
    latest: (formId) => call('GET', `/v1/forms/${segment(formId)}/versions/latest`),
    drift: (formId) => call('POST', `/v1/forms/${segment(formId)}/drift`),
    versions: async (formId) => {
      const listed = await call<{ versions: number[] }>('GET', `/v1/forms/${segment(formId)}/versions`)
      return listed.ok ? { ok: true, value: listed.value.versions } : listed
    },
    version: (formId, version) => call('GET', `/v1/forms/${segment(formId)}/versions/${String(version)}`),
    regenerate: (formId) => call('POST', `/v1/forms/${segment(formId)}/regenerations`),
    restore: (formId, version, expectedBase) => call('POST', `/v1/forms/${segment(formId)}/restorations`, { version, expectedBase }),
    importVersion: (formId, expectedBase, bundle, keysConfirmed = []) =>
      call('POST', `/v1/forms/${segment(formId)}/imports`, { expectedBase, bundle, ...(keysConfirmed.length === 0 ? {} : { keysConfirmed }) }),
    administration: () => call('GET', '/v1/administration'),
    submitDraft: (formId, expectedBase, bundle, keysConfirmed = []) =>
      call('POST', `/v1/forms/${segment(formId)}/drafts`, { expectedBase, bundle, ...(keysConfirmed.length === 0 ? {} : { keysConfirmed }) }),
    drafts: () => call('GET', '/v1/drafts'),
    draft: (formId, draft) => call('GET', `/v1/forms/${segment(formId)}/drafts/${String(draft)}`),
    approveDraft: (formId, draft) => call('POST', `/v1/forms/${segment(formId)}/drafts/${String(draft)}/approval`),
    rejectDraft: (formId, draft) => call('POST', `/v1/forms/${segment(formId)}/drafts/${String(draft)}/rejection`),
    browse: (connection, query) => call('POST', `/v1/connections/${segment(connection)}/browse`, query),
  }
}
