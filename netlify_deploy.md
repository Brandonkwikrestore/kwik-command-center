# Netlify deploy notes

This repository is deployed as a static Netlify site from the repository root. The app has no build step; pushing to the connected branch is enough for Netlify to publish the HTML, CSS, JavaScript, and assets.

## Required Supabase setup for production

Netlify deploys do **not** run Supabase migrations automatically. If GitHub/Netlify has the latest code but the production dashboard still fails on login, PIN updates, roster saves, or proposal saves, run the SQL files in this folder once in the Supabase SQL editor for the `smkwik-bdm` project:

1. `supabase/migrations/20260506000001_repair_roles_pin_schema.sql`
   - Creates or repairs the `public.roles` table.
   - Adds the required `pin text` column and 4-digit PIN check constraint.
   - Seeds B1/B2/D1 defaults so the PIN pad can authenticate on a fresh Supabase project.
2. `supabase/migrations/20260506000000_create_proposals.sql`
   - Creates the optional `public.proposals` table used by Estimator + Proposal structured saves.

## PIN defaults after schema repair

| Role | Default PIN |
| --- | --- |
| B1 | `2025` |
| B2 | `3025` |
| D1 | `1111` |

Change these from the dashboard settings/admin access screen after the first successful login.

## Local smoke test before pushing

Run the repository smoke test before pushing to GitHub/Netlify:

```bash
node scripts/smoke-test.js
```

The smoke test checks the Netlify config, required Supabase SQL files, Estimator + Proposal scenarios, proposal text sections, and PIN fallback behavior.

After Netlify finishes deploying the pushed commit, verify the live production source contains the expected code markers:

```bash
node scripts/verify-live-deploy.js https://kwik-command-center.netlify.app/
```

If this fails locally because of a corporate proxy or tunnel restriction, run it from a normal internet connection or use Netlify's deploy log/source viewer to confirm the same markers.

## Runtime fallback behavior

The app includes client-side fallbacks so a missing `roles.pin` or `proposals` table does not fully break the Netlify deployment:

- PIN authentication falls back to locally stored PINs and then the defaults above.
- Roster saves retry without the `pin` field if Supabase reports a missing `pin` column, then warn the user to run the roles PIN SQL.
- Proposal saves still write to the existing consultation log if the optional `proposals` table has not been created.

These fallbacks keep the deployed app usable, but the SQL should still be applied so PINs and proposals persist correctly across devices.
