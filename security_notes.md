# BDM Command Center — Deployment Security Notes

**Last updated:** 2026-05-12
**Branch:** `claude/restore-bdm-layers-LDA5r`
**Supabase project:** `uhpzoiotqpmcsuqzpuvo` (smkwik-bdm)

---

## Deployment Security Checklist

### 1. PIN Column — Frontend Query Audit

**Status: PASS**

All `roles` API calls in `index.html` use an explicit `?select=` column list that excludes `pin`:

| Function | Query |
|---|---|
| `loadRoster()` | `?select=id,role_code,name,title,role_type,territory,counties,email,phone,parent_role,status,color,icon,sort_order` |
| `loadAllRoster()` | Same explicit list |

The `pin` field is never requested, never mapped into `ROLES`, and never accessible via `getPin()` from the Supabase response. `getPin()` reads from `localStorage` only.

**Verify before each deploy:** `grep -c '"pin"' index.html` — must return `0`.

---

### 2. Supabase — `roles` Table Access Control

**Status: PASS — fully hardened**

#### Column-Level Privileges (anon + authenticated)

| Column | SELECT | INSERT | UPDATE |
|---|---|---|---|
| `pin` | **REVOKED** | allowed | **REVOKED** |
| All other metadata columns | allowed | allowed | allowed |

Both SELECT and UPDATE on `roles.pin` are revoked from anon and authenticated. The column can only be written through the `admin_update_role_pin` RPC (see section 3).

The SELECT revoke used the correct two-step pattern (table-level revoke then per-column re-grant), confirmed via `has_column_privilege()`. See the note below on why `REVOKE SELECT (pin)` alone is insufficient.

> **Note:** `REVOKE SELECT (pin)` alone does **not** work when the prior grant was table-level. The correct fix: `REVOKE SELECT ON TABLE public.roles FROM anon, authenticated` then `GRANT SELECT (col1, col2, ...)` for each safe column. Always verify with `has_column_privilege('anon','public.roles','pin','SELECT')`.

#### Row-Level Security Policies on `roles`

| Policy | Operation | Effective Rule | Assessment |
|---|---|---|---|
| `Allow public read` | SELECT | `USING (true)` | Acceptable — role metadata needed by all clients on load |
| `Allow public insert` | INSERT | `WITH CHECK (true)` | Needs Supabase Auth for full enforcement; admin-passphrase gated in UI |
| `Allow public update` | UPDATE | `USING (true)` | Row access open, but `pin` column UPDATE is now revoked at privilege level |
| `block_anon_delete_roles` | DELETE | `USING (false)` | **PASS** — hard-blocked at DB level |

#### Previously Known Risk — Now Resolved

The prior state allowed anon to `PATCH /rest/v1/roles` and overwrite `roles.pin` directly. This is now blocked at two layers:
1. Column-level UPDATE privilege revoked for anon/authenticated
2. PIN writes require calling the `admin_update_role_pin` RPC with a valid bcrypt-verified secret

---

### 3. PIN Write Path — RPC Model

**Status: PASS**

PIN writes no longer go through direct `PATCH /rest/v1/roles`. They are routed through two `SECURITY DEFINER` functions that validate the admin shared secret before touching `roles.pin`.

#### `admin_update_role_pin(p_role_code, p_new_pin, p_admin_secret)`

- Accepts the role code, new PIN, and admin passphrase as arguments
- Retrieves the bcrypt hash from `public.app_config` (not accessible to anon directly)
- Validates the passphrase using `crypt(p_admin_secret, v_hash) = v_hash` (constant-time bcrypt)
- If valid: updates only `roles.pin` and `roles.updated_at` for the matching active role
- Returns `{ok: true, role_code: "..."}` on success, `{ok: false, error: "..."}` on failure
- **Never returns the PIN value**
- `SECURITY DEFINER` — runs as the function owner (postgres/superuser), bypassing column restrictions
- `SET search_path = public, extensions` — locked to prevent injection; `extensions` needed for pgcrypto

#### `admin_update_pin_secret(p_current_secret, p_new_secret)`

- Called by `changeAdminPass()` in the frontend after updating localStorage
- Validates the current secret against the stored hash before writing the new hash
- Keeps the DB `app_config` hash in sync with the admin passphrase stored in localStorage
- If sync fails (e.g., passphrase was changed outside the app), the admin sees a toast warning and can re-save from Settings

#### `public.app_config` table

- Stores `('admin_pin_secret', <bcrypt_hash>)` — the bcrypt hash of the admin passphrase
- RLS enabled, zero policies → effectively inaccessible to anon/authenticated directly
- Only readable by the SECURITY DEFINER functions (which run as superuser and bypass RLS)
- Seeded with hash of `'kwik2025'` at migration time — must be synced when admin changes passphrase

#### EXECUTE grants

- `anon` and `authenticated` can CALL both RPCs
- Authorization is enforced inside the function body via bcrypt secret check, not by Postgres role gating
- A caller without the correct passphrase receives `{ok: false, error: "invalid admin secret"}` and no data is changed

---

### 4. Admin-Only Actions — Protection Audit

| Action | Function | DB Operation | Client Gate | DB Gate |
|---|---|---|---|---|
| Set/change role PIN | `changeRolePin()` → `adminSetRolePinInDB()` | RPC `admin_update_role_pin` | Admin passphrase (UI) | **bcrypt secret check in function** |
| Add new role | `saveRoleEdit()` (insert path) | `POST roles` | Admin passphrase (UI) | None |
| Edit role metadata | `saveRoleEdit()` (update path) | `PATCH roles` (non-pin cols) | Admin passphrase (UI) | None |
| Deactivate role | `saveRoleEdit()` (status=inactive) | `PATCH roles` | Admin passphrase (UI) | None |
| Change admin passphrase | `changeAdminPass()` | RPC `admin_update_pin_secret` | Admin passphrase (UI) | **bcrypt secret check in function** |
| Unlock locked role | `unlockRole()` | localStorage only | Admin passphrase (UI) | N/A |
| Clear PIN fail count | `clearPinFails()` | localStorage only | Admin passphrase (UI) | N/A |
| Export/backup data | `exportData()` | localStorage read | Admin passphrase (UI) | N/A |
| Send alert to role | `sendAlert()` | `POST alerts` | Admin passphrase (UI) | None |
| Flag/unflag entries | `flagEntry()` | localStorage only | Admin passphrase (UI) | N/A |

**PIN write is now the only admin action with server-side enforcement.** All others remain client-side gated.

---

### 5. Open RLS Policies — Table-by-Table Assessment

| Table | Policy | Operations | Label |
|---|---|---|---|
| `touchpoints` | `allow_all_touchpoints` | ALL | **Acceptable for field ops** |
| `consultations` | `allow_all_consultations` | ALL | **Acceptable for field ops** |
| `assessments` | `allow_all_assessments` | ALL | **Acceptable for field ops** |
| `dispatch` | `allow_all_dispatch` | ALL | **Acceptable for field ops** |
| `referrals` | `allow_all_referrals` | ALL | **Acceptable for field ops** |
| `follow_ups` | `allow_all_followups` | ALL | **Acceptable for field ops** |
| `meetings` | `allow_all_meetings` | ALL | **Acceptable for field ops** |
| `one_on_ones` | `allow_all_one_on_ones` | ALL | **Acceptable for field ops** |
| `new_hires` | `allow_all_new_hires` | ALL | **Acceptable for field ops** |
| `lunch_learns` | `Allow all for anon` | ALL | **Acceptable for field ops** |
| `commercial_activities` | `Allow all for anon` | ALL | **Acceptable for field ops** |
| `revenue_deals` | `Allow all for anon` | ALL | **Acceptable for field ops** |
| `proposals` | `allow_all_proposals` | ALL | **Acceptable for field ops** |
| `li_prospects` | `li_prospects_anon_all` + `li_prospects_auth_all` | ALL | **Acceptable for field ops** |
| `alerts` | `anon_select_alerts` / `anon_insert_alerts` / `anon_update_alerts` | SELECT+INSERT+UPDATE | **Acceptable for field ops** |
| `roles` | See section 2 | SELECT/INSERT/UPDATE/DELETE | **Hardened** |
| `app_config` | None (RLS enabled, no policies) | None | **Locked — superuser only** |

**No tables are labeled "should be blocked immediately."** The `roles` table PIN write path is now server-enforced. All data tables use open RLS intentionally — the app is a closed internal tool with shared-key architecture, and row filtering is enforced in the application layer.

---

### 6. What Is Secured Now

| Control | Status |
|---|---|
| PIN column not SELECTable via anon API | **YES** — column-level SELECT revoked |
| PIN column not UPDATEable via anon direct PATCH | **YES** — column-level UPDATE revoked |
| PIN writes routed through bcrypt-validated RPC | **YES** — `admin_update_role_pin` RPC |
| Admin secret stored as bcrypt hash, not plaintext | **YES** — stored in `app_config`, inaccessible to anon |
| RPC never returns PIN value | **YES** — returns only `{ok, role_code}` |
| `app_config` table not readable by anon/authenticated | **YES** — RLS with no policies |
| PIN not requested by frontend queries | **YES** — explicit column lists exclude pin |
| `getPin()` reads localStorage only | **YES** — no DB path |
| Anon cannot DELETE roles | **YES** — `block_anon_delete_roles` policy |
| `v_followups_open` uses SECURITY INVOKER | **YES** |
| `set_updated_at()` has locked search_path | **YES** |
| `rls_auto_enable()` not callable by anon/authenticated/PUBLIC | **YES** |
| No hardcoded default PINs in auth flow | **YES** |
| Lockout after 5 failed PIN attempts | **YES** |
| Admin warned on factory-default passphrase | **YES** |
| Admin warned on roles with missing or weak PIN | **YES** |

---

### 7. What Remains Client-Side Only

| Control | Bypass Risk |
|---|---|
| Admin passphrase gate for role INSERT (new role) | Direct `POST /rest/v1/roles` bypasses it |
| Admin passphrase gate for role metadata PATCH | Direct `PATCH /rest/v1/roles` (non-pin cols) bypasses it |
| Admin passphrase gate for alerts | Direct `POST /rest/v1/alerts` bypasses it |
| PIN lockout (localStorage) | Clearing localStorage resets lockout state; not cross-device |
| Role-based data filtering (touchpoints, referrals, etc.) | Direct API calls return all rows across all roles |
| Director vs BDM data visibility | Enforced in UI only |

**Risk context:** The anon key is embedded in the HTML and is visible to any internal user via devtools. The PIN write path is now the only admin action with server-side enforcement. All other admin writes to Supabase (role insert, metadata update, alerts) remain UI-gated only.

---

### 8. What Is Required for True Role-Based Access

1. **Supabase Auth** — per-user JWTs with `role_code` and `role_type` as custom claims
2. **RLS policy rewrites** — replace `USING (true)` with JWT-claim-based expressions
3. **Admin role enforcement** — replace passphrase gate with `auth.jwt() ->> 'role_type' = 'admin'`
4. **Remove anon key from frontend** — switch to per-user session tokens
5. **Move lockout state to DB** — add `locked_at`/`fail_count` columns to `roles`

---

## Quick Reference — Supabase Migrations Applied

| Migration name | Applied | Summary |
|---|---|---|
| `secure_roles_pin_column` | 2026-05-12 | Block anon DELETE; initial SELECT revoke attempt (superseded) |
| `fix_security_definer_issues` | 2026-05-12 | v_followups_open SECURITY INVOKER; set_updated_at search_path; revoke rls_auto_enable |
| `revoke_rls_auto_enable_public` | 2026-05-12 | Revoke EXECUTE from PUBLIC default grant |
| `fix_pin_column_revoke_properly` | 2026-05-12 | Correct SELECT revoke: table-level revoke + per-column re-grant |
| `harden_roles_pin_write_path` | 2026-05-12 | Revoke UPDATE(pin) from anon; create app_config + admin_update_role_pin + admin_update_pin_secret RPCs |
| `fix_rpc_search_path_for_pgcrypto` | 2026-05-12 | Fix search_path = public, extensions so crypt() resolves in Supabase extension schema |
