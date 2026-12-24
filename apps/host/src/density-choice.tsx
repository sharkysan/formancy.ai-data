import type { ReactElement } from 'react'
import { DENSITIES } from './density.js'
import type { Density } from './density.js'

const DENSITY_LABELS: Readonly<Record<Density, string>> = { comfortable: 'Comfortable', compact: 'Compact', dense: 'Dense' }

/**
 * Density (0209), at the foot of Forms beside Sign out: it is the viewer's
 * and holds for every form, where Layout, in the form's header, is what is
 * done with the form open. A native select rather than a segmented control:
 * three words side by side are wider than the sidebar.
 */
export function DensityChoice({ density, onDensity }: { density: Density; onDensity: (density: Density) => void }): ReactElement {
  return (
    <label className="density">
      <span className="eyebrow">Density</span>
      <select
        value={density}
        onChange={(event) => {
          const chosen = DENSITIES.find((each) => each === event.target.value)
          if (chosen !== undefined) onDensity(chosen)
        }}
      >
        {DENSITIES.map((each) => (
          <option key={each} value={each}>
            {DENSITY_LABELS[each]}
          </option>
        ))}
      </select>
    </label>
  )
}
