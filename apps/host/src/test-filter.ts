import { expect } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import type { RecordListQuery } from '@formancy/data-client'
import { gridSection } from './test-host.js'
import type { User } from './test-host.js'
import type { Sent } from './test-fetch.js'

/*
 * How the suites drive a grid's filter (0104) -- the panels its headers'
 * funnels open and its line behind As text (0205), and its chips -- as a
 * person does: by role and accessible name (formancy.ai 0034), inside the
 * section whose heading names the grid -- the Records panel, or a child
 * section, each with a filter of its own. A panel is drawn over the page,
 * not in the section, so it is found on the page; one is open at a time.
 */

/** A condition as a person sets it: the field by its label, the condition by its word, and what is typed or chosen. */
export interface Asked {
  field: string
  /** `is` a uuid typed whole or a value chosen: a number exactly is the line's (`typeFilter`). */
  condition: 'is' | 'is between' | 'contains' | 'has no value' | 'has a value'
  /** The value the condition holds: typed, or for a field with values chosen. */
  value?: string
  from?: string
  to?: string
}

/** The funnel in the header of the column labelled `field`, in the grid `heading` names: once AG Grid has drawn it. */
export function funnel(heading: string, field: string): Promise<HTMLElement> {
  return within(gridSection(heading)).findByRole('button', { name: (name) => name === `Filter ${field}` || name === `Filter ${field}, filtered` })
}

/** The column's filter panel, opened by a press on its funnel. */
export async function openFilter(user: User, heading: string, field: string): Promise<HTMLElement> {
  await user.click(await funnel(heading, field))
  return screen.getByRole('dialog', { name: `Filter ${field}` })
}

/** `box` holding `text` in place of what it held. */
async function put(user: User, box: HTMLElement, text: string): Promise<void> {
  await user.clear(box)
  if (text !== '') await user.type(box, text)
}

/**
 * Set a condition on the grid's column `asked.field` names, in place of
 * the one it had, as a person does in its panel (0205): opened from its
 * header, typed or chosen, and Done. Nothing is waited for.
 */
export async function applyCondition(user: User, heading: string, asked: Asked): Promise<void> {
  const panel = within(await openFilter(user, heading, asked.field))
  switch (asked.condition) {
    case 'has no value':
      await user.click(panel.getByRole('radio', { name: 'Empty' }))
      break
    case 'has a value':
      await user.click(panel.getByRole('radio', { name: 'Not empty' }))
      break
    case 'contains':
      await put(user, panel.getByLabelText('Contains'), asked.value ?? '')
      break
    case 'is between':
      await put(user, panel.getByLabelText('From'), asked.from ?? '')
      await put(user, panel.getByLabelText('To'), asked.to ?? '')
      break
    case 'is': {
      const named = (name: string): boolean => name.toLowerCase() === asked.value?.toLowerCase()
      const typed = panel.queryByRole('textbox', { name: 'Is' })
      const ticks = panel.queryAllByRole<HTMLInputElement>('checkbox')
      if (typed !== null) await put(user, typed, asked.value ?? '')
      else if (ticks.length === 0) await user.click(panel.getByRole('radio', { name: named }))
      else {
        // That value alone (0206): ticked, and every other left unticked.
        const wanted = panel.getByRole('checkbox', { name: named })
        for (const tick of ticks) if (tick.checked !== (tick === wanted)) await user.click(tick)
      }
    }
  }
  await user.click(panel.getByRole('button', { name: 'Done' }))
}

/** The grid's filter line shown, by As text, where it is not. */
export async function showLine(user: User, heading: string): Promise<HTMLInputElement> {
  const asText = within(gridSection(heading)).getByRole('button', { name: 'As text' })
  if (asText.getAttribute('aria-expanded') !== 'true') await user.click(asText)
  return filterLine(heading)
}

/** The filter line of the grid `heading` names, once it is shown (`showLine`): a combobox, its accessible name the line's label. */
export function filterLine(heading: string): HTMLInputElement {
  return within(gridSection(heading)).getByRole<HTMLInputElement>('combobox', { name: 'Filter' })
}

/** Type `text` into the grid's filter line, shown where it is not, in place of what it holds, and press Enter. Nothing is waited for. */
export async function typeFilter(user: User, heading: string, text: string): Promise<void> {
  const line = await showLine(user, heading)
  await user.clear(line)
  if (text !== '') await user.type(line, text)
  await user.keyboard('{Enter}')
}

/** The Remove of the chip that reads `words`, in the grid `heading` names. */
export function chipRemove(heading: string, words: string): HTMLElement {
  return within(gridSection(heading)).getByRole('button', { name: `Remove ${words}` })
}

/** The conditions the grid lists as applied, each as its chip reads; none when it lists none. */
export function applied(heading: string): string[] {
  const list = within(gridSection(heading)).queryByRole('list', { name: 'Filtered by' })
  return list === null
    ? []
    : within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent ?? '')
}

/** Wait until the grid lists exactly these conditions as applied, each a chip that reads it. */
export async function listsApplied(heading: string, summaries: readonly string[]): Promise<void> {
  await waitFor(() => expect(applied(heading)).toEqual(summaries), { timeout: 15_000 })
}

/** What the page sent to a form's list route, each body read. */
export function listsSent(sent: readonly Sent[], formId: string): Array<{ url: string; body: RecordListQuery }> {
  return sent
    .filter((request) => request.method === 'POST' && request.path === `/v1/forms/${formId}/records/list`)
    .map((request) => ({ url: request.url, body: JSON.parse(request.body ?? '{}') as RecordListQuery }))
}
