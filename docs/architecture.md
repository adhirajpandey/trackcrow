# TrackCrow Architecture

This document describes the Next.js monolith and its independent Android client. See [State machines](state-machines.md) for workflow states, transition owners, recovery invariants, and the current audit decisions.

## Runtime Shape

TrackCrow has six top-level surfaces:

- public marketing pages in `src/app/(marketing)`
- authentication pages in `src/app/(auth)`
- authenticated product pages in `src/app/(app)`
- HTTP APIs in `src/app/api/*`
- the stateless MCP endpoint at `/mcp`
- MCP OAuth discovery and authorization under `/.well-known/*` and `/oauth/*`

Current authenticated page routes are:

- `/dashboard`
- `/insights`
- `/transactions`
- `/transactions/new`
- `/transactions/[id]`
- `/recipients`
- `/recipients/[id]`
- `/rules`
- `/settings`

`/dashboard` is a short summary of the selected range. `/insights` holds the detailed Calendar, Recipients, and Patterns views and shares the dashboard's range through a cookie. `/settings` manages accounts, scoped personal API tokens, and OAuth Connected Apps. `/categories` is not a current App Router page even though category APIs already exist.

## Backend Boundaries

- `src/app/api/**/route.ts` stays thin and re-exports controller handlers.
- `src/server/modules/*/controller.ts` owns request parsing, auth checks, validation, and HTTP response mapping.
- `src/server/modules/*/service.ts` owns business logic and Prisma access.
- `src/server/modules/*/schemas.ts` owns request validation contracts.
- `src/server/page-data/*` prepares server-rendered page data.

Business logic is grouped by module:

- `accounts`
- `categories`
- `dashboard`
- `api-tokens`
- `oauth`, with CIMD fetching, consent state, token exchange, and connection management
- `imports`
- `recipients`
- `rules`
- `transactions`
- `users`

## Frontend Boundaries

- `src/components/` holds shared layout and UI primitives.
- `src/features/` holds frontend query keys, query-state helpers, mutations, and DTO shaping for interactive product surfaces.
- `src/common/types.ts` holds shared frontend-facing domain types.
- `src/app/(app)/**/_components` holds route-local page UI and view-model code.

The current frontend pattern is server-first:

- `page.tsx` calls a `src/server/page-data/*` function.
- page-data either calls services directly or reuses the internal HTTP contract through `src/lib/internal-api.ts`.
- client components use feature-level query and mutation helpers when the page needs interactive refetch or mutation flows.

## Auth And Request Flow

Authentication uses NextAuth with Google OAuth.

The landing page resolves an optional server session. A root-layout navigation provider tracks pathname changes in memory: authenticated initial visits to `/` replace the route with `/dashboard`, while internal returns show the landing page with "Open Dashboard" buttons. Refreshes and new tabs reset this distinction. The desktop app logo links home; the mobile logo continues to open navigation. Session lookup failures leave the public landing page available.

- `src/lib/auth.ts` defines the auth configuration.
- `requirePageSessionUser()` protects authenticated pages and redirects unauthenticated users to `/login`.
- `requireSessionUser()` protects most API routes and returns the current `userUuid`.
- `requireSessionOrTokenUser()` lets the ledger routes used by the Android app accept either the session or a PAT with the required read or write scope. A supplied Authorization header never falls back to the session.
- `ensureUserBootstrap()` upserts the user on sign-in and seeds default categories when needed.

SMS import is separate from the browser session. `POST /api/imports/sms` accepts `Token` and `Bearer` credentials with `sms:import`. MCP accepts only Bearer credentials. The shared resolver hashes every supplied token, rejects revoked tokens, returns the owning user and scopes, and conditionally updates `lastUsedAt` at most once every ten minutes.

SMS parsing leaves account text in the parsed payload for auditability. The import service normalizes that text and links an existing account only when one account for the authenticated user matches. Account creation and renaming use the accounts API, from the web or the Android app.

The Android app signs in with Google through Credential Manager and sends the Google ID token to `POST /api/mobile/auth/google`. The mobile-auth service verifies it against the server's `GOOGLE_CLIENT_ID` with `google-auth-library`, requires a verified email, and calls `ensureUserBootstrap()`. The app user is therefore the same email-keyed user as web sign-in. NextAuth uses JWT sessions without a database adapter, so the Google `sub` is not stored; moving to `sub` would require changing both paths together. The service then issues a personal API token labelled `Android app` with read, write, and SMS import scopes. Google only proves identity: the app's session is that TrackCrow token, and signing out revokes it through `DELETE /api/mobile/auth/session`. Each sign-in creates a new token. There is no device registry.

`/mcp` runs on the Node runtime outside the authenticated page layout. Request protection checks the hashed client-IP failure budget before token lookup and consumes the token budget after authentication. The MCP layer constructs a new server for each request, enforces scopes, and calls domain services directly. Tools never import Prisma or call internal HTTP APIs.

Rate-limit policy lives in `src/server/mcp/request-protection.ts`. Storage implements the `RateLimiter` interface in `src/server/rate-limit/`; PostgreSQL is the first adapter.

OAuth uses the same Google/NextAuth user identity. Its routes delegate to the OAuth controller and service; browser consent and Connected Apps mutations use API routes, not Server Actions. Consent page data lives in `src/server/page-data/oauth-consent.ts`; Settings queries and mutations live in `src/features/oauth`.

The CIMD helper owns all outbound metadata security: public HTTPS addresses, DNS pinning, IPv4/IPv6 range checks, no redirects, timeout, size limits, and bounded caching. Metadata is consulted only during new authorization flows. Connections retain immutable client identity and granted scopes.

Encrypted, expiring consent state is bound to an HttpOnly browser cookie and the displayed account. The code record's unique consent nonce prevents duplicate approval. PostgreSQL connection-row locks serialize token exchanges against rotation and revocation. Used refresh tokens retain successor links so replay revokes the whole connection.

The MCP-specific resolver combines PAT and OAuth authentication into `AuthenticatedToken`. OAuth adds optional `connectionUuid`; `tokenUuid` remains the access-token UUID. Successful authentication selects the connection rate-limit key. OAuth access use updates `lastUsedAt` at most once every ten minutes. The SMS resolver remains PAT-only.

## Data Flow

```txt
Browser
  -> App Router page or /api/* route

Server-rendered page
  -> src/server/page-data/*
  -> service calls or src/lib/internal-api.ts
  -> Prisma

HTTP API request
  -> src/app/api/*/route.ts
  -> controller
  -> service
  -> Prisma

MCP POST
  -> origin, body, authentication, and rate-limit protection
  -> fresh MCP server
  -> domain service
  -> Prisma
```

## Persistence

The persistence layer is defined in [prisma/schema.prisma](../prisma/schema.prisma).

- Prisma client output is generated into `src/generated/prisma-rewrite`.
- `src/lib/prisma-rewrite.ts` exposes the singleton Prisma client.
- The datasource is PostgreSQL.

## Android client

`mobile/` is an independent Expo Router package with its own pnpm lockfile and checks. Root Next.js typechecking and linting exclude it. Its native theme matches the web app. It stores a server URL and a TrackCrow token in SecureStore, obtained through Google sign-in or a pasted personal access token, and calls the ledger's read and write routes with that token.

The Expo local module in `mobile/modules/trackcrow-sms/` receives new SMS from the bank sender headers in the server's config (Kotak and HDFC are built in as a fallback) and reassembles multipart PDUs. `with-sms-ingestion` registers the protected receiver and internal Headless JS service. `mobile/index.js` registers the task before Expo Router starts. There is no inbox backfill; `READ_SMS` is blocked.

The headless task reads SecureStore credentials and posts to `/api/imports/sms` with `sender`, an arrival UUID as `idempotencyKey`, the original SMS `timestamp`, and `metadata.storeMessageBody: false`. It relies on the extended server contract; parsing and transaction creation stay on the server. The mobile package does not change the server implementation.

`src/lib/sms-import.ts` persists pending SMS in a private AsyncStorage queue before sending. It keeps the newest 200 items, expires them after seven days, and retains the same UUID for retries. Each queue is bound to a hash of the server URL and session token, so a session change cannot submit earlier messages as another user. Neither the token nor the SMS body is logged. Backup is disabled. Network, server, timeout, and rate-limit failures remain queued. Created, ignored, duplicate, and unparseable outcomes remove the queued text. Authentication failures drop the rejected session's pending text and show **Sign in again**; sign-out clears queue and status.

The app drains on each headless run and when it becomes active with SMS permission. Each drain has a time budget below the native task timeout. Only setup requests permission, after explaining it; a denial is remembered and the app never prompts by itself. More shows whether bank SMS import is on, with the last import or the number waiting, and opens setup when it is off. Overview shows a notice when imports stop. See [Android development setup](android.md).
