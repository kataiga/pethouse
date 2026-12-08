# Pethouse Admin — Working Rules

React Admin 5 + Vite + MUI. The back-office where administrators curate the species catalogue:
create and edit animals and plants, upload their photos with a credit, import or complete them
from Wikidata. It talks to the `/api/admin/*` routes only, as an account with `users.is_admin`.

This is the `apps/admin` workspace of the Pethouse monorepo. **`/CLAUDE.md` at the repository
root applies here too** — process, commit conventions, the ban on `any`. This file adds what is
specific to the back-office. Domain model: **`/docs/architecture.md`**. Deployment:
**`/docs/deployment.md`**, Back-office.

---

## Process

### A PR is not finished until it has been run
Before declaring a PR done, run and report explicitly:

```bash
npm run lint      --workspace @pethouse/admin
npm run typecheck --workspace @pethouse/admin
npm run test      --workspace @pethouse/admin
npm run build     --workspace @pethouse/admin
```

Then exercise the affected screens in a browser against a real API, signed in as an
administrator: start the API (`apps/api`, `docker compose up` for its services), grant the role
with `node dist/commands/grant-admin <email>`, and run `npm run dev --workspace @pethouse/admin`.
Vite serves on port 5173 and forwards `/api` to `PETHOUSE_API_URL` (default
`http://localhost:3000`). Driving it with Playwright is fine; state what was clicked and what
was seen. A photo upload goes from the browser straight to MinIO: test it for real when touching
that flow.

---

## Conventions

### Language
- **Source language: English**, as everywhere in the repository.
- **UI language: French primary, English available**, switched from the app bar and remembered
  by React Admin's store. Every user-facing string is a translation key: React Admin's own come
  from `ra-language-french` / `ra-language-english`, the back-office's from
  `src/i18n/locales/fr.ts` and `en.ts`. `en.ts` is typed against `fr.ts`, so a key missing in
  English does not compile. ESLint's `react/jsx-no-literals` rejects text written in JSX.
- Field labels follow React Admin's convention, `resources.<resource>.fields.<source>`; enum
  values are `pethouse.enums.<enum>.<VALUE>`.

### API types are generated, never hand-written
Requests go through `@pethouse/api-client` (openapi-fetch). Records are the API's response DTOs
(`src/catalogue/species.ts` names them). If a response is untyped or the wrong shape, fix the
API's DTO and regenerate the client, in the same PR.

---

## Architecture

```
src/
  api/          session (tokens in sessionStorage, single-flight renewal), client + auth middleware
  providers/    React Admin data and auth providers; form values → API bodies
  catalogue/    the two resources' screens, shared inputs, photo block, Wikidata dialog
  i18n/         polyglot provider and the fr/en catalogues
  testing/      fake fetch and storage for the unit tests
```

- **Same origin.** In production the ingress serves the bundle on `/` and routes `/api` to the
  API on the same host; in development Vite proxies `/api`. Never hard-code an API URL and never
  add CORS for the back-office.
- **Tokens live in `sessionStorage`**, not `localStorage`: closing the tab signs out. Renewals
  are single-flight because the refresh token is single use and the API revokes the whole family
  on a replay. A refused renewal ends the session; a network failure keeps it.
- **Only administrators sign in.** `Session.login` turns other accounts away and revokes the
  tokens it just received. A `401` or `403` on any call signs out.
- **The data provider owns the mapping** between React Admin and the API: pagination and filters,
  form values to `Create*`/`Update*` bodies (empty inputs become `null`, which the API reads as
  "clear"), the photo upload sequence (pre-signed `PUT` to storage, then registration with the
  credit) and error messages, translated by status. Casts between React Admin's record type and
  the DTOs are confined to its `record()`/`records()` helpers.
- Catalogue-specific operations (Wikidata search, import, completion, photo removal) are extra
  methods of the data provider (`PethouseDataProvider`), called with `useDataProvider`.
- Lists keep `empty={false}`: on a fresh catalogue the default empty page would hide the Wikidata
  import. Below the `sm` breakpoint they switch to a simple list.

## Testing

- **Unit tests (Jest)** cover what has logic: the session, the data provider, the auth provider
  and the form-value mapping. They run in the `node` environment (`@jest-environment node`)
  against `src/testing/fake-fetch.ts`, which records every request: assert on the requests sent
  and on the errors raised, not on internals.
- **The screens are declarative React Admin**: they are verified in a browser, not with
  rendering tests. Importing `react-admin`'s UI into Jest also drags in ESM-only packages; the
  providers import from `ra-core` for that reason.
- Locales and test helpers are excluded from coverage.
