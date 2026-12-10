# Library Management System - Project Guide

This document is the handoff brief for developers and AI assistants working on
this project. It describes the implemented application, its boundaries, the
responsibility of maintained files, and important setup constraints. Treat the
source code and current database schema as authoritative if they differ from
this guide.

> **Sensitive configuration:** `library-management-system-backend/.env` is a
> local secrets/configuration file. Its contents are intentionally not included
> here. Do not copy it into prompts, documentation, screenshots, issue reports,
> or source control. Use `.env.example` as the safe template and share only
> redacted configuration when diagnosing setup.

## 1. Project at a glance

The repository contains two applications:

- **Frontend:** `library-management-frontend/` - a standalone React 19 single
  page application, built and served by Vite. It provides the member and admin
  workspace.
- **Backend:** `library-management-system-backend/` - a Laravel 13 / PHP 8.3
  JSON API. It owns authentication, authorization, validation, database
  operations, circulation rules, fines, payments, and report data.

The frontend calls the backend under `/api`. The frontend does not contain its
own database or persistent business rules; access control and critical
circulation/payment invariants are enforced by the API as well as reflected in
the UI.

### Main technology

| Area | Technology |
| --- | --- |
| UI | React, React Router, Axios, Lucide icons, Recharts |
| Build and CSS | Vite, Tailwind CSS |
| API | Laravel, PHP, Eloquent ORM |
| Authentication | Laravel web session cookie and CSRF token |
| Database | Laravel-configured SQL database; SQLite is the default in the
  checked-in config |
| Tests | Node's built-in test runner for frontend CSV utilities; PHPUnit /
  Laravel feature tests for backend |

## 2. Functional overview

### Accounts and access

- Members can self-register with personal/contact details, CNIC information,
  addresses, and a password. Registration always creates a normal `user`
  account; the client cannot choose an admin role.
- Book titles, publisher names, author/category names, and person names accept
  English letters (A-Z) with spaces between words only. The same rule is
  enforced in React and Laravel on create and update; addresses, descriptions,
  identifiers, and other non-name fields retain their existing validation.
- Province, division, district, and tehsil are no longer part of member
  registration, member administration, or the API. Their legacy database
  columns remain nullable so existing values are preserved without being
  required for new or updated members.
- Users and the separate `admins` table both authenticate through the same
  login endpoint. The API reports a normalized UI role (`member` or `admin`)
  and also an `account_type` distinguishing a `users` row from an `admins` row.
- Sessions are established in Laravel's session store. The browser sends the
  session cookie with API calls; write requests obtain and send a CSRF token.
- Users can update their profile and password. Logout invalidates the session.
- Login attempts are rate limited by normalized email and IP. Activity and
  authentication events are logged without logging passwords or request
  bodies.

### Catalogue

- Browse books with category, author, total-copy, and available-copy details.
- Inspect an individual book and its copies.
- Admins can create, edit, and delete books; manage categories and authors; and
  associate multiple authors with a book.
- Admins manage individual book copies by accession number and status
  (`available`, `borrowed`, `lost`, `damaged`, or `maintenance`).
- Delete operations protect catalogue history: a book with copies or
  reservations, a category/author assigned to a book, and a copy with borrowing
  history cannot be deleted.

### Borrowings and requests

- Admins issue an available copy to a member with a due date.
- Members see only their own borrowing records and can mark their own active
  borrowing returned. Admins can view/filter all borrowing records, return a
  copy as available or damaged, or mark it lost.
- Members may request a book only when at least one copy is available. The API
  prevents a duplicate pending request for the same member/book.
- Admins can fulfill a pending request by selecting an available copy of the
  requested title and a due date. Fulfillment creates the borrowing and marks
  the copy borrowed in one transaction. Admins may also decline/cancel or mark
  a request expired. Members may cancel their own pending requests.
- Copy locks and database transactions help prevent two concurrent operations
  from issuing the same copy.

### Fines and payments

- Admins can generate or recalculate overdue fines. The configured daily rate
  defaults to 1.00 currency units per overdue day and is controlled by
  `LIBRARY_DAILY_FINE_RATE`.
- Fines are generated for overdue borrowings, including returned loans whose
  return date was after the due date. A waived fine is not recalculated.
- Members see only their own fines; admins can filter fines by member, status,
  and date.
- Admins can record a cash, bank-transfer, or online/manual payment against a
  fine. The API rejects waived-fine payments and payments exceeding the
  outstanding balance, and updates the fine's paid amount and status in a
  transaction.
- Fine balances account for partial payment and cannot be negative.

### Dashboard and reports

- The dashboard provides different data for members and admins. Members see
  catalogue availability, their own loans/overdues/requests/fines, and recent
  borrowing activity. Admins also see collection, member, circulation, fine,
  payment totals and seven-day activity charts.
- Admin reports are available for books, borrowings, overdue loans, users,
  fines, and payments. They support date filtering and pagination. The
  Library Management Summary includes live book, borrowing, overdue, fine,
  and payment totals/details and can be previewed in the Reports page or
  downloaded as a DomPDF-generated PDF.
- The frontend can search the loaded report and export its visible rows as CSV.
  CSV cells are quoted and formula-like text is neutralized to reduce
  spreadsheet formula execution risk.

## 3. Roles and permissions

| Capability | Member (`users.role=user`) | Admin |
| --- | --- | --- |
| Dashboard | Own activity and shared catalogue counts | Library-wide statistics and activity |
| Browse books, categories, authors, copies | Yes | Yes |
| Catalogue/category/author/copy changes | No | Yes |
| View borrowings | Own records only | All; optional status/member filters |
| Issue borrowing | No | Yes |
| Return an active borrowing | Own only | Any; can select damaged/lost outcome |
| Create a request | For self, subject to availability | For a selected member |
| Review/fulfill requests | No | Yes |
| View fines | Own only | All; filters supported |
| Generate fines / record payments | No | Yes |
| Manage members and administrator records | No | Yes |
| Reports and payments history | No | Yes |
| Edit own profile / logout | Yes | Yes |

The application has **two representations of admin accounts**: a `User` record
with `role=admin`, and a separate `Admin` model/table. Some workflows that need
an employee foreign key (issuing/receiving/returning books or receiving
payments) require a matching admin-role row in `users`; a separate `admins`
login account is matched to that staff row by email. This is a meaningful
existing data-model rule; do not assume every authenticated Admin row is
sufficient for staff attribution.

## 4. API surface

All routes are declared in
[`library-management-system-backend/routes/api.php`](library-management-system-backend/routes/api.php).
The `web` middleware group provides cookie sessions and CSRF behavior. Most
routes require `library.auth`; admin operations are additionally guarded by
`library.role:admin`.

| Endpoint(s) | Purpose | Access |
| --- | --- | --- |
| `GET /auth/csrf` | Obtain CSRF token | Public |
| `POST /auth/register`, `POST /auth/login` | Register or start session | Public; login throttled |
| `GET /auth/me`, `POST /auth/logout`, `PUT /auth/profile` | Current session/account | Authenticated |
| `GET /dashboard` | Role-scoped dashboard data | Authenticated |
| `GET /books`, `GET /books/{id}` | Catalogue browse/details | Authenticated |
| `POST/PUT/DELETE /books[/{id}]` | Catalogue maintenance | Admin |
| `GET /categories`, `GET /authors`, `GET /book-copies` | Catalogue lookups | Authenticated |
| `POST/PUT/DELETE /categories`, `/authors`, `/book-copies` | Manage catalogue metadata/copies | Admin |
| `GET /borrowings`, `PUT /borrowings/{id}` | List and return/complete loans | Authenticated; scope/outcome restricted by role |
| `POST /borrowings` | Issue an available copy | Admin |
| `GET/POST /reservations`, `DELETE /reservations/{id}` | List/create/cancel requests | Authenticated; ownership enforced |
| `PUT /reservations/{id}` | Fulfill, cancel, or expire request | Admin |
| `GET /fines` | List fines | Authenticated; member-scoped |
| `POST /fines/generate`, `GET /users/{id}/fines` | Generate fines / inspect member fines | Admin |
| `GET/POST /payments` | View history and record payment | Admin |
| `GET /reports/{report}` | Paged report data; `library-summary` also supports `format=json` or `format=pdf` | Admin |
| `GET/POST/PUT/DELETE /users[/{id}]` | Member listing and administration | Admin |
| `GET /administrators`, `PUT /administrators/{id}` | List/update separate Admin records | Admin |

List endpoints commonly use pagination (normally capped at 100 records per
page); report pages default to 50. Validation errors are returned as Laravel
JSON validation responses.

## 5. Data concepts and lifecycle

The Eloquent models map these business entities:

- `User` - member directory records and user-table admin-role accounts.
- `Admin` - separate administrator login records.
- `Book`, `Category`, `Author` - catalogue metadata; books belong to a category
  and may have many authors through `book_authors`.
- `BookCopy` - an individually tracked physical copy of a book.
- `Borrowing` - a loan connecting a member and copy, recording issuer, issue
  time, due date, return time, return staff, and status.
- `Reservation` - a member's pending/fulfilled/cancelled/expired request for a
  book title, rather than a specific copy until it is fulfilled.
- `Fine` - an overdue charge for a borrowing, including amount, paid amount,
  reason, status, and computed outstanding balance.
- `Payment` - a payment against a fine, with receiver, method, reference, and
  paid timestamp.

Key state changes:

1. Issue: available copy -> borrowed; create borrowing.
2. Return: active borrowing -> returned (or lost); update copy status and return
   time/receiver.
3. Fulfill request: pending reservation -> fulfilled; create borrowing and
   change its selected available copy to borrowed.
4. Fine generation: calculate overdue days and amount; create/update a fine
   unless waived.
5. Payment: add payment and increase `paid_amount`; fine becomes partially
   paid or paid.

## 6. File-by-file responsibility map

The inventory below covers maintained application files. Generated/dependency
trees such as `node_modules/`, `vendor/`, and frontend `dist/` are excluded;
they are build/install outputs, not project-owned application code.

### Repository root

| File | Responsibility |
| --- | --- |
| `PROJECT_GUIDE.md` | This AI/developer handoff guide. |

### Frontend - `library-management-frontend/`

#### Entrypoints, routing, and shared services

| File | Responsibility |
| --- | --- |
| `index.html` | Vite document shell and React root element. |
| `src/main.jsx` | React bootstrap; mounts the app and global stylesheet. |
| `src/App.jsx` | Browser router, lazy-loaded pages, auth provider, protected routes, and admin-only route guards. |
| `src/api.js` | Axios instance, API base URL, credentialed requests, CSRF-token retrieval/injection, and API error formatting. |
| `src/AuthContextValue.js` | Defines the shared authentication context. |
| `src/AuthContext.jsx` | Loads current session and exposes login/register/logout/profile-user state to the UI. |
| `src/useAuth.js` | Typed-by-convention context accessor; rejects use outside `AuthProvider`. |

#### Components and pages

| File | Responsibility |
| --- | --- |
| `src/components/Layout.jsx` | Authenticated shell, navigation, responsive sidebar, account summary, logout, and role-based menu items. |
| `src/components/ResourcePage.jsx` | Reusable catalogue/operations workspaces. Per-resource configuration drives tables, search/filters, pagination, forms, details, confirmations, member book requests/returns, admin CRUD, request decisions, and fine generation. |
| `src/pages/Dashboard.jsx` | Role-aware dashboard cards, charts, quick actions, recent activity, overdue list, and API loading/error states. |
| `src/pages/Login.jsx` | Login form, password visibility toggle, validation/error feedback, and member-registration link. |
| `src/pages/Register.jsx` | Member-only registration form for contact, CNIC, address, and password details. |
| `src/pages/Profile.jsx` | Update account name/email and optional password. |
| `src/pages/Reports.jsx` | Admin report selection/date filters, summary preview, paged result display, CSV export, and summary PDF download. |

#### Utilities and frontend tests

| File | Responsibility |
| --- | --- |
| `src/utils/csv.js` | Quotes CSV cells and prefixes potentially formula-interpreted strings. |
| `tests/csv.test.js` | Verifies CSV quoting, ordinary values, and spreadsheet-formula neutralization. |

#### Frontend tooling/configuration

| File | Responsibility |
| --- | --- |
| `package.json` | Frontend dependencies and `dev`, `build`, `lint`, `test`, and `preview` scripts. |
| `package-lock.json` | Exact npm dependency resolution for reproducible installs. |
| `vite.config.js` | Vite React and Tailwind plugins. |
| `eslint.config.js` | ESLint rules for JavaScript, React Hooks, and refresh-safe components. |
| `src/index.css` | Tailwind import, global defaults, and shared card/form/button styles. |
| `.env.example` | Safe frontend API base URL template (`VITE_API_BASE_URL`). |
| `.gitignore` | Excludes local dependencies/build output and local environment files. |
| `README.md` | Frontend run instructions, session/CSRF expectations, and account/role behavior. |

### Backend - `library-management-system-backend/`

#### Routes and API middleware

| File | Responsibility |
| --- | --- |
| `routes/api.php` | Full JSON API route table; groups session-authenticated endpoints and admin-only operations. |
| `routes/web.php` | Laravel web root route returning the welcome view. |
| `routes/console.php` | Laravel console command registration; currently includes the framework `inspire` command. |
| `app/Http/Middleware/AuthenticateLibraryApi.php` | Resolves the session's account type/ID to a `User` or `Admin`; returns 401 if absent or stale. |
| `app/Http/Middleware/RequireLibraryRole.php` | Enforces normalized member/admin roles and returns 403 when disallowed. |
| `app/Http/Middleware/LogLibraryActivity.php` | Logs request outcomes and actor metadata without request payloads; rethrows application exceptions after logging. |

#### Controllers

| File | Responsibility |
| --- | --- |
| `app/Http/Controllers/Controller.php` | Shared Laravel controller base. |
| `app/Http/Controllers/AuthController.php` | CSRF token, registration, login/session establishment, current account, logout, profile updates, safe account payload. |
| `app/Http/Controllers/DashboardController.php` | Aggregates role-specific counters, recent loans/payments, overdue records, and admin seven-day chart data. |
| `app/Http/Controllers/BookController.php` | Catalogue listing/detail, book create/update and author synchronization, guarded delete. |
| `app/Http/Controllers/CategoryController.php` | Category listing and admin create/update/delete with assigned-book guard. |
| `app/Http/Controllers/AuthorController.php` | Author listing and admin create/update/delete with assigned-book guard. |
| `app/Http/Controllers/BookCopyController.php` | Copy listing and admin CRUD; prevents direct changes that bypass active borrowing records. |
| `app/Http/Controllers/BorrowingController.php` | Role-scoped borrowing list; transactional issue, return, lost/damaged handling and copy-state synchronization. |
| `app/Http/Controllers/ReservationController.php` | Request list/create/cancel and admin decision/fulfillment workflow. |
| `app/Http/Controllers/FineController.php` | Role-scoped fine listing, admin member lookup, and transactional overdue fine generation/recalculation. |
| `app/Http/Controllers/PaymentController.php` | Admin payment history and transactional payment creation/balance updates. |
| `app/Http/Controllers/ReportController.php` | Validates report type/date range, returns paginated report data, and generates the live library summary PDF. |
| `app/Http/Controllers/UserController.php` | Admin member search/CRUD/detail, member history/balance, administrator listing/update, and protected deletion. |

#### Eloquent models

| File | Responsibility |
| --- | --- |
| `app/Models/User.php` | Member/user-table account; fillable/hidden attributes, CNIC date/boolean casts, password-hash mapping. |
| `app/Models/Admin.php` | Separate administrator account model; hides password hash and maps Laravel authentication to it. |
| `app/Models/Book.php` | Book catalogue attributes and category, authors, and copies relationships. |
| `app/Models/Category.php` | Category fields and its books relationship. |
| `app/Models/Author.php` | Author fields and many-to-many books relationship. |
| `app/Models/BookCopy.php` | Individual copy fields and parent-book relationship. |
| `app/Models/Borrowing.php` | Loan state/attribution fields and copy/borrower relationships. |
| `app/Models/Reservation.php` | Request state/time fields and member/book relationships. |
| `app/Models/Fine.php` | Fine amounts/status, decimal casts, outstanding-balance accessor, and borrowing/member/payment relationships. |
| `app/Models/Payment.php` | Payment fields/casts and fine/receiver relationships. |

#### Application bootstrap and configuration

| File | Responsibility |
| --- | --- |
| `bootstrap/app.php` | Registers route files, health endpoint, API activity middleware, and custom auth/role middleware aliases. |
| `bootstrap/providers.php` | Registers application service providers. |
| `app/Providers/AppServiceProvider.php` | Configures per-minute login rate limits by hashed email and IP. |
| `config/app.php` | Laravel application identity, locale, key, and runtime defaults. |
| `config/auth.php` | Laravel default guard/provider/password reset configuration. The custom API session resolution is implemented in the library middleware. |
| `config/cache.php` | Cache stores and default cache behavior. |
| `config/cors.php` | Credentialed API CORS; trusted origins come from `CORS_ALLOWED_ORIGINS` with local frontend origins as defaults. |
| `config/database.php` | SQL connection definitions; SQLite is the configured default absent overrides. |
| `config/filesystems.php` | Storage disk definitions. |
| `config/library.php` | Library-specific daily fine-rate setting. |
| `config/logging.php` | Laravel logging channels/levels used by activity and application logs. |
| `config/mail.php` | Mail transport and sender configuration. |
| `config/queue.php` | Queue connection configuration. |
| `config/services.php` | Third-party service configuration namespace. |
| `config/session.php` | Session driver, lifetime, cookie, and same-site/security settings. |

#### Database, framework entrypoints, and assets

| File | Responsibility |
| --- | --- |
| `database/migrations/0001_01_01_000000_create_users_table.php` | Default Laravel migration for a conventional `users` table plus password-reset and session tables. |
| `database/migrations/0001_01_01_000001_create_cache_table.php` | Laravel database cache and cache-lock tables. |
| `database/migrations/0001_01_01_000002_create_jobs_table.php` | Laravel queue jobs, batches, and failed-jobs tables. |
| `database/factories/UserFactory.php` | Default Laravel user factory. Its conventional field names are not aligned with the custom library `User` model schema. |
| `database/seeders/DatabaseSeeder.php` | Default Laravel sample seeder; currently creates a conventional test user if run. |
| `database/database.sqlite` | Local SQLite database file, if used by the local environment; data/runtime state, not a portable schema definition. |
| `artisan` | Laravel command-line entrypoint. |
| `public/index.php` | HTTP front controller that boots Laravel for requests. |
| `public/.htaccess` | Apache rewrite rules for Laravel's front controller. |
| `public/robots.txt` | Basic crawler instructions. |
| `public/favicon.ico` | Browser tab icon. |
| `resources/views/welcome.blade.php` | Default Laravel welcome page, not the standalone React workspace. |
| `resources/css/app.css` | Default Laravel Vite stylesheet entrypoint. |
| `resources/js/app.js` | Default Laravel Vite JavaScript entrypoint. |
| `resources/js/bootstrap.js` | Default Laravel frontend bootstrap helpers. |

#### Backend tests

| File | Responsibility |
| --- | --- |
| `tests/TestCase.php` | Base Laravel PHPUnit test case. |
| `tests/Feature/AuthenticationTest.php` | Login/session/logout, normalized account roles, login throttling, and credential-safe logging coverage. |
| `tests/Feature/RegistrationTest.php` | Member-only registration, duplicate identity/contact rejection, and lifetime-CNIC behavior. |
| `tests/Feature/MemberWorkspaceTest.php` | Member scoping, admin protection, user CRUD, borrowing/returns, and request fulfillment flows. It builds test schemas directly. |
| `tests/Feature/ExampleTest.php` | Basic web response, unauthenticated API, and CSRF-token endpoint checks. |
| `tests/Unit/FineBalanceTest.php` | Fine outstanding-balance calculations, including partial payment and nonnegative balance. |
| `tests/Unit/ExampleTest.php` | Default Laravel unit-test example. |

#### Backend tooling/configuration

| File | Responsibility |
| --- | --- |
| `composer.json` | PHP/Laravel dependencies, PSR-4 autoloading, setup/dev/test scripts. |
| `composer.lock` | Locked Composer dependency versions. |
| `package.json` | Backend-side Vite/Tailwind build dependencies and scripts for Laravel assets; separate from the React frontend package. |
| `vite.config.js` | Laravel Vite plugin input paths for backend-owned assets and Tailwind. |
| `phpunit.xml` | PHPUnit suites and in-memory SQLite/testing environment defaults. |
| `.env.example` | Safe Laravel environment template; contains variable names/default examples, not the local `.env`. |
| `.editorconfig` | Shared editor whitespace/formatting defaults. |
| `.gitattributes` | Git text normalization/export attributes. |
| `.gitignore` | Excludes local environment, dependencies, logs, and generated framework files. |
| `README.md` | Laravel starter documentation plus application logging/security notes. |
| `bootstrap/cache/.gitignore` | Keeps generated bootstrap cache directory structure without committing runtime cache contents. |
| `database/.gitignore` | Keeps the database directory while ignoring local database artifacts according to its rules. |

## 7. Local development and checks

Use separate terminals for the API and frontend. From the repository root:

```powershell
cd library-management-system-backend
composer install
php artisan serve
```

Then in another terminal:

```powershell
cd library-management-frontend
npm install
Copy-Item .env.example .env
npm run dev
```

The frontend's safe default API URL points to the local Laravel API. If the
backend is hosted elsewhere, set `VITE_API_BASE_URL` in the frontend's local
`.env` to that API's base URL. For session authentication, keep the frontend
origin, backend CORS allowlist, cookie settings, and CSRF behavior compatible;
do not disable Axios credentials.

Useful checks:

```powershell
# Frontend
npm run lint
npm test
npm run build

# Backend
php artisan test
```

Run backend commands inside `library-management-system-backend` and frontend
commands inside `library-management-frontend`.

## 8. Important implementation constraints and known gaps

1. **The checked-in migrations do not define the library domain schema.** The
   migrations currently create conventional Laravel `users`, session/cache,
   and queue tables. The application code expects a custom `users` structure
   (`full_name`, `password_hash`, member identity/address fields, role) and
   domain tables such as `admins`, `books`, `book_copies`, `borrowings`,
   `reservations`, `fines`, and `payments`. The conventional users migration
   does not match `App\Models\User`. Several feature tests create the needed
   custom tables themselves, so passing those tests is not proof that a fresh
   database can be initialized with the checked-in migrations alone. Check the
   intended DB/schema provisioning before changing or deploying migrations.
2. **There are two admin storage patterns.** Preserve their distinct behavior
   and staff-attribution mapping unless intentionally undertaking a data-model
   migration.
3. **Server-side authorization is essential.** UI route hiding is convenience,
   not a permission boundary; update API middleware/controllers and relevant
   feature tests when changing access rules.
4. **Circulation and money operations are transactional.** Keep copy/fine row
   locking and balance checks when modifying issue, return, fulfillment, fine,
   or payment workflows.
5. **Session auth requires both cookie credentials and CSRF.** Frontend
   interceptors and backend CORS/session configuration work together.
6. **The React app is standalone.** `library-management-system-backend` also
   has its own Vite files for Laravel-owned assets; those are not the React
   app's entrypoint.
7. **Generated/dependency files are not source-of-truth.** Do not edit
   `vendor/`, `node_modules/`, or `dist/` to implement application behavior.

## 9. Suggested context for another AI

When sharing this guide with an AI, also provide only the relevant source files
and a sanitized description of the task. State which role is affected (member,
user-table admin, or separate `Admin` account), which API endpoint/workflow is
in scope, and how the domain schema is provisioned. Never provide `.env`,
database credentials, session cookies, API keys, or production data.
