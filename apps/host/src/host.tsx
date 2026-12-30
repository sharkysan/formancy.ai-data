import { useEffect, useMemo, useState } from 'react'
import type { MouseEvent, ReactElement } from 'react'
import type { DemoSession } from './demo.js'
import { arrivingLanguage, LANGUAGES, speak, writeLanguage } from './language.js'
import type { Language } from './language.js'
import { LanguageChoice } from './language-choice.js'
import { readPage } from './page.js'
import type { Page } from './page.js'
import mark from './mark.svg'
import { browserStorage } from './prefs.js'
import { Ring } from './ring.js'
import { SaveContext, saveFile } from './save-file.js'
import type { SaveFile } from './save-file.js'
import { t, tNodes } from './say.js'
import { SignIn } from './sign-in.js'
import type { SignedIn } from './sign-in.js'

/**
 * The workspace, AG Grid with it, is a chunk of its own: the sign-in page
 * does not wait for a grid it does not draw (0047). It is asked for as the
 * person signs in, while the server is asked who they are, and the sign-in
 * page stays until it is there (0233): drawn by `lazy`, it came a third of
 * a second after it was loaded, which is how long React keeps a fallback.
 * Asked for once, and again after it did not come.
 */
let loading: Promise<typeof import('./workspace.js')> | undefined
const workspace = () =>
  (loading ??= import('./workspace.js').catch((error: unknown) => {
    loading = undefined
    throw error
  }))

/** The page's title, as index.html has it before this page speaks. */
export const TITLE = 'Formancy Data host: published forms, their records and their rows'

const ALL: readonly Language[] = LANGUAGES.map(({ code }) => code)

/** What is said where it does not come: a page half loaded, or its files replaced since. */
export const NOT_LOADED = 'You are signed in, but the rest of this page could not be loaded. Reload the page and sign in again.'

/** That the name is a trademark (0219): by country, and by no sign, since a mark applied for is not registered. Its owner is named in the legal notice beside it (0240). */
const TRADEMARK = '“formancy” is a trademark registered in Switzerland and applied for in the European Union.'

/**
 * The workspace's frame while the forms are asked for in another language
 * (0242): empty, since the forms there are named in the language before, and
 * one opened now would keep that name for as long as it is open. An answer
 * that is quick is not worth a flash of words (`opening-said`, 0231).
 */
function Renaming({ page }: { page: Page }): ReactElement {
  return (
    <div className="workspace" data-page={page}>
      {/* Where the forms will be: the frame keeps its two columns. */}
      <div />
      <main id="host-main" className="workspace-main" tabIndex={-1}>
        <p role="status" className="status opening-said" data-kind="loading">
          <Ring />
          {t('Asking the server for your forms…')}
        </p>
      </main>
    </div>
  )
}

/**
 * The host page: what a host application's people see of the forms published
 * to them, on the runtime plane and nothing else (0029, the mirror of 0024).
 * Signed out, it asks for a token; signed in, it is a workspace (0047) -- the
 * forms the person may read, a grid of a form's records, and a record's form
 * under `@formancy/react` and `@formancy/angular`, with its child rows below.
 *
 * Every request goes through the one client the sign-in made, to this page's
 * own origin, under `base` -- `''` unless the live demo's build gives its
 * path (0070), where `session` also replaces the token with the demo's
 * people, and the foot says that the name is a trademark: the demo is its owner's own. The token lives in that client's closure and nowhere else, so
 * signing out -- or reloading -- forgets it.
 *
 * The page speaks one language at a time (0241, language.ts), and another
 * draws the workspace anew, for whoever is signed in: the address keeps the
 * form, its layout and its view, and the record open is closed. The forms
 * are asked for again first, since the server names them in the language
 * they are asked for in (0242); where it does not answer, they keep the
 * names they have, and the page speaks its new language all the same.
 *
 * The skip link puts the keyboard on main and does nothing else: it does not
 * navigate, so the address, which holds the workspace's state, and the
 * history stay as they were.
 *
 * A file the page makes -- Download CSV (0080) -- is handed to `save`: the
 * browser's download unless the page is mounted with another, as the suites
 * mount it in jsdom, which has no object URLs.
 */
export function Host({
  fetch,
  base = '',
  session,
  save = saveFile,
  page,
  start,
  languages = ALL,
}: {
  fetch: typeof globalThis.fetch
  base?: string
  session?: DemoSession | undefined
  save?: SaveFile
  /** The page the workspace is drawn as until a person chooses (0210): Classic, but for the live demo's build. */
  page?: Page | undefined
  /** The forms a person who has opened none in this browser arrives on, the first they may read (0234): none, but for the live demo's build. */
  start?: readonly string[] | undefined
  /** The languages the page is offered in (0241): every one it has words in, but for the live demo's build. */
  languages?: readonly Language[] | undefined
}): ReactElement {
  const [signedIn, setSignedIn] = useState<(SignedIn & Pick<Awaited<ReturnType<typeof workspace>>, 'Workspace'>) | null>(null)
  // Signed out from the workspace, rather than arrived: the question takes
  // the keyboard then, and only then -- on arrival the skip link is first.
  const [signedOut, setSignedOut] = useState(false)
  const storage = useMemo(browserStorage, [])
  // Set before anything is drawn, since everything drawn is said in it.
  const [spoken, setSpoken] = useState<Language>(() => {
    const first = arrivingLanguage(storage, languages)
    speak(first)
    return first
  })
  /** The language was changed from the workspace, which is drawn anew: the keyboard goes back to the choice. */
  const [turned, setTurned] = useState(false)
  /** The forms are being asked for in the language just chosen, and the workspace waits for their names. */
  const [renaming, setRenaming] = useState(false)

  useEffect(() => {
    document.documentElement.lang = spoken
    document.title = t(TITLE)
  }, [spoken])

  const choose = (chosen: Language): void => {
    writeLanguage(storage, chosen)
    speak(chosen)
    setSpoken(chosen)
    if (signedIn === null) return
    setTurned(true)
    setRenaming(true)
    void signedIn.client.forms().then((menu) => {
      if (menu.ok) setSignedIn({ ...signedIn, menu: menu.value })
      setRenaming(false)
    })
  }

  /** Signed in once the workspace is there to draw; the sentence to say where it is not. */
  const enter = async (as: SignedIn): Promise<string | null> => {
    try {
      const { Workspace } = await workspace()
      setSignedIn({ ...as, Workspace })
      return null
    } catch {
      return t(NOT_LOADED)
    }
  }

  const skip = (event: MouseEvent<HTMLAnchorElement>): void => {
    event.preventDefault()
    document.getElementById('host-main')?.focus()
  }

  return (
    <SaveContext.Provider value={save}>
      <div className={signedIn === null ? 'page' : 'page in'}>
        <a className="skip" href="#host-main" onClick={skip}>
          {t('Skip to the workspace')}
        </a>
        <header className={signedIn === null ? 'masthead' : 'masthead appbar'}>
          <div className="named">
            <img className="mark" src={mark} alt="" />
            <h1>Formancy Data</h1>
          </div>
          {signedIn === null ? (
            <p className="lead">
              {tNodes(
                'What a host application’s people see: the forms they may read, their records in a grid, and each record drawn by {react} and {angular} through {client}. Every answer is the data server’s.',
                {
                  react: <code>@formancy/react</code>,
                  angular: <code>@formancy/angular</code>,
                  client: <code>@formancy/data-client</code>,
                },
              )}
            </p>
          ) : null}
        </header>

        {signedIn === null ? (
          <main id="host-main" tabIndex={-1}>
            <SignIn
              fetch={fetch}
              base={base}
              session={session}
              onSigningIn={() => void workspace().catch(() => undefined)}
              onSignedIn={enter}
              focus={signedOut}
              language={<LanguageChoice offered={languages} onLanguage={choose} />}
            />
          </main>
        ) : renaming ? (
          <Renaming page={readPage(storage) ?? page ?? 'classic'} />
        ) : (
          // Another language draws it anew: Renaming stood in its place.
          <signedIn.Workspace
            signedIn={signedIn}
            languages={languages}
            onLanguage={choose}
            turned={turned}
            {...(page === undefined ? {} : { page })}
            {...(start === undefined ? {} : { start })}
            onSignOut={() => {
              setSignedIn(null)
              setTurned(false)
              setSignedOut(true)
            }}
          />
        )}

        <footer className="colophon">
          <p>
            <a href="https://formancy.ai/legal/">{t('Legal notice')}</a> · <a href="https://formancy.ai/privacy/">{t('Privacy')}</a>
          </p>
          <p>{t('Formancy Data is source-available, not open source. The formancy packages it renders with are Apache-2.0.')}</p>
          {session === undefined ? null : <p className="trademark">{t(TRADEMARK)}</p>}
        </footer>
      </div>
    </SaveContext.Provider>
  )
}
