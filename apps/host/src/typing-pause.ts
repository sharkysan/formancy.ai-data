/**
 * How long the page waits for the typing to stop before it asks the server,
 * in milliseconds: the records' search (0199) and a lookup's in its cell
 * (0181), which wait as the form's own typeahead does -- `DEBOUNCE_MS` in
 * @formancy/react and @formancy/angular 0.17.0. Chosen upstream, not
 * measured here; one constant, so two boxes on one page never wait
 * differently.
 */
export const TYPING_PAUSE_MS = 250
