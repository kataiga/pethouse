# Pethouse App — Working Rules

Expo SDK 52 + React Native 0.76 + expo-router. Mobile client for Pethouse, an aquarium /
terrarium / paludarium tracker whose core feature is recurring maintenance routines delivered
as push notifications.

This is the `apps/mobile` workspace of the Pethouse monorepo. **`/CLAUDE.md` at the repository
root applies here too** — process, commit conventions, the ban on `any`. This file adds what is
specific to the mobile app. Both are binding.

Domain model and locked technical decisions: **`/docs/architecture.md`. Read it before designing
anything.**

**Android is the delivery priority.** iOS must stay buildable — do not introduce Android-only
APIs without an iOS fallback — but it is not tested (no device available).

---

## Process

### Show the structure before writing code
For any new feature, present the file tree and the screen/navigation structure first, in text,
and wait for an explicit go-ahead.

### A PR is not finished until it has been run
Before declaring a PR done, run and report explicitly:

```bash
npm run lint      --workspace @pethouse/mobile
npm run typecheck --workspace @pethouse/mobile
npm run test      --workspace @pethouse/mobile
```

Then launch the app on an Android emulator and exercise the affected screens for real. Saying
"should work" is not a validation — state what actually passed.

A screen verified only in the Expo web target is **not** verified. Notification behaviour in
particular does not exist on web.

---

## Conventions

### Language — two distinct meanings, do not confuse them
- **Source language: English.** Code, comments, README, PR titles and descriptions, commit
  messages. Conversation may be in French; artefacts may not.
- **UI language: i18n from day one, French primary.** No user-facing string is ever hard-coded
  in a component — every one goes through a translation key, with `fr` and `en` catalogues
  maintained together. A key added without its French *and* English value is incomplete.

---

## Hard rules

Commit conventions and the general ban on `any` are in `/CLAUDE.md`. What follows is the
mobile-specific detail.

### API types are generated, never hand-written
The typed client is generated from the API's OpenAPI spec (`/docs-json`) via
`openapi-typescript` + `openapi-fetch`. **Never hand-write a request or response type, and
never patch the generated file.** If a response is untyped or the wrong shape, the fix belongs
in the API's response DTOs, not here.

Regenerating the client is its own commit: `chore(api): regenerate client`.

Known trap: generate with `--default-non-nullable false`, otherwise fields carrying a server
`@default` come out required and the client is forced to send them explicitly.

### Routing is file-based
expo-router. Every screen reachable from a notification must be addressable by URL
(`pethouse://tanks/42/routines/7`). Do not add manual linking configuration to work around a
route that should exist as a file.

### Data layer
TanStack Query v5, hooks grouped per feature (`useTanks`, `useRoutines`, …). No local
persistence — the app is **online only**, so every screen needs an explicit loading, empty and
error state. A screen that renders nothing while offline is an incomplete screen.

Any mutation that changes what a household owns or schedules must invalidate the query keys of
every view that displays it, not only its own.

---

## Testing strategy

- **Unit / component → Jest + React Native Testing Library**
- **E2E → Maestro** (chosen over Detox for Expo/EAS friendliness)
- Complementary, never substitutes.

**No 100% coverage target.** Prioritise business logic, error branches and edge cases. Exclude
purely declarative files from coverage: route files that only compose, theme tokens, generated
API client, i18n catalogues.

---

## Architecture

```
app/                      # expo-router routes — thin, they compose features
src/
├── features/
│   ├── auth/             # components/ hooks/ api/ types/ per feature
│   ├── households/
│   ├── tanks/
│   ├── catalog/          # animal species and plants — two sections, two API surfaces
│   ├── parameters/
│   └── routines/
├── components/ui/        # shared primitives, themed
├── lib/
│   ├── api/              # queryClient + the fetch wrapper around @pethouse/api-client
│   ├── i18n/
│   └── notifications/    # Expo push registration, categories, action handlers
└── theme/                # design tokens
```

The typed client itself lives in `packages/api-client`, not here. `lib/api/` only holds the
thin layer that attaches the auth token and configures TanStack Query.

Path aliases (`@/features`, `@/components`, `@/lib`). Route files stay thin: they wire a
feature component to a URL, they do not hold business logic.

A component only moves up into `components/ui/` on **real duplication**, not on speculation.

---

## Known state of the repo

Phase 5 scaffold is in place:

- expo-router with `app/` routes, Metro configured for the workspace (`metro.config.js`), and
  `@pethouse/api-client` consumed from source.
- `app.json` has `android.package` and `ios.bundleIdentifier` (`fr.kataiga.pethouse`) and the
  `pethouse` scheme; `eas.json` has `development`, `preview` and `production` profiles.
- ESLint (flat config, same style rules as the API, no JSX string literals), Jest with
  `jest-expo` and React Native Testing Library, a first Maestro flow in `.maestro/`.
- i18n with `i18next`: `fr` is the reference catalogue and `en` is typed against it, so a key
  missing in English does not compile.
- TanStack Query client and the generated API client in `src/lib/api/`.

- Design tokens in `src/theme/` (night water by default, day water on demand, Figtree, every
  text pairing tested for WCAG AA) and the primitives in `src/components/ui/`: `AppText`,
  `Screen`, `Surface`, `Button`, `Pill`, `SegmentedControl`. Screens take colours, sizes and
  fonts from these only, never raw values.

- Auth: `src/features/auth/api/session.ts` owns the tokens (access token in memory, refresh
  token in `expo-secure-store`, single-flight renewal before expiry, an `unreachable` state when
  the server is out of reach at launch). `src/lib/api/auth-middleware.ts` attaches the token to
  every call outside `/api/auth/*`. Routes are split into `app/(public)` (sign-in, sign-up) and
  `app/(app)` (everything behind sign-in, home for now).
- Tests render the real routes with `renderRouter` from `expo-router/testing-library` against
  `src/test-support/fake-api.ts`, an in-memory API with the real status codes. Its tank half
  lives in `fake-tanks.ts`, storage included: the `expo-file-system` mock hands each upload PUT
  to `receiveUpload`, which checks the type and size the URL was bound to.
- Households (`(tabs)/household`, invites, `/invite/<code>` deep link) and tanks (`(tabs)/tanks`,
  `/tanks/new`, `/tanks/<id>` with photos and inhabitants) are in place. Photos are picked with
  `expo-image-picker` and streamed to the pre-signed URL with `expo-file-system`; dates are
  picked with `@react-native-community/datetimepicker`, mocked globally in `jest.setup.ts`.

- Parameters: account settings per tank type (`/account/parameters`), per-tank deviations
  (`/tanks/<id>/parameters`), quick entry (`/tanks/<id>/measure`) and history with a chart
  (`/tanks/<id>/parameters/<definitionId>`), drawn with `react-native-svg` from the pure
  geometry in `chart-geometry.ts`. Out-of-range is derived on the client from the resolved set,
  never notified; the tank card badge loads each tank's resolved parameters.
- In `waitFor`, assert on a number or a boolean (`getAllByText(x).length`, `queryBy…(x) === null`),
  never `toHaveLength` / `toBeNull` on elements: every failing poll pretty-prints the matched
  tree, which turned a sub-second test into ten seconds.

- Routines: a section on the tank, creation from a template or from scratch, detail (the
  `pethouse://tanks/<id>/routines/<id>` deep link target) with Done / Skip, edit, tank history.
  The RRULE editor works on the model in `src/features/routines/recurrence.ts`: what it cannot
  represent is kept verbatim and shown read-only, never rewritten. Times read in the household's
  zone (`formatInZone`). `fake-routines.ts` expands rules in UTC and reports `UTC` as the zone.
- A mutation whose success removes the screen it was started from (deleting the thing shown)
  navigates on `mutateAsync()`'s promise: per-call `onSuccess` callbacks never reach an
  unmounted component.

- Today tab: open occurrences of the household (`GET /households/:id/occurrences`), grouped in
  `today-groups.ts` into overdue, today and the next days in the household's zone.
- Calendar tab: the routines done in a month across the household (`GET /households/:id/completions`),
  for the routines whose form has "show on the calendar" on. `month-grid.ts` lays out Monday-first
  weeks and files completions under the household's day; the query asks for the month in UTC with
  a day of margin on each side. Completing, skipping, editing or deleting a routine invalidates
  the `['calendar']` and `['today']` keys.
- Notifications: `src/lib/notifications/` holds the pure parts (`responses.ts` turns a tap into
  open or complete, accepting only routine deep links; `registration.ts` never asks for the
  permission on its own) and the native ones (`native-platform.ts`, `setup.ts` with the
  `routines` channel and the `routine-occurrence` category). `NotificationBridge`, mounted with
  the signed-in navigator, registers the device, reacts to taps in every launch state and
  dedupes them; sign-out deletes the device first. `expo-notifications` and `expo-device` are
  mocked globally in `jest.setup.ts`.
- Push needs an EAS project (`extra.eas.projectId`, from `eas init`) and, on Android,
  `google-services.json` next to `app.config.ts`, which adds it only when present. Without them
  the app reports notifications as not configured instead of failing.

- Species photos: inhabitants and catalogue search results show the species photo, or a fish /
  leaf placeholder (`SpeciesThumbnail`). `/account/photo-credits` lists every catalogue photo
  with its author, licence and source link, as the licences require.

- Releases: `expo-updates` with a `fingerprint` runtime version; every push to `main` becomes an
  over-the-air update on the `preview` channel, or a new APK when the native fingerprint changed
  (`docs/deployment.md`, Mobile releases). A native resource a config plugin copies without the
  fingerprint seeing it goes in `fingerprint.config.js`.
- Icons are exported from `assets/logo.svg`: `icon.png`, the adaptive foreground and monochrome
  layers, `splash-icon.png`, `favicon.png`, and the white `notification-icon.png` Android shows in
  the status bar.

Still missing: nothing from Phase 6. Delivery (Phase 7) and a pass on a real Android device.
