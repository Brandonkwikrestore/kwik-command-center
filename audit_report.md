# Command Center Frontend Audit (Pre-Implementation)

Date: 2026-05-04
Repo: `smkwik-command-center`

## 1) Active frontend base selected

**Selected base:** `index.html`

### Why
- It is the only Command Center shell present in this repository (no `KWIK-Command-Center.html` variants were found).
- It already wires the known Google Sheet ID (`1tUrg2o6FxJKLlvo5MN_B32Nzoq24pWQW6fS6bDksvqw`) and has active runtime state/config around that ID.
- It already contains role segmentation for Brandon (B1 / Illinois), Ben (B2 / Wisconsin), and Director (D1 / all territories).
- It already links and launches the support/training assets the team wants retained.

## 2) Files to preserve

### Primary base (preserve as implementation target)
- `index.html`

### Linked support resources (keep as external linked docs)
- `dashboard-training.html`
- `territory-playbook.html`
- `bdm-ops-guide.html`
- `sales-navigator-bdm-guide.html`
- `partner-positioning.html`

## 3) Files to archive

- **None right now inside this repo, pending discovery of missing files.**
- The two expected `KWIK-Command-Center.html` files are **not present** in this checkout, so they cannot be compared or archived yet.
- Recommendation: once those files are located (Drive/export/local copy), archive only after a structural diff confirms `index.html` fully supersedes them.

## 4) Modules to add (on top of selected base; no rebuild)

Add the following as **new views/components inside `index.html` existing nav/layout system**:
1. Neglect Queue
2. Pipeline Board
3. BDM Route Map
4. Admin Control
5. Director View

## 5) Data connection assumptions

1. Existing primary data architecture in `index.html` is hybrid:
   - Google Sheet ID reference is present.
   - Supabase REST is already configured and used for operational reads/writes.
2. New modules should consume existing in-app entities first (touchpoints, follow-ups, pipeline-related records, roster, alerts) rather than introducing a second parallel datastore.
3. Territory filtering should follow current role model:
   - B1: Illinois only (Brandon Bynum)
   - B2: Wisconsin only (Ben Krejcarek)
   - D1: both territories (Director)
4. Neglect and stall rules should be implemented as computed status logic over date fields, not duplicate persisted states unless required for audit trail.

## 6) Risks before implementation

1. **Missing baseline files risk:** cannot complete requested “both KWIK files” comparison because those files are absent in this repo snapshot.
2. **Data model ambiguity risk:** neglect tiers (T1/T2/T3) require each account/opportunity to have an authoritative tier value; if absent/inconsistent, queue results may be unreliable.
3. **Timestamp quality risk:** stalled pipeline logic (>7 days no update) depends on trusted `last_updated` fields; inconsistent write paths can produce false positives.
4. **Dual-source drift risk:** sheet + Supabase may diverge if both are treated as write targets. Must define one source of truth per module.
5. **Role leakage risk:** director and admin panels already exist in base. New modules must enforce role-scoped filtering and visibility to prevent cross-territory leakage for B1/B2.
6. **UI clutter risk:** sidebar already dense; adding five modules without grouping or progressive disclosure may degrade usability.

## 7) Pre-build recommendation

Proceed by extending `index.html` as the active base, preserving linked support docs, and implementing each requested module behind existing role-aware navigation and data services.
