# FirstGear Demo Data & Rehearsal (WP12)

This folder holds everything needed to populate a **demo database** through the real REST API, spread activity across the last 30 days for dashboard charts, and rehearse the 6 demo stories from `README.md` section 2.2.

> **WARNING:** Never run `spread_demo_dates.sql` against a real school database. It rewrites timestamps and rebuilds 30-day summary rows strictly for demos.

## Files

| File | Purpose |
|---|---|
| `load_demo_data.py` | Python 3 (stdlib-only) loader calling real HTTP endpoints so every domain event fires: settings, 40 open/follow-up/lost enquiries, 60 learners converted + documents + enrolments + signed forms + GST invoices + payments + gov fees + RTO tests, fleet fuel/services/usage/breakdowns/fines, operating expenses. Auto-detects Training (`/api/v1/instructors`) and seeds 10 instructors when WP5 is merged. |
| `spread_demo_dates.sql` | Demo-DB-only SQL script spreading records across `CURRENT_DATE - 29 .. CURRENT_DATE`, recomputing overdue amounts, and rebuilding `finance.daily_summary` & `finance.daily_course_summary` — including non-money counts (`enquiries`, `enquiries_converted`, `enrolments`, `breakdowns`, `first_tests_taken`, `first_tests_passed`, `lessons_completed`) omitted by `SummaryReconciliationService` (M34). |
| `rehearse_demo.sh` | Smoke-check script verifying health, core demo endpoints, all 4 report export formats (`json`, `pdf`, `xlsx`, `csv`), and probing known gaps (`X1`–`X3`, `T0`). |

## Quick Run (Test Tokens, No `auth-service`)

Start PostgreSQL 18 and `driving-school` as in root `README.md` section 5.2 (using free ports such as `5434` and `8090`).

```bash
# 1. Load demo data strictly through the API
python3 demo/load_demo_data.py \
  --base-url http://localhost:8090 \
  --secret-file /tmp/fg-secret

# 2. Spread timestamps over the last 30 days (DEMO DB ONLY)
psql "postgresql://postgres:devpass@127.0.0.1:5434/driving_school" -f demo/spread_demo_dates.sql

# 3. Verify endpoints and report exports
chmod +x demo/rehearse_demo.sh
BASE_URL=http://localhost:8090 SECRET_FILE=/tmp/fg-secret ./demo/rehearse_demo.sh
```

Restart `driving-school` and run step 3 again to confirm persistence and clean startup.

## Rehearsal Checklist (6 Stories from `README.md` §2.2)

1. **A nervous beginner calls** — create enquiry → follow-up → convert without retyping → upload & verify docs → send form → sign publicly on phone → invoice issued. *(Gap on current `main`: trial booking returns `501` until WP5 merges.)*
2. **The 7 AM rush** — *(Blocked on current `main`: requires Training module WP5 — instructors, shifts, free slots, booking, countdown, sick leave.)*
3. **Clutch, brake and the hill start** — *(Blocked on current `main`: requires Training progress module WP6 — lesson notes, skills, theory/simulator, mock tests.)*
4. **From learner's licence to test day** — record `LL_ISSUED` → 30-day wait / 6-month expiry enforcement → book RTO driving test → add gov fee → record result → review & next-course offer. *(Gap on current `main`: test-day car reservation returns `held=false` until WP5 merges.)*
5. **"Car 7 won't start!"** — fuel logs, papers, service, breakdown report (idempotent), resolve with repair cost, fine tracing against usage logs, fleet costs. *(Gap on current `main`: moving booked lessons waits for WP5.)*
6. **The owner at month end** — dashboard (today/week/month), income/dues/GST, operating expenses, reports in JSON/PDF/XLSX/CSV, expiring public share link. *(Gap on current `main`: payroll stays empty without closed lessons from WP5; GST rounding M1/M2 & staff salary leak M5 wait for WP4.)*

## DB1 & DB2 Notes

- **DB1 (`out-of-order: true` in `application.yml`):** Must stay `true` until `V4__training.sql` (WP5) is merged and every existing DB has migrated past V4. WP12 does not own `application.yml`; flipping it back to `false` is logged as a post-merge request to WP1/coordinator.
- **DB2 (seed vehicles in `V3__fleet.sql`):** `V3__fleet.sql` is never edited (README §11.4). All new demo data lives strictly in `demo/**` outside Flyway migrations.
