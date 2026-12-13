# Deploying Pethouse

The API and the back-office each ship as one container image. This repository builds and
publishes them; the Kubernetes manifests, secrets and ArgoCD application live in the operator's
GitOps repository.

## Image

```
ghcr.io/kataiga/pethouse-api:<commit SHA>
```

- Built by the `image` job of `.github/workflows/api.yml` for `linux/amd64` and `linux/arm64`,
  on every run of that workflow; **pushed only from `main`**, after lint, build, unit and e2e
  tests passed. The job summary prints the published reference.
- Tagged by the full commit SHA, and by a version number once one is cut (see [Versions](#versions)).
  There is no `latest`: a deployment names an exact image.
- Runs as the non-root `node` user from `/app/apps/api`, listens on `PORT` (3000 by default),
  needs no writable path besides the system temp directory.
- The package is private by default on GHCR: either make it public in the package settings, or
  give the cluster an image pull secret with `read:packages`.

## Versions

Every image `main` publishes is tagged by its commit SHA. To give one a version number, push a
tag named after the app:

```
git tag api/v1.3.0 origin/main && git push origin api/v1.3.0
git tag admin/v0.4.0 origin/main && git push origin admin/v0.4.0
```

or create a release with that tag from the GitHub Releases page. `.github/workflows/release.yml`
then tags the image `ghcr.io/kataiga/pethouse-api:v1.3.0` (or `pethouse-admin:v0.4.0`) and
publishes a GitHub release listing the changes to that app since its previous version.

- **The API and the back-office are numbered separately.** A version only moves its own image.
- **Nothing is rebuilt.** Each workflow only runs, and so only publishes an image, when its paths
  change: the version goes to the image of the last commit, at or before the tagged one, that
  built it (`.github/scripts/app-image.sh`). It is the very image already published under that
  commit's SHA, both platforms included.
- **Tagged right after a merge**, the image may still be building: the workflow waits for it, up
  to 30 minutes. If the commit's image was never published (its workflow failed), the release
  fails and says which commit to look at.
- **A version never moves.** The workflow refuses a version that already exists, and a tag that
  is not on `main`.
- **Compatibility between the two is not checked.** When a back-office version needs a newer
  API, say so in its release notes, and deploy the API first.

## Release steps

1. **Migrate**, once per release and before the new pods take traffic (a Job, an ArgoCD
   `PreSync` hook, or an initContainer):

   ```
   node dist/commands/migrate
   ```

   Same image, same `DB_*` variables as the API (no other variable is read). It applies pending
   migrations, then refreshes the reference data: tank subtypes, parameter definitions and
   routine templates. The species catalogue is not reference data: administrators curate it
   through the admin routes, and a migration never touches it. Both steps are idempotent; a second run reports
   `Schema already up to date` and changes nothing. Exits non-zero on failure.

   The API checks this at boot: with a migration pending it logs `PendingMigrationsError`, names
   the migrations, and exits with code 1 before listening. A rollout that skipped this step stops
   on crash-looping new pods while the old ones keep serving, instead of answering 500 on every
   query that touches a new column.

2. **Roll out** the API pods. Every replica may run the scheduler: jobs are taken by one worker
   each and occurrences are claimed in the database, so a notification is never sent twice.

## Administrators

The catalogue routes under `/api/admin` answer `403` unless the caller's account is an
administrator. Grant or revoke the role from the API image, with the same `DB_*` variables:

```
node dist/commands/grant-admin someone@example.com
node dist/commands/grant-admin someone@example.com --revoke
```

The account must exist (sign up in the app first). The role is read from the database on every
request, so a revocation takes effect on the next call, without waiting for the token to expire.
Administrators work in the back-office (see [Back-office](#back-office)); other accounts are
turned away at its login page.

## Probes

| Probe | Request | Meaning |
|---|---|---|
| Readiness | `GET /api/health` → `200` | The process serves requests and MySQL answers. `503` with the same body otherwise. |
| Liveness | `GET /api/health` → `200` | Same endpoint; give it a generous `failureThreshold` so a short MySQL outage does not restart every pod. |

The image also declares a Docker `HEALTHCHECK` on the same URL; Kubernetes ignores it.

## Environment variables

Every variable is validated at boot (`apps/api/src/config/environment.ts`): a missing or invalid
required one stops the process with the variable's name. Real environment variables win over any
file; the image contains no `.env`.

### Application

| Variable | Required | Default | Notes |
|---|---|---|---|
| `NODE_ENV` | no | `development` | Set `production`: JSON logs, no query logging. |
| `PORT` | no | `3000` | |
| `LOG_LEVEL` | no | `info` | `trace` … `fatal`. |
| `CORS_ORIGINS` | no | none | Comma-separated. The Android app does not need CORS; leave empty unless a web client calls the API. |

### MySQL

| Variable | Required | Default | Notes |
|---|---|---|---|
| `DB_HOST` | yes | | |
| `DB_PORT` | yes | | `3306` |
| `DB_USER` | yes | | |
| `DB_PASSWORD` | **secret** | empty | |
| `DB_NAME` | yes | | The database must exist; the migrate command creates the tables. |

### Redis (BullMQ scheduler)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `REDIS_HOST` | yes | | |
| `REDIS_PORT` | yes | | `6379` |
| `REDIS_PASSWORD` | **secret**, optional | none | |
| `REDIS_PREFIX` | no | `pethouse` | Key prefix of the queues; change it to share a Redis between environments. |
| `SCHEDULER_ENABLED` | no | `true` | `false` makes a replica serve HTTP only. |

### Authentication

| Variable | Required | Default | Notes |
|---|---|---|---|
| `JWT_ACCESS_SECRET` | **secret** | | At least 32 characters: `openssl rand -hex 32`. |
| `JWT_REFRESH_SECRET` | **secret** | | At least 32 characters, different from the access secret. |
| `JWT_ACCESS_TTL` | no | `15m` | |
| `JWT_REFRESH_TTL` | no | `30d` | How long a phone stays signed in without opening the app. |

Rotating either secret signs every phone out.

### Photo storage (MinIO / S3)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `S3_ENDPOINT` | yes | | **The public HTTPS URL of MinIO**, reachable from phones (see below). |
| `S3_PUBLIC_URL` | no | `S3_ENDPOINT` | Base URL phones read photos from, if it differs. |
| `S3_REGION` | no | `us-east-1` | MinIO accepts any value. |
| `S3_ACCESS_KEY` | **secret** | | A MinIO user allowed to manage the bucket. |
| `S3_SECRET_KEY` | **secret** | | |
| `S3_BUCKET` | yes | | Created at first boot if missing. |
| `S3_FORCE_PATH_STYLE` | no | `true` | Keep `true` for MinIO. |

Phones upload photos straight to MinIO through a URL the API pre-signs **with `S3_ENDPOINT`**,
and the signature covers the host name. `S3_ENDPOINT` must therefore be the address phones use
(for example `https://photos.pethouse.kataiga.fr`), and the API reaches MinIO through that same
address. An in-cluster service name would produce upload URLs no phone can open.

At boot the API creates the bucket if needed and applies a public-read policy to it: photos are
read through unguessable URLs without credentials.

### Push notifications

| Variable | Required | Default | Notes |
|---|---|---|---|
| `EXPO_ACCESS_TOKEN` | **secret**, optional | none | Only if "Enhanced push security" is enabled on the Expo project. |
| `EXPO_PUSH_URL` | no | Expo's | Tests only. |

The API sends through Expo Push, which forwards to FCM with the credentials uploaded to the EAS
project (`eas credentials`); nothing about FCM is configured on the API.

### Wikidata import

| Variable | Required | Default | Notes |
|---|---|---|---|
| `WIKIMEDIA_USER_AGENT` | recommended | a generic one | Wikimedia asks clients to identify themselves with a contact, e.g. `PethouseCatalogue/1.0 (https://pethouse.example.com; you@example.com)`. Anonymous clients are throttled much sooner. |
| `WIKIDATA_URL` | no | `https://www.wikidata.org` | Tests only. |
| `COMMONS_URL` | no | `https://commons.wikimedia.org` | Tests only. |

The admin import routes call Wikidata and Commons from the API pods and copy each image into the
bucket. If the cluster restricts egress, allow `www.wikidata.org`, `commons.wikimedia.org`,
`upload.wikimedia.org` and `thumb.wikimedia.org` on HTTPS. Nothing else in the API needs them: an
outage only makes the import routes answer `502`.

## Ingress

- `https://api.pethouse.kataiga.fr` → the API service, port 3000. The app calls `/api/*`.
  `/docs` serves the Swagger UI; restrict it at the ingress if it should not be public.
- The MinIO host chosen for `S3_ENDPOINT` → MinIO's S3 port (9000), with request bodies up to
  15 MB (the largest accepted photo).

## Back-office

The catalogue back-office (`apps/admin`) ships as a second image, independent of the API's:

```
ghcr.io/kataiga/pethouse-admin:<commit SHA>
```

- Built by the `image` job of `.github/workflows/admin.yml` for `linux/amd64` and `linux/arm64`,
  **pushed only from `main`** after lint, typecheck and tests passed, tagged by commit SHA and,
  once one is cut, by a version number of its own (see [Versions](#versions)).
- Static files served by nginx as an unprivileged user on port **8080**. `GET /healthz` → `200`
  for both probes. Nothing to configure: no environment variable, no secret.
- Deploy it whenever a new tag is published; it does not need to move in step with the API as
  long as the API was released first when a change spans both.

### Ingress

The back-office calls the API with relative URLs, so both are served from **one host**, with no
CORS involved:

| Host | Path | Backend |
|---|---|---|
| `admin.pethouse.kataiga.fr` | `/api` (prefix) | the API service, port 3000 |
| `admin.pethouse.kataiga.fr` | `/` | the back-office service, port 8080 |

Give the `/api` route the same request-size limit as the API's own ingress. The back-office
answers `X-Robots-Tag: noindex` and refuses to be framed; restricting the host to a VPN or an IP
allow-list at the ingress is a sensible extra, not a requirement: every API call is checked
against the administrator role.

### Photo uploads from the browser

A photo picked in the back-office is uploaded by the browser straight to MinIO on the URL the
API pre-signs, so it is a **cross-origin** `PUT` from `https://admin.pethouse.kataiga.fr` to the
`S3_ENDPOINT` host. MinIO allows every origin by default; if `MINIO_API_CORS_ALLOW_ORIGIN` is set,
or an ingress in front of MinIO handles CORS itself, it must allow that origin, the `PUT` method
and the `Content-Type` header, and let the `OPTIONS` preflight through.

### First administrator

Sign up in the mobile app, then run `grant-admin` with that e-mail (see
[Administrators](#administrators)) and sign in on `https://admin.pethouse.kataiga.fr`.

## Mobile releases

`apps/mobile/eas.json` points the `preview` and `production` profiles at
`https://api.pethouse.kataiga.fr` through `EXPO_PUBLIC_API_URL`. The internal APK is the
`preview` profile, installed from the build page on expo.dev.

The `release` job of `.github/workflows/mobile.yml` ships every push to `main` that touches the
app, after lint, typecheck and tests passed. It needs an `EXPO_TOKEN` repository secret (an
expo.dev access token).

1. It resolves the app's **native fingerprint** (`runtimeVersion` policy `fingerprint`): a hash of
   everything native — dependencies with native code, the SDK, `app.json`, the icons.
   `fingerprint.config.js` adds the resources a config plugin copies that the hash does not see
   on its own.
2. If a `preview` build of that fingerprint exists (finished or still building), the JavaScript is
   published with `eas update --channel preview`. Installed apps download it on their next launch
   and run it on the launch after.
3. Otherwise no installed app can run that JavaScript: it starts `eas build --profile preview`
   (without waiting), and the new APK has to be installed by hand.

An update reaches only the builds of its exact fingerprint, so a phone never runs JavaScript
expecting native code it does not have. If an update crashes at startup, `expo-updates` falls back
to the previous one on its own. To withdraw one, `eas update:rollback` (or republish from the
update's page on expo.dev).

An update that calls a new endpoint needs the API that serves it deployed first: the app on the
phones follows `main` within minutes, the API follows its image tag in the GitOps repository.
