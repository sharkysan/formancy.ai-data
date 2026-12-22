# 0195 — CodeRabbit reviews a pull request and decides nothing

- **Status:** reversed on 2026-12-22: the repository is taken out of the CodeRabbit GitHub App, the alternative this record turned down, because CodeRabbit was not reviewing here; `.coderabbit.yaml` and its guard are removed with it, and what follows is what was true while it was installed
- **Date:** 2026-12-21
- **Deciders:** Daniel Bacher
- **Verified by:** nothing since it was reversed. Until then
  `scripts/coderabbit.test.mjs` (`pnpm test:repo`), which
  parses `.coderabbit.yaml` and fails in each case formancy.ai's guard of
  its own copy fails in
  ([formancy.ai 0276](https://github.com/sharkysan/formancy.ai/blob/main/docs/decisions/0276-coderabbit-reviews-a-pull-request-and-decides-nothing.md)):
  - the file holds a setting nobody read against CodeRabbit's schema, or a
    value of a type or spelling the schema was not read to accept: a
    misspelt key, `language: 42`, `inheritance`, `enabled: "false"` as a
    string;
  - the summary is written into a pull request's description;
  - a finishing touch that commits to the branch is left on, by being named
    as on or by not being named at all: tests, fixes for its own comments,
    for a failing build and for a merge conflict;
  - another finishing touch or a post-merge action is added;
  - automatic approval is not stated as off, an author may have it approve
    their own pull request, or approval is turned on by its legacy spelling
    `request_changes_workflow`;
  - ESLint, Biome or Oxlint is left on, by being named as on or by not
    being named at all;
  - a generated file is reviewed, or a path filter matches no file git
    holds, matches one nobody generates, or narrows the review to itself.
    The generated files are found by what each says of itself, in every
    file git holds, not listed: the first line of `codecov.yml`, and the
    `generated` that `deploy/cloudflare/doors.json` opens with. The case
    fails when either stops being found that way;
  - a guideline file names nothing, or the guidelines are turned off.

  Watched failing on 2026-12-21, the file put back byte for byte after
  each: twenty edits to it, each undoing, removing, misspelling or adding
  one setting, failed the case for that setting, among them
  `high_level_summary: true`, `high_level_sumary`, `enabled: "false"` for
  `autofix`, `resolve_merge_conflict` taken out, `!deploy/cloudflare` as a
  filter and `!README.md` added as one; an edit that adds a key nobody
  read, `simplify`, `post_merge_actions` or `inheritance`, failed the first
  case as well. With the first line of `codecov.yml` or the `generated` of
  `doors.json` reworded, the case for generated files failed, naming the
  file. The language, the title check and the two pieces of decoration are
  taste, and only the first case holds them, to values the schema accepts.

  That every key and value is one CodeRabbit knows was checked by hand in
  formancy.ai on 2026-12-21, against its `schema.v2.json`, which refuses a
  key it does not know (formancy.ai 0276). The keys here are those, copied
  unchanged, and were not read against the schema again. Nothing re-checks
  them when CodeRabbit changes its schema. That nothing requires
  CodeRabbit's check is GitHub's configuration, read from the API on
  2026-12-21: `main`'s one ruleset refuses its deletion and a force push,
  and requires no check of any kind
  ([11.6](../architecture/11-risks-and-debt.md#116-people-and-process)).

## Context

CodeRabbit, a hosted reviewer, is installed on the four formancy
repositories as a GitHub App. In formancy.ai it reviews a pull request
unasked. Here it does not: its comment on #255, on 2026-12-21, said "This
repository does not receive automatic reviews because it has fewer than 10
stars", offered a box that triggers a review, and gave the configuration it
ran by as CodeRabbit's defaults, no file from this repository applied.
Beside it was a second box, *Autofix*: "Keep fixing CodeRabbit findings and
required CI, and resolving merge conflicts".

So a review somebody asks for here runs on CodeRabbit's defaults, and
formancy.ai 0276 says what those do beyond a reviewer's comments:

- **A summary in the description.** On formancy.ai's #400 it appended
  "Summary by CodeRabbit" to the pull request's description, unasked, and
  the summary was taken out by hand before the merge. A description is its
  author's account of the change, and text nobody wrote under the author's
  name is a claim the author never made.
- **Finishing touches** commit to the branch: unit tests it wrote, fixes
  for its own comments, for a failing build and for a merge conflict. Four
  are on by default. [`CLAUDE.md`](../../CLAUDE.md) asks that new behaviour
  arrive with a test watched failing first, and a fix nobody reasoned about
  is not one somebody can defend in review.
- **Automatic approval** is off by default, and one setting away.
- **Its linters** include Biome and Oxlint, which lint by rules of their
  own, and ESLint, which by CodeRabbit's documentation runs without type
  information. This repository lints by `@formancy/code-style`, the rules
  the four repositories share, type-aware ones included, and `verify` runs
  them
  ([0116](0116-every-typescript-and-javascript-file-is-linted-and-formatted-by-the-rules-the-four-repositories-share.md)).
- **A title check** asks for a concise title, and a title here is a
  sentence saying what is true after the change.

CodeRabbit reads `.coderabbit.yaml` from the repository a pull request is
in, and from its own branch when its author belongs to the repository. So
formancy.ai's file configures formancy.ai alone, which 0276 says too, and a
pull request here can change how it is itself reviewed: the edit that
brings a default back is one line in a diff. By CodeRabbit's documentation,
a file that fails to parse or holds a value of the wrong type is dropped
for that review, and every default comes back with it.

[0002](0002-depend-on-upstream-never-copy-it.md) asks that what formancy.ai
publishes be depended on, never copied. formancy.ai publishes neither the
file nor its guard: CodeRabbit reads one file in each repository, which no
package can carry, and the guard is a test in formancy.ai's own suite.

## Decision

CodeRabbit comments and decides nothing, here as in formancy.ai.
`.coderabbit.yaml` holds formancy.ai's settings, keys and values unchanged:
no summary written into a description, no finishing touch that commits to
a branch, no approval, none of ESLint, Biome and Oxlint, and the review
guidelines read from `CLAUDE.md` and `CONTRIBUTING.md`. What is this
repository's own is the files it leaves out of a review: the two a
generator writes whole, each found by what it says of itself. Nothing
requires its check. It stays installed, and a review stays one somebody
asks for: this record decides what a review does, not whether there is
one.

## Consequences

**What it buys.** A review asked for here is comments from a reader who is
not the change's author, at no cost but reading time. The description stays
what its author wrote, and nothing lands on a branch that a person did not
ask for.

**What it costs.**

- **A fix it would offer is typed by a person.** That is slower, and it is
  the point.
- **A review is one somebody asks for.** A pull request nobody asked about
  is not reviewed, and CodeRabbit's comment says so; a review that hits its
  rate limit ends its check *neutral* (formancy.ai 0276). A pull request it
  did not review carries no evidence of having been read, so its silence is
  not evidence of anything.
- **What Biome, Oxlint and CodeRabbit's ESLint would have found** beyond
  `@formancy/code-style`'s rules is not reported. A rule worth having is
  added to that package, in formancy.ai (0116), never here. Its other tools
  stay on: markdownlint, Stylelint and the rest lint what the shared rules
  do not reach, and only comment.
- **The file is held to CodeRabbit's names as of one day, read in another
  repository.** A setting CodeRabbit renames is no longer read, and nothing
  here notices. The guard fails only if this file changes.
- **The file and its guard are formancy.ai's, copied and adapted, and
  nothing compares them.** A setting or a case added there is added here by
  hand, and if the two disagree nobody finds out but by reading both.
- **A generated file is found only by what it says of itself.** A file a
  script writes that says nothing of the kind -- a captured snapshot, the
  measured performance results -- is reviewed as though written by hand,
  and a suggestion against it is undone by the next capture or
  measurement. A generated region of a Markdown file is reviewed with the
  prose around it.
- **The file turns off features, not permissions.** Whatever the GitHub App
  was granted at install is GitHub's setting. A command from somebody with
  write access can still have CodeRabbit commit to a branch or open a pull
  request; that is that person's request, made in a comment anybody can
  read. Two placeholders still act by CodeRabbit's own rules: a description
  that contains `@coderabbitai summary` gets the summary written into it,
  and a title that contains `@coderabbitai` is rewritten (formancy.ai 0276).

**What it forecloses.** Nothing a user, integrator or operator of the module
meets: it changes how a pull request here is reviewed, not what is
released.

## Alternatives considered

- **Citing formancy.ai 0276, with no record and no file here.** CodeRabbit
  reads its configuration from the repository a pull request is in, so
  formancy.ai's file configures nothing here, and 0276 decides formancy.ai
  alone. A review asked for here would run on the defaults, the
  configuration #255's comment named.
- **No configuration: the defaults, with the summary taken out by hand.**
  formancy.ai did that once, on its #400. It is a step somebody forgets, and
  then a merged pull request's description carries text nobody wrote.
- **Turning CodeRabbit off here**, by taking the repository out of the
  GitHub App's installation. Then nothing would comment, asked or not. It
  lost because a review somebody asks for is a free second reader
  in a repository with one maintainer (`GOVERNANCE.md`), and with this file
  that reader can do no more than comment.
- **The guard as a package formancy.ai publishes**, as the lint rules are
  `@formancy/code-style` (0116), so that the four repositories depend on one
  copy (0002). No such package exists, and making one is a change in
  formancy.ai under its own contribution rules; the file the guard holds is
  this repository's own either way.
- **Settings taken from elsewhere**, by CodeRabbit's `inheritance`. The guard
  refuses it, as formancy.ai's does: a setting this file does not hold is one
  nobody reviewing a pull request here sees.
- **Turning the summary off in CodeRabbit's web settings.** No reviewer of
  this repository sees them and no test can read them, and a
  `.coderabbit.yaml` on a branch would override them (formancy.ai 0276).
