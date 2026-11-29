# Echo — Production Deployment Runbook

The first production setup takes about an hour. Each step lists who does it
and how to verify it. Do the steps in order: later steps need values from
earlier ones.

**Architecture recap:** Vercel hosts the Next.js app. Convex hosts the
database, file storage and functions (including the OpenAI calls). Clerk
handles owner/office sign-in. Field crews never touch Clerk; they use the PIN
page.

---

## 1. Clerk — production instance

1. In the Clerk dashboard, create (or switch to) the **Production** instance
   for Echo. Enable **Email** and **Google** sign-in.
2. Clerk production requires a domain you control. Add the DNS records Clerk
   lists for `echo.raincode.ai` (or your chosen domain).
3. **JWT Templates → New → Convex.** Keep the name `convex`.
   - Confirm the claims include **`email`** and **`email_verified`**. The
     preset has both. Office invites only work when the signed-in email is
     present and verified (a security fix from the review).
   - Copy the **Issuer** URL (e.g. `https://clerk.echo.raincode.ai`).
4. Copy the **production** `pk_live_…` and `sk_live_…` keys for step 3.

## 2. Convex — production deployment

From a machine logged in to Convex (`npx convex login`):

```bash
npx convex dev --once
```

This links the repo to a Convex project, if it isn't linked already, and
regenerates `convex/_generated`. Commit any changes it makes to
`convex/_generated`.

Set production environment variables. These live in Convex, not Vercel:

```bash
npx convex env set --prod ENTRY_TOKEN_SECRET "$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")"
```

```bash
npx convex env set --prod CLERK_JWT_ISSUER_DOMAIN https://clerk.echo.raincode.ai
```

Omit the value so the CLI prompts for it (keeps the key out of shell history):

```bash
npx convex env set --prod OPENAI_API_KEY
```

Optional overrides (defaults shown):

```bash
npx convex env set --prod OPENAI_MODEL gpt-4o-mini
```

Per-workspace monthly AI budget in USD (default 25; covers roughly 3,000+
one-minute notes at the default models):

```bash
npx convex env set --prod AI_MONTHLY_BUDGET_USD 25
```

```bash
npx convex env set --prod OPENAI_TRANSCRIBE_MODEL whisper-1
```

**Urgent alerts** (optional per channel; each switches on when its keys are set):

```bash
npx convex env set --prod APP_URL https://echo.raincode.ai
```

```bash
npx convex env set --prod ALERT_FROM_EMAIL "Echo Alerts <alerts@raincode.ai>"
```

```bash
npx convex env set --prod RESEND_API_KEY
```

```bash
npx convex env set --prod TWILIO_ACCOUNT_SID
```

```bash
npx convex env set --prod TWILIO_AUTH_TOKEN
```

```bash
npx convex env set --prod TWILIO_FROM_NUMBER +15550001111
```

**Daily ops report** (needs the Resend keys above). Use your own address,
or several separated by commas:

```bash
npx convex env set --prod OPS_EMAIL you@raincode.ai
```

The `ALERT_FROM_EMAIL` domain must be verified in Resend. For US texting,
Twilio requires the sending number to be registered (A2P 10DLC or toll-free
verification) before carriers deliver messages reliably. Start that early:
it can take days.

Then create a **Production deploy key**: Convex dashboard → Project Settings
→ Deploy keys. Keep it for step 3.

> Use a dedicated OpenAI project key for Echo with a monthly budget limit set
> in the OpenAI dashboard as the overall backstop. Each workspace also has its
> own monthly AI budget (`AI_MONTHLY_BUDGET_USD`). Raise or pause one company
> with `npx convex run ops:setAiBudget '{"companyId":"…","monthlyUsd":50}' --prod`
> (`0` pauses it, `null` restores the default). The global kill switch is
> `npx convex env set --prod OPENAI_KILL_SWITCH 1`.

## 3. Vercel — app hosting

1. **Add New → Project → Import** `RainCodeAI/Echo`. The framework is
   detected as Next.js. `vercel.json` already sets the build command to
   `npx convex deploy --cmd 'npm run build'`. That pushes the Convex
   functions and builds the app in one step, with `NEXT_PUBLIC_CONVEX_URL`
   injected automatically.
2. Environment variables (**Production** scope):

   | Variable | Value |
   | --- | --- |
   | `CONVEX_DEPLOY_KEY` | Production deploy key from step 2 |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `pk_live_…` |
   | `CLERK_SECRET_KEY` | `sk_live_…` |
   | `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | `/sign-in` |
   | `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `/sign-up` |
   | `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | `/dashboard` |
   | `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | `/dashboard` |
   | `NEXT_PUBLIC_APP_URL` | `https://echo.raincode.ai` |
   | `NEXT_PUBLIC_SENTRY_DSN` | from step 4 (optional) |
   | `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | from step 4 (optional, enables readable stack traces) |
   | `NEXT_PUBLIC_LEGAL_ENTITY` | Your legal company name, shown in the Privacy Policy and Terms |
   | `NEXT_PUBLIC_PRIVACY_EMAIL` | Where privacy requests go (an address you monitor) |
   | `NEXT_PUBLIC_LEGAL_JURISDICTION` | Governing law, e.g. `the State of Texas` |
   | `NEXT_PUBLIC_LEGAL_REVIEWED` | Set to `1` only after a lawyer has reviewed `/privacy` and `/terms`; removes the "Draft" banner |

   The crew page also shows the recording notice in Spanish
   (`recordingNotice(..., "es")` in `convex/lib/privacy.ts`). Have the
   lawyer and a native Spanish speaker review it with the English text.

3. **Preview deployments.** Each one needs its own Convex backend. Either add
   a Convex **Preview** deploy key as `CONVEX_DEPLOY_KEY` in the *Preview*
   scope (Convex creates a throwaway backend per branch), or disable
   previews. Without a key, preview builds fail, which is safe because they
   can't touch production data.
4. **Domains:** add `echo.raincode.ai` and create the CNAME record Vercel
   shows.

## 4. Sentry — error monitoring (optional but recommended)

1. Create a **Next.js** project named `echo` in Sentry and copy its DSN into
   `NEXT_PUBLIC_SENTRY_DSN`.
2. For readable production stack traces, create an auth token (Settings → Auth
   Tokens) and set `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` in
   Vercel.
3. Convex function errors: Convex dashboard → Settings → Integrations →
   exception reporting → Sentry (available on Convex paid plans). Without it,
   AI failures are still visible per note in the dashboard and in Convex logs.

Privacy defaults (`lib/sentry-options.ts`) send error metadata only, never
request bodies, cookies or user info. Field notes contain customer names and
addresses.

## 5. GitHub — guard `main`

Settings → Branches → add a rule for `main`: require a pull request and the
**CI / Typecheck, lint, test, build** check to pass. CI runs
`.github/workflows/ci.yml`: install with a lockfile check, typecheck (app +
Convex), lint, unit tests, build, and an audit that fails on critical
production vulnerabilities.

---

## 6. Verify the deployment

### Config check (30 seconds)

```bash
npx convex run ops:checkConfig --prod
```

Expect `"ready": true`. Any `required` check with `"ok": false` blocks launch.
The output never includes secret values.

### Ops report (1 minute)

```bash
npx convex run ops:health --prod
```

This is the same snapshot the daily ops email sends. Its `issues` list should
be empty on a new deployment, apart from config items you've chosen to skip.
To send one email now and check it arrives:

```bash
npx convex run ops:sendDailyReport --prod
```

The report goes out every day at 14:23 UTC, even when everything is fine. If
it stops arriving, check the Convex logs for `[ops-health]`.

### Storage cleanup dry run (first deploy, and after any schema change that stores files)

A daily cron deletes uploaded files that no note references, once they are
24h old. Before relying on it, see what it *would* delete:

```bash
npx convex run storageCleanup:cleanupOrphanedUploads '{"dryRun":true}' --prod
```

Expect `deleted` to be small: abandoned or rejected uploads only. If it
reports files you expect to keep, switch the cron off and investigate:

```bash
npx convex env set --prod STORAGE_CLEANUP_DISABLED 1
```

### Smoke test (about 15 minutes, do it on real phones)

Before the first pilot, also run the full real-phone script in
[`docs/FIELD_TEST.md`](FIELD_TEST.md) (about 45 minutes per phone).

- [ ] Sign up as a new owner. The workspace is created and the dashboard loads.
- [ ] **Settings:** set the company name and primary trade.
- [ ] **Crew:** add a crew member with a PIN. Print or scan the QR code.
- [ ] **iPhone (Safari):** open the entry link, enter the PIN, record about 30s,
      attach a photo, flag it urgent, and submit. You should see "Saved".
- [ ] **Android (Chrome):** repeat with a Spanish memo if possible.
- [ ] **Dashboard:** both notes appear live. AI status reaches *Completed*
      within about a minute. The detail page shows `transcript: whisper`, and
      audio and photos play or open.
- [ ] The Spanish memo's summary is in English.
- [ ] **Offline:** with a job picked, turn on airplane mode, record and
      submit. You should see "Saved on this phone". Turn airplane mode off. The note
      sends by itself and appears on the dashboard linked to that job.
- [ ] **Reload mid-shift:** reload the entry page. You stay signed in (no PIN)
      and an unsubmitted recording is restored.
- [ ] **Owner edit:** change a material on a note, then Retry AI. Your edit is
      kept.
- [ ] A wrong PIN 10× locks entry for about 1 minute; a correct PIN afterwards
      works.
- [ ] Invite a second email from **Team**, sign up with it, and confirm it
      joins the same company as *Member* and can't edit company settings.
- [ ] **Alerts:** in Settings, add an alert mobile, tick *Urgent alerts*, save,
      then *Send test alert*. Both channels say "sent ✓" and arrive.
- [ ] Record a note flagged urgent. The text/email arrives within about a
      minute with the AI summary, and the note page shows "Urgent alert by text…".
- [ ] **Digest:** tick *Daily digest email* (the timezone fills in), save, then
      *Send digest now*. The email arrives, and its links open the notes.
- [ ] **Onboarding:** a brand-new owner sees "Get set up 0 of 4". Print the
      poster (one page, the QR scans on a phone), try the sample note, and add
      a crew member; the checklist moves along and goes away after the first
      real crew note.
- [ ] **PINs and search:** on Team, switch to 6-digit PINs. The crew
      member's old PIN stops working and their row says "Needs a new PIN".
      Give them a 6-digit PIN; the entry page now shows 6 dots. Search Notes
      for a word from your oldest note; it's found.
- [ ] **Office users:** from Team, make the invited member the owner (you
      become a member), have them make you owner again, then remove them.
      They lose access on their next click, and their action items show as
      unassigned on the Tasks page.
- [ ] **Terms:** a new owner is asked to accept the Terms and Privacy Policy
      before the dashboard opens. `/privacy` and `/terms` show your company
      name and contact email, not `[placeholders]`.
- [ ] **Recording notice:** a crew member's first PIN entry shows the notice,
      and after "I understand" it doesn't come back (also after a reload).
- [ ] **Export:** Settings → Your data → Export data (with recordings). The zip
      opens, `notes.csv` opens in Excel/Sheets, and the audio files play.
- [ ] **Delete a note permanently** from its page. It disappears and its
      audio link stops working.
- [ ] **Workspace deletion:** with a throwaway test workspace only. Type its
      name and delete. You're signed out, its entry link says the company
      wasn't found, and signing back in starts a fresh, empty workspace.
- [ ] Sentry (if configured): trigger a test error and confirm it arrives.

### First-deploy checks from the bug sweep

These need the real runtime (see [BUG_SWEEP_2026-11.md](BUG_SWEEP_2026-11.md)):

- [ ] After `npx convex dev` (or the first deploy), `git diff convex/_generated`
      shows nothing but formatting. The file has been maintained by hand.
- [ ] The Convex dashboard shows the `search_ai_title` index as built. Notes
      search finds your oldest note.
- [ ] **PIN reset on a real phone:** sign in on the crew page, reset that
      person's PIN in Team, and record a note. The phone asks for the PIN
      again; after the new PIN, the held note sends.

### Backups

Before the first real customer, follow `docs/BACKUP_RESTORE.md` §1:
- turn on scheduled Convex backups, including file storage
- set how long backups are kept
- save the production env vars in the password manager
- do one restore drill

### Rollback

- **App:** Vercel → Deployments → previous deployment → *Instant Rollback*.
- **Convex functions:** redeploy the previous commit. Schema changes so far
  are additive (optional fields), so rolling back code is safe.
- **Data damaged:** see `docs/BACKUP_RESTORE.md` §3–4. Roll back the code
  first, then restore.
- **AI misbehaving or costs spiking:**
  `npx convex env set --prod OPENAI_KILL_SWITCH 1`. Notes still save; AI
  marks them failed and they can be retried later.
