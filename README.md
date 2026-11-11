# Dating

A minimal TypeScript monorepo with a Next.js web app and a Fastify API, managed by pnpm workspaces and Turborepo.

## Quick start

Corepack must be available on your machine. The existing Node.js installation includes it. Run these commands from the repository root:

```powershell
corepack pnpm install
corepack pnpm dev
```

Use your existing Node.js installation (Node.js **22.9 or newer**). The workspace does not pin, download, or upgrade Node.js. The workspace pins the existing compatible pnpm version **9.15.9** for reproducible commands. `corepack pnpm` selects that package manager regardless of the global `pnpm` on your PATH.

- Web: <http://localhost:3000>
- API health: <http://127.0.0.1:3001/health>

No environment files are required for local development. The web app opens the account-creation page and does not require the API to be running. Press **Ctrl+C** in the root terminal to stop both apps.

## Onboarding

Run `corepack pnpm dev:web`, then open <http://localhost:3000> and select **Continue with Google** to open `/onboarding`.

Details, dating preferences (including optional bio and interests), profile photos, private verification, and review are the five steps. The submission preview uses the same URL. Use the form’s **Back** and **Continue** buttons to move between steps. Entries and photos stay in memory until you refresh or leave onboarding.

The selfie step requires live camera capture on localhost or HTTPS. **Preview submission** shows a read-only snapshot in the browser. Google authentication, uploads, and moderation require the API integration.

## Chat pages

Open <http://localhost:3000/chats> for the inbox, or <http://localhost:3000/chats/ananya> to go straight to a conversation. The three sample conversations also include Kavya and Meera. Phones and tablets show one screen at a time. At 1024px and wider, navigation, the inbox, and the conversation sit side by side.

The routes in `apps/web/src/app/(member)/chats` use the chat module in `apps/web/src/components/chat`. The pages use fictional messages. Sending text, inserting emoji, and confirming a block update the local chat session and reset on refresh. There is no messaging server or account connection.

## Web design

The frontend uses shadcn preset **b44FiwLq4**: Maia, neutral base, pink theme, Inter, and Lucide. Next.js bundles Inter through `next/font/google`. The app serves its sample portraits locally. Image-source notes are in `apps/web/public/images/SOURCES.md`.

Design comparison screenshots are archived in `artifacts/previews/`. Earlier onboarding screenshots and measured checks are archived in `artifacts/onboarding/`.

## Layout

```text
apps/
  web/       Next.js App Router, React, Tailwind CSS
  server/    Fastify HTTP API
```

Each app owns its dependencies, TypeScript configuration, and environment configuration. Biome provides linting and formatting using the root configuration. There are no shared application packages yet. The product brief is in `MANIFESTATION.md`. The web app provides local onboarding and sample chat pages.

The web app uses Next.js's supported Webpack mode for development and production builds. Turbopack's CSS worker failed to start in this Windows environment; Webpack works with the same Next.js version and requires no extra dependencies.

## Commands

Run all commands from the repository root:

| Command                    | Purpose                                              |
| -------------------------- | ---------------------------------------------------- |
| `corepack pnpm dev`        | Start both apps with development reload              |
| `corepack pnpm dev:web`    | Start only the web app                               |
| `corepack pnpm dev:server` | Start only the API                                   |
| `corepack pnpm build`      | Build both apps for production                       |
| `corepack pnpm start`      | Start both production apps after building            |
| `corepack pnpm lint`       | Check app lint rules, formatting, and imports        |
| `corepack pnpm typecheck`  | Generate Next.js route types and typecheck both apps |
| `corepack pnpm check`      | Check the whole workspace with Biome                 |
| `corepack pnpm format`     | Format workspace source and configuration            |

Apps can also be run independently using `corepack pnpm --filter @dating/web <command>` or `corepack pnpm --filter @dating/server <command>`.

For a reproducible installation after the initial lockfile has been generated, use:

```powershell
corepack pnpm install --frozen-lockfile
```

## Environment

Copy the examples only when you need to change a default:

```powershell
Copy-Item apps/web/.env.example apps/web/.env.local
Copy-Item apps/server/.env.example apps/server/.env
```

| App    | Variable              | Default                 | Purpose                            |
| ------ | --------------------- | ----------------------- | ---------------------------------- |
| Web    | `NEXT_PUBLIC_API_URL` | `http://127.0.0.1:3001` | API base URL for the health preview |
| Web    | `API_INTERNAL_URL`    | `http://127.0.0.1:3001` | Fastify origin reachable by Next.js |
| Server | `HOST`                | `127.0.0.1`             | Address on which Fastify listens   |
| Server | `PORT`                | `3001`                  | API port                           |
| Server | `WEB_ORIGIN`          | `http://localhost:3000` | Web origin allowed by browser CORS |

Restart development processes after environment changes. Next.js embeds `NEXT_PUBLIC_API_URL` into browser assets at build time, so rebuild the web app when changing it for production. Variables prefixed with `NEXT_PUBLIC_` are public; do not put secrets in them.

The API loads its optional `.env` through Node's native environment-file support. Existing process environment variables take precedence. `PORT` must be an integer from 1 to 65535. `WEB_ORIGIN` is the public HTTP(S) origin used by the browser and Google sign-in. It has no credentials, path, or query.

For access from another device or a container, set an appropriate `HOST`, point `NEXT_PUBLIC_API_URL` to an API address reachable by that browser, and set `WEB_ORIGIN` to the actual web origin.

## API

```http
GET /health
```

Returns HTTP `200` and:

```json
{ "status": "ok" }
```

This endpoint reports that the API process is responding. `GET /health/ready` returns 200 when onboarding services are initialized and MongoDB responds, or 503 otherwise.

### Enable onboarding

1. Set every commented onboarding variable in `apps/server/.env.example` in your local `apps/server/.env`. Use a MongoDB replica set or Atlas and a separate database for each environment. Fastify initializes the app collections and indexes at startup.
2. Create a Google OAuth web client and register `http://localhost:3000/api/auth/callback/google` for local development. Register the callback under your configured `WEB_ORIGIN` for a deployment. Use a private R2 bucket and credentials scoped to that bucket with object read and write access. Set `LAUNCH_NEIGHBORHOOD` to the label the app should display.
3. Start both apps with `corepack pnpm dev`. Browsers use the Next.js origin for `/api/auth/*` and `/api/v1/*`. Set `API_INTERNAL_URL` before building Next.js if Fastify runs at a different internal origin. With onboarding variables absent, `/health` is available and onboarding requests return 503.

### Onboarding API

Use Better Auth Google sign-in under `/api/auth/*`. Application JSON responses use `{ success, data?, error?, statusCode }`. Use the session cookie for application requests and send the configured `Origin` on mutations.

The member API starts at `/api/v1/user/onboarding`. GET returns the current revision and next step. Supply that revision as a quoted `If-Match` header on each draft write and on submit, starting with `"0"` for a new profile. Reload after a 412 before editing again.

- `PUT /details` accepts `name`, `dateOfBirth` (`YYYY-MM-DD`), `adultConfirmed: true`, and optional `gender`, `preferences: { genders, ageRange: { min, max } }`, `bio`, `interests`, and `relationshipIntention`. Gender and dating preferences are required at submission.
- `POST /media/:slot` accepts one multipart field named `file`. Slots are `profile-picture`, `gallery`, and `verification-selfie`. Use `PUT /gallery` with `{ media: [...] }` to reorder or remove existing gallery images. The owner can fetch an attached dating image with `GET /media/:id`.
- `POST /submit` sends the draft for review. A resubmission requires a fresh selfie. The latest submitted selfie is kept until it is replaced by a new submission or the account is removed.
- Staff use `GET /api/v1/admin/reviews` and `GET /api/v1/admin/reviews/:id`. The queue accepts `limit` (1–99) and the previous page’s `nextCursor` as `cursor`. A reviewer can fetch images from the current pending submission with `GET /api/v1/admin/reviews/:id/media/:assetId`. Submit `{ status, reason? }` to `POST /api/v1/admin/reviews/:id/decision` with `approved` or `changes_requested`. Requested changes require a reason.
- Admins use `PATCH /api/v1/admin/users/:id/status` with `{ status, reasonCode?, statusUntil? }`. Send `under_review`, `suspended`, `banned`, or `restore`. Restrictions require one of `account_under_review`, `suspected_impersonation`, `spam`, or `community_guidelines_violation`. A suspension requires a future ISO timestamp. Restore and expiry recover the saved prior account state.

Bootstrap staff after they sign in with Google. Use the Better Auth user ID from their account session.

```powershell
corepack pnpm --filter @dating/server staff:grant <userId> admin
corepack pnpm --filter @dating/server account:remove <userId>
```

The removal command deletes the account, sessions, profile, and reviews for that user and schedules their R2 images for deletion. The running API processes the cleanup queue.

Run backend tests with `corepack pnpm --filter @dating/server test`. Set `TEST_MONGODB_URI` to a development replica set to include the integration test. It creates a randomly named database, uses an in-memory storage adapter, and removes the test database afterward. Before rollout, verify the Google sign-in round trip and an upload and download using development R2 credentials.

## Dependency versions

Next.js and Fastify were resolved from their latest stable releases on **4 November 2026**. Supporting packages use compatible stable releases; Node type definitions match the existing Node.js 24 runtime. All direct dependencies use exact versions, and the root lockfile records transitive dependencies. Future upgrades should deliberately refresh the exact pins and rerun the checks.

The scaffold uses Next.js **16.4.5**, React **19.3.1**, Fastify **5.12.8**, Tailwind CSS **4.3.4**, TypeScript **6.0.3**, Turborepo **2.11.10**, and Biome **2.6.4**.

Turbo caches build outputs and successful checks locally. Development and production servers remain uncached. Each app can be built or deployed independently; hosting is not configured by this scaffold.
