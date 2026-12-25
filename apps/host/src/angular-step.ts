import { InjectionToken } from '@angular/core'
import type { StepPlace } from './state-step.js'

/**
 * Where the Angular pane draws the steps of its record's state (0213):
 * under which field, and who is handed the element kept for them, through
 * the injector as the save is, or null where the record offers none. A file
 * of its own for the reason in angular-save.ts.
 */
export const HOST_STEP = new InjectionToken<StepPlace | null>('formancy-data-host.step')
