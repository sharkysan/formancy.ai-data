import { createContext, useCallback, useMemo, useState } from 'react'
import { browserStorage, PREFERENCES, readPreference, writePreference } from './prefs.js'
import type { Text } from './say.js'
import { useMedia } from './use-media.js'

/*
 * How close together the page draws its records (0209): one of three for
 * every grid and for the controls around them, chosen by the viewer and
 * kept in this browser alone (prefs.ts). Text is the same size in all three;
 * only the space around it goes, so a denser page is never a smaller print.
 */

export const DENSITIES = ['comfortable', 'compact', 'dense'] as const
export type Density = (typeof DENSITIES)[number]

export const DENSITY_LABELS = { comfortable: 'Comfortable', compact: 'Compact', dense: 'Dense' } as const satisfies Readonly<Record<Density, Text>>

/** A grid's heights in CSS pixels: a row, and a header one line of label high. */
export interface GridHeights {
  row: number
  header: number
}

/**
 * Each density's heights. A row holds a 24 pixel target, the least WCAG
 * 2.5.8 asks -- its box to choose it, its Delete -- and its 1 pixel rule, so
 * 26 is the least a row here may be.
 */
export const GRID_HEIGHTS: Readonly<Record<Density, GridHeights>> = {
  comfortable: { row: 40, header: 44 },
  compact: { row: 32, header: 36 },
  dense: { row: 26, header: 32 },
}

/** The density every grid under it is drawn at; compact, the default with a mouse, where the page names none. */
export const DensityContext = createContext<Density>('compact')

/** The density the viewer chose last, or null where none is kept or what is kept names none. */
export function readDensity(storage: Storage | undefined): Density | null {
  const kept = readPreference(storage, PREFERENCES.density)
  return DENSITIES.find((density) => density === kept) ?? null
}

/** The density drawn: the viewer's own, else comfortable where the main pointer is a finger, which needs the room, and compact elsewhere. */
export function densityShown(kept: Density | null, coarse: boolean): Density {
  return kept ?? (coarse ? 'comfortable' : 'compact')
}

/** The page's density and the viewer's way to choose it, kept as it is chosen. */
export function useDensity(): { density: Density; choose: (density: Density) => void } {
  const storage = useMemo(browserStorage, [])
  const [kept, setKept] = useState(() => readDensity(storage))
  const coarse = useMedia('(pointer: coarse)')
  const choose = useCallback(
    (density: Density) => {
      setKept(density)
      writePreference(storage, PREFERENCES.density, density)
    },
    [storage],
  )
  return { density: densityShown(kept, coarse), choose }
}
