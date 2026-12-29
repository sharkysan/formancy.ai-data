import { createContext, useCallback, useMemo, useState } from 'react'
import type { Density } from './density.js'
import { browserStorage, PREFERENCES, readPreference, writePreference } from './prefs.js'
import type { Text } from './say.js'

/*
 * Which of its two pages the workspace is drawn as (0210): Everyday, one bar
 * over a list and a record that fill the window, or Classic, a panel for each
 * with every tool in sight. One workspace under both: a page is a frame, and
 * what is listed, open, typed or chosen is under it and stays when it
 * changes. Kept for the viewer in this browser alone (prefs.ts).
 */

export const PAGES = ['everyday', 'classic'] as const
export type Page = (typeof PAGES)[number]

export const PAGE_LABELS = { everyday: 'Everyday', classic: 'Classic' } as const satisfies Readonly<Record<Page, Text>>

/** What is the viewer's and holds for every form: the page and its density (0209), and their way to choose each. */
export interface Frame {
  page: Page
  onPage: (page: Page) => void
  density: Density
  onDensity: (density: Density) => void
}

export const FrameContext = createContext<Frame>({ page: 'classic', onPage: () => undefined, density: 'compact', onDensity: () => undefined })

/** The page the viewer chose last, or null where none is kept or what is kept names none. */
export function readPage(storage: Storage | undefined): Page | null {
  const kept = readPreference(storage, PREFERENCES.page)
  return PAGES.find((page) => page === kept) ?? null
}

/** The page drawn -- the viewer's own, else `otherwise`, the deployment's -- and the viewer's way to choose it, kept as it is chosen. */
export function usePage(otherwise: Page): { page: Page; choose: (page: Page) => void } {
  const storage = useMemo(browserStorage, [])
  const [kept, setKept] = useState(() => readPage(storage))
  const choose = useCallback(
    (page: Page) => {
      setKept(page)
      writePreference(storage, PREFERENCES.page, page)
    },
    [storage],
  )
  return { page: kept ?? otherwise, choose }
}
