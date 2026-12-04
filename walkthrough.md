# Security Summary

**Reviewed Files**: 22
**Issues Resolved**: 5 (4 Fixed in code, 2 Operational Deployment Settings documented as Needs Follow-Up)

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Cross-Account Farm Access | `server.ts` | 596, 752 | `POST /api/advisor/chat` and `POST /api/pest/analyze` accepted a caller-supplied `farm_id` without checking whether the plot belonged to the signed-in farmer. | Medium | Fixed | Added `SELECT id FROM farms WHERE id = ? AND user_id = ?` verification before processing or persisting `farm_id`, returning HTTP 403 on mismatch. |
| Uploaded File Access Control & Headers | `server.ts` | 98 | `GET /api/uploads/:filename` checked authentication and path confinement but did not enforce per-user ownership on `pest_` / `soil_` files or send `X-Content-Type-Options: nosniff` and `Content-Disposition`. | Medium | Fixed | Added owner/admin validation for `pest_<userId>_*` and `soil_<farmId>_*` filenames plus `X-Content-Type-Options: nosniff` and `Content-Disposition` headers. |
| Proxy Rate-Limiting & Origin Matching | `server.ts` | 44, 63 | Behind Cloud Run's load balancer, Express used the proxy socket address for rate limits and omitted `x-forwarded-host` when validating same-origin requests. | Medium | Fixed | Enabled `app.set('trust proxy', 1)` and updated host origin matching to inspect `x-forwarded-host` alongside `host` and `APP_URL`. |
| Production Container Mismatch & Secrets Exclusion | `Dockerfile`, `.dockerignore` | 1 | Root `Dockerfile` targeted Python/FastAPI on fixed port 8080 instead of the active Node 22 Express + SQLite runtime, and lacked `.dockerignore` to keep local SQLite files and `.env` out of images. | High | Fixed | Replaced root `Dockerfile` with a non-root Node 22 multi-stage build honoring `PORT`, moved FastAPI container config to `backend/Dockerfile`, and added `.dockerignore`. |
| Production Token Signing Secret | `server/security.ts`, `.env.example` | 11 | If `JWT_SECRET` is unset, tokens sign with a random per-process memory secret that invalidates sessions across Cloud Run restarts or multi-instance scaling. | Medium | Needs Follow-Up | Documented `JWT_SECRET` (32+ chars) in `.env.example` as a required Cloud Run Secret before public deployment. |
| First-Run Admin Bootstrap Protection | `server.ts`, `.env.example` | 342 | On a fresh empty database, `/admin-setup` allows claiming the first admin account without a passcode if `ADMIN_BOOT_PASSCODE` is unset. | Medium | Needs Follow-Up | Documented `ADMIN_BOOT_PASSCODE` in `.env.example` so administrators require a pre-configured secret before initializing a fresh Cloud Run instance. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server/aiProvider.ts`, `src/**` | All provider keys (`GEMINI_API_KEY`, `WATSONX_API_KEY`, `OPENWEATHER_API_KEY`, `ENAM_API_KEY`, `JWT_SECRET`) are read exclusively server-side via `process.env`; client bundle scan found zero exposed secrets. |
| Session Storage | `src/services/api.ts` | Access and refresh JWTs remain in React memory only (no `localStorage` or `sessionStorage`), preventing persistent token theft via browser storage. |
| Database Queries | `server.ts`, `server/db.ts` | Uses parameterized `node:sqlite` prepared statements (`?` placeholders) across all routes, preventing SQL manipulation. |
| Authentication & Role Checks | `server/security.ts`, `server.ts` | Protected farmer APIs enforce `requireAuth`, admin endpoints enforce `requireAdmin` (returning HTTP 403 for farmers), and password hashes use bcryptjs. |
| Upload Validation & Traversal Guard | `server.ts`, `server/security.ts` | Enforces 5 MB limits, strict MIME/extension allowlists, and `path.basename` + canonical prefix checks on `/api/uploads/:filename`. |
| Reset Token Production Hygiene | `server.ts` | `POST /api/auth/forgot-password` omits `demo_reset_token` from JSON responses when `NODE_ENV=production`. |

---

## PoC Verification

### 1. Cross-Account Farm Association on AI Advisor & Pest Analysis

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Ownership Check on Referenced Resource |
| Impact | Medium |
| Affected File | `server.ts:596-602`, `server.ts:752-758` |
| Test Scenario | Authenticated Farmer B submits `POST /api/advisor/chat` referencing `farm_id: 3` owned by Farmer A (`ramesh.farmer@krishimitra.in`) during live production server test on `PORT=8085`. |

#### How It Was Fixed
Both `POST /api/advisor/chat` and `POST /api/pest/analyze` now verify `SELECT id FROM farms WHERE id = ? AND user_id = ?` before referencing `farm_id` in multi-agent context or writing new advisory/pest records.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/advisor/chat` arrives with Farmer B's valid Bearer token and `farm_id: 3` (owned by Farmer A). | Passes `requireAuth` (`req.user.id` = Farmer B) |
| 2 | Handler executes ownership check at `server.ts:597` (`SELECT id FROM farms WHERE id = ? AND user_id = ?`). | Query returns `undefined` |
| 3 | Branch at `server.ts:598-600` returns HTTP `403` (`{"error": "Farm access denied."}`). | **Handled Safely (Verified HTTP 403)** |

#### Conclusion
**Fix Verified** - Live Node production verification confirmed HTTP 403 rejection when an authenticated user passes another farmer's `farm_id`.

---

### 2. Directory Traversal & Cross-User Access on Uploaded Files

#### Summary
| Field | Value |
|---|---|
| Issue Type | Path Confinement & File Ownership Check |
| Impact | Medium |
| Affected File | `server.ts:98-133` |
| Test Scenario | Authenticated farmer requests `GET /api/uploads/..%2F..%2Fpackage.json` on production server (`PORT=8085`). |

#### How It Was Fixed
`sanitizeFilename` strips directory separators via `path.basename`, `path.resolve` verifies the canonical prefix inside `uploadsDir`, file prefix checks enforce user/farm ownership, and response headers add `X-Content-Type-Options: nosniff`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Encoded traversal path arrives at `GET /api/uploads/:filename` (`server.ts:98`). | Authenticated user enters handler |
| 2 | `sanitizeFilename` reduces `../../package.json` to `package.json`, and `resolved` checks prefix under `uploadsDir` (`server.ts:99-101`). | File does not exist under `uploads/` |
| 3 | Guard at `server.ts:102-103` returns HTTP `404` (`{"error": "File not found."}`). | **Handled Safely (Verified HTTP 404)** |

#### Conclusion
**Fix Verified** - Encoded traversal payloads cannot escape `uploadsDir`, and valid uploads are restricted by owner/admin role and served with `nosniff`.

---

### 3. Unauthenticated & Privilege-Escalated Route Enforcement

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authentication / Role Enforcement Verification |
| Impact | High |
| Affected File | `server/security.ts:65-120`, `server.ts:1300` |
| Test Scenario | (a) Unauthenticated request to `GET /api/farms`; (b) Farmer token sent to `GET /api/admin/analytics`; (c) Unknown API route `GET /api/does-not-exist`. |

#### How It Was Fixed
Protected endpoints enforce `requireAuth` and `requireAdmin`, and unmatched `/api/*` paths terminate in a JSON 404 middleware (`server.ts:1417`) before static SPA fallback.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request without Bearer header hits `GET /api/farms`. | `requireAuth` returns HTTP `401` |
| 2 | Farmer token hits `GET /api/admin/analytics`. | `requireAdmin` returns HTTP `403` |
| 3 | Unknown route `GET /api/does-not-exist` hits `app.use('/api/*', ...)` (`server.ts:1417`). | Returns HTTP `404` JSON instead of HTML |

#### Conclusion
**Fix Verified** - Live production checks confirmed `401`, `403`, and `404` JSON responses respectively.
