# Page memory and the AI conversation live in Pinia

> **Status:** Settled 2026-12-02, before either is built. Page memory lands with #69; the AI
> conversation lands with the AI Assistant module. This decision replaces the `useState` choice
> made in #99 (2026-10-07).

## Decision

- Page memory is a Pinia store, `useFilterMemoryStore` (`app/stores/filterMemory.ts`): a map from
  route pattern to the params that page last showed, plus each parent's last tab.
- The AI conversation is a Pinia store, `useAiConversationStore` (`app/stores/aiConversation.ts`).
- Each store exposes a `reset()` action, and `useAuth().switchRole` calls both. Sign-out loads
  a new page, which empties Pinia, so it needs nothing more ([session-teardown.md](session-teardown.md)).

Placement rule: server data goes in the query cache, a page's live filter values go in the URL,
and **all other client state goes in Pinia**.

## Why

#99 put both in `useState` so that "Pinia never holds a filter value" would stay a rule a
reviewer could check at a glance. On review (2026-12-02) that was the only reason. Otherwise the
two containers behave the same way for this state:

- both are scoped to the request on the server and hydrated on the client;
- both last for the session, and both are lost on reload;
- both are cleared on a role switch by one call (`clearNuxtState` or a store's `reset()`);
- both are emptied on sign-out, which loads a new page.

Having a second container for client state cost more than it saved. "What goes where" needed an
exception explained, and that is where people got confused. Pinia also has a devtools timeline,
so you can watch memory being written and restored, and a store can be unit-tested with
`setActivePinia(createPinia())` without the Nuxt runtime.

## What was given up, and what replaces it

Pinia now holds filter params, so the old check (no filter value in any store) no longer works.
It is replaced by two rules:

- **The URL is the only live value.** Memory is read only while a page's URL carries none of its
  params, and whatever it restores is written back into the URL with `replace`. A page that reads
  a filter from a store instead of the route is a bug.
- **Only the registry touches `useFilterMemoryStore`.** `@pinia/nuxt` auto-imports stores, so an
  ESLint `no-restricted-imports` rule would never fire. The review check is a search: the store's
  name appears in the registry module and nowhere else.
