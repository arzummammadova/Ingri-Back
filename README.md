# Ingri-Back

## Daily reminder emails

Learners opt in from the prompt shown after sign-in (or in Settings). A reminder is sent at most once per day,
at the chosen hour (user's timezone, default Asia/Baku), only if they have not studied yet that day.

- Mail goes through `BREVO_API_KEY` + `BREVO_FROM` (or `RESEND_API_KEY`) over HTTPS — Render's free plan blocks SMTP.
- The server checks every 15 minutes while it is awake (`REMINDER_SCHEDULER=0` disables this).
- Render's free instance sleeps after ~15 minutes idle, so add an external cron as well:
  1. Set `CRON_SECRET` (16+ random characters) on Render.
  2. On https://cron-job.org create a job: every hour, `GET https://ingri-back.onrender.com/api/cron/reminders`,
     header `x-cron-secret: <CRON_SECRET>`. The call wakes the server and sends whatever is due.
- Every email has a one-click unsubscribe link (`/api/reminders/unsubscribe`).

## Learning path, locking and points

- Podcasts, grammar, listening and speaking open one by one (`src/utils/sequence.js`): inside a level only the next
  unfinished item is open; the next CEFR level opens once `LEVEL_UNLOCK_RATIO` (80%, rounded up) of the previous level's items are finished
  (levels up to the learner's own level are always open). Locked items return only their header from the API and
  can't be scored (`403 LOCKED`).
- `GET /api/progress/path/:kind?level=B1` returns the ordered path with `completed / current / locked`.
- Quizzes are scored on the server from the submitted `answers` indexes. One-time points are paid once per
  (source, item) — see `awardOnce()` in `src/utils/points.js`; the daily/streak bonus is paid only together with a
  real completion.
- New real-audio podcasts in `src/seed/audioPodcasts.js` are upserted by slug on every start.

## Admin, roles (RBAC) and plans

- **First user = admin.** The very first account created on an empty database (email/password or Google) becomes
  `admin` automatically. The claim is race-safe (oldest user only + a unique `systemflags` marker), so two sign-ups
  at the same moment can't both become admin. Everybody after that is a normal `user`.
- **Existing database?** Promote someone once: `npm run make-admin -- you@example.com` (email or username), or
  `npm run make-admin` to promote the oldest user when there is no admin yet. Uses `MONGO_URI` from `.env`.
- **Roles** live in the `roles` collection. System roles `admin` (always every permission), `moderator` and `user`
  are created on start; admins can add custom roles. Permissions: `admin.access`, `stats.read`, `users.read`,
  `users.update`, `users.permissions`, `roles.manage`, `plans.manage`, `content.manage` (`src/config/permissions.js`).
  Each user can also get single permissions granted/revoked on top of the role. Effective permissions =
  role + granted − revoked. Guard routes with `requirePermission("users.read")` (`src/middleware/requirePermission.js`);
  `isAdmin` is now `requirePermission("admin.access")`. You can't remove the last admin or grant a permission you don't have.
- **Plans** (`plans` collection: name, slug, price, currency, billingPeriod, features, active, sortOrder, isDefault).
  A default `free` plan is created on start and every user without a (valid) plan is on it. Admins assign a plan
  with an optional expiry; after it expires the user is back on the default plan. `npm run seed` also adds an
  inactive example `pro` plan.
- `GET /api/auth/me` returns `role`, `permissions` (effective) and `plan` (current plan incl. `expiresAt`).
- Admin API (`/api/admin/*`): `users` (list with `page, limit, q, role, plan, sort, order`), `users/:id`,
  `PATCH users/:id/role | permissions | plan`, `roles` CRUD, `plans` CRUD, `permissions`, `stats`.
  Public: `GET /api/plans` (active plans). Full contract in Swagger (`/api/docs`).
