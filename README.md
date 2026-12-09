# NearYou

A minimal TypeScript monorepo with a Next.js web app and a Fastify API, managed by pnpm workspaces and Turborepo.

## Quick start

Corepack must be available on your machine. The existing Node.js installation includes it. [Configure the API](#configure-the-api) before starting both apps. Run these commands from the repository root.

```powershell
corepack pnpm install
corepack pnpm dev
```

Use your existing Node.js installation (Node.js **22.9 or newer**). The workspace does not pin, download, or upgrade Node.js. The workspace pins the existing compatible pnpm version **9.15.9** for reproducible commands. `corepack pnpm` selects that package manager regardless of the global `pnpm` on your PATH.

- Web: <http://localhost:3000>
- API health: <http://127.0.0.1:3001/health>

Use `corepack pnpm dev:web` to run just the sign-in page while setting up the API. Press **Ctrl+C** in the root terminal to stop both apps.

## Onboarding

Start both apps with `corepack pnpm dev`, open <http://localhost:3000>, and select **Continue with Google**. A new member starts at `/onboarding`.

Onboarding saves details, dating preferences, profile photos, and private verification as you advance. Returning to `/onboarding` resumes the draft. Use a live camera on localhost or HTTPS for the private selfie, and submit your completed profile for review.

Staff and admins open `/staff/profile-reviews` to review submitted profiles and their private verification images. They can approve a profile or request changes with a reason. Members see that feedback in onboarding and take a fresh selfie before resubmitting. After approval, the member opens Chats and can use Discover.

Admins open **Manage staff** at `/staff/team`. Add an active member using their verified Google sign-in email. Their account switches to staff tools. Removing staff access returns the account to the member role and preserves its profile and account status.

## Discover and chat

Configure the API and sign in at <http://localhost:3000/discover>. Discover and Chats require an active member with an approved current profile. To try both sides of the flow, use two approved members with compatible Discover preferences in separate browser profiles.

Send an invitation from Discover. The recipient accepts it from Chats to open the thread. Text and emoji messages persist across reloads. Clear chat hides earlier messages from the member who clears them. Disconnect stops messages until a new invitation is accepted. Block also prevents new invitations. Staff review reports at `/staff/chat-reports`.

The chat API is under `/api/v1/chat`, Discovery is under `/api/v1/discover`, approved member account management is under `/api/v1/account` (`/account` in the web app), and member reports submit to `POST /api/v1/reports`. Use the session cookie, and send the configured web `Origin` on writes. Use the same client UUID when retrying an invitation or a message. To catch up, fetch messages with `afterSeq`. For older history, use `beforeSeq`. A Clear chat retry should reuse the same `throughSeq` cutoff. The WebSocket endpoint at `/api/v1/chat/events` signals updates so the browser can fetch authorized data over HTTP.

## Account management

Approved members open `/account` from the member navigation to preview their profile (1:1 main photo, gallery photos, date of birth, preferences, interests, and bio), visit `/account/edit` (or `/account/edit#photos`) to switch between details and photos on one page and save updates live via direct R2 uploads, or open `/account/settings` (`⚙`) to sign out or permanently delete their account after typing `DELETE`.

- `GET /api/v1/account` returns the approved member's account snapshot, `revision`, and presigned R2 `GET` photo URLs.
- `PUT /api/v1/account/details` and `PUT /api/v1/account/photos` require a quoted `If-Match` revision header (`412 STALE_REVISION` on conflict) and apply updates live without re-review.
- `DELETE /api/v1/account` requires an approved member session, purges account/profile/review/auth records, closes active chats and pending invitations, queues R2 media deletion, and clears the session cookie.

## Web design

The frontend uses shadcn preset **b44FiwLq4**: Maia, neutral base, pink theme, Inter, and Lucide. Next.js bundles Inter through `next/font/google`. The app serves its sample portraits locally. Image-source notes are in `apps/web/public/images/SOURCES.md`.

Design comparison screenshots are archived in `artifacts/previews/`. Earlier onboarding screenshots and measured checks are archived in `artifacts/onboarding/`.

## Layout

```text
apps/
  web/       Next.js App Router, React, Tailwind CSS
  server/    Fastify HTTP API
packages/
  constants/ Shared domain constants, limits, and union types
```

Each workspace owns its dependencies and TypeScript configuration; apps also own their environment configuration. Biome provides linting and formatting using the root configuration. `@nearyou/constants` holds public domain constants shared by `@nearyou/web` and `@nearyou/server`, while server-only operational settings remain in `apps/server`. The product brief is in `MANIFESTATION.md`.

Each feature folder under `apps/server/src/modules` contains four files named after the feature. The `.route.ts` file registers endpoints and hooks, `.schema.ts` defines API contracts, `.controller.ts` handles requests and responses, and `.service.ts` owns business rules and persistence. The server test suite checks this layout.

The web app uses Next.js's supported Webpack mode for development and production builds. Turbopack's CSS worker failed to start in this Windows environment; Webpack works with the same Next.js version and requires no extra dependencies.

## Commands

Run all commands from the repository root:

| Command                    | Purpose                                               |
| -------------------------- | ----------------------------------------------------- |
| `corepack pnpm dev`        | Start both apps with development reload               |
| `corepack pnpm dev:web`    | Start only the web app                                |
| `corepack pnpm dev:server` | Start only the API                                    |
| `corepack pnpm build`      | Build both apps for production                        |
| `corepack pnpm start`      | Start both production apps after building             |
| `corepack pnpm lint`       | Check app lint rules, formatting, and imports         |
| `corepack pnpm typecheck`  | Generate Next.js route types and typecheck workspaces |
| `corepack pnpm test`       | Run workspace test suites                             |
| `corepack pnpm check`      | Check the whole workspace with Biome                  |
| `corepack pnpm format`     | Format workspace source and configuration             |

Apps can also be run independently using `corepack pnpm --filter @nearyou/web <command>` or `corepack pnpm --filter @nearyou/server <command>`.

For a reproducible installation after the initial lockfile has been generated, use:

```powershell
corepack pnpm install --frozen-lockfile
```

## Environment

Copy the web example if you need to change a default. Use the server example to configure the API locally.

```powershell
Copy-Item apps/web/.env.example apps/web/.env.local
Copy-Item apps/server/.env.example apps/server/.env
```

| App    | Variable              | Default                 | Purpose                                                               |
| ------ | --------------------- | ----------------------- | --------------------------------------------------------------------- |
| Web    | `NEXT_PUBLIC_API_URL` | `http://localhost:3001` | Public Fastify origin called directly by the browser                  |
| Server | `HOST`                | `127.0.0.1`             | Address on which Fastify listens                                      |
| Server | `PORT`                | `3001`                  | API port                                                              |
| Server | `WEB_ORIGIN`          | `http://localhost:3000` | Comma-separated web UI origin(s) allowed by CORS and auth             |
| Server | `API_ORIGIN`          | `http://localhost:3001` | Public Fastify origin used for auth `baseURL` and Google OAuth        |
| Server | `COOKIE_DOMAIN`       | _(unset)_               | Shared parent domain for cross-subdomain cookies (e.g. `example.com`) |

Restart development processes after environment changes. Next.js embeds `NEXT_PUBLIC_API_URL` into browser bundles at build time, so rebuild the web app when changing it for production. Variables prefixed with `NEXT_PUBLIC_` are public; do not put secrets in them.

The API validates the complete startup environment with `@fastify/env` before listening. The server scripts run from `apps/server`, where Fastify loads `.env` by default. Process environment variables take precedence. If you invoke Node directly, run it from `apps/server` to load that file. `PORT` must be an integer from 1 to 65535. `WEB_ORIGIN` lists the public HTTP(S) frontend origin(s) used by the browser (no credentials, path, or query). `API_ORIGIN` is the public HTTP(S) origin of Fastify itself.

For local development, keep both `WEB_ORIGIN` (`http://localhost:3000`) and `API_ORIGIN` / `NEXT_PUBLIC_API_URL` (`http://localhost:3001`) on `localhost` rather than mixing `localhost` and `127.0.0.1`, so browsers share `SameSite=Lax` session cookies across ports. For split production hosting (for example, `https://yourdomain.com` / `https://app.yourdomain.com` on Vercel and `https://api.yourdomain.com` on Render), set `COOKIE_DOMAIN=yourdomain.com`, `API_ORIGIN=https://api.yourdomain.com`, `WEB_ORIGIN=https://yourdomain.com,https://app.yourdomain.com`, and `NEXT_PUBLIC_API_URL=https://api.yourdomain.com`.

## API

Set `NODE_ENV=development` or `NODE_ENV=test` in `apps/server/.env` to enable
[Swagger UI](http://127.0.0.1:3001/docs/) and its [OpenAPI JSON](http://127.0.0.1:3001/docs/json).

```http
GET /health
```

Returns HTTP `200` and:

```json
{ "status": "ok" }
```

Once the API has started, `/health` reports that the process is responding. `GET /health/ready` returns 200 when MongoDB responds and 503 when it is unavailable. Missing or invalid environment settings cause the API process to exit before either endpoint becomes available.

### Configure the API

1. Set `MONGODB_URI`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET`. Use the values and formats shown in `apps/server/.env.example`. Use a MongoDB replica set or Atlas and a separate database for each environment. Fastify initializes the app collections and indexes at startup.
2. Create a Google OAuth web client and register `http://localhost:3001/api/auth/callback/google` for local development. Register `${API_ORIGIN}/api/auth/callback/google` for a deployment. Use a private R2 bucket and credentials scoped to that bucket with object read and write access.
3. Start both apps with `corepack pnpm dev`. Browsers call `NEXT_PUBLIC_API_URL` directly for `/api/auth/*`, `/api/v1/*`, and WebSocket `/api/v1/chat/events`.

### Onboarding API

Use Better Auth Google sign-in under `/api/auth/*`. `GET /api/auth/get-session` returns the signed-in user, including `role` and `status`. Members can read their onboarding and profile approval status from `GET /api/v1/onboarding`. Application JSON responses use `{ success, data?, error?, statusCode }`. Use the session cookie for application requests and send the configured `Origin` on mutations.

The onboarding API starts at `/api/v1/onboarding`, while media upload reservations live independently under `/api/v1/media`. GET returns the current revision and next step for an unrestricted member. A restricted member receives `status` and `nextStep: "restricted"`. Supply the current revision as a quoted `If-Match` header on each draft write and on submit, starting with `"0"` for a new profile. Reload after a `412 STALE_REVISION` before editing again.

- `PUT /api/v1/onboarding/details` accepts `name`, `dateOfBirth` (`YYYY-MM-DD`), and optional `gender`, `preferences: { genders, ageRange: { min, max } }`, `bio`, `interests`, and `relationshipIntention`. Omitted optional values are preserved. Send `null` to clear `bio`, `interests`, or `relationshipIntention`. Gender and dating preferences are required at submission.
- `POST /api/v1/media/uploads` accepts JSON `{ requestId, slot, replace?, contentType, sizeBytes }` and the current `If-Match` revision. Use a UUID for `requestId`. Slots are `profile`, `gallery`, and `selfie`. A gallery replacement includes the existing asset ID as `replace`. Send JPEG, PNG, or WebP up to 8 MiB. The returned `putUrl` and `headers` authorize a direct `PUT` of the raw file to private R2. The URL expires after 10 minutes. Keep the same request ID and parameters when retrying a reservation.
- `POST /api/v1/media/uploads/:uploadId/complete` accepts `{}` with the reservation’s `If-Match` revision. The server inspects the first 64 KiB of the uploaded object in R2 to validate its size, type, magic bytes, and pixel bounds, attaches it to the profile, and returns `200` with `assetId`, `committedRevision`, and the onboarding `snapshot`. An attached upload replay returns the same asset and committed revision with the current snapshot. Start a new reservation on `410 UPLOAD_EXPIRED`, `413 IMAGE_TOO_LARGE`, `415 UNSUPPORTED_IMAGE`, or `422 INVALID_IMAGE`. On `409 UPLOAD_NOT_RECEIVED`, retry the direct `PUT` using the original valid URL. A `412` from R2’s `PUT` can mean the first write succeeded, so call the completion endpoint before retrying the file. `412 STALE_REVISION` from the API requires refreshing the draft.
- Use `PUT /api/v1/onboarding/gallery` with `{ media: [...] }` to reorder or remove existing gallery images. `GET /api/v1/onboarding` returns short-lived presigned R2 `GET` URLs directly (`{ id, url, expiresAt }`) for attached profile, gallery, and visible verification selfie previews. Staff receive presigned `GET` URLs in `GET /api/v1/admin/reviews/:id` during a pending review.
- `POST /api/v1/onboarding/submit` sends the draft for review. A resubmission requires a fresh selfie. The latest submitted selfie is kept until it is replaced by a new submission or the account is removed.
- Staff use `GET /api/v1/admin/reviews` and `GET /api/v1/admin/reviews/:id`. The queue accepts `limit` (1–99) and the previous page’s `nextCursor` as `cursor`. `GET /api/v1/admin/reviews/:id` includes presigned R2 `GET` URLs for the pending submission's photos and private verification selfie. Submit `{ status, reason? }` to `POST /api/v1/admin/reviews/:id/decision` with `approved` or `changes_requested`. Requested changes require a reason.
- Admins use `GET /api/v1/admin/staff` to list staff and admins, `POST /api/v1/admin/staff` with `{ email }` to grant staff access, and `DELETE /api/v1/admin/staff/:id` to return a staff account to the member role. Use the previous page’s `nextCursor` as `cursor` to keep browsing the directory.
- Admins use `PATCH /api/v1/admin/users/:id/status` with `{ status }`. Send `under_review`, `suspended`, `banned`, or `restore`. Restore returns the member to their current profile review status, or `active` if they have no review.

Bootstrap an admin after they sign in with Google. Use the Better Auth user ID from their account session. Grant admin roles through the operator command.

```powershell
corepack pnpm --filter @nearyou/server staff:grant <userId> admin
corepack pnpm --filter @nearyou/server account:remove <userId>
```

The removal command deletes the account, sessions, profile, and reviews for that user and schedules their R2 images for deletion. It also closes the member's conversations and cancels pending invitations. During the pilot, conversation history and abuse reports stay in MongoDB. The running API processes the media cleanup queue.

When upgrading an existing database, stop the old API before applying the account-status backfill. Use the new checkout and the target environment's MongoDB configuration. The first command reports proposed changes. The second applies them before you start the updated API and web app.

```powershell
corepack pnpm --filter @nearyou/server account:backfill-status
corepack pnpm --filter @nearyou/server account:backfill-status --apply
```

The backfill preserves restrictions, can be rerun, and reports members whose review pointer or adult birth date needs attention. Those records do not receive the `approved` account status.

Run backend tests with `corepack pnpm --filter @nearyou/server test`. Set `TEST_MONGODB_URI` to a development replica set to include the integration tests. They create randomly named databases, use an in-memory storage adapter, and remove the test databases afterward.

### Configure direct uploads

1. Use one private `R2_BUCKET` with public bucket access disabled.
2. Configure CORS on `R2_BUCKET` for the exact `WEB_ORIGIN` origin(s), method `PUT`, and headers `Content-Type` and `If-None-Match`.
3. Give Fastify `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` scoped to object read/write/delete on `R2_BUCKET`. Start with `R2_UPLOADS_ENABLED=false` while configuring, then enable `R2_UPLOADS_ENABLED=true`. The flag controls new reservations; previously reserved uploads can still finish, and reads and cleanup continue running.

See [R2 API tokens](https://developers.cloudflare.com/r2/api/tokens/) and [CORS configuration](https://developers.cloudflare.com/r2/buckets/cors/).

### Browser release checks

Use a development Google OAuth client, a test member and staff account, and an isolated private R2 bucket. Run Chromium, Firefox, and mobile Safari. Use HTTPS or localhost for the camera.

- Sign in, save a draft, and upload a large JPEG, a PNG/WebP, a gallery replacement, and a camera selfie. Verify in browser network tools that Fastify requests contain only JSON, the R2 `PUT` carries the file, and saved onboarding, review, and Discover/Chat images load directly from presigned `*.r2.cloudflarestorage.com` `GET` URLs with zero media bytes proxied through Fastify or Next.js. Confirm that client normalization strips EXIF and caps dimensions at 2048px, the saved photos load after refresh, and the selfie is visible to staff only during the pending review.
- Use a fresh test reservation for each altered request. Change the body length, change the content type, or omit `If-None-Match` and confirm R2 rejects the `PUT`. Confirm that a repeated valid `PUT` returns `412`, an expired URL is rejected, and a disallowed web origin fails CORS. Use synthetic image fixtures while inspecting the signed requests.
- Drop the response to a successful test `PUT`, retry, and confirm that completion attaches one asset and advances the draft revision once. Approve the account, verify chat access, then remove the test accounts and confirm cleanup removes test objects.

## Production deployment (Vercel + Render)

Deploy `apps/web` to Vercel (for example, `https://yourdomain.com` and/or `https://app.yourdomain.com`) with `NEXT_PUBLIC_API_URL=https://api.yourdomain.com`, and deploy `apps/server` to Render on `https://api.yourdomain.com` with `WEB_ORIGIN`, `API_ORIGIN`, `COOKIE_DOMAIN`, MongoDB, Google OAuth, session secret, and R2 settings configured. Register `https://api.yourdomain.com/api/auth/callback/google` in Google Cloud Console.

Deploy the API and web together, pass the isolated R2 browser checks, then enable `R2_UPLOADS_ENABLED=true` in the live API. Existing verified objects stay in `R2_BUCKET` and require no migration.

Use two approved accounts to verify the invitation flow, live updates and message recovery after reconnect, and one-sided Clear chat on the deployed service. Check the idle wake and restart behavior before inviting pilot members. Define a permanent purge policy for messages and report evidence before opening public enrollment.

## Dependency versions

Next.js and Fastify were resolved from their latest stable releases on **4 November 2026**. Supporting packages use compatible stable releases; Node type definitions match the existing Node.js 24 runtime. All direct dependencies use exact versions, and the root lockfile records transitive dependencies. Future upgrades should deliberately refresh the exact pins and rerun the checks.

The scaffold uses Next.js **16.4.5**, React **19.3.1**, Fastify **5.12.8**, Tailwind CSS **4.3.4**, TypeScript **6.0.3**, Turborepo **2.11.10**, and Biome **2.6.4**.

Turbo caches build outputs and successful checks locally. Development and production servers remain uncached. Each app can be built or deployed independently.
