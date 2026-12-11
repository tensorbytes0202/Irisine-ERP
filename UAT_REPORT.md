# UAT + Security report (2026-11-26)

Tested on an isolated MySQL (docker `irisine-uat`, port 3399). Your dev DB (`mis_ilsms`, 3308) was only read, never written.

## Result
| Check | Result |
|---|---|
| API e2e (63 suites / 578 tests) | all pass after patches (first run: 328 failed) |
| API unit tests | 82/82 |
| Web unit tests | 41/41 |
| Web `tsc` + `next build` (type-check now ON) | pass (was hiding 13 type errors) |
| Security probe (4 portals, JWT forgery, tenant isolation, IDOR, escalation, injection, brute force) | pass |
| UI sweep (Super Admin ~80 pages, Faculty 40, Student 31) | no crashes; broken API calls fixed |

## Code patched
**Security**
- Security headers (API + web), `X-Powered-By` removed.
- API refuses to boot in production with weak/short `JWT_SECRET`, localhost/`*` CORS, default MinIO key, or `ALLOW_SIGNUP=true` (`src/common/security.ts`).
- Swagger off in production (`ENABLE_SWAGGER=true` to override).
- Login: unknown email now costs the same time as a wrong password (no email enumeration by timing).
- Upload: 200 MB cap (was 2 GB held in memory = easy DoS), content-signature check, server-decided MIME type.
- Survey / discussion / academic-transition: `createdBy`, `authorId`, `schoolId` now always come from the token, never the request body.
- Prisma validation errors -> 400 (no more 500 + no schema details leaked).

**Functional bugs found by UAT**
- Survey creation from the UI always failed (`req.user.userId` is undefined, token has `sub`).
- Academic-year "initiate transition" had the same bug.
- Parent portal page called 3 endpoints that do not exist; now uses `/parent-portal/overview`.
- Student portal: Feedback (teacher list) and Leaves list were blocked with 403; now allowed, scoped to the student's own records.
- Teacher dashboard called 4 non-existent endpoints; now uses `/dashboard/teacher-stats`.
- `GET /rooms/available` without params crashed (500); now 400.
- Added public `GET /api/v1/status` (liveness + DB ping) for the load balancer.
- Seed now grants all modules + creates demo student/parent (`student@irisine.demo`, `parent@irisine.demo`).

## DATABASE issues (fix before deploy)
1. **Manual SQL migrations are not applied by Prisma.** Apply on the production DB, in order, before deploying this code:
   `prisma/sql/2026-11-23_email_verified_and_payments.sql`, `2026-11-25_multi_tenant_platform.sql`, `2026-11-26_admission_number_per_school.sql`.
   If the last one is missing, creating/listing students fails with 500 (`students.schoolId` unknown).
   Verify: `SELECT COUNT(*) FROM students WHERE schoolId IS NULL;` must be 0 and `SHOW INDEX FROM students;` must list `students_schoolId_admissionNo_key`.
2. **Module grants.** A new school has no modules until IT Admin grants them (`school_features`); every gated API answers 403 `FEATURE_NOT_ENABLED` otherwise. Existing production schools: check `SELECT schoolId, COUNT(*) FROM school_features GROUP BY schoolId;`.
3. `students.schoolId` is nullable (legacy rows). Backfill then consider NOT NULL.
4. Dev DB `mis_ilsms` vs `schema.prisma`: diff is empty (in sync). Production DB was not accessible: run
   `npx prisma migrate diff --from-url "<PROD_URL>" --to-schema-datamodel prisma/schema.prisma --script` and apply what it prints.

## Deploy checklist
- [ ] `.env` prod: `NODE_ENV=production`, random `JWT_SECRET` (>=32 chars), `CORS_ORIGIN=https://your-site`, real `S3_*` keys, `ALLOW_SIGNUP=false`, `TRUST_PROXY=1` (behind nginx/LB), SMTP or `RESEND_API_KEY` (without it invite links are only shown to the admin).
- [ ] Build clean: `rm -rf dist tsconfig.build.tsbuildinfo && npx nest build` (stale incremental build gave "Cannot find module" twice).
- [ ] MinIO container `mis-minio` is crash-looping locally -> uploads fail until storage is up (API logs "Failed to ensure bucket").
- [ ] Health check URL: `/api/v1/status`.

## Not done / needs your decision
- `npm audit`: 20 left (2 critical: `next`, `proxy-addr`), all need major upgrades (next 16, nest 12, nodemailer 10, minio 7). Safe ones were applied. Plan a separate upgrade + regression run.
- Tokens are stored in `localStorage` and access token lasts 7 days with no refresh flow in the web app. An XSS bug would expose sessions. Moving to httpOnly cookies + 15-min access token is a bigger change.
- Throttling covers auth + payments only; add a global limit at nginx/LB.
- Student-create 500 you reported: could not reproduce (API and UI both give 201 on current code). Send the API error line to pin it down.
