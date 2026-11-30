# TAMMEM frontend/backend integration status

This is a working integration branch, not a release. It keeps the supplied React app under `frontend/` and adds session-authenticated Django endpoints. No changes were pushed, merged, or deployed.

## Connected in this branch

- Django session login/logout and session lookup, with CSRF initialization.
- Sign-up with inactive-until-verified accounts and a rate-limited development-console OTP. The 6-digit code is hashed in the database, expires after 10 minutes, allows at most 5 attempts and 5 resends, and is printed only when `DEBUG=True` and `PHONE_OTP_BACKEND=console`. No SMS is sent.
- Owner-scoped business list, create, and detail endpoints. The React Businesses page and dashboard business switcher use the API unless an explicit demo query is selected.
- The questionnaire now reads the active backend questions and options for a business, autosaves typed answers, and refreshes server-side visibility after each answer. New businesses receive a draft profile with unknown e-commerce, employee, and manufacturer flags left null.
- Questions that need an option catalog with no active options are marked incomplete in the response and form. For non-pilot scenarios, gaps remain in Q004, Q009, Q011, Q021, Q024, Q061, and Q093. Submission cannot complete while a required incomplete question is visible.
- The cafe pilot supports one primary activity, Standard & Specialty Cafe (CAFE_A), and the currently loaded location Dammam. Q019/Q036 options are seeded from those existing records. Visibility rules limit branch, multi-activity, and professional-only questions to those scenarios; this does not add broader activity or location catalogs.
- Saved pathway read/generation and pathway-step progress endpoints. They use the existing pathway generator/persistence services, enforce business ownership, and reject starting/completing a step while saved prerequisites are incomplete.
- Dashboard reads for license records and renewal events, user-created calendar event CRUD, license expiry updates, and each license's reminder preference.
- License-linked renewal events are omitted from the independent deadline list; the calendar reads their dates from the license record, so the same expiry is displayed once.
- Regulatory Updates remain hidden. Unread updates do not contribute to dashboard alert totals or Next Best Action ranking.
- A missing expiry date is represented in the frontend as “date not provided,” not as a valid or expired license.

## Backend changes

Migrations `0041_licenserecord_reminder_enabled_usercalendarevent.py`, `0042_phoneverificationchallenge_usercontact.py`, and `0043_alter_businessprofile_has_ecommerce_and_more.py` add the per-license reminder preference, personal calendar-event table, verified phone contact, expiring hashed OTP challenge, and nullable profile flags for unanswered questions. They were applied to the populated local development database on 2026-11-14 after creating and validating a fresh PostgreSQL dump. The timeline backfill was not run. Migration 0044 adds the cafe pilot question options and visibility rules; it was applied after a fresh validated backup.

New routes:

- `GET /api/auth/csrf/`
- `GET /api/auth/session/`
- `POST /api/auth/login/`
- `POST /api/auth/logout/`
- `POST /api/auth/register/`
- `POST /api/auth/phone-otp/verify/`
- `POST /api/auth/phone-otp/resend/`
- `GET|POST /api/businesses/`
- `GET /api/businesses/{id}/`
- `GET|PUT /api/businesses/{id}/questionnaire/`
- `GET|POST /api/businesses/{id}/pathway/`
- `PATCH /api/businesses/{id}/pathway-steps/{step_id}/`
- `PATCH /api/licenses/{license_id}/`
- `GET|POST /api/businesses/{id}/calendar-events/`
- `PATCH|DELETE /api/businesses/{id}/calendar-events/{event_id}/`

Existing license, compliance-calendar, monitoring, document, reminder, and timeline endpoints remain in `config/urls.py`.

## Not connected yet

- Real SMS delivery. The development console OTP is explicitly local-only. A production SMS provider and delivery-failure handling are still required; outside the configured debug console, registration returns a service-unavailable response and creates no user.
- Completion of all required questionnaire fields. The API uses backend question and option codes. The current catalog lacks options for Q004 (country), Q009 (legal/company form), Q011 (country), Q019/Q021 (official activities), Q024 (profession), Q036 (region/city/district), Q061 (product/activity classification), and Q093 (special zone). These are explicitly reported as incomplete and are not guessed. Until those catalogs are supplied, a user may save available answers but cannot complete the required form or generate a pathway from it.
- Completing the activity/location profile from the questionnaire. The current question catalog does not expose usable Q019 or Q036 selectors, and the active Location catalog contains only Dammam. The Activity and Location foreign keys remain unset by questionnaire answers until those catalogs are made selectable.
- Account settings, phone updates, password change, account deletion, business-profile editing, file upload UI, and calendar/document linking beyond the existing backend services.
- A full live dashboard demo requires a business marked established by completed pathway progress and actual license records. Empty or draft businesses stay in the draft/pathway flow.
- Government service instructions, checklists, platform details, legal-entity display, and renewal links are not inferred from the frontend mocks. The backend response leaves unverified details blank; service-level official URLs are used only when present in the backend catalog.

## Running locally

1. Configure PostgreSQL and the Django environment variables already used by `config/settings.py`. This workspace's ignored `.env` has local-only `DJANGO_DEBUG=True` and a generated `DJANGO_SECRET_KEY`; those values are not committed. For local-only OTP, use `PHONE_OTP_BACKEND=console`; the verification code appears in the Django server terminal. In deployment, set `DJANGO_DEBUG=False`, provide a strong private `DJANGO_SECRET_KEY`, configure `DJANGO_ALLOWED_HOSTS`, and set `CSRF_TRUSTED_ORIGINS` to the exact frontend origin(s). A local CSRF default permits Vite at `localhost:5173` and `127.0.0.1:5173`.
2. This workspace's populated development database is migrated through 0043. For another database, review its pending migrations and take a fresh backup before applying them with `python manage.py migrate`.
3. Start Django with `python manage.py runserver`.
4. In `frontend/`, install the lockfile dependencies with `npm ci`, then start the UI with `npm run dev`. Vite proxies `/api` to `http://127.0.0.1:8000`; override this with `DJANGO_ORIGIN` if needed.
5. Open `/questionnaire` to create a named business draft, or `/questionnaire?business={id}` to continue one. `/questionnaire?demo=sample` and `/businesses/12/pathway?demo=sample` remain illustrative previews; demo records are not server data and demo pathway progress writes are disabled.

## Validation performed

- `python manage.py check`: passed after the questionnaire API changes.
- `python manage.py makemigrations --check --dry-run`: no changes detected after generating migration 0043.
- Migrations 0041-0044 applied successfully. A read-only API request returned HTTP 200, and a rollback-only scenario check selected CAFE_A/Dammam with no missing option catalogs in the visible form.
- The existing 177-test result was recorded before the questionnaire API changes; tests have not been rerun for this questionnaire update.
- `python manage.py test core`: **177 tests passed** using Django's disposable test database. The populated development database was not used by this test run.
- Frontend build, lint, and Node tests were not run because Node.js/npm are not available in this environment.

## Key implementation files

- React app: `frontend/src/services/apiClient.js`, `authService.js`, `businessService.js`, `dashboardService.js`, `establishmentService.js`, `frontend/src/components/layout/AppLayout.jsx`, and `frontend/src/pages/dashboard/`.
- Django API: `core/api_views.py`, existing monitoring views in `core/views.py`, route declarations in `config/urls.py`.
- Data changes: `core/models.py`, `core/migrations/0041_licenserecord_reminder_enabled_usercalendarevent.py`.
- Coverage: `core/test_frontend_api.py`; existing dashboard logic tests were updated for the regulatory-update product rule and missing-expiry display.
