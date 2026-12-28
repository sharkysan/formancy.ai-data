import { RENDERER_NAMES } from './leave.js'
import type { RendererChoice } from './prefs.js'
import { t } from './say.js'
import type { Renderer } from './session.js'

/** The renderers a choice draws, in the page's order: React first. */
export function renderersOf(choice: RendererChoice): Renderer[] {
  return choice === 'both' ? ['react', 'angular'] : [choice]
}

/** How the renderer switch names each choice: Both, a word, as it is drawn, since the page's language is not known while this loads. */
export const CHOICES = [
  { value: 'react', label: RENDERER_NAMES.react },
  { value: 'angular', label: RENDERER_NAMES.angular },
  {
    value: 'both',
    get label(): string {
      return t('Both')
    },
  },
] as const satisfies ReadonlyArray<{ value: RendererChoice; label: string }>
