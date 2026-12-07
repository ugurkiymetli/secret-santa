# Secret Santa Architecture and Operations

## Snapshot

| Item | Value |
| --- | --- |
| Repository | `https://github.com/ugurkiymetli/secret-santa.git` |
| Branch | `main` |
| HEAD when analyzed | `6945ba42a7fc159f0ae583703bd6261c4fa9717b` |
| HEAD date | 2025-12-17 |
| License | No license file found |
| CI enforcement | `[UNVERIFIED]` No workflow exists in this checkout |

This is a Turkish-language, mobile-responsive Secret Santa web application. Organizers create participant accounts and events, run a hidden draw, and participants claim an account to reveal only their own recipient ([README.md](../README.md#L1), [OrganizerView.tsx](../components/OrganizerView.tsx#L1), [events API](../app/api/events/route.ts#L9)).

## Technical Deep Dive

### Stack

| Layer | Technology | Evidence |
| --- | --- | --- |
| Web framework | Next.js 16 App Router | [package.json](../package.json#L16), [app layout](../app/layout.tsx#L1) |
| UI | React 19, Tailwind CSS 4, Framer Motion | [package.json](../package.json#L14) |
| Language | TypeScript, strict mode | [tsconfig.json](../tsconfig.json#L2) |
| API | Next.js route handlers | [app/api](../app/api) |
| Data | MongoDB through Mongoose 9 | [mongodb.ts](../lib/mongodb.ts#L1), [Event.ts](../models/Event.ts#L1) |
| Authentication | `jose` HS256 JWT in an HTTP-only cookie | [auth.ts](../lib/auth.ts#L1), [login route](../app/api/auth/login/route.ts#L1) |
| Hosting | Vercel is the documented target | [README.md](../README.md#L70) |
| Tests | Vitest, currently focused on matching | [matching.test.ts](../lib/matching.test.ts#L1) |

### Commands and Verification

| Command | Purpose | Status |
| --- | --- | --- |
| `npm ci` | Reproducible dependency install | Documented in [README.md](../README.md#L12) |
| `npm run dev` | Local Next.js server | Defined in [package.json](../package.json#L9) |
| `npm run build` | Production build and Next type validation | Defined in [package.json](../package.json#L10) |
| `npm start` | Serve a production build | Defined in [package.json](../package.json#L11) |
| `npm run lint` | ESLint check | Defined in [package.json](../package.json#L12) |
| `npm test` | Run Vitest once | Defined in [package.json](../package.json#L13) |
| `npm test -- lib/matching.test.ts` | Run the matching unit tests only | Verified during this analysis: 3 tests passed |

There is no formatter command, end-to-end suite, container definition, or CI workflow in the checkout. Branch protection and required checks are `[UNVERIFIED]`.

### Runtime and Deployment Surface

| Surface | Pin | Notes |
| --- | --- | --- |
| Application runtime | Node.js `>=20.19.0` | [package.json](../package.json#L5); aligns with Mongoose 9's minimum |
| Next.js | `16.0.8` | Exact application dependency |
| Mongoose | `^9.0.1` | MongoDB driver and schema layer |
| MongoDB server | Not pinned | Atlas connection is supplied by `MONGODB_URI` |
| Vercel runtime | Dashboard setting | Must satisfy the package engine; not represented in source |

The local shell used during analysis is Node.js 16.20.2 and cannot run this application stack. Use Node.js 20.19+ before install, build, or production troubleshooting.

### Directory Map

| Path | Responsibility |
| --- | --- |
| `app/` | App Router pages, layout, global styles, and HTTP route handlers |
| `components/` | Organizer/user flows and reusable UI components |
| `components/ui/` | Button, input, card, and confirmation primitives |
| `lib/` | Authentication, Mongo connection caching, utility functions, and matching solver |
| `models/` | Mongoose schemas for users, events, and retained previous matches |
| `public/` | Static assets; currently empty in this checkout |
| `docs/` | Architecture and operational reference |

### Data Model

`User` stores a globally unique generated username, display name, optional password hash, activation state, role, and creating organizer ([User.ts](../models/User.ts#L3)). `Event` stores organizer ownership, participant IDs, gift metadata, status, and embedded match records ([Event.ts](../models/Event.ts#L3)). `PreviousMatch` retains directed giver-to-receiver history, source, label, and organizer ownership ([PreviousMatch.ts](../models/PreviousMatch.ts#L3)).

The historical rule is directional: if Ali gave to Ayşe in 2025, Ali cannot draw Ayşe again. Ayşe may still draw Ali unless that direction is also recorded. This maximizes the number of feasible future draws while implementing the usual Secret Santa repeat rule.

### API Surface

| Route | Purpose |
| --- | --- |
| `POST /api/auth/register` | Public organizer registration and automatic login |
| `POST /api/auth/login` | Password login and JWT cookie creation |
| `POST /api/auth/claim` | Participant account activation |
| `POST /api/auth/logout` | Cookie removal |
| `GET /api/auth/me` | Current identity |
| `GET/POST/DELETE /api/admin/users` | Organizer participant management |
| `GET/POST/PUT/DELETE /api/admin/events` | Organizer event management |
| `POST /api/admin/match` | Constraint-aware draw and automatic history retention |
| `GET/POST/DELETE /api/admin/previous-matches` | Manual restoration of lost historical pairs |
| `GET/POST /api/events` | Participant event list and reveal tracking |

There are no background jobs, queues, plugins, webhooks, or external service calls beyond MongoDB and Vercel Analytics.

## Architectural Blueprint

### System Context

```mermaid
flowchart LR
  Organizer[Organizer] --> Web[Secret Santa web app]
  Participant[Participant] --> Web
  Web --> Mongo[(MongoDB Atlas)]
  Web --> Analytics[Vercel Analytics]
```

### Containers

```mermaid
flowchart TB
  Browser[Next.js React client]
  Routes[Next.js route handlers]
  Auth[JWT auth helper]
  Solver[Constraint matching solver]
  Models[Mongoose models]
  Mongo[(MongoDB)]

  Browser -->|fetch JSON| Routes
  Routes --> Auth
  Routes --> Solver
  Routes --> Models
  Models --> Mongo
```

### Draw Lifecycle

```mermaid
sequenceDiagram
  actor O as Organizer
  participant UI as EventDetails
  participant API as POST /api/admin/match
  participant DB as MongoDB
  participant S as Matching solver

  O->>UI: Select participants and confirm
  UI->>API: eventId + participantIds
  API->>DB: Verify organizer-owned event/users
  API->>DB: Load manual and event history
  API->>S: Participant IDs + forbidden pairs
  alt Valid cycle exists
    S-->>API: One directed cycle
    API->>DB: Save event and archive history
    API-->>UI: Success count
  else Constraints are impossible
    S-->>API: No valid match
    API-->>UI: HTTP 409 with explanation
  end
```

### Matching Guarantees

The solver performs randomized backtracking over a single cycle ([matching.ts](../lib/matching.ts#L18)). For a successful result:

- every selected participant is a giver exactly once;
- every selected participant is a receiver exactly once;
- self-matches are impossible because a participant appears once in a cycle of at least two;
- no directed pair in manual or automatic history is reused;
- an impossible constraint set returns HTTP 409 instead of silently weakening the rule.

Runtime is exponential in the worst case, but Secret Santa groups are normally small and pruning rejects forbidden edges early. This is preferable to a retry limit that can incorrectly report failure despite a valid assignment.

### Authentication and Isolation

JWTs expire after 24 hours and are stored as HTTP-only, secure-in-production, SameSite Strict cookies ([register route](../app/api/auth/register/route.ts#L42)). Organizer routes verify the role. The matching and previous-match endpoints additionally scope event, participant, and history queries by organizer ID.

Generated recipients are deliberately omitted from the organizer event response ([admin events route](../app/api/admin/events/route.ts#L25)). The manual-history UI only lists manually entered pairs; automatically generated history remains server-side.

## Operations and Usage Tips

1. Recreate users before historical pairs. MongoDB IDs changed with the lost database, so history must reference the new participant records.
2. Enter each known 2025 direction under **Önceki Eşleşmeler**. Enter both directions only if both occurred and must be excluded.
3. Keep participant names stable. Renaming is not currently supported in the UI, and deleting a participant can leave old event references behind.
4. A 409 draw response is a real mathematical conflict. Correct/remove bad manual records or change participants; repeated attempts will not help.
5. Export MongoDB before and after each annual draw. Keep at least one encrypted copy outside Atlas/Vercel and test a restore into a separate database.
6. Rotate `MONGODB_URI` credentials and `JWT_SECRET` after any suspected compromise. Existing JWT cookies remain valid until expiry if the secret is not changed.
7. Use separate Atlas databases and credentials for development and production.
8. Run `npm test`, `npm run lint`, and `npm run build` before deployment on Node.js 20.19+.

## Risks and Recommended Follow-ups

| Priority | Risk | Recommendation |
| --- | --- | --- |
| High | No automated Atlas backup or off-site retention | Schedule `mongodump`, encrypt archives, and test restore annually |
| High | `JWT_SECRET` has an insecure code fallback | Fail startup when the variable is missing |
| High | Organizer registration is public | Add an invite/setup token or disable registration after initial setup |
| Medium | No CI workflow | Add install, test, lint, and build checks on pull requests |
| Medium | Deleting a user leaves event/history references | Block deletion when referenced or implement an archival state |
| Medium | API validation is handwritten and inconsistent | Add a schema validator such as Zod at route boundaries |
| Low | Repeated auth/organizer checks | Centralize typed authorization helpers |

`npm audit` under the unsupported Node 16/npm 8 shell reported 22 findings across the installed tree. Treat that count as `[UNVERIFIED]` until dependencies are freshly installed and audited on Node.js 20.19+; do not run `npm audit fix --force` without reviewing framework compatibility.

## Inferred Decisions

- Embedded event matches make a participant's reveal query simple and keep each draw self-contained.
- Organizer responses hide receiver IDs to preserve draw secrecy even from the organizer.
- Previous matches are a separate collection so a rerun or deleted event does not erase the exclusion history.
- Manual history is visible because the organizer already knows and supplies it; generated history is not exposed.
- A single-cycle draw preserves the original algorithm's behavior and avoids disconnected reciprocal subgroups.

## How to Add a Feature

1. Define ownership and secrecy requirements first: organizer APIs must scope by `organizerId`, and recipient data must not leak into organizer responses.
2. Put deterministic domain logic in `lib/` and unit test it without MongoDB.
3. Add persistence in `models/`, then a route handler under `app/api/` with authorization and input validation.
4. Add the client flow in `components/` using existing UI primitives and Turkish user-facing text.
5. Run focused tests, lint, and a production build on the pinned Node version.

## Confidence

| Area | Confidence | Basis |
| --- | --- | --- |
| Stack and commands | High | Local manifests and configuration |
| Auth and request flows | High | Route handlers and components read directly |
| Matching guarantees | High | Implementation plus 3 passing unit tests |
| Vercel deployment | High | Repository README; dashboard configuration remains external |
| Production infrastructure/history | Unverified | No AWS/Vercel/Atlas account access or surviving database |
| CI enforcement | Unverified | No local workflows; remote branch rules were not inspected |
| Dependency vulnerability count | Inferred | Audit ran under unsupported Node/npm versions |

## Key Files

- [README.md](../README.md): setup, workflow, recovery, backup, and deployment instructions.
- [package.json](../package.json): runtime floor, dependencies, and canonical commands.
- [models/Event.ts](../models/Event.ts): event and embedded match schema.
- [models/PreviousMatch.ts](../models/PreviousMatch.ts): durable historical-pair schema.
- [app/api/admin/match/route.ts](../app/api/admin/match/route.ts): authorization, history loading, draw persistence.
- [app/api/admin/previous-matches/route.ts](../app/api/admin/previous-matches/route.ts): manual history management.
- [lib/matching.ts](../lib/matching.ts): exact single-cycle assignment algorithm.
- [components/PreviousMatches.tsx](../components/PreviousMatches.tsx): lost-history recovery UI.
