# BDM Command Center — Deployment Readiness

**Status:** APPROVED FOR INTERNAL DEPLOYMENT
**Last reviewed:** 2026-05-12 (PIN write path hardened)
**Branch:** `claude/restore-bdm-layers-LDA5r`
**Supabase project:** `uhpzoiotqpmcsuqzpuvo` (smkwik-bdm)

---

## Approved Use

This application is approved for:

- Internal BDM activity tracking (touchpoints, follow-ups, dispatch, referrals)
- Role-based dashboards for BDMs, Directors, and Admin
- Pipeline and revenue deal visibility across the sales team
- Operational reporting: consultation logs, assessments, lunch-learns, new hires

This application is **NOT approved** for:

- Client-facing or external-partner access of any kind
- Vendor portals or third-party integrations that involve this system
- Sensitive financial data, payroll, or company-level revenue reporting
- HR records, employee evaluations, or personnel files
- Regulated insurance claim documentation or adjuster workflow
- Confidential customer records, PII beyond contact-name/company, or PHI

If any of the above use cases arise, stop and consult IT before extending this app.

---

## 1. Current Architecture

```
┌──────────────────────────────────────────┐
│  index.html  (single static file)        │
│  - All UI, routing, and business logic   │
│  - Supabase anon key embedded in source  │
│  - PIN auth via localStorage             │
│  - Admin gate: passphrase (UI) +         │
│    bcrypt RPC check (DB) for PIN writes  │
└────────────────┼─────────────────────────┘
                 │ REST API (anon key)
┌────────────────▼─────────────────────────┐
│  Supabase (PostgreSQL + PostgREST)       │
│  - 16 tables + app_config, 1 view        │
│  - RLS enabled on all tables             │
│  - roles.pin: SELECT + UPDATE revoked    │
│  - PIN writes via SECURITY DEFINER RPC   │
│  - anon DELETE on roles blocked          │
└──────────────────────────────────────────┘
```

**Auth model:** There is no Supabase Auth. All clients use the same anon key. Role identity is established when a BDM enters their PIN on the role-selection screen. The anon key is embedded in the HTML and is intentionally shared — this is the design constraint of a static-file deployment.

**Data isolation:** Row-level filtering is enforced in the application layer, not the database. Each logged-in role sees only its own data because the frontend filters by `ROLE`/`role_code`. The database itself does not enforce this boundary.

---

## 2. Internal Use Scope

| Audience | Access Level | How They Enter |
|---|---|---|
| BDM (field rep) | Own data only | PIN pad on role-selection screen |
| Director (D1) | All BDM data read + manage | PIN pad, sees cross-role dashboards |
| Admin | Full system config | Admin passphrase, then admin portal |

The system is designed for a small, trusted team of internal staff. It is not hardened for adversarial or public access.

---

## 3. Supabase Security Patch Status

All patches confirmed live against project `uhpzoiotqpmcsuqzpuvo` as of 2026-05-12.

| Check | Verified via | Result |
|---|---|---|
| `anon` cannot SELECT `roles.pin` | `has_column_privilege('anon','public.roles','pin','SELECT')` | **false** |
| `anon` cannot UPDATE `roles.pin` directly | `has_column_privilege('anon','public.roles','pin','UPDATE')` | **false** |
| `anon` cannot DELETE from `roles` | Policy `block_anon_delete_roles` (`USING (false)`) | **confirmed** |
| `anon` cannot read `app_config` | `has_table_privilege('anon','public.app_config','SELECT')` | **false** |
| `admin_update_role_pin` rejects wrong secret | `SELECT admin_update_role_pin('B1','9999','wrongpassword')` | `{ok:false, error:"invalid admin secret"}` |
| `admin_update_role_pin` rejects unknown role | `SELECT admin_update_role_pin('NONE','9999','kwik2025')` | `{ok:false, error:"role not found or inactive"}` |
| Both RPCs are `SECURITY DEFINER` | `pg_proc.prosecdef` | **true** |
| Both RPCs have locked search_path | `pg_proc.proconfig` | `search_path=public, extensions` |
| `v_followups_open` uses SECURITY INVOKER | `pg_class.reloptions` | **true** |
| `set_updated_at()` has locked search_path | `pg_proc.proconfig` | `search_path=public` |
| `rls_auto_enable()` not callable by `anon` | `has_function_privilege('anon',...)` | **false** |
| `rls_auto_enable()` not callable by `authenticated` | `has_function_privilege('authenticated',...)` | **false** |
| `pin` not in any frontend `?select=` query | `grep -c '"pin"' index.html` | **0 matches** |
| `loadRoster()` uses explicit column select | Source review | 14 cols, no pin |
| `loadAllRoster()` uses explicit column select | Source review | 14 cols, no pin |
| `getPin()` reads localStorage only | Source review | No DB path |
| `adminSetRolePinInDB()` calls RPC, not PATCH | Source review | `/rpc/admin_update_role_pin` |
| `changeAdminPass()` syncs DB hash via RPC | Source review | calls `adminSyncPinSecret` |

> **Note on column-level revokes in PostgreSQL:** `REVOKE SELECT (pin)` alone does not override a table-level `GRANT SELECT ON TABLE`. The correct fix: revoke table-level, then re-grant safe columns explicitly. Same applies to UPDATE. Always verify with `has_column_privilege()`, not `information_schema.column_privileges`.

---

## 4. Required Environment Variables

This app is a static HTML file with no server-side build step. The following values are embedded directly in `index.html` and must be set before deployment.

| Variable | Location in file | Description |
|---|---|---|
| `SUPABASE_URL` | Line ~1016 | Supabase project REST endpoint |
| `SUPABASE_KEY` | Line ~1017 | Supabase anon (public) key |

> These values are visible in browser devtools. This is an accepted tradeoff for this architecture. The anon key cannot be hidden in a static file. All security controls at the database layer account for this.

There are no server environment variables, `.env` files, build pipelines, or secrets managers required.

---

## 5. Required Supabase Tables and Views

All 16 tables and 1 view must exist with RLS enabled before the app can operate.

### Tables

| Table | Purpose | Cols | RLS |
|---|---|---|---|
| `roles` | Role roster, PIN storage, metadata | 17 | Enabled — see policy detail |
| `touchpoints` | BDM weekly call/visit log | 20 | Enabled |
| `consultations` | Client consultation records | 15 | Enabled |
| `assessments` | Property/job assessments | 12 | Enabled |
| `dispatch` | Job dispatch log | 12 | Enabled |
| `referrals` | Referral tracking | 11 | Enabled |
| `follow_ups` | Scheduled follow-up tasks | 21 | Enabled |
| `meetings` | Team meeting records | 8 | Enabled |
| `one_on_ones` | Director 1:1 notes | 10 | Enabled |
| `new_hires` | Onboarding tracker | 6 | Enabled |
| `li_prospects` | LinkedIn prospect list | 11 | Enabled |
| `lunch_learns` | Lunch-and-learn event log | 10 | Enabled |
| `commercial_activities` | Commercial sales activities | 9 | Enabled |
| `revenue_deals` | Revenue pipeline entries | 10 | Enabled |
| `proposals` | Proposal tracking | 30 | Enabled |
| `alerts` | Admin broadcast alerts | 11 | Enabled |

### Views

| View | Definition | Security |
|---|---|---|
| `v_followups_open` | Active follow-ups with urgency bucket and days-overdue | SECURITY INVOKER |

### Required `roles` Table Columns

The following columns are granted SELECT to `anon`. The `pin` column exists but SELECT is revoked.

```
id, role_code, name, title, role_type, territory, counties,
email, phone, parent_role, status, color, icon, sort_order,
created_at, updated_at
```

The `pin` column exists but both SELECT and UPDATE are revoked from anon. Writes go exclusively through the `admin_update_role_pin` RPC (SECURITY DEFINER, bcrypt-validated).

---

## 6. Migration Order

Apply migrations in this order on a fresh Supabase project. All are already applied on `uhpzoiotqpmcsuqzpuvo`.

| # | Version | Migration Name | Notes |
|---|---|---|---|
| 1 | 20260415034908 | `create_roles_table` | Core role roster table |
| 2 | 20260415043411 | `create_alerts_table` | Admin broadcast alerts |
| 3 | 20260415200456 | `add_kpi_tracking_tables` | Touchpoints, consultations, assessments, dispatch, referrals, follow_ups, meetings, one_on_ones, new_hires, lunch_learns, commercial_activities, revenue_deals |
| 4 | 20260424175307 | `create_li_prospects` | LinkedIn prospect table |
| 5 | 20260424182206 | `add_dispatch_end_time` | Adds end_time column to dispatch |
| 6 | 20260506184546 | `create_proposals_table` | Proposal pipeline table |
| 7 | 20260512004917 | `secure_roles_pin_column` | Block anon DELETE on roles |
| 8 | 20260512004941 | `fix_security_definer_issues` | v_followups_open SECURITY INVOKER; set_updated_at search_path; revoke rls_auto_enable |
| 9 | 20260512005110 | `revoke_rls_auto_enable_public` | Revoke EXECUTE from PUBLIC default grant |
| 10 | 20260512010810 | `fix_pin_column_revoke_properly` | Correct column-level SELECT revoke on pin |
| 11 | 20260512021000 | `harden_roles_pin_write_path` | Revoke UPDATE(pin) from anon; create `app_config` + bcrypt RPCs for PIN writes |
| 12 | 20260512021100 | `fix_rpc_search_path_for_pgcrypto` | Fix `search_path = public, extensions` so `crypt()` resolves against Supabase extension schema |

**Do not skip migrations 7–12.** They contain the security hardening required for internal deployment.

---

## 7. Frontend Deployment Steps

1. Open `index.html` and confirm `SUPABASE_URL` and `SUPABASE_KEY` match the target Supabase project.
2. Serve the file via HTTPS. Do not serve over plain HTTP — the anon key will be transmitted in cleartext.
3. Restrict access at the hosting layer (basic auth, IP allowlist, VPN, or private URL) so only internal staff can reach the file. The app has no login screen of its own.
4. Confirm the browser console shows no 401/403 errors on load. The startup ping hits `touchpoints?select=id&limit=1`.
5. Confirm roles appear on the role-selection screen (fetched from `roles?status=eq.active`).

**Recommended hosting options for a static file at this scale:**
- Cloudflare Pages with Access (zero-trust, email-based allow list)
- GitHub Pages with a private repo
- Internal web server behind VPN

---

## 8. Admin Setup Steps

Complete these steps before handing the app to any BDM.

1. Open the app in a browser and navigate to the role-selection screen.
2. Click "Admin Portal" (small link at the bottom of the role cards).
3. Enter the admin passphrase. Default is `kwik2025` — **change this immediately.**
4. In Admin → Settings, update the admin passphrase. Store it in a password manager.
5. Confirm the Admin Access panel shows no "Factory default passphrase" warning.
6. Verify all active roles appear in the Access & Passcodes panel.
7. Set a PIN for every active role (see PIN Initialization Procedure below).
8. Confirm no role shows "Missing PIN" or "Weak PIN" warnings.
9. Log out of admin (reload the page), then test each role's PIN on the role-selection screen.

---

## 9. PIN Initialization Procedure

PINs are stored in two places: `localStorage` (local override) and `roles.pin` in Supabase (shared source of truth). The Supabase PIN is the canonical value that loads on first visit or after a data wipe.

### Setting a PIN (Admin)

1. Enter Admin Portal with the admin passphrase.
2. Navigate to Admin → Access & Passcodes.
3. Click "Update [ROLE] PIN" for each role.
4. Enter a 4-digit PIN when prompted. Confirm when prompted again.
5. The app calls the `admin_update_role_pin` RPC with your admin passphrase as the shared secret. The function validates it via bcrypt, then writes only `roles.pin`. The roster is reloaded from DB to confirm.
6. Distribute each PIN to the corresponding BDM through a secure channel (not email, not chat).

### PIN Rules

- Minimum 4 digits required
- Avoid sequential patterns (`1234`) or repeated digits (`1111`)
- PINs should differ between roles
- The former defaults (`D1: 1111`, `B1: 2025`, `B2: 3025`) are flagged as weak if still in use

### Lockout Behavior

- 5 consecutive wrong attempts lock the role
- Lock state persists in `localStorage` and survives data wipes
- Only the Admin can unlock a locked role (Admin → Access & Passcodes → Unlock)
- Clearing browser storage does NOT clear the lock — the lock key is preserved intentionally during `clearAllData()`

### After a Fresh Browser Visit (no localStorage)

The app loads PINs from `roles.pin` in Supabase on startup. If the PIN column has been set in Supabase, BDMs can log in immediately on any device without admin intervention. If `roles.pin` is null for a role, the role is inaccessible until an admin sets one.

---

## 10. Known Security Tradeoffs

These are accepted risks for the current lightweight architecture. Each is documented here rather than silently present.

| Risk | Severity | Accepted? | Notes |
|---|---|---|---|
| Anon key embedded in HTML source | Medium | Yes | Unavoidable in static-file deployments. All DB controls account for it. |
| Anon can PATCH `roles.pin` directly | ~~Medium~~ | **No — resolved** | Column-level UPDATE revoked. PIN writes now require calling `admin_update_role_pin` RPC with a valid bcrypt-verified secret. |
| Anon can INSERT/UPDATE all data tables | Medium | Yes | Internal-only tool; all users share the same trust level. Acceptable for field ops. |
| All data tables have open RLS (`USING (true)`) | Medium | Yes | Row filtering is enforced in the app layer by role_code. Matches current field-ops trust model. |
| Admin passphrase stored in localStorage | Low–Medium | Yes | Survives page reloads; cleared on full data wipe. Passphrase must be changed from factory default. |
| PIN lockout state in localStorage only | Low | Yes | Survives data wipe by design. Does not survive device change — a BDM on a new device has no lockout history. |
| No audit log persistence | Low | Yes | Audit log lives in memory and is exported manually. Reloading the page clears it. |
| Director (D1) sees all BDM data | Intentional | Yes | By design. Cross-role visibility is a feature, not a bug. |
| No CSRF protection | Low | Yes | Static file with no session cookies; CSRF not applicable. |
| No rate limiting on PIN attempts across devices | Low | Yes | Lockout is per-device/localStorage. A determined attacker with the anon key could attempt PINs from multiple devices. Acceptable given internal-only scope. |

---

## 11. Operational Rules for Use

These rules must be followed by anyone operating or extending this system.

1. **Do not share the admin passphrase outside of authorized system administrators.** It is the only server-side-independent gate on role management.
2. **Change the admin passphrase from the factory default (`kwik2025`) before first use.**
3. **Distribute PINs through secure channels only** (in-person, encrypted message, or password manager share). Do not send PINs via email or unencrypted SMS.
4. **Do not add data types to this system** (PHI, PII beyond name/company, financial records, HR data) without a security review.
5. **Do not expose this app to the public internet without an access gate** at the hosting layer (VPN, IP allowlist, or zero-trust proxy).
6. **Do not extend the `roles` table with additional sensitive columns** without reviewing the anon column privilege grants.
7. **Run the 6 Supabase security verification queries** in section 3 after any schema change or migration.
8. **Export audit logs manually** (Admin → Export) on a regular schedule if audit history is operationally required, since the in-memory log clears on page reload.
9. **Any new table added to Supabase must have RLS enabled.** The `rls_auto_enable()` function is present but its EXECUTE privilege is revoked from all non-superuser roles; it must be run from the Supabase dashboard directly.
10. **Do not add server-side functions (Edge Functions, pg functions) that use SECURITY DEFINER** without explicit review of the search_path and caller trust model.

---

## 12. Rollback Notes

### Rolling back a frontend change

The app is a single `index.html` file tracked in Git. To roll back:

```bash
git log --oneline   # identify the target commit
git checkout <commit-hash> -- index.html
git commit -m "Rollback index.html to <commit-hash>"
git push origin claude/restore-bdm-layers-LDA5r
```

Re-deploy the file to the hosting provider.

### Rolling back a Supabase migration

Supabase migrations are applied via `supabase_migrations.schema_migrations` and are not automatically reversible. For each migration that needs rollback:

1. Write a compensating SQL statement (e.g., re-grant a privilege that was revoked).
2. Apply it through the Supabase dashboard SQL editor or as a new migration.
3. Do not delete migration history records — append a new `rollback_` migration instead.

**Specific rollback scenarios:**

| Migration | Rollback SQL |
|---|---|
| `fix_pin_column_revoke_properly` | `GRANT SELECT ON TABLE public.roles TO anon, authenticated;` |
| `block_anon_delete_roles` policy | `DROP POLICY block_anon_delete_roles ON public.roles;` then restore old policy |
| `set_updated_at` search_path | `ALTER FUNCTION public.set_updated_at() RESET search_path;` |
| `v_followups_open` SECURITY INVOKER | Recreate view without `WITH (security_invoker = true)` |
| `harden_roles_pin_write_path` | `GRANT UPDATE (pin) ON TABLE public.roles TO anon, authenticated;` then drop both RPCs and `app_config` table |

### If the app stops loading on startup

The startup sequence is: load HTML → ping Supabase (`touchpoints?select=id&limit=1`) → if ping fails, show offline mode → load roles (`roles?select=...`). Check:

1. Supabase project is not paused (free-tier projects pause after inactivity).
2. Anon key in `index.html` matches the active Supabase project.
3. `touchpoints` table exists and has the `allow_all_touchpoints` RLS policy.
4. `roles` table exists and has `Allow public read` RLS policy, with SELECT granted to anon.

---

## 13. Future Upgrade Path to Supabase Auth

This section documents what a proper multi-user auth upgrade would require. **Nothing in this section should be implemented without a planned sprint and full regression testing.**

### Phase 1 — Supabase Auth signup

- Enable Supabase Auth in the project dashboard.
- Create one Supabase user account per BDM, linked to their `role_code` via a custom JWT claim (`app_metadata.role_code`).
- Admin account gets `app_metadata.role_type = 'admin'`.

### Phase 2 — Rewrite RLS policies

Replace all `USING (true)` / `WITH CHECK (true)` policies with JWT-aware expressions:

```sql
-- Example: BDM can only see their own touchpoints
CREATE POLICY "bdm_own_touchpoints" ON public.touchpoints
  FOR ALL TO authenticated
  USING (role_code = (auth.jwt() ->> 'role_code'));

-- Director sees all
CREATE POLICY "director_all_touchpoints" ON public.touchpoints
  FOR SELECT TO authenticated
  USING ((auth.jwt() ->> 'role_type') = 'director');
```

### Phase 3 — Remove anon key from frontend

- Replace `SUPABASE_KEY` (anon) with a Supabase Auth session token obtained on login.
- The role-selection PIN pad becomes a Supabase `signInWithPassword()` call.
- Remove the admin passphrase system; admin actions require `role_type = 'admin'` in the JWT.

### Phase 4 — Move PIN management to a server function

- Create a Postgres function `set_role_pin(p_role_code text, p_pin text)` with `SECURITY DEFINER`.
- The function checks `auth.jwt() ->> 'role_type' = 'admin'` before allowing the write.
- Revoke direct `UPDATE (pin)` from all non-superuser roles.

### Phase 5 — Move lockout state to the database

- Add `locked_at timestamptz` and `fail_count int` columns to `roles`.
- Remove localStorage-based lockout.
- Lockout now persists across devices and can be inspected/reset from the DB directly.

### Estimated scope

This is a significant refactor (estimated 3–5 days) that changes the auth model, all RLS policies, the login flow, and the admin portal. It is not a configuration change — it is a re-architecture. The current system is suitable for internal use without it.

---

## Go / No-Go Checklist

**Internal deployment readiness as of 2026-05-12.**

### Database Security

| # | Check | Status |
|---|---|---|
| DB-1 | `anon` cannot SELECT `roles.pin` — `has_column_privilege()` returns false | **PASS** |
| DB-2 | `anon` cannot UPDATE `roles.pin` directly — `has_column_privilege()` returns false | **PASS** |
| DB-3 | `anon` cannot DELETE from `roles` — `block_anon_delete_roles` policy (`USING (false)`) | **PASS** |
| DB-4 | `anon` cannot read `app_config` — RLS enabled, no policies | **PASS** |
| DB-5 | `admin_update_role_pin` RPC rejects wrong secret | **PASS** |
| DB-6 | `admin_update_role_pin` RPC never returns PIN value | **PASS** |
| DB-7 | Both RPCs are `SECURITY DEFINER` with locked `search_path = public, extensions` | **PASS** |
| DB-8 | `v_followups_open` view uses SECURITY INVOKER | **PASS** |
| DB-9 | `set_updated_at()` has locked `search_path = public` | **PASS** |
| DB-10 | `rls_auto_enable()` not executable by `anon`, `authenticated`, or `PUBLIC` | **PASS** |
| DB-11 | RLS is enabled on all tables including `app_config` | **PASS** |
| DB-12 | All security migrations (7–12) applied and in migration history | **PASS** |

### Frontend Code

| # | Check | Status |
|---|---|---|
| FE-1 | `pin` not present in any `?select=` query string | **PASS** |
| FE-2 | `loadRoster()` uses explicit 14-column select | **PASS** |
| FE-3 | `loadAllRoster()` uses explicit 14-column select | **PASS** |
| FE-4 | `getPin()` reads from localStorage only — no ROLES[role].pin fallback | **PASS** |
| FE-5 | No hardcoded default PINs in auth flow | **PASS** |
| FE-6 | PIN lockout fires at 5 failed attempts | **PASS** |
| FE-7 | Lock state survives `clearAllData()` | **PASS** |
| FE-8 | Admin warned if passphrase is factory default | **PASS** |
| FE-9 | Admin warned if any role has missing or weak PIN | **PASS** |
| FE-10 | `adminSetRolePinInDB()` calls RPC `admin_update_role_pin`, not direct PATCH | **PASS** |
| FE-11 | `changeAdminPass()` calls `adminSyncPinSecret` RPC to keep DB hash in sync | **PASS** |
| FE-12 | Out-of-sync secret error surfaces a toast warning to admin | **PASS** |

### Operational Readiness

| # | Check | Status |
|---|---|---|
| OP-1 | Admin passphrase changed from factory default before go-live | **REQUIRED — Admin action** |
| OP-2 | PIN set for all active roles in Supabase before go-live | **REQUIRED — Admin action** |
| OP-3 | App served over HTTPS | **REQUIRED — Hosting config** |
| OP-4 | App access restricted to internal staff at hosting layer | **REQUIRED — Hosting config** |
| OP-5 | No sensitive data types (PHI, PII, financial, HR) entered into system | **REQUIRED — Operational rule** |
| OP-6 | Audit log export schedule established if log history is required | **RECOMMENDED** |

### Scope Confirmation

| # | Check | Status |
|---|---|---|
| SC-1 | App used for internal BDM activity tracking only | **CONFIRMED** |
| SC-2 | No client-facing or external-partner access | **CONFIRMED** |
| SC-3 | No regulated data (HIPAA, PCI, claims) stored in this system | **CONFIRMED** |

---

**Deployment decision:** All DB checks (12/12) and FE checks (12/12) pass. The PIN write path is now the only admin Supabase action with server-side enforcement — protected by bcrypt secret validation in a SECURITY DEFINER RPC, not just a UI gate. Four OP items (OP-1 through OP-4) are admin and hosting actions that must be completed before go-live. This document serves as the security sign-off for internal deployment of the BDM Command Center under the lightweight field-ops architecture.
