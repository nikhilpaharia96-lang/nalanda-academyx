# AttendX: proxy-resistant attendance

Additive module. The daily `attendance` table and `/attendance/*` routes are unchanged; AttendX writes
`attx_*` tables and produces a per-session result that a teacher confirms.

## Flow
1. **Enrolment (once):** admin `POST /attendx/binding-codes` for a student and hands the code over in person.
   Student `POST /attendx/bind` with the code and an ECDSA P-256 public key (WebCrypto, non-extractable). A password alone never binds a device.
2. **Teacher:** `POST /attendx/sessions`, show `GET /attendx/sessions/:id/qr` (rotates every `qrIntervalSec`),
   `POST /attendx/sessions/:id/checks` for a room-code challenge (`CODE`) or a re-ping (`PING`), then `close`.
3. **Student:** `GET /attendx/checks/open` → `POST /attendx/checks/:id/nonce` → sign
   `attx1|checkId|nonce|qrToken|ANSWER` with the device key → `POST /attendx/checks/:id/submit`.
4. **Decision:** `GET results`, `POST confirm` (accepts PRESENT/ABSENT proposals; REVIEW rows are never auto-confirmed),
   `PUT /sessions/:id/students/:studentId/decision` (reason required, audit-logged). The teacher's `finalStatus` is the authority.

## No crowd at the teacher
Default mode is **CODE**: the teacher shows a big rotating code (changes every 30 s, "Projector view" goes fullscreen) and students type it
from their own seats. QR mode is optional for rooms with a projector. A code from the last 2 slots is accepted so slow typing is not punished.
A new student phone is never needed near the teacher, and nobody touches the teacher's phone: every change needs the teacher's login and is audit-logged.

## Class-wide failure points that were fixed
- The app-wide rate limit is per IP; a whole class can share one IP, so AttendX is limited per signed-in student instead (`SkipThrottle` + service limiter).
- Phones poll with random jitter and only while the tab is visible.
- A refreshed teacher page resumes the open session (`GET /attendx/sessions/active`); a session left open for 3+ hours is auto-closed when the teacher starts a new one.
- "Late +5 min" (`POST /attendx/sessions/:id/extend`) for students who arrive late.
- Students see their own final results (`GET /attendx/me/results`), never system flags.

## Design rules
- Client sends evidence only. Student id comes from the JWT; outcome, flags, time are computed on the server.
- QR and GPS are **not** proof of presence. GPS is not used at all. QR only feeds the score.
- Missing a check never means ABSENT: a student with any valid signal lands in PRESENT or REVIEW.
- Secrets live in `attx_session_secrets` and are never returned by any route.
- One-time nonces, a 3-attempt cap per check, unique indexes on responses, slot uses, nonces and device keys.

## Scoring (`attendx/scoring.ts`)
Weights: INITIAL 1, CODE 2, PING 1. `score = weighted passes / total weight`. PRESENT needs a valid INITIAL,
`score >= minScore` (default 0.75) and fewer than 2 soft flags; nothing valid at all proposes ABSENT; everything else is REVIEW.

## Known limits (not solved by software)
A friend inside the room relaying the QR and code live, and a student lending their bound phone.
Mitigations: short windows, random checks, teacher spot roll-call, review queue.

## Screens (apps/web)
- Admin: `/admin/attendx` creates a one-time phone-link code for a student (hand it over in person).
- Student: `/student/attendx` links the phone with that code, then shows open checks: scan the QR or type the room code.
- Teacher: `/teacher/attendx` starts a session, shows the rotating QR, launches room-code/re-ping checks, closes, and decides.

## Local testing
Camera and the device key need a secure context: use `http://localhost` on the same computer, or an https tunnel for a real phone.
Without a camera, open "Camera nahi chal raha?" on the student page and paste the token from the teacher page ("Testing: token text").
Use two different browser profiles (or one normal and one incognito-free profile) so teacher and student sessions don't overwrite each other.

## Not built yet
Pair/cluster analytics, retention job for nonces, writing confirmed results into the daily `attendance` table.
