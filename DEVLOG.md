# Development log

What changed, why, and what to understand about it. Each entry ends with interview practice questions.

---

## 2026-12-22 — Security and privacy hardening

### Why
DermaCure handles skin photos, which are health data. A review found that anyone could call the API without logging in and read every user's scans and appointments, that uploaded photos were public files (and 38 of them were committed to the repository), that sign-up let anyone become an admin, and that login and sign-up responses included the password hash.

### What changed

| Area | Before | After | Files |
|---|---|---|---|
| Login on the API | Token issued but never checked | `requireAuth` verifies the token and loads the user on every private route; `requireRole` for patient/doctor routes | `server/middleware/auth.js` |
| Who sees what | `GET /api/scans` and `/api/appointments` returned everyone's data; the browser filtered it | Queries always use the signed-in user's id; other people's records → 404 | `server/routes/*.js`, `server/lib/policies.js` |
| Ownership | `userId` taken from the form | Taken from the token | scan and appointment routes |
| Images | Public `/uploads/<original name>` | Random name, served only through checked endpoints with `no-store`; front end loads them with the token | `server/middleware/upload.js`, `src/components/ProtectedImage.jsx` |
| Uploads | Any file, any size | JPEG/PNG/WebP up to 5 MB, checked by magic bytes | `server/middleware/upload.js` |
| Sharing a scan with a doctor | Browser sent any image URL | Server attaches the patient's own latest scan | `server/routes/appointmentRoutes.js` |
| Accounts | Any role at sign-up, hash in responses | Patients/doctors only, hash never returned, same answer for unknown email and wrong password, rate limits | `server/routes/authRoutes.js`, `server/models/User.js` |
| Appointment updates | Anyone could change any appointment | Only the booked doctor updates/reviews; only the patient cancels | `server/routes/appointmentRoutes.js` |
| Hardening | — | Zod validation, Helmet, CORS allow-list, one error handler, fail fast without `JWT_SECRET` | `server/app.js`, `server/config.js` |
| Front end | Pages open to anyone; "Logout" didn't log out | Route guards by role, token on every request, 401 → login, logout clears the session | `src/components/RequireAuth.jsx`, `src/api/axios.js`, navbars |
| Repository | 38 uploaded photos committed; unused server packages broke `npm ci` | Photos removed from the tree and ignored; unused packages removed | `.gitignore`, `server/package.json` |
| Tests and CI | 22 component tests, no API tests, no CI | +13 front-end tests, 10 API unit tests, 17 API integration tests against an in-memory MongoDB; GitHub Actions | `server/tests/`, `src/**/*.test.*`, `.github/workflows/ci.yml` |

### Key concepts

**Authentication vs authorisation.** Authentication answers "who are you?" (the token). Authorisation answers "may you do this?" (is this your scan, are you this appointment's doctor). The old code had the first half only on the login page and none of the second.

**Never trust the client for identity.** Anything in a request body can be edited in the browser's dev tools, so the owner of a record must come from the verified token.

**404 instead of 403 for other people's records.** A 403 confirms the record exists; a 404 reveals nothing.

**Private files.** A public URL is visible to anyone who gets the link (browser history, logs, a forwarded message). Serving the file through an endpoint that checks the token, with `Cache-Control: private, no-store`, keeps it with its owner.

**Magic bytes.** File extensions and declared content types are chosen by the sender; the first bytes of the file (`FF D8 FF` for JPEG) are a better check.

**Timing-safe login.** Comparing against a decoy hash when the email is unknown makes both failures take the same time, so the response time doesn't reveal which emails are registered.

### Verified
- Front end: lint clean, 35/35 tests, production build.
- API: 10/10 unit tests locally. The 17 integration tests need MongoDB, which can't be downloaded in this environment; they run in GitHub Actions: 27/27 green.

### Not done here
- Photos already committed are still in the git history; removing them needs a history rewrite (force-push), which is the owner's decision.
- Tokens are kept in `localStorage`; an HttpOnly cookie would protect them from XSS but needs the front end and API on related domains.
- The AI analysis still runs in the browser with a placeholder model; the next pull request replaces it.

### Practice questions
1. What is the difference between authentication and authorisation? Give an example of each from this app.
2. Why is the scan's owner taken from the token instead of the form?
3. Why return 404 rather than 403 for someone else's scan?
4. How does the app stop a doctor from seeing a scan the patient didn't share?
5. Why check an upload's first bytes instead of its file extension?
6. What is still risky about storing the token in `localStorage`, and what would you change?
