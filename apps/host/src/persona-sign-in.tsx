import { useEffect, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { createDataClient } from '@formancy/data-client'
import { language as spokenNow, locale } from './language.js'
import { Ring } from './ring.js'
import type { DemoSession, PersonaCard, SessionIndex } from './demo.js'
import type { Text } from './say.js'
import { t, tNodes, tSentence } from './say.js'
import type { SignedIn } from './sign-in.js'

/** Where the source is, which the page says because formancy.ai/data/demo/ is reached without the README (0070), as the examples page does (0069). */
const REPOSITORY = 'https://github.com/sharkysan/formancy.ai-data'

/** The demo in which Report prints what Data holds, in German; each other language is under it (0248). */
const TOGETHER = 'https://formancy.ai/report/demo/'

/** What the page says while the Worker starts the visitor's server, whose start deploy/demo/Dockerfile's header measures. */
const STARTING = 'Starting your own server and database: the first start takes a few seconds.'

/** How often a page that found every place taken looks again, in milliseconds: often enough that a free one is not left long, and one small request each. */
const LOOKS_AGAIN = 20_000

/** Under the Worker's sentence, which says when a place is free at the latest. */
const WAITS = 'This page looks again by itself: the buttons work as soon as one is free.'

/** Said once a place is free. */
const FREE = 'A demo server is free: choose who to be.'

/** The Worker's code for a sign-in it refused for want of a place. */
const FULL = 'demo-full'

type Asking = 'people' | 'starting' | 'forms' | null

const ASKING = {
  people: 'Asking the demo who you may sign in as…',
  starting: STARTING,
  forms: 'Asking your server for your forms…',
} as const satisfies Readonly<Record<Exclude<Asking, null>, Text>>

/**
 * Signing in to the live demo (0070): the people the demo's Worker lists,
 * each a button that starts the visitor's own server when none runs and
 * answers a token for that person -- then the one request the token form
 * makes, the forms this person may read (0045), through a client made
 * exactly as the token form makes it, at the demo's `base`. The token goes
 * into the client's closure and nowhere else (0029).
 *
 * Each button is described by what that person may do, in the Worker's
 * words, which are derived from the policy the image publishes. A refusal
 * -- a start that failed, a server that has stopped -- is the Worker's or
 * the server's sentence. The buttons are not disabled while a sign-in is
 * under way, for the token form's reason: a disabled button drops the
 * keyboard's focus.
 *
 * While every place is taken (0221) the buttons are unavailable the way the
 * rest of the page's are, `aria-disabled` and described by why, and a press
 * sends nothing: a start would be refused. The page asks again until one is
 * free, and says so. A visitor whose server runs is never told so: they
 * sign in to it again, whoever else waits. `focus` takes the keyboard to the first person when
 * the question comes back after Sign out.
 *
 * The Worker's words are in the language they were asked for in (0244), so
 * another chosen on this card asks for them again: the people stay as they
 * are read until the answer, and where there is none, and what a press was
 * refused with goes, since a press says it in the new one.
 */
export function PersonaSignIn({
  session,
  fetch,
  base,
  onSigningIn,
  onSignedIn,
  focus,
  language,
}: {
  session: DemoSession
  fetch: typeof globalThis.fetch
  base: string
  onSigningIn: () => void
  onSignedIn: (signedIn: SignedIn) => Promise<string | null>
  focus: boolean
  language?: ReactNode
}): ReactElement {
  const [index, setIndex] = useState<SessionIndex | null>(null)
  const [asking, setAsking] = useState<Asking>('people')
  /** Whose button was pressed, while a sign-in is under way. */
  const [pressed, setPressed] = useState<string | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const first = useRef<HTMLButtonElement>(null)
  /** Whether the people are on the page: a list in another language that does not come takes nobody away. */
  const there = useRef(false)
  /** A place came free while this page waited for one. */
  const [freed, setFreed] = useState(false)
  /** Where the page says what becomes of a sign-in. */
  const outcome = useRef<HTMLDivElement>(null)
  const full = index?.full ?? null
  const waiting = full !== null
  const listed = index !== null
  const spoken = spokenNow()
  const [refusedIn, setRefusedIn] = useState(spoken)
  if (refusedIn !== spoken) {
    setRefusedIn(spoken)
    setRefusal(null)
  }

  useEffect(() => {
    if (!waiting) return
    let current = true
    const looking = setInterval(() => {
      void session.personas(true).then((answer) => {
        if (!current || !answer.ok) return
        setIndex(answer.value)
        if (answer.value.full === null) setFreed(true)
      })
    }, LOOKS_AGAIN)
    return () => {
      current = false
      clearInterval(looking)
    }
    // Another language ends a look begun in the one before.
  }, [session, waiting, spoken])

  useEffect(() => {
    let current = true
    void session.personas().then((answer) => {
      if (!current) return
      // Not a sign-in's, begun on the people already here.
      setAsking((now) => (now === 'people' ? null : now))
      if (answer.ok) setIndex(answer.value)
      else if (!there.current) setRefusal(answer.message)
    })
    return () => {
      current = false
    }
  }, [session, spoken])

  useEffect(() => {
    there.current = listed
    if (focus && listed) first.current?.focus()
  }, [focus, listed])

  // A press on the last of the people is below what it is refused with.
  useEffect(() => {
    if (refusal !== null) outcome.current?.scrollIntoView?.({ block: 'nearest' })
  }, [refusal])

  async function signInAs(persona: PersonaCard): Promise<void> {
    if (asking !== null || waiting) return
    setAsking('starting')
    setPressed(persona.id)
    setRefusal(null)
    setFreed(false)
    onSigningIn()
    const started = await session.signIn(persona.id)
    if (!started.ok) {
      // The last place went since the page last looked: it waits for the next.
      const now = started.code === FULL ? await session.personas(true) : null
      setAsking(null)
      if (now?.ok === true && now.value.full !== null) setIndex(now.value)
      else setRefusal(started.message)
      return
    }
    const held = started.value.token
    const client = createDataClient({ token: () => held, fetch, base, language: locale, say: tSentence })
    setAsking('forms')
    const menu = await client.forms()
    const refused = menu.ok ? await onSignedIn({ client, menu: menu.value, name: persona.name }) : menu.message
    setAsking(null)
    setRefusal(refused)
  }

  return (
    <section className="card signin" aria-labelledby="signin-heading">
      <div className="card-head">
        <h2 id="signin-heading" className="card-heading">
          {t('Sign in')}
        </h2>
        {language}
      </div>
      {index === null ? null : (
        <p className="lede">
          {t(
            'Choose who to be. A data server and a PostgreSQL database of your own start on Cloudflare, with sample sales data of the tenants these people work in. They stop {idle} minutes after your last request, and {most} minutes after they started at the latest, and everything you changed goes with them.',
            { idle: index.idleMinutes, most: index.serverMinutes },
          )}{' '}
          <strong>{t('The companies and people here are invented. Please type nothing real.')}</strong>
        </p>
      )}
      {/* Above the people: under them and the small print it was off the screen it answers. */}
      <div ref={outcome}>
        {/* Seen in the pressed person's own row while a sign-in is under way (0231), and heard from here. */}
        <p role="status" className={asking === null || asking === 'people' ? 'hint' : 'unseen'}>
          {asking === 'people' ? <Ring /> : null}
          {asking === null ? (freed && !waiting ? t(FREE) : '') : t(ASKING[asking])}
        </p>
        {refusal === null ? null : (
          <p role="alert" className="problem-box">
            {refusal}
          </p>
        )}
      </div>
      {index === null ? null : (
        <>
          {/* There before it speaks, and polite: it says another number of minutes as they pass. */}
          <div aria-live="polite">
            {full === null ? null : (
              <p className="problem-box" id="demo-full">
                {full} {t(WAITS)}
              </p>
            )}
          </div>
          <ul className="personas" aria-label={t('People')}>
            {index.personas.map((persona, at) => {
              const under = asking !== null && pressed === persona.id
              return (
                <li key={persona.id}>
                  <button
                    ref={at === 0 ? first : undefined}
                    type="button"
                    className="primary"
                    aria-disabled={waiting || (asking !== null && !under) ? 'true' : undefined}
                    aria-busy={under ? 'true' : undefined}
                    aria-describedby={waiting ? `demo-full persona-${persona.id}` : `persona-${persona.id}`}
                    onClick={() => void signInAs(persona)}
                  >
                    {under ? <Ring /> : null}
                    {t('Sign in as {name}', { name: persona.name })}
                  </button>
                  <div className="person-said">
                    <p className="hint" id={`persona-${persona.id}`} data-over={under ? '' : undefined}>
                      {persona.description}
                    </p>
                    {under ? (
                      <p className="hint" aria-hidden="true">
                        {t(ASKING[asking])}
                      </p>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="together-demo">
            {tNodes('An order becomes a printed invoice: {demo}.', {
              demo: <a href={spokenNow() === 'de' ? TOGETHER : `${TOGETHER}en/`}>{t('the demo of Data and Report together')}</a>,
            })}
          </p>
          <p className="hint">
            {t(
              'One cookie holds a random name for your server and nothing else. Whoever holds it can sign in to your server, so it goes only to this demo’s own addresses, no script can read it, and your browser keeps it no longer than its session. The token for the person you choose is held in this tab’s memory and sent only in the Authorization header; reloading the page signs you out, and your server keeps your changes until it stops.',
            )}
          </p>
          <p className="hint">
            {t(
              'Each internet connection can run {n} demo servers at once. To count them, the demo keeps a code made from your IP address and deletes it a little over an hour after your server starts at the latest. It never stores the address itself, but whoever runs the demo could work it out from the code until then.',
              { n: index.connectionServers },
            )}
          </p>
          <p className="standing">
            {tNodes('Formancy Data is source-available: {repository} on GitHub.', { repository: <a href={REPOSITORY}>sharkysan/formancy.ai-data</a> })}
          </p>
        </>
      )}
    </section>
  )
}
