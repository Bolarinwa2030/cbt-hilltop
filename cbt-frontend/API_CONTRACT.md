# API contract

What the frontend expects from your backend. The mock server in `src/mocks/handlers.ts` implements every endpoint below,
so it doubles as a runnable reference, and `src/api/api.test.ts` shows the rules in action. Types are in `src/types/domain.ts`.

## Conventions

- JSON over HTTP, `Content-Type: application/json` (file imports use `multipart/form-data`).
- **Auth:** an httpOnly session cookie. The client sends `credentials: 'include'`, so configure CORS with credentials for your frontend origin.
  If you use bearer tokens instead, only `src/api/http.ts` changes.
- **Dates:** ISO 8601 UTC strings. Exam deadlines are enforced by the **server clock**, never the browser's.
- **IDs:** opaque strings.
- **Pagination:** `?page=1&pageSize=20` (max 100) returns `{ items, page, pageSize, total }`. `?search=` is a case-insensitive text match.
- **Errors:** any non-2xx returns `{ "message": "Human-readable text", "code": "MACHINE_CODE", "fieldErrors": { "field": "message" } }`.
  `fieldErrors` is only present on 422. The frontend shows `message` to people, so keep it plain and specific.

| Status | Meaning |
|---|---|
| 401 | Not signed in. The frontend signs the user out and shows the login page. Do **not** use 401 for wrong role. |
| 403 | Signed in but not allowed. |
| 404 | Not found, **or not visible to this user** (e.g. another teacher's exam). |
| 409 | Valid request, wrong state (exam locked, results finalized, already submitted). Always include a `code`. |
| 422 | Validation failed. Include `fieldErrors`. |

## Roles

`admin`, `teacher`, `student`. The role belongs to the account; there is no role selector at login.
A teacher may only work with the **(class, subject) pairs the admin assigned to them**. That one rule scopes questions, exams and results.

## Endpoints

### Auth
How people log in: **students** use their **admission number** and their **surname** as the password (until they choose their own).
**Teachers and administrators** use their **email** and a password. A teacher's first password is a temporary one the administrator gives them.

| Method and path | Who | Notes |
|---|---|---|
| `POST /auth/login` `{ identifier, password }` | public | `identifier` is an admission number (student) or an email (staff); match it case-insensitively. A student's `password` is compared with their surname **ignoring capitals, spaces, hyphens and apostrophes**, unless they have chosen their own (then compare exactly). Returns `{ user }` and sets the session cookie. `user` is `{ id, name, email, role, admissionNo?, mustChangePassword }`. |
| | | Wrong password and unknown identifier return the **same** 401 `INVALID_CREDENTIALS` and message, so nobody can learn which accounts exist. |
| | | **Lockout:** after 5 wrong attempts in a row for an identifier, refuse every attempt for 5 minutes with 429 `ACCOUNT_LOCKED`, even if the password is then right. A correct login or an administrator's reset clears the count. |
| | | An `inactive` student or teacher gets 403 `ACCOUNT_INACTIVE`, but only after the password is verified. |
| `GET /auth/me` | any | `{ user }` (with `mustChangePassword`), or 401 when signed out. |
| `POST /auth/change-password` `{ currentPassword, newPassword }` | any | Returns `{ user }` with `mustChangePassword: false`. **Wrong current password must be 422** with `fieldErrors.currentPassword`, **not 401**, because the app signs people out on any 401. New password: at least 8 characters, different from the current one, and for students not equal to their surname (same forgiving comparison as login). |
| `POST /auth/logout` | any | 204, clears the cookie. |

`mustChangePassword` is true when the account has a temporary password, or when the student is still on their surname **and** the school setting `requireStudentPasswordChange` is on. The app sends such users to the change-password screen before anything else; your API should also refuse everything except `/auth/*` for them if you want to enforce it server-side.

### Classes and subjects (admin writes; admin and teacher read)
| Method and path | Notes |
|---|---|
| `GET /classes` | `[{ id, name, studentCount }]` |
| `POST /classes` `{ name }` · `PATCH /classes/:id` · `DELETE /classes/:id` | Name unique. Delete returns 409 `CLASS_NOT_EMPTY` if it has students. |
| `GET /subjects` | `[{ id, name, code }]` |
| `POST /subjects` `{ name, code }` · `PATCH /subjects/:id` · `DELETE /subjects/:id` | Delete returns 409 `SUBJECT_IN_USE` if questions or exams use it. |

### Signed-in teacher
| Method and path | Notes |
|---|---|
| `GET /me/assignments` | Teacher only. `[{ classId, subjectId }]`, the pairs this teacher may write questions and exams for. The frontend uses it to build its dropdowns. |

### Students
| Method and path | Who | Notes |
|---|---|---|
| `GET /students?classId&status&search&page&pageSize` | admin, teacher | A teacher only sees students in classes they teach. |
| `GET /students/:id` | admin | |
| `POST /students` `{ surname, firstName, classId, gender, email?, parentName?, parentPhone? }` | admin | Surname and first name are separate inputs; the server builds `name` (`"{firstName} {surname}"`). Generates a **unique** `admissionNo`. The student's password starts as their **surname**. `email` is optional (422 if given and already used). |
| `POST /students/bulk` `{ students: [{ surname, firstName, classId, gender, email?, ... }] }` | admin | `{ created, errors: [{ row, message }] }`. Valid rows are saved; invalid rows are reported (not all-or-nothing). |
| `POST /students/:id/reset-password` | admin | 204. Sets the password back to the student's surname, clears any lockout. |
| `PATCH /students/:id` · `DELETE /students/:id` | admin | Delete returns 409 `STUDENT_HAS_RECORDS` once they have attempts; mark `inactive` instead. |

### Teachers (admin)
| Method and path | Notes |
|---|---|
| `GET /teachers` · `PATCH /teachers/:id` | Teacher includes `assignments: [{ classId, subjectId }]`. Never include a password. |
| `POST /teachers` `{ name, email }` | Creates the teacher with a **random temporary password** (10 characters, no look-alikes such as 0/O or 1/l) and `mustChangePassword`. The response is the teacher plus `temporaryPassword`. **This is the only time it is ever returned.** 422 if the email is taken. |
| `POST /teachers/:id/reset-password` | Issues a new temporary password the same way: `{ temporaryPassword }`, returned once. The old password stops working immediately. |
| `PUT /teachers/:id/assignments` `{ assignments }` | Replaces the whole list. |
| `DELETE /teachers/:id` | 409 `TEACHER_HAS_EXAMS` if they own exams. |

### Questions (teachers write; admin read-only)
| Method and path | Notes |
|---|---|
| `GET /questions?subjectId&classId&search&page&pageSize` | Teacher: own questions only. Admin: all. Each has `locked: boolean`. |
| `POST /questions` `{ subjectId, classId, text, options: string[], correctIndex }` | Teacher only, and only for an assigned pair (403 `NOT_ASSIGNED`). 2 to 5 distinct non-blank options. Server assigns option ids (`a`, `b`, ...). |
| `PATCH /questions/:id` · `DELETE /questions/:id` | Owner only. Edit returns 409 `QUESTION_LOCKED` once a student has started an exam using it. Delete returns 409 `QUESTION_IN_USE` if it is in any exam. |
| `POST /questions/import/preview` multipart `file`, `subjectId`, `classId` | **You parse the .docx here and save nothing.** Return `{ items: [{ text, options: string[], correctIndex: number or null, issues: string[] }] }`. The teacher fixes issues on screen. (The mock returns fixed sample items.) |
| `POST /questions/bulk` `{ subjectId, classId, questions: [{ text, options, correctIndex }] }` | Saves the reviewed list. `{ created }`. |

### Exams
Statuses: `draft` → `pending_approval` → `approved`, or `rejected` (with `rejectionComment`) → back to editing.
`phase` (`upcoming`, `open`, `closed`) is **derived from the clock** and `startsAt` / `endsAt`; don't store it.

| Method and path | Who | Notes |
|---|---|---|
| `GET /exams?status&subjectId&classId&search` | admin, teacher | Teacher: own exams. Admin: all (use `status=pending_approval` for the approvals queue). |
| `GET /exams/:id` | admin, teacher | |
| `GET /exams/:id/preview` | admin, owner | Exam plus full questions **with answer keys**. |
| `POST /exams` `{ title, subjectId, classId, durationMinutes, startsAt, endsAt, questionIds, marksPerQuestion, passMark, shuffleQuestions, shuffleOptions, instructions }` | teacher | Created as `draft`. Validate: assigned pair, `endsAt > startsAt`, duration 1 to 300, every question is the teacher's and matches the exam's subject and class. |
| `PATCH /exams/:id` | owner | 409 `EXAM_LOCKED` while pending approval, or once an approved exam has opened. Editing an approved exam that hasn't opened **returns it to `pending_approval`**. |
| `DELETE /exams/:id` | owner | Drafts only. |
| `POST /exams/:id/submit-for-approval` | owner | From `draft` or `rejected`. Needs at least one question. Clears the rejection comment. |
| `POST /exams/:id/approve` | admin | Only from `pending_approval`. |
| `POST /exams/:id/reject` `{ comment }` | admin | Comment required (422 otherwise). |

### Student (never returns answer keys or scores)
| Method and path | Notes |
|---|---|
| `GET /me/exams` | Approved exams for the student's class. `status`: `upcoming`, `available`, `in_progress`, `submitted`, `missed`. |
| `GET /me/exams/:id` | Same shape. 404 if not approved or not their class. |
| `POST /me/exams/:id/start` | Returns `{ attemptId, serverNow, endsAt, questions: [{ id, text, options: [{ id, text }] }], answers }`. `endsAt = min(start + duration, exam.endsAt)`. **Idempotent:** a second call resumes the same attempt with the saved `answers`. 409 `EXAM_NOT_OPEN` outside the window, 409 `ALREADY_SUBMITTED`. Apply shuffling here, stable per attempt. |
| `PUT /me/attempts/:id/answers/:questionId` `{ optionId: string or null }` | Autosave. 204. 409 `ATTEMPT_CLOSED` after submit or `endsAt`. |
| `POST /me/attempts/:id/events` `{ type: "left_window" or "returned" }` | Integrity signal sent when the student switches tab or app during an exam. 204. Count `left_window` while the attempt is open and show it to teachers as `leftWindowCount` on results rows. Never block or penalise automatically. |
| `POST /me/attempts/:id/submit` | Returns **only** `{ status: "submitted", submittedAt }`. Idempotent. Server also auto-submits any attempt past `endsAt`. |

The server scores at submission. Scores must never appear in any student-facing response.

### Results (admin, and the exam's owning teacher)
| Method and path | Notes |
|---|---|
| `GET /exams/:id/results` | `{ exam, summary, rows }`. `summary`: `eligible, submitted, inProgress, notStarted, average, highest, lowest, passRate, distribution`. A row's `score` is the counted score; `autoScore` is the original; `adjusted` says they differ. |
| `GET /exams/:id/question-stats` | Per question: `answered, correct, percentCorrect`. |
| `GET /exams/:id/progress` | Live counts. The frontend polls this every few seconds while an exam is open. |
| `GET /attempts/:id` | A student's answers beside the correct ones, plus adjustment history. |
| `POST /attempts/:id/adjust-score` `{ score, reason }` | Owning teacher only. Exam must be `closed` (409 `EXAM_NOT_CLOSED`) and not finalized (409 `RESULTS_FINALIZED`). `reason` required. Keep the original score, store who and when. |
| `POST /exams/:id/questions/:questionId/correct-key` `{ correctOptionId }` | Owning teacher. Fixes the key and **re-scores every attempt using that question**; attempts that already have a manual adjustment keep their adjusted score. `{ rescored }`. |
| `POST /exams/:id/finalize` · `POST /exams/:id/unfinalize` | Admin only. |

### Settings
| Method and path | Who | Notes |
|---|---|---|
| `GET /settings` | any signed-in user | `{ schoolName, motto, session, term, requireStudentPasswordChange }`. The app shows the session and term in the admin and teacher header. |
| `PUT /settings` | admin | `session` must look like `2026/2027` with consecutive years; `term` is `First term`, `Second term` or `Third term`. `requireStudentPasswordChange` (boolean, default false) makes students choose their own password at first login. |

### Dashboards
`GET /dashboard/admin` → `{ students, teachers, pendingApprovals, openExams, upcomingExams }`
`GET /dashboard/teacher` → `{ questions, exams, pendingApproval, openExams, recentlyClosed: [{ examId, title, submitted }] }`

## Rules your backend must enforce (the frontend only reflects them)

1. Never send answer keys or scores to students, before or after the exam.
2. Scope every teacher query to their assigned classes and subjects, and return 404 for other teachers' data.
3. Use the server clock for `endsAt` and auto-submit overdue attempts.
4. Keep original scores when a teacher adjusts, with reason, author and time.
5. Role is fixed per account; ignore any role sent by the client.
6. Store only **hashed** passwords, with a slow password hash. A student's surname is the one exception to "never compare plain text": hash the normalised surname (lower-case, no spaces, hyphens or apostrophes) when you create the account and compare the same way at login.
7. Show a temporary password once, in the create or reset response only. Don't log it, store it in plain text, or email it.
8. Rate-limit and lock logins as described under Auth. Surnames are guessable and admission numbers run in sequence, so this is what stops someone logging in as a classmate.
