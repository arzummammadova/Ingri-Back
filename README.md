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

## Roles, permissions, and plans

Built-in role slugs are `admin` and `user`. The admin role always has every permission. A user's effective permissions are their role's permissions plus any extra grants on that account.

The first account created through email registration or Google sign-in becomes admin. Later accounts are users. Accounts already in the database keep their current `role` value.

If a database has users and none of them is an admin:

```
npm run promote-admin -- you@example.com
npm run promote-admin
```

The second form promotes the oldest account, and only when no admin exists.

Permission names: `users.read`, `users.update`, `plans.manage`, `content.manage`, `roles.manage`, `stats.read`. `content.manage` is reserved for future content-admin routes.

`GET /api/auth/me` (and the `user` object on login and refresh) includes `role`, `roleName`, `permissions`, `extraPermissions`, `plan`, `planExpiresAt`, and `planExpired`. `user.plans` is still the learning schedule. `user.plan` is the subscription plan. New accounts, and existing accounts with no plan, reference the seeded `free` plan. Plan `limits` are hints for the client; other routes do not enforce them yet.

`PUT /api/admin/users/:id/permissions` replaces extra grants. It does not remove permissions that come from the role. Demoting the last `admin` returns `409 LAST_ADMIN`.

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
