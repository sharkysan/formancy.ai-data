# In a Vue application

A form published in the studio is a document, and a Vue application draws it
with [`@formancy/vue`](https://formancy.ai/docs/start/vue/) as a React or an
Angular one does with its own package. The client that speaks to the data
server, `@formancy/data-client`, is of no framework.

```sh
npm install @formancy/data-client @formancy/vue @formancy/core @formancy/themes vue
```

## A form, opened and saved

This component draws one published form, over a record or empty for a new one,
and saves it. `published` is what `client.form(id)` answered, and `record` what
`client.read(id, record)` did.

```vue
<!-- PublishedForm.vue -->
<script setup lang="ts">
import { provide, ref, shallowRef } from 'vue'
import { createFormEngine } from '@formancy/core'
import { answersToWrite, fieldProblems, formToWrite, isUnknownWrite, lookupSources } from '@formancy/data-client'
import type { DataClient, FormRecord, PublishedForm } from '@formancy/data-client'
import { ErrorSummary, FormancyForm, FormancyProvider, optionsSourcesKey } from '@formancy/vue'
import type { SubmitOutcome } from '@formancy/vue'
import '@formancy/themes/blueprint.css'

const props = defineProps<{ client: DataClient; id: string; published: PublishedForm; record?: FormRecord }>()

const held = shallowRef(props.record)
const said = ref('')
const operation = () => (held.value === undefined ? 'create' : 'update')

// The lookups of the form: a customer is searched for on the server, as this person may see them.
provide(optionsSourcesKey, lookupSources(props.client, props.id, props.published.form, operation))

const open = () =>
  createFormEngine({
    // What this person may not write is drawn disabled.
    schema: formToWrite(props.published, operation()),
    ...(held.value === undefined ? {} : { initialValue: held.value.answers }),
    capabilities: { now: () => Date.now(), today: () => new Date().toISOString().slice(0, 10), random: () => Math.random() },
  })
const engine = shallowRef(open())
const layout = props.published.form.layouts?.[0]?.name

let saving = false
async function save(outcome: SubmitOutcome): Promise<void> {
  // ErrorSummary has said what is missing, and a second press sends nothing.
  if (!outcome.ok || saving) return
  saving = true
  const { client, id, published } = props
  const answers = answersToWrite(published, outcome.data as Record<string, unknown>, held.value)
  const written =
    held.value === undefined
      ? await client.create(id, answers)
      : await client.update(id, { record: held.value.record ?? '', version: held.value.version ?? '', answers })
  saving = false
  if (written.ok) {
    held.value = written.value
    engine.value = open()
    said.value = 'Saved.'
  } else if (isUnknownWrite(written)) {
    said.value = 'No answer came: this may have been saved. Look at the record before you save again.'
  } else {
    // Refused: the server's sentence, and each field's problem beside the field. What was typed stays.
    said.value = written.message
    engine.value.applyServerErrors(fieldProblems(written))
  }
}
</script>

<template>
  <div data-formancy-theme="blueprint">
    <p role="status">{{ said }}</p>
    <FormancyProvider :engine="engine">
      <ErrorSummary />
      <FormancyForm :layout="layout" submit-label="Save" @submit="save" />
    </FormancyProvider>
  </div>
</template>
```

And around it, where the page knows who is signed in:

```ts
const client = createDataClient({ token: () => tokenOfYourSession() })
const published = await client.form('order')
const record = await client.read('order', 'k1:10422')
```

## What the component leaves to the client

Two functions of `@formancy/data-client` hold what is easy to get wrong, in any
framework
([0246](../decisions/0246-a-published-form-runs-in-vue-and-what-a-write-takes-is-the-clients-to-say.md)):

- **`formToWrite`** gives the form for one write, with each field this person
  may not give on it disabled.
- **`answersToWrite`** gives what to send of what was typed: only what the
  write takes, and null for an answer the record held and the form has taken
  out since, a town cleared because its region was changed. An update leaves a
  column it is sent nothing for as it is, so the town would come back.

A record somebody else has changed since it was read is refused, and what was
typed stays in the form. A write whose answer never came is neither saved nor
refused: `client.reconcile` finds out which.

## What is tested, and what is not

The component above is the one the tests run: it is taken out of this page,
compiled, and filled in against the real server over PostgreSQL and SQL Server.
It finds a customer by typing, creates an order, changes one, empties a field,
is refused a stale save and says what is missing. The [examples
page](https://formancy.ai/data/examples/) draws its forms with React, Angular and
Vue side by side, held to the same tests, and measures them in Chromium,
Firefox and WebKit.

Not here: a list of records, a record saved with its lines, an action's button
and a state drawn as the moves out of it. The [host page](host.md) shows how
each is asked for, in React, through the same client. There is no editor to put
into a Vue application either, and none is needed: forms are published in the
[studio](studio.md), which is an application of its own.
