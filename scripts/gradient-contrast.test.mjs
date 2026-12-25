import { describe, expect, test } from 'vitest'
import {
  boxesOf,
  gradientLayers,
  gradientProblem,
  linear,
  MARGIN,
  onGradientAlone,
  oneBox,
  over,
  position,
  splitTop,
  verdictOf,
  whyLeft,
} from './gradient-contrast.mjs'

/**
 * 0178's rule for a text axe leaves undecided behind a select's drawn
 * arrow, in the parts that need no browser: which nodes and elements it is
 * for, that it decides nothing before its probe has held, how a computed
 * background is read into the boxes its layers paint, when one lies over
 * the box the text is drawn in, and what axe's answer with the gradients
 * set aside comes to. What axe answers, and whether a browser clips a
 * select's text to its content box, are measured in each browser by the
 * gates.
 */

/**
 * Blueprint's plain select in formancy 0.14.0, as getComputedStyle read it
 * on 2026-11-27 in Chromium 153 and Firefox 155 on Windows, and in the
 * WebKit of Playwright's Windows build: 140 px wide, a 1 px border, 10 px
 * of padding at its start and 36 px at its end, its two triangles 5 px
 * square at 18 px and 13 px from the right. Chromium repeats every list
 * per layer; Firefox and WebKit give the repeat, the origin and WebKit the
 * size once, which CSS repeats for every image. The attachment was not
 * read, and is CSS's initial `scroll`.
 */
const BLUEPRINT = {
  'background-image':
    'linear-gradient(45deg, rgba(0, 0, 0, 0) 50%, rgb(86, 104, 122) 50%), linear-gradient(-45deg, rgba(0, 0, 0, 0) 50%, rgb(86, 104, 122) 50%)',
  'background-repeat': 'no-repeat, no-repeat',
  'background-size': '5px 5px, 5px 5px',
  'background-position-x': 'calc(100% - 18px), calc(100% - 13px)',
  'background-position-y': '52%, 52%',
  'background-origin': 'padding-box, padding-box',
  'background-attachment': 'scroll, scroll',
  'box-sizing': 'border-box',
  width: '140px',
  height: '42px',
  'border-top-width': '1px',
  'border-right-width': '1px',
  'border-bottom-width': '1px',
  'border-left-width': '1px',
  'padding-top': '8px',
  'padding-right': '36px',
  'padding-bottom': '8px',
  'padding-left': '10px',
}

/**
 * That select as `decideOne` reads it in the page: no `size` attribute,
 * which a select reads as 0, and the appearance `none` Blueprint gives it,
 * as Chromium 153 and Firefox 155 computed it for `appearance: none` on
 * 2026-11-27.
 */
const SELECT = { tag: 'select', multiple: false, size: 0, style: { ...BLUEPRINT, appearance: 'none' } }

/**
 * Blueprint's typeahead from formancy 0.17.0 on, whose arrow is drawn as the
 * select's is and with the same room kept for it (0214): a text box, of a
 * `size` of 20 when it has no such attribute, and of the appearance the
 * browser gives it, `auto` in Chromium 153 and Firefox 155 on 2026-12-24.
 */
const TEXT_BOX = { tag: 'input', type: 'text', multiple: false, size: 20, style: { ...BLUEPRINT, appearance: 'auto' } }

/** What a probe that held keeps: no problem, and the appearance of the select and of the text box it measured. */
const HELD = { problem: null, appearance: { select: 'none', input: 'auto' } }

describe('which undecided texts the rule is for', () => {
  test('a text axe gave the gradient alone as its reason, and no other', () => {
    // A rule matched on axe's sentence passes for the wrong reason when the sentence is reworded; and one that took any
    // gradient would decide a text axe also could not place, a pseudo-element over it among them.
    expect(onGradientAlone({ keys: ['bgGradient'] })).toBe(true)
    // An empty text box: axe says it has no value in place of what hid the ground it would be read on. Were it the colours that
    // are too close, axe says so again once the gradients are off, and the box is left undecided.
    expect(onGradientAlone({ keys: ['emptyValue'] })).toBe(true)
    expect(onGradientAlone({ keys: ['bgImage'] })).toBe(false)
    expect(onGradientAlone({ keys: ['bgGradient', 'pseudoContent'] })).toBe(false)
    expect(onGradientAlone({ keys: [] })).toBe(false)
    expect(onGradientAlone({ reason: "Element's background color could not be determined due to a background gradient" })).toBe(false)
  })

  test('a select drawn as one box or a text box, and no other element', () => {
    // The probe measured where a one-box select and a text box clip their text; a list box, or a div, can draw its text past its
    // content box, where a gradient the rule set aside as clear of the text would lie under it.
    expect(oneBox({ tag: 'select', multiple: false, size: 0 })).toBe(true)
    expect(oneBox({ tag: 'select', multiple: false, size: 1 })).toBe(true)
    expect(oneBox({ tag: 'select', multiple: true, size: 0 })).toBe(false)
    expect(oneBox({ tag: 'select', multiple: false, size: 4 })).toBe(false)
    expect(oneBox({ tag: 'div', multiple: undefined, size: undefined })).toBe(false)
    expect(oneBox({ tag: 'input', type: 'text', multiple: false, size: 20 })).toBe(true)
    // A date's or a file's control draws parts of its own beside or in place of the text, which no probe measured.
    for (const type of ['date', 'file', 'number', 'checkbox', undefined]) expect(oneBox({ tag: 'input', type, multiple: false, size: 20 })).toBe(false)
    expect(oneBox({ tag: 'textarea', type: 'textarea', multiple: undefined, size: undefined })).toBe(false)
  })

  test('nothing is decided in a browser before its probe has held there', () => {
    // A gate that decided its selects before the probe ran, or after it failed, would pass every contrast check in a browser
    // whose selects draw their text past the box the rule takes the arrow to lie clear of.
    expect(whyLeft(undefined, SELECT)).toBe('no probe has yet shown that this browser clips a control’s text to its content box')
    const past = 'a text box, read ltr, drew 104 pixels of its text past its content box'
    for (const element of [SELECT, TEXT_BOX]) expect(whyLeft({ ...HELD, problem: past }, element)).toBe(`this browser’s probe did not hold: ${past}`)
    expect(whyLeft(HELD, SELECT)).toBeNull()
    expect(whyLeft(HELD, TEXT_BOX)).toBeNull()
  })

  test('an element that is gone, is no control drawn as one box, or is not of the appearance the probe measured is never decided', () => {
    // Each is a text the probe says nothing of: decided, its gradients set aside, axe would measure a text the arrow may lie over.
    expect(whyLeft(HELD, null)).toBe('gone from the page')
    for (const element of [
      { ...SELECT, multiple: true },
      { ...SELECT, size: 4 },
      { ...SELECT, tag: 'div', multiple: undefined, size: undefined },
      { ...TEXT_BOX, type: 'date' },
    ])
      expect(whyLeft(HELD, element)).toBe('a gradient behind a text that is not a select drawn as one box or a text box')
    // The platform's select, or Chromium's base-select, lays its text out as the probe's `appearance: none` never showed.
    expect(whyLeft(HELD, { ...SELECT, style: { ...SELECT.style, appearance: 'auto' } })).toBe('a select of the appearance auto, where the probe measured none')
    expect(whyLeft(HELD, { ...SELECT, style: { ...SELECT.style, appearance: 'base-select' } })).toBe(
      'a select of the appearance base-select, where the probe measured none',
    )
    expect(whyLeft(HELD, { ...SELECT, style: BLUEPRINT })).toBe('a select of the appearance nobody read, where the probe measured none')
    // A text box is held to the appearance the browser's probe gave its own, whichever word the browser has for it.
    expect(whyLeft(HELD, { ...TEXT_BOX, style: { ...TEXT_BOX.style, appearance: 'none' } })).toBe(
      'a text box of the appearance none, where the probe measured auto',
    )
    expect(whyLeft({ problem: null, appearance: { select: 'none', input: 'textfield' } }, TEXT_BOX)).toBe(
      'a text box of the appearance auto, where the probe measured textfield',
    )
    // And a control it is for still answers to where its gradients lie: the typeahead of 0.2.0 to 0.15.0 kept no room for its arrow.
    expect(whyLeft(HELD, { ...TEXT_BOX, style: { ...TEXT_BOX.style, 'padding-right': '10px' } })).toMatch(/^a gradient over the box its text is drawn in/)
    expect(whyLeft(HELD, { ...SELECT, style: { ...SELECT.style, 'padding-right': '10px' } })).toMatch(/^a gradient over the box its text is drawn in/)
  })
})

describe('what axe answers with the gradients set aside', () => {
  test('a pass is decided, a failure carries both ratios, and anything else is left', () => {
    // A verdict that took "nothing failed" for a pass would decide a select axe measured nothing of, or still could not decide;
    // and one that read a pass first would let a failing text pass beside another axe passed.
    expect(verdictOf({ violations: [], incomplete: [], passes: 1 })).toEqual({ verdict: 'passes' })
    expect(verdictOf({ violations: [{ contrastRatio: 2.5, expectedContrastRatio: '4.5:1' }], incomplete: [], passes: 1 })).toEqual({
      verdict: 'violation',
      ratio: 2.5,
      expected: '4.5:1',
    })
    const pseudo = "Element's background color could not be determined due to a pseudo element"
    expect(verdictOf({ violations: [], incomplete: [pseudo], passes: 1 })).toEqual({
      verdict: 'left',
      why: `its gradients set aside, still undecided: ${pseudo}`,
    })
    expect(verdictOf({ violations: [], incomplete: [], passes: 0 })).toEqual({ verdict: 'left', why: 'its gradients set aside, axe measured nothing' })
  })
})

describe('reading a computed background', () => {
  test('lists split at their commas, and never inside a gradient or a calc', () => {
    // A split at every comma takes a gradient's colour stops for layers, and finds more images than were drawn.
    expect(splitTop(BLUEPRINT['background-image'], ',')).toHaveLength(2)
    expect(splitTop('calc(100% - 18px) 5px', ' ')).toEqual(['calc(100% - 18px)', '5px'])
  })

  test('lengths, percentages and their sums, as the browsers serialize them, and nothing else', () => {
    // A parser that read `2em` or a product as px would place the gradient where it is not, and decide a text it covers.
    expect(linear('calc(100% - 18px)')).toEqual({ percent: 100, px: -18 })
    expect(linear('calc(-13px + 100%)')).toEqual({ percent: 100, px: -13 })
    expect(linear('52%')).toEqual({ percent: 52, px: 0 })
    expect(linear('0')).toEqual({ percent: 0, px: 0 })
    expect(linear('-2.5px')).toEqual({ percent: 0, px: -2.5 })
    for (const unread of ['2em', 'calc(100% * 0.5)', 'calc(100% -18px)', 'calc(min(10px, 5%))', '', 'auto']) expect(linear(unread)).toBeNull()
  })

  test('a position given from an edge is the same place as its calc', () => {
    // `right 18px` read as 18 px from the left would put the arrow at the text's start, over the text, and call it clear.
    expect(position('right 18px')).toEqual({ percent: 100, px: -18 })
    expect(position('bottom 10%')).toEqual({ percent: 90, px: 0 })
    expect(position('left 4px')).toEqual({ percent: 0, px: 4 })
    expect(position('center')).toEqual({ percent: 50, px: 0 })
    expect(position('center 4px')).toBeNull()
  })

  test("an element's boxes come from its computed size, borders and padding, whichever box its width sizes", () => {
    // A content box taken from a box-sizing it does not have is 2 px or 48 px off, and a gradient that touches the text reads as clear.
    expect(boxesOf(BLUEPRINT)['content-box']).toEqual({ left: 11, top: 9, right: 103, bottom: 33 })
    expect(boxesOf({ ...BLUEPRINT, 'box-sizing': 'content-box', width: '92px', height: '24px' })['content-box']).toEqual({
      left: 11,
      top: 9,
      right: 103,
      bottom: 33,
    })
    expect(boxesOf({ ...BLUEPRINT, width: 'auto' })).toEqual({ why: 'its box is not in px lengths (auto by 42px, border-box)' })
  })

  test("Blueprint's arrow is two squares in the room the select keeps at its end", () => {
    // Where the browsers drew them, read from their pixels on 2026-11-27: within columns 116 to 125 of the 140, in Chromium and Firefox.
    expect(gradientLayers(BLUEPRINT).layers).toEqual([
      { left: 116, top: 1 + 0.52 * 35, right: 121, bottom: 1 + 0.52 * 35 + 5 },
      { left: 121, top: 1 + 0.52 * 35, right: 126, bottom: 1 + 0.52 * 35 + 5 },
    ])
    // Firefox's and WebKit's lists, given once for two images, are each image's.
    const once = {
      ...BLUEPRINT,
      'background-repeat': 'no-repeat',
      'background-size': '5px 5px',
      'background-origin': 'padding-box',
      'background-attachment': 'scroll',
    }
    expect(gradientLayers(once).layers).toEqual(gradientLayers(BLUEPRINT).layers)
    // And the rule's mirror for the other reading order: `left 13px`, `left 18px`.
    const mirrored = gradientLayers({ ...BLUEPRINT, 'padding-right': '10px', 'padding-left': '36px', 'background-position-x': '13px, 18px' }).layers
    expect(mirrored.map((layer) => [layer.left, layer.right])).toEqual([
      [14, 19],
      [19, 24],
    ])
  })
})

describe('when the gradients lie clear of the text', () => {
  test("Blueprint's select, both ways of reading, and at the narrowest width the gates measure", () => {
    // The rule the gates decide 0.14.0's selects by: a problem here leaves every one of them undecided again.
    expect(gradientProblem(BLUEPRINT)).toBeNull()
    expect(gradientProblem({ ...BLUEPRINT, 'padding-right': '10px', 'padding-left': '36px', 'background-position-x': '13px, 18px' })).toBeNull()
    expect(gradientProblem({ ...BLUEPRINT, width: '60px' })).toBeNull()
  })

  test('an arrow in a select that keeps no room for it lies over the text, and is said', () => {
    // 0.13.0's #345: the padding kept for the arrow taken away. Decided as clear, axe would measure the paper beside a muted triangle drawn over the words.
    expect(gradientProblem({ ...BLUEPRINT, 'padding-right': '10px' })).toBe(
      "a gradient over the box its text is drawn in: 116,19 to 121,24 and 121,19 to 126,24, the text's 11,9 to 129,33",
    )
  })

  test('a gradient within a pixel of the content box is over it', () => {
    // A browser snaps an edge to a pixel; a layer that ends where the text's box begins can share that pixel with the text's first column.
    expect(over({ left: 0, top: 0, right: 10, bottom: 10 }, { left: 10 + MARGIN - 0.5, top: 0, right: 50, bottom: 10 })).toBe(true)
    expect(over({ left: 0, top: 0, right: 10, bottom: 10 }, { left: 10 + MARGIN, top: 0, right: 50, bottom: 10 })).toBe(false)
    expect(over({ left: 20, top: 0, right: 20, bottom: 10 }, { left: 10, top: 0, right: 50, bottom: 10 })).toBe(false)
  })

  test('a gradient the rule cannot place is never decided', () => {
    // Each would paint where the rule does not know, under the text among it: fail closed.
    const cases = [
      [{ 'background-image': 'url("arrow.svg")' }, 'a background image that is not a gradient: url("arrow.svg")'],
      [{ 'background-repeat': 'repeat-x, no-repeat' }, 'a gradient drawn more than once (repeat-x)'],
      [{ 'background-attachment': 'fixed' }, 'a gradient whose background-attachment is fixed, not scroll'],
      [{ 'background-origin': 'margin-box' }, 'a gradient placed in a box this gate does not read (margin-box)'],
      [{ 'background-size': '1em 1em' }, 'a gradient of a size this gate does not read (1em 1em)'],
      [{ 'background-position-x': 'calc(100% - 1em)' }, 'a gradient at a position this gate does not read (calc(100% - 1em); 52%)'],
    ]
    for (const [change, why] of cases) expect(gradientProblem({ ...BLUEPRINT, ...change })).toBe(why)
    // A gradient with no size of its own fills its box, the content box within it.
    expect(gradientProblem({ ...BLUEPRINT, 'background-size': 'auto' })).toMatch(/^a gradient over the box its text is drawn in/)
    expect(gradientProblem({ ...BLUEPRINT, 'background-size': 'cover' })).toMatch(/^a gradient over the box its text is drawn in/)
  })

  test('a layer that is none paints nothing, and is not read', () => {
    // `none` beside a gradient is a layer with no image: reading its size or position would refuse a select that is clear.
    expect(gradientProblem({ ...BLUEPRINT, 'background-image': `none, ${splitTop(BLUEPRINT['background-image'], ',')[1]}` })).toBeNull()
  })
})
