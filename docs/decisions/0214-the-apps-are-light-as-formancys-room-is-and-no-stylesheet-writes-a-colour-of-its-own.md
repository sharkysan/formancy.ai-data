# 0214 — The apps are light, as formancy's room is, and no stylesheet writes a colour of its own

- **Status:** accepted; extends [0096](0096-the-apps-wear-formancys-room-css-rather-than-a-copy-of-admin-css.md): beside importing the palette, an app writes no colour of its own off the paper, and its browser bar is the palette's ground; narrows [0146](0146-the-page-says-what-the-server-did.md): the rows kept on screen while the next are asked for are dimmed to 0.9, where it was 0.8; amends [0172](0172-the-readme-is-a-short-pitch-page-and-how-it-works-opens-with-a-sketch-drawn-by-hand.md): the sketch stands on a light ground; extends [0178](0178-the-browser-gates-decide-a-selects-text-behind-its-drawn-arrow-with-the-arrow-set-aside.md): a text box's text behind a drawn arrow is decided as a select's is
- **Date:** 2026-12-24
- **Deciders:** Daniel Bacher
- **Verified by:**
  - `scripts/palette.test.mjs`, in `pnpm test:repo`: *is all the apps draw
    the room with: no stylesheet writes a colour of its own* -- a hex value, a
    colour function or `white` or `black` in a rule off the paper, but for
    black at an alpha, which is a shadow. Watched failing with two of the
    stylesheets as they were before this record, the host's `controls.css`
    and the studio's `shell.css`. *Is what each page's browser bar is drawn
    in*: `index.html`'s `theme-color` is `room.css`'s `--ground` (watched
    failing: all three pages said the dark one).
  - `apps/host/src/grid-theme.test.ts`: the grid's colours are room variables
    or mixes of its own, and its controls the light scheme's.
  - `scripts/architecture-sketch.test.mjs`: every colour of the README's
    sketch is one `room.css` declares (watched failing with the dark ones).
  - The browser gates of all three apps, in Chromium, Firefox and WebKit:
    axe's colour contrast in every state they reach, the dimmed grid's texts
    composed at its opacity, and the frames and focus rings they read in
    painted pixels.
  - `scripts/gradient-contrast.test.mjs` and the gates' check *a select and a
    text box draw their text inside their content box*, once in every browser:
    what the rule for a drawn arrow rests on (watched failing with the content
    box measured 20 pixels short, in Chromium 153 and Firefox 155). On
    2026-12-24 a page of six made-up fields was read by the host's gate in both:
    an empty one with an arrow was decided, whole and cut by its pane, and one
    whose text is too light, or lies under its arrow, was not passed.
  - `scripts/upstream-deps.test.mjs`: every `@formancy/*` dependency exact.
  - **Not mechanically enforced:** a colour written in a `.ts` or `.tsx` file's
    inline style but the grid's, and that a surface can be told from the one
    it lies on, which review and the README's pictures hold.

## Context

formancy 0.17.0 made the admin's palette light
([formancy.ai 0292](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0292-the-room-is-light-and-has-one-accent.md)):
white sheets on a tinted ground, one violet for what a person acts on and one
teal for what the server says, both now dark enough to be read on white. The
names stayed, every value changed, and two came: `--on-client`, the text on
the accent, and `--chosen`, the ground of a chosen row.

The three apps here import that palette (0096), and 0096 said they would move
with the release. They would not have. Read on 2026-12-24, some ninety places
in their stylesheets and inline styles were drawn for the dark by hand: washes
of white at 2 to 10 per cent, wells of near-black for what is typed into, dark
ink on a light violet, glows of the old violet, a grid of light lines behind
the page, `color-scheme: dark`. On a light ground a wash of white is nothing,
and dark ink on the new violet cannot be read.

A person keeps these pages open all day beside other programs, most of them
light, and the form they fill in was white paper on the dark all along.

## Decision

**Every `@formancy/*` dependency moves from 0.15.0 to 0.17.0**, and the three
apps are light with it: the host page, on both its pages (0210), the studio
and the examples. There is one room, light, as upstream has one; no dark
one beside it, and nothing to choose.

**A colour is the palette's, or a mix of the palette's.** What was white at an
alpha is the room's text at the same small share; what is typed into, and
every panel, list and dialog, is `--glass`; text on the accent and on the teal
is `--on-client`; the open record, the form chosen, the tab in front and the
option under the keyboard are all `--chosen`, where each had a tint of its
own. The glows, the blur behind panels, the inset light and the lines behind
the page are gone. What is left written out is the paper, white under every
theme, and black at an alpha for a shadow.

**A sheet has the quiet line, a control the strong one.** `--edge` is round a
panel and a grid's rows, `--edge-strong`, 3.2:1 and more, round what is pressed
or typed into, so what can be used stands out from what holds it -- and round
what lies over the page, a column's filter, Display and a lookup's list.

**A shadow is black at 8 per cent, no more.** In the dark room a shadow left the
text beside a dialog easier to read; here it takes the ground from under it.
WebKit's gate read the header beside an open filter at 4.39:1 under the 18 per
cent the first version cast. At 8, the muted text keeps 4.5:1 wherever a shadow
falls: 5.02:1 on a header, 4.66:1 on one under the pointer, 4.69:1 on the open
row. The strong line does the rest.

**On the everyday page the list is white to its edges**, and the record beside
it stands on a shade between the sheet and the ground, so its paper is a sheet
there and not a hole.

**The dim is worked out again.** While the next rows are asked for, the ones on
screen are dimmed to 0.9: in tenths, the most that leaves every text at 4.5:1.
The header's muted text is the least, 4.76:1, where 0.86 leaves it at 4.35:1.
The teal the server's line is said in is 6.84:1 on the sheet and the muted it
settles in 6.51:1. All worked out on 2026-12-24 from 0.17.0's `room.css` and
`grid-theme.ts`'s colours.

**The guard is the lesson.** 0096 held that nobody copies the palette's
variables; nothing held that nobody draws beside them, which is how ninety
colours stayed behind. Now a stylesheet that writes one fails.

**The gates learn the typeahead's arrow.** From 0.17.0 the reference themes draw
the arrow of a typeahead, which another rule of theirs had hidden since 0.2.0,
and axe cannot decide a text over a drawn background. Every such field failed in
all three browsers. 0178 decided this for a select; its rule now takes a
one-line text box too, under the same conditions, once each browser has shown on
a page of its own that it clips such a box's text to the space the arrow lies
outside of.

What else comes with 0.17.0: a tick or a switch the person may not change is
drawn as one, where a chosen one looked as live as any
(formancy's reference themes); a form is checked in milliseconds where a small
one nested deep took over a minute (formancy.ai 0290); and a mistake in a form's
arrangement is said where it is, once, so the server's refusal of such a form
names another path than before.

## Alternatives

- **Stay dark, with 0.16.2's palette copied here.** Upstream's own way out for
  somebody who wants it. The copy is what 0096 ended, and Data would be the one
  dark product beside a light admin, Report and Health.
- **Both rooms, by the system's preference or a switch.** Every state of three
  apps measured twice in three browsers, and every picture taken twice, for a
  choice nobody has asked for. It comes upstream first or not at all, since the
  values are upstream's.
- **Take 0.17.0 and keep 0.15.0's look by redeclaring the variables.** What
  `scripts/palette.test.mjs` refuses.

## Consequences

What it costs:

- **Everybody's page changes at once**, with nothing to choose. Somebody who
  works in a dark room, or whose system asks for dark, gets the light one.
- **The dim is faint**: a tenth, where it was a fifth. The line above the grid
  still says that rows are asked for, in words.
- **The form's paper is told from a panel by a line alone** in the studio and
  on the examples page, where both are white.
- **A dialog's inline colours are held by review**, as said above.
- A host with a stylesheet of its own is not touched: the packages here ship
  no CSS.
