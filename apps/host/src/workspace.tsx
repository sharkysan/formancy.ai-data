import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import type { FormMenuEntry, PublishedForm } from '@formancy/data-client'
import { useAddressRequests, useHistory } from './address.js'
import { useAfterRender } from './after-render.js'
import { DensityContext, useDensity } from './density.js'
import { DISPLAY_BUTTON } from './display.js'
import { childFormsOf, levelFormOf } from './child-forms.js'
import type { ChildForm } from './children.js'
import { linkedForms } from './form-list.js'
import { FormOpening } from './form-opening.js'
import { FormView } from './form-view.js'
import { FormsNav, PAGE_CHOICE } from './forms-nav.js'
import { GuardContext, useGuard } from './guard.js'
import { LANGUAGE_CHOICE } from './language-choice.js'
import type { Language } from './language.js'
import { arrival, usualLayout } from './layout.js'
import type { Layout, Place, View } from './layout.js'
import { FrameContext, usePage } from './page.js'
import type { Page } from './page.js'
import { browserStorage, readForm, readLayout, readRenderer, readShare, writeForm, writeLayout, writeRenderer, writeShare } from './prefs.js'
import type { Axis, RendererChoice, Shares } from './prefs.js'
import type { SignedIn } from './sign-in.js'
import { UnsavedNotice } from './unsaved-notice.js'
import { PHONE, useMedia } from './use-media.js'
import { OwnViewsScope } from './use-own-views.js'

/** The form open in main: asked for, refused, or open with its children. */
type Opened =
  | { entry: FormMenuEntry; state: 'asking' }
  | { entry: FormMenuEntry; state: 'refused'; message: string }
  | { entry: FormMenuEntry; state: 'open'; definition: PublishedForm; children: ChildForm[] }

/**
 * The host page's workspace (0047), a chunk loaded as the person signs in, AG Grid
 * with it: the Forms the person may read, and the open form in main. It
 * holds what spans forms -- the address, the layout, the renderer choice,
 * the shares of Side by side's split and Stacked's line, the density
 * (0209), which page it is drawn as (0210), and the unsaved-changes guard -- and FormView holds one form.
 * Forms lists, below the groups, the forms linked to the one open, once its
 * definition has answered (0144).
 *
 * The address is `#form=…&layout=…&view=…` and never a record (layout.ts):
 * choosing a form and changing the view in Separate views push an entry, a
 * layout change replaces it, and Back, Forward or a typed fragment go
 * through the guard (address.ts). A layout the person chooses in the
 * Layout group is kept for the viewer, and an arrival whose address names
 * none opens in it (0145); a layout the page moves to -- Drill down, as a
 * lookup's Open goes a level below -- or an address names is not kept. A
 * form's definition that answers after another form was chosen is dropped,
 * a refusal included.
 */
export function Workspace({
  signedIn,
  onSignOut,
  page: otherwise = 'classic',
  start = [],
  languages = [],
  onLanguage = () => undefined,
  turned: again = false,
}: {
  signedIn: SignedIn
  onSignOut: () => void
  /** The page drawn until the viewer chooses one (0210): the deployment's. */
  page?: Page
  /** The forms a person who has opened none yet arrives on, the first they may read (0234): the deployment's. */
  start?: readonly string[]
  /** The languages the page is offered in (0241): none to choose where it is given none. */
  languages?: readonly Language[]
  onLanguage?: (chosen: Language) => void
  /** Drawn anew in another language: the keyboard goes back to the choice of it. */
  turned?: boolean
}): ReactElement {
  const { client, menu } = signedIn
  const guard = useGuard()
  const after = useAfterRender()
  const storage = useMemo(browserStorage, [])
  const ids = useMemo(() => menu.forms.map((form) => form.id), [menu])
  const narrow = useMedia('(max-width: 56rem)')
  const phone = useMedia(PHONE)
  /** Forms is a band over the page (narrow.css). */
  const banded = useMedia('(max-width: 80rem)')
  const { density, choose: chooseDensity } = useDensity()
  const { page, choose: choosePage } = usePage(otherwise)
  /** The page changed, told to what is made below: the frame is the same object until what it says changes. */
  const turned = useRef<(next: Page) => void>(() => undefined)
  const frame = useMemo(() => ({ page, onPage: (next: Page) => turned.current(next), density, onDensity: chooseDensity }), [page, density, chooseDensity])
  const [first] = useState(() =>
    arrival({
      hash: window.location.hash,
      menu: ids,
      phone: typeof window.matchMedia === 'function' && window.matchMedia(PHONE).matches,
      kept: readLayout(storage),
      last: readForm(storage),
      start,
      page,
    }),
  )
  const [place, setPlaceState] = useState<Place>({ form: first.form, layout: first.layout, view: 'records' })
  const placeRef = useRef(place)
  const [opened, setOpened] = useState<Opened | null>(() => {
    // The form arrived on is on its way in the first frame: the sheet of forms is not drawn before it.
    const entry = menu.forms.find((form) => form.id === first.form)
    return entry === undefined ? null : { entry, state: 'asking' }
  })
  const [renderer, setRenderer] = useState<RendererChoice>(() => readRenderer(storage))
  const [shares, setShares] = useState<Shares>(() => ({ width: readShare(storage, 'width'), height: readShare(storage, 'height') }))
  const [search, setSearch] = useState('')
  const formsHeading = useRef<HTMLHeadingElement>(null)
  const formHeading = useRef<HTMLHeadingElement>(null)
  const signOutRef = useRef<HTMLButtonElement>(null)
  const history = useHistory()
  const { write } = history
  /** How many times a form has been asked for: an answer for an earlier one is not the form the person chose last. */
  const asking = useRef(0)

  const setPlace = useCallback((next: Place) => {
    placeRef.current = next
    setPlaceState(next)
  }, [])

  const menuEntry = useCallback((id: string) => menu.forms.find((form) => form.id === id), [menu])

  /** The children the menu names for a form, for Drill down's levels (0090): none for a form the menu does not name. */
  const childrenFor = useCallback(
    async (id: string) => {
      const found = menuEntry(id)
      return found === undefined ? [] : childFormsOf(client, menu, found)
    },
    [client, menu, menuEntry],
  )

  /** A form a lookup's record opens in, as Open is pressed (0141). */
  const formOf = useCallback((id: string) => levelFormOf(client, menu, id), [client, menu])

  const openForm = useCallback(
    async (id: string, { focus, push }: { focus: boolean | 'arriving'; push: boolean }) => {
      const chosen = menuEntry(id)
      if (chosen === undefined) return
      asking.current += 1
      const mine = asking.current
      const before = placeRef.current.form
      const next: Place = { form: id, layout: placeRef.current.layout, view: 'records' }
      setPlace(next)
      write(next, push)
      setOpened({ entry: chosen, state: 'asking' })
      // Chosen on the sheet, which is gone with what was pressed: the keyboard waits where the form will be.
      if (focus === true && before === null) after(() => formHeading.current?.focus())
      // Asked for at once: a child's definition waits for nothing this form's says (0231).
      const itself = client.form(id)
      const asked = childFormsOf(client, menu, chosen, itself)
      const definition = await itself
      // Another form was chosen while this one was asked for: its answer, a refusal included, is not what main shows.
      if (asking.current !== mine) return
      // Arriving, the keyboard is where the form's title will be, and stays there unless the person has moved on meanwhile.
      const moves = focus === true || (focus === 'arriving' && document.activeElement === formHeading.current)
      if (!definition.ok) {
        setOpened({ entry: chosen, state: 'refused', message: definition.message })
        if (moves) after(() => formHeading.current?.focus())
        return
      }
      writeForm(storage, id)
      const children = await asked
      if (asking.current !== mine) return
      setOpened({ entry: chosen, state: 'open', definition: definition.value, children })
      if (moves) after(() => formHeading.current?.focus())
    },
    [client, menu, menuEntry, setPlace, write, after, storage],
  )

  // Arriving: the form to open (0234) with the keyboard on its title, as
  // when it is chosen, or the keyboard on the list of forms, or, drawn anew in
  // another language, on the choice of it; and the entry
  // the page arrived on marked as its own -- an address it does not read
  // written over. Leaving: a form still asked for is nobody's, neither to
  // draw nor to come back to.
  useEffect(() => {
    const choice = again ? document.getElementById(LANGUAGE_CHOICE) : null
    choice?.focus()
    // On a phone it is folded away with the forms.
    if (choice === null || document.activeElement !== choice) (first.form === null ? formsHeading : formHeading).current?.focus()
    if (first.form !== null) void openForm(first.form, { focus: again ? false : 'arriving', push: false })
    else {
      write(placeRef.current, false)
    }
    return () => {
      asking.current += 1
    }
    // Once, on arrival: what the address said when the person signed in.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- it runs once on arrival, for what the address said when the person signed in
  }, [])

  const choose = (id: string, from: HTMLElement): void => {
    if (id === placeRef.current.form) {
      formHeading.current?.focus()
      return
    }
    const chosen = menuEntry(id)
    guard.ask(
      { kind: 'form', title: chosen?.title ?? id },
      () => void openForm(id, { focus: true, push: true }),
      () => from.focus(),
    )
  }

  // Back, Forward, and a fragment typed into the address bar.
  const historyView = useAddressRequests({ guard, ids, menuEntry, openForm, setPlace, placeRef, history })

  /**
   * A layout replaces the entry, on the records -- or, entering Drill down,
   * on the level the form says (0090) -- and is kept for the viewer where
   * the person `chose` it in the Layout group (0145).
   */
  const changeLayout = (layout: Layout, at: { view: View; level?: number } = { view: 'records' }, chose = false): void => {
    const next: Place = { ...placeRef.current, layout, view: at.view, level: at.level }
    setPlace(next)
    write(next, false)
    if (chose) writeLayout(storage, layout)
  }

  /**
   * The page changed. A layout nobody chose is the page's own, so it changes
   * with the page; one the person chose, or an address named, stays. And the
   * choice of a page is in the frame that page draws, so the keyboard
   * follows it into the other.
   */
  turned.current = (next) => {
    const usual = usualLayout(next, phone)
    if (readLayout(storage) === null && placeRef.current.layout === usualLayout(page, phone) && usual !== placeRef.current.layout) changeLayout(usual)
    choosePage(next)
    after(() => document.getElementById(next === 'everyday' && placeRef.current.form !== null ? DISPLAY_BUTTON : PAGE_CHOICE)?.focus())
  }

  /** A line moved: its share, and the other line's left where it was. */
  const moveShare = (axis: Axis, share: number): void => setShares((now) => ({ ...now, [axis]: share }))

  /** A view chosen pushes an entry; one the page moves to by itself -- the records after a delete -- replaces it. In Drill down, `level` is the level the record view shows. */
  const changeView = (view: View, replace = false, level?: number): void => {
    const next: Place = { ...placeRef.current, view, level: view === 'record' ? level : undefined }
    setPlace(next)
    write(next, !replace)
  }

  const chooseRenderer = (choice: RendererChoice): void => {
    setRenderer(choice)
    writeRenderer(storage, choice)
  }

  const signOut = (): void => guard.ask({ kind: 'sign-out' }, onSignOut, () => signOutRef.current?.focus())

  /** Another language draws the workspace anew, so a form that holds work is asked about first. */
  const speak = (chosen: Language): void =>
    guard.ask(
      { kind: 'language' },
      () => onLanguage(chosen),
      () => document.getElementById(LANGUAGE_CHOICE)?.focus(),
    )

  const forms = (
    <FormsNav
      menu={menu}
      current={place.form}
      layout={place.layout}
      who={signedIn.name}
      // The everyday page has them as the record's tabs, and as Open beside a lookup (0239).
      linked={
        opened?.state === 'open' && page !== 'everyday' ? { title: opened.entry.title, forms: linkedForms(menu, opened.entry, opened.definition.opens) } : null
      }
      headingRef={formsHeading}
      signOutRef={signOutRef}
      frame={frame}
      narrow={banded}
      sheet={opened === null}
      search={search}
      onSearch={setSearch}
      onChoose={choose}
      onSignOut={signOut}
      languages={languages}
      onLanguage={speak}
    />
  )
  // No form to open (0234): the forms are what there is to do, so they are the page, which is the same whichever page a form will be drawn on.
  if (opened === null)
    return (
      <div className="workspace" data-start="">
        <main id="host-main" className="workspace-main" tabIndex={-1} aria-labelledby="forms-heading">
          {forms}
        </main>
      </div>
    )

  return (
    <div className="workspace" data-density={density} data-page={page}>
      {forms}
      <main id="host-main" className="workspace-main" tabIndex={-1} aria-labelledby="form-heading">
        {opened.state === 'open' ? (
          <FrameContext.Provider value={frame}>
            <DensityContext.Provider value={density}>
              <GuardContext.Provider value={guard}>
                {/* A person's own views, shared by the open form's grids and heard afresh for each form opened (0128). */}
                <OwnViewsScope key={opened.entry.id}>
                  <FormView
                    key={opened.entry.id}
                    client={client}
                    entry={opened.entry}
                    definition={opened.definition}
                    childForms={opened.children}
                    layout={place.layout}
                    view={place.view}
                    level={place.level}
                    historyView={historyView}
                    narrow={narrow}
                    phone={phone}
                    renderer={renderer}
                    shares={shares}
                    notice={guard.pending === null ? null : <UnsavedNotice pending={guard.pending} onKeep={guard.keep} onDiscard={guard.discard} />}
                    headingRef={formHeading}
                    onLayout={changeLayout}
                    onView={changeView}
                    onRenderer={chooseRenderer}
                    onSplit={moveShare}
                    onSplitSettled={(axis, share) => writeShare(storage, axis, share)}
                    childFormsOf={childrenFor}
                    formOf={formOf}
                  />
                </OwnViewsScope>
              </GuardContext.Provider>
            </DensityContext.Provider>
          </FrameContext.Provider>
        ) : (
          <DensityContext.Provider value={density}>
            <FormOpening entry={opened.entry} headingRef={formHeading} refusal={opened.state === 'refused' ? opened.message : null} />
          </DensityContext.Provider>
        )}
      </main>
    </div>
  )
}
