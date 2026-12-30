import { useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { createBuilderSession } from '@formancy/builder-core'
import type { BuilderSession } from '@formancy/builder-core'
import { defaultGroup, formGroup } from '@formancy/data-core'
import type { ActionPresentation, FormPolicy, FormTranslation, MetadataSnapshot, StateLabel, StoredListView } from '@formancy/data-core'
import type { Regeneration } from '@formancy/data-server'
import { reviewedBy } from './api.js'
import { BrowseStep } from './browse.js'
import type { Failure, Proposal, ProposalRequest } from './api.js'
import { asked, carriedAgain, carryDraft, decide } from './carry.js'
import type { Carried } from './carry.js'
import { ChooseStep } from './choose.js'
import type { Choice } from './choice.js'
import { proposalFor, sameRef } from './choice.js'
import { ConnectStep } from './connect.js'
import { DriftStep } from './drift.js'
import { GenerateStep } from './generate.js'
import { IdentityList, TOKEN_KEPT } from './identity.js'
import { PolicyStep } from './policy.js'
import { EMPTY_POLICY, pinsDiffer, withRequiredLookupPins } from './policy-model.js'
import { PresentationStep } from './presentation.js'
import { PreviewStep } from './preview.js'
import { PublishStep } from './publish.js'
import { ReviewStep } from './review.js'
import type { SignedIn } from './sign-in.js'
import mark from './mark.svg'

type StepId = 'connect' | 'choose' | 'generate' | 'policy' | 'presentation' | 'preview' | 'publish' | 'drift' | 'review' | 'browse'

/**
 * The journey of plan section 3, in its order. Signing in is the step before
 * these. Under review (0065) nobody publishes directly: the Publish step
 * submits a draft and is called Submit, and the Review step is where
 * drafts are approved, rejected and withdrawn. Browse (0099) is last: it
 * reads a connection's rows, and is no step on the way to a form.
 */
function stepsOf(review: boolean): ReadonlyArray<{ id: StepId; title: string }> {
  return [
    { id: 'connect', title: 'Connect' },
    { id: 'choose', title: 'Choose' },
    { id: 'generate', title: 'Generate' },
    { id: 'policy', title: 'Policy' },
    { id: 'presentation', title: 'Presentation' },
    { id: 'preview', title: 'Preview' },
    { id: 'publish', title: review ? 'Submit' : 'Publish' },
    { id: 'drift', title: 'Drift' },
    ...(review ? [{ id: 'review' as const, title: 'Review' }] : []),
    { id: 'browse', title: 'Browse' },
  ]
}

interface Discovered {
  connection: string
  snapshot: MetadataSnapshot
}

/** A choice, and the connection it was made on: on another database it names nothing. */
interface Chosen {
  connection: string
  choice: Choice
}

/**
 * A proposal, the request that produced it, and the session its presentation
 * is edited in; the list views chosen over it (0105), which are presentation
 * but no part of the session's document, so Undo and Redo leave them be;
 * and, for a draft carried from another (0030), what came across and what
 * did not.
 */
interface Generated {
  request: ProposalRequest
  proposal: Proposal
  session: BuilderSession
  /** In the order a picker lists them; `[]` for none, which the publish leaves out. */
  views: StoredListView[]
  /** The fields the Filter panel does not offer (0123), beside the views. */
  unfiltered: string[]
  /** The labels of the state field's states (0129); `[]` for none, which the publish leaves out. */
  states: StateLabel[]
  /** The group the form is listed under (0143), as its box shows it: the default until another is typed, `null` for none; the publish leaves the default out. */
  group: string | null
  /** The words of its actions (0159, 0163), in the bindings' order, each only what differs from the generator's; `[]` for none, which the publish leaves out. */
  actions: ActionPresentation[]
  /**
   * The form's words in further languages (0242), as the version the draft
   * was regenerated from holds them; `[]` for none. No step edits them yet:
   * they are carried, and the publish leaves out those for what the draft
   * no longer has.
   */
  translations: FormTranslation[]
  carried: Carried | null
}

/**
 * The signed-in studio: the steps on one side, the step on the other.
 *
 * A step that cannot work yet is listed and disabled, with what it waits for,
 * rather than shown and failing. Everything the steps share lives here: what
 * was discovered, what was chosen, the policy, and the generated form with the
 * session its presentation is edited in -- so moving between steps loses
 * nothing.
 */
export function Workbench({ signedIn, onSignOut }: { signedIn: SignedIn; onSignOut: () => void }): ReactElement {
  const { client, identity, connections, administration } = signedIn
  const steps = stepsOf(administration.review)
  const [current, setCurrent] = useState<StepId>('connect')
  const [discovered, setDiscovered] = useState<Discovered | null>(null)
  const [chosen, setChosen] = useState<Chosen | null>(null)
  const [policy, setPolicy] = useState<FormPolicy>(EMPTY_POLICY)
  const [generated, setGenerated] = useState<Generated | null>(null)
  const [publishedId, setPublishedId] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  // A step that changes takes focus to its heading, so a keyboard or screen
  // reader user starts where the new content starts rather than on a button
  // in the list.
  useEffect(() => {
    heading.current?.focus()
  }, [current])

  const waiting: Record<StepId, string | null> = {
    connect: null,
    choose: discovered === null ? 'after a connection is discovered' : null,
    generate: generated === null ? 'after a form is generated' : null,
    policy: generated === null ? 'after a form is generated' : null,
    presentation: generated === null ? 'after a form is generated' : null,
    preview: generated === null ? 'after a form is generated' : null,
    publish: generated === null ? 'after a form is generated' : null,
    drift: null,
    review: null,
    // The server's own refusal, from the administration answer, before the
    // discovery it would otherwise wait for: no discovery gives a browse role.
    browse: administration.refuses.browse !== undefined ? 'needs a browse role' : discovered === null ? 'after a connection is discovered' : null,
  }

  function discovering(): void {
    // A discovery on its way: until it answers, nothing offers to choose a
    // root -- neither Connect's button nor the Steps list -- or Choose would
    // open on the last connection and switch under the operator, emptying
    // what they typed, when this one answered. A refusal leaves nothing.
    setDiscovered(null)
  }

  function discoveredNow(connection: string, snapshot: MetadataSnapshot): void {
    // Discovering is looking, and the Connect step invites comparing what
    // each connection can see. What was chosen, generated and granted on the
    // last database stays until a root is chosen on this one.
    setDiscovered({ connection, snapshot })
  }

  function chose(connection: string, next: Choice): void {
    if (chosen !== null && (chosen.connection !== connection || !sameRef(chosen.choice.root, next.root))) {
      // Another root, or a root on another database: the form, its pins and
      // its policy were about the old one. The Choose step says so on the
      // root, before it is chosen.
      setGenerated(null)
      setPolicy(EMPTY_POLICY)
    }
    setChosen({ connection, choice: next })
  }

  async function generate(request: ProposalRequest): Promise<Failure | null> {
    const outcome = await client.propose(request)
    if (!outcome.ok) return outcome
    setGenerated({
      request,
      proposal: outcome.value,
      session: createBuilderSession(outcome.value.form),
      views: [],
      unfiltered: [],
      states: [],
      group: defaultGroup(outcome.value.bindings.root, outcome.value.snapshot.kind),
      actions: [],
      translations: [],
      carried: null,
    })
    setPolicy((previous) => withRequiredLookupPins(previous, outcome.value.bindings))
    setCurrent('generate')
    return null
  }

  /**
   * The Policy step's "Generate again": a new proposal with the draft's
   * presentation carried onto it, its list views included, as a
   * regeneration carries a published one. A draft regenerated from a
   * version keeps that version as its base, and its reassigned keys,
   * decided or not.
   */
  async function generateAgain(previous: Generated, request: ProposalRequest): Promise<string | null> {
    const outcome = await client.propose(request)
    if (!outcome.ok) return outcome.message
    const carried = carryDraft(
      {
        proposal: previous.proposal,
        edited: previous.session.exportDocument(),
        views: previous.views,
        unfiltered: previous.unfiltered,
        actions: previous.actions,
        translations: previous.translations,
      },
      outcome.value,
    )
    if (!carried.ok) return carried.message
    setGenerated({
      request,
      proposal: outcome.value,
      session: createBuilderSession(carried.form),
      views: carried.views,
      unfiltered: carried.unfiltered,
      // A state is a value, not a field key: its label is carried as it is (0129).
      states: previous.states,
      // So is the group, the form's and no field's (0143); another root starts afresh in Choose.
      group: previous.group,
      // An action's words follow it by its name, as a regeneration carries them (0159).
      actions: carried.actions,
      translations: carried.translations,
      carried: carriedAgain(previous.carried, previous.proposal.bindings, carried, outcome.value.bindings),
    })
    setPolicy((current) => withRequiredLookupPins(current, outcome.value.bindings))
    setCurrent('generate')
    return null
  }

  /**
   * A regeneration taken up as the draft: its base as the proposal, the
   * carried form in a new session, the list views the server carried, the
   * published policy, and the choice and discovery rebuilt from its request
   * and snapshot, so the Choose step and "Generate again" work on it as on
   * any draft.
   */
  function takeUp(regeneration: Regeneration, fresh: string[]): void {
    const { generation, snapshot, base, bindings, notes, form, version } = regeneration
    const { connection, root, formId, title, lookups } = generation
    const versionColumn = generation.versionColumn ?? null
    // A rowversion's touch column (0155) is the request's: left out, the next version would save no record's rows over a saved record.
    const touchColumn = generation.touchColumn ?? null
    // A chain of versions (0113) is the request's too: left out, the next version would be a form of records of their own.
    const validity = generation.validity ?? null
    // So are the stamps (0153): left out, the next version would let a person type who created a record.
    const stamps = generation.stamps ?? []
    // And the actions (0163): left out, the next version would bind none of them.
    const actions = generation.actions ?? []
    const request: ProposalRequest = {
      connection,
      root,
      formId,
      title,
      lookups,
      pinned: generation.pinned ?? [],
      ...(versionColumn === null ? {} : { versionColumn }),
      ...(touchColumn === null ? {} : { touchColumn }),
      ...(validity === null ? {} : { validity }),
      ...(stamps.length === 0 ? {} : { stamps }),
      ...(actions.length === 0 ? {} : { actions }),
    }
    setDiscovered({ connection, snapshot })
    // A lookup's `together` rides on its choice, as its section does, and so does its condition (0189), which nothing here declares.
    setChosen({ connection, choice: { root, formId, title, lookups, versionColumn, touchColumn, validity, stamps, actions } })
    setPolicy(withRequiredLookupPins(regeneration.policy, bindings))
    setGenerated({
      request,
      proposal: { form: base, bindings, notes, snapshot, generation },
      session: createBuilderSession(form),
      views: regeneration.presentation.views ?? [],
      unfiltered: regeneration.presentation.unfiltered ?? [],
      states: regeneration.presentation.states ?? [],
      group: formGroup(regeneration.presentation.group, bindings.root, snapshot.kind),
      actions: regeneration.presentation.actions ?? [],
      translations: regeneration.presentation.translations ?? [],
      carried: {
        from: `version ${String(version)}`,
        version,
        conflicts: regeneration.conflicts,
        fresh,
        undecided: regeneration.keysReassigned,
        kept: [],
        removed: [],
      },
    })
    setPublishedId(formId)
    setCurrent('presentation')
  }

  /** A reassigned key kept or removed: one fewer for the Publish step to wait on; kept, one more for it to confirm. */
  function decided(key: string, decision: 'keep' | 'remove'): void {
    setGenerated((previous) => (previous === null || previous.carried === null ? previous : { ...previous, carried: decide(previous.carried, key, decision) }))
  }

  /** The list views saved, removed or moved in the Presentation step. */
  function viewed(views: StoredListView[]): void {
    setGenerated((previous) => (previous === null ? previous : { ...previous, views }))
  }

  /** The fields ticked or unticked under "The Filter panel offers" (0123). */
  function unfilteredChosen(unfiltered: string[]): void {
    setGenerated((previous) => (previous === null ? previous : { ...previous, unfiltered }))
  }

  /** The labels typed under State labels (0129). */
  function statesChosen(states: StateLabel[]): void {
    setGenerated((previous) => (previous === null ? previous : { ...previous, states }))
  }

  /** The words of the form's actions, typed in the Presentation step (0163). */
  function actionsWorded(actions: ActionPresentation[]): void {
    setGenerated((previous) => (previous === null ? previous : { ...previous, actions }))
  }

  /** The group typed, or cleared by No group (0143). */
  function groupChosen(group: string | null): void {
    setGenerated((previous) => (previous === null ? previous : { ...previous, group }))
  }

  /** Published: the draft's base is now whatever is newest, read when the Publish step opens again. */
  function published(formId: string): void {
    setPublishedId(formId)
    setGenerated((previous) => (previous === null || previous.carried === null ? previous : { ...previous, carried: { ...previous.carried, version: null } }))
  }

  const title = steps.find((entry) => entry.id === current)?.title ?? ''
  const stale = generated !== null && pinsDiffer(generated.request.pinned, policy.rowFilters)

  function body(): ReactElement | null {
    switch (current) {
      case 'connect':
        return (
          <ConnectStep
            client={client}
            connections={connections}
            discovered={discovered}
            onDiscovering={discovering}
            onDiscovered={discoveredNow}
            onChoose={() => setCurrent('choose')}
          />
        )
      case 'drift':
        return <DriftStep client={client} formId={publishedId ?? generated?.request.formId ?? ''} refuses={administration.refuses} onRegenerated={takeUp} />
      case 'review':
        return <ReviewStep client={client} me={identity.actor.id} />
      case 'browse':
        // Keyed by the connection, so a page of another database's rows never stays on screen once it is discovered.
        return discovered === null ? null : (
          <BrowseStep key={discovered.connection} client={client} connection={discovered.connection} snapshot={discovered.snapshot} />
        )
      case 'choose':
        return discovered === null ? null : (
          <ChooseStep
            snapshot={discovered.snapshot}
            connection={discovered.connection}
            choice={chosen?.connection === discovered.connection ? chosen.choice : null}
            onChoice={(next) => chose(discovered.connection, next)}
            policy={policy}
            onRowFilters={(rowFilters) => setPolicy((previous) => ({ ...previous, rowFilters }))}
            generated={generated?.request ?? null}
            onGenerate={generate}
          />
        )
    }
    if (generated === null) return null
    const { proposal, session, request, views, unfiltered, states, group, actions, translations, carried } = generated
    const open = asked(carried, policy)
    switch (current) {
      case 'generate':
        return <GenerateStep proposal={proposal} onNext={() => setCurrent('policy')} />
      case 'policy':
        return (
          <PolicyStep
            bindings={proposal.bindings}
            snapshot={proposal.snapshot}
            session={session}
            policy={policy}
            onPolicy={setPolicy}
            stale={stale}
            onRegenerate={async () => {
              if (chosen === null) return 'nothing is chosen to generate from.'
              return generateAgain(generated, proposalFor(request.connection, chosen.choice, policy.rowFilters))
            }}
            reassigned={open}
            onDecided={decided}
          />
        )
      case 'presentation':
        return (
          <PresentationStep
            session={session}
            base={proposal.form}
            notes={proposal.notes}
            bindings={proposal.bindings}
            views={views}
            onViews={viewed}
            unfiltered={unfiltered}
            onUnfiltered={unfilteredChosen}
            policy={policy}
            states={states}
            onStates={statesChosen}
            engine={proposal.snapshot.kind}
            group={group}
            onGroup={groupChosen}
            actions={actions}
            onActions={actionsWorded}
            carried={carried}
          />
        )
      case 'preview':
        return <PreviewStep session={session} bindings={proposal.bindings} />
      case 'publish':
        return (
          <PublishStep
            client={client}
            connection={request.connection}
            proposal={proposal}
            session={session}
            views={views}
            unfiltered={unfiltered}
            states={states}
            group={group}
            actions={actions}
            translations={translations}
            policy={policy}
            stale={stale}
            regeneratedFrom={carried?.version ?? null}
            undecided={open.map((entry) => entry.field)}
            confirmed={carried?.kept ?? []}
            review={reviewedBy(administration.refuses, 'publish')}
            onPublished={published}
            onDrift={() => setCurrent('drift')}
            onReview={() => setCurrent('review')}
          />
        )
    }
    return null
  }

  return (
    <div className="studio">
      <a className="skip" href="#step">
        Skip to the step
      </a>
      <header className="studio-side">
        <div className="named-studio">
          <img className="mark" src={mark} alt="" />
          <h1 className="brand">Formancy Data Studio</h1>
        </div>
        <section className="signed-in" aria-labelledby="signed-in-heading">
          <h2 id="signed-in-heading">Signed in</h2>
          <IdentityList identity={identity} />
          <p className="hint">{TOKEN_KEPT}</p>
          <button type="button" className="quiet" onClick={onSignOut}>
            Sign out
          </button>
        </section>
        <nav aria-label="Steps">
          <ol className="steps">
            {steps.map((entry, index) => {
              const reason = waiting[entry.id]
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    aria-current={entry.id === current ? 'step' : undefined}
                    disabled={reason !== null}
                    aria-describedby={reason === null ? undefined : `waits-${entry.id}`}
                    onClick={() => setCurrent(entry.id)}
                  >
                    {index + 1}. {entry.title}
                  </button>
                  {reason === null ? null : (
                    <span id={`waits-${entry.id}`} className="waits">
                      {reason}
                    </span>
                  )}
                </li>
              )
            })}
          </ol>
        </nav>
      </header>
      <main id="step" tabIndex={-1} aria-labelledby="step-heading" className="step">
        <h2 id="step-heading" ref={heading} tabIndex={-1}>
          {title}
        </h2>
        {body()}
      </main>
    </div>
  )
}
