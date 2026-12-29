import { useRef, useState } from 'react'
import type { KeyboardEvent, ReactElement, RefObject } from 'react'
import type { FormMenu } from '@formancy/data-client'
import { DensityChoice } from './density-choice.js'
import { FindForm, plain } from './find-form.js'
import { FormGroups } from './form-groups.js'
import { formList } from './form-list.js'
import { LanguageChoice } from './language-choice.js'
import type { Language } from './language.js'
import type { Layout } from './layout.js'
import { LinkedForms, useKeptKeyboard } from './linked-forms.js'
import type { Linked } from './linked-forms.js'
import { PageChoice } from './page-choice.js'
import type { Frame } from './page.js'
import { t } from './say.js'

/** From how many forms on the sheet has a box to find one in: fewer are read at a glance. */
const FINDS_FROM = 9

/** The id of the way to the other page, which the keyboard goes to where Display is not drawn. */
export const PAGE_CHOICE = 'page-choice'

/**
 * The forms this person may read (0045), as the server's menu names them
 * (0144): Find a form (`find-form.tsx`), then the forms under their groups
 * (`form-groups.tsx`, 0143), narrowed as the person types, then the forms
 * linked to the one open (`linked-forms.tsx`), then what is the person's and no form's: Density
 * (`density-choice.tsx`, 0209), the page's language (`language-choice.tsx`, 0241) and Sign out. A sidebar on
 * a wide window and a band of tabs on a narrower one (UX-SPEC §5.4). The
 * search narrows the groups and not the linked forms, and stays as typed
 * after a form is chosen until the person empties it.
 *
 * With no form open the list is the page (0234): the same parts as a
 * `sheet`, the groups beside each other, in main and not beside it.
 *
 * The keyboard: Tab from the box goes into the list, Down from the box to
 * its first form; on a form, Down and Up without a modifier move to the
 * next and the one before, through the groups and the linked forms, and Up
 * from the first back to the box.
 */
export function FormsNav({
  menu,
  current,
  layout,
  linked,
  headingRef,
  signOutRef,
  frame,
  narrow = false,
  sheet = false,
  who,
  search,
  onSearch,
  onChoose: choose,
  onSignOut,
  languages = [],
  onLanguage = () => undefined,
}: {
  menu: FormMenu
  current: string | null
  layout: Layout
  /** The forms linked to the open form, or null while none is open. */
  linked: Linked | null
  headingRef: RefObject<HTMLHeadingElement | null>
  signOutRef: RefObject<HTMLButtonElement | null>
  /** The page and its density, chosen at the foot on the classic page: the everyday page has Display (0210). */
  frame: Frame
  /** The window draws Forms over the page rather than beside it: the everyday page then folds the list away once a form is open (0210). */
  narrow?: boolean
  /** No form is open, and the list is what main holds. */
  sheet?: boolean
  /** Who is signed in, where the sign-in knew their name (0239). */
  who?: string | undefined
  /** What Find a form holds: the workspace's, since the list moves out of main as a form opens. */
  search: string
  onSearch: (search: string) => void
  /** A form chosen; `from` is what the keyboard goes back to if the person keeps their unsaved work. */
  onChoose: (formId: string, from: HTMLElement) => void
  onSignOut: () => void
  /** The languages the page is offered in (0241): none to choose where it is given none. */
  languages?: readonly Language[]
  onLanguage?: (chosen: Language) => void
}): ReactElement {
  const [unfolded, setUnfolded] = useState(false)
  const folds = frame.page === 'everyday' && narrow && current !== null
  const folded = folds && !unfolded
  const onChoose = (formId: string, from: HTMLElement): void => {
    setUnfolded(false)
    choose(formId, from)
  }
  const box = useRef<HTMLInputElement>(null)
  const lists = useRef<HTMLDivElement>(null)
  const list = formList(menu.forms, search)
  const linking = { current, layout, onChoose, plain: frame.page === 'everyday' }
  useKeptKeyboard(lists, () => box.current ?? headingRef.current)

  /** The links listed, in the order they are drawn: what Down and Up move along. */
  const links = (): HTMLAnchorElement[] => [...(lists.current?.querySelectorAll<HTMLAnchorElement>('a.form-link') ?? [])]

  const onListKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if ((event.key !== 'ArrowDown' && event.key !== 'ArrowUp') || !plain(event)) return
    const all = links()
    const at = all.findIndex((link) => link === event.target)
    if (at < 0) return
    event.preventDefault()
    const to = event.key === 'ArrowDown' ? all[Math.min(at + 1, all.length - 1)] : at === 0 ? box.current : all[at - 1]
    to?.focus()
  }

  return (
    <nav className={sheet ? 'forms-sheet' : 'forms'} aria-label={t('Forms')}>
      <h2 className={sheet ? 'forms-sheet-heading' : 'eyebrow forms-heading'} id="forms-heading" tabIndex={-1} ref={headingRef}>
        {t(!sheet ? 'Forms' : menu.forms.length === 0 ? 'No forms you may read' : 'Choose a form')}
      </h2>
      {folds ? (
        <button type="button" className="button forms-toggle" aria-expanded={!folded} aria-controls="forms-fold" onClick={() => setUnfolded(folded)}>
          {t(folded ? 'Show the forms' : 'Hide the forms')}
          <svg aria-hidden="true" focusable="false" width="12" height="12" viewBox="0 0 16 16">
            <path
              d={folded ? 'm4 6 4 4 4-4' : 'm4 10 4-4 4 4'}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      ) : null}
      <div id="forms-fold" className="forms-fold" hidden={folded}>
        {menu.forms.length === 0 ? (
          <p role="status" className="status">
            {t('Ask your administrator for access, then sign in again.')}
          </p>
        ) : sheet && menu.forms.length < FINDS_FROM ? null : (
          <FindForm
            search={search}
            matched={list.matched}
            total={menu.forms.length}
            box={box}
            onSearch={onSearch}
            onChoose={onChoose}
            onDown={() => {
              const [first] = links()
              first?.focus()
              return first !== undefined
            }}
          />
        )}
        <div className="forms-lists" ref={lists} onKeyDown={onListKey}>
          <FormGroups list={list} {...linking} />
          {linked === null ? null : <LinkedForms linked={linked} {...linking} />}
        </div>
      </div>
      <div className="forms-foot">
        {(frame.page === 'everyday' && current !== null) || menu.forms.length === 0 ? null : (
          <>
            <PageChoice id={PAGE_CHOICE} page={frame.page} onPage={frame.onPage} />
            {/* Of rows, which there are none of yet. */}
            {sheet ? null : <DensityChoice density={frame.density} onDensity={frame.onDensity} />}
          </>
        )}
        <div className="forms-person">
          {who === undefined ? null : <p className="forms-who">{who}</p>}
          <LanguageChoice offered={languages} onLanguage={onLanguage} />
        </div>
        <button type="button" className="button" ref={signOutRef} onClick={onSignOut}>
          {t('Sign out')}
        </button>
      </div>
    </nav>
  )
}
