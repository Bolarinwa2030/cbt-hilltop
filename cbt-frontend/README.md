# Hilltop Academy CBT (frontend)

Computer-based tests for a school. Three kinds of user: **administrators**, **teachers** and **students**.

React 19 · TypeScript · Vite · React Router · TanStack Query · React Hook Form + Zod · Tailwind v4 · Radix (dialogs).

## Run it

```bash
npm install
cp .env.example .env     # VITE_USE_MOCK=true runs on built-in demo data
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Typecheck, then build into `dist/` |
| `npm test` | All tests (about 70 seconds) |
| `npm run lint` | ESLint, including the React hooks rules |
| `npm run typecheck` | TypeScript only |

## Demo mode and your backend

With `VITE_USE_MOCK=true` an in-browser mock API (MSW) answers every request with seeded demo data, so the whole app works without a backend.
State resets when you reload the page. The demo logins are listed on the login screen.

**To use your own backend**, build it to match [`API_CONTRACT.md`](./API_CONTRACT.md). The mock in `src/mocks/handlers.ts` is a runnable
reference for every endpoint and rule, and `src/api/*.test.ts` shows the rules being checked.

## Going live

Mock mode is decided **when the app is built**, so a build for the real backend contains no demo data, no mock server and no mock worker file.

```bash
VITE_USE_MOCK=false VITE_API_URL=https://api.your-school.example npm run build
```

Then check these before real students use it:

1. **HTTPS everywhere.** The session cookie must be `httpOnly`, `Secure` and `SameSite=Lax` or stricter, and your API must allow credentialed requests from the app's origin (CORS with credentials).
2. **Host `dist/` as a static site** where every unknown path returns `index.html` (the app uses real URLs). For nginx: `try_files $uri /index.html;`.
3. **Implement the rules in the contract**, especially: hashed passwords, the login lockout, one-time temporary passwords, no answer keys or scores in anything a student can call, and the server clock deciding when an exam ends.
4. **Content-Security-Policy.** The app loads nothing from other sites. A good starting point is `default-src 'self'; img-src 'self' data:; connect-src 'self' https://api.your-school.example; style-src 'self' 'unsafe-inline'` (the score chart sets bar widths inline).
5. **Put the real logo in** (`src/components/Logo.tsx` explains how) and set the school name and session under *Settings*.
6. Run `npm test`, `npm run lint` and `npm run typecheck` once more against your build.

## How people log in

- **Students:** admission number plus their **surname**. The match ignores capitals, spaces, hyphens and apostrophes.
  An administrator can reset a student back to their surname at any time. A school setting can make students choose their own password at first login (off by default).
- **Teachers and administrators:** email plus password. A new teacher gets a random **temporary password** that the administrator sees **once**; the teacher must choose their own at first login.
- Five wrong attempts in a row lock an account for 5 minutes (enforced by the backend).

## What each role can do

- **Administrator:** students (add, edit, CSV import, reset password), teachers (add, assign class and subject, reset password), classes, subjects, approve or send back exams, schedule, results and analytics (finalize or reopen), settings.
- **Teacher:** write questions or import them from Word, build exams (pick questions by hand or at random), send for approval, see results for their own exams, adjust a score (with a reason), correct an answer key and re-score.
- **Student:** see assigned exams, take them (server-driven timer, autosave, resume after a refresh, works through a dropped connection), submit. Students never see a score.

## Structure

```
src/
  api/         http client + one typed module per resource
  mocks/       in-browser mock backend (seed data, handlers). Not included in builds for a real backend
  types/       domain types shared by the API layer and screens
  features/    one folder per area: auth, account, students, teachers, classes, subjects,
               questions, exams, results, student (exam engine), dashboard, settings
  components/  shared UI (buttons, fields, dialogs, tables, pagination)
  layouts/     AppShell (admin, teacher), StudentLayout, sidebar, user menu
  routes/      router, paths, guards (sign-in, role, forced password change)
  hooks/       small shared hooks (search box in the address bar, focus after navigating, ...)
```

## Accessibility and devices

Every screen was audited in a real browser with axe (including colour contrast) at 375px and 1280px, and the main flows were checked at 320px.
Keyboard use works throughout: skip link, focus moves to the page heading after navigating, dialogs trap focus, tables that scroll sideways are
reachable by keyboard, and an exam can be answered with the keyboard alone.

## Not built

Forgot-password by email for staff (an administrator resets it instead), email or SMS notifications, attendance and fees (a separate system), and
languages other than English.
