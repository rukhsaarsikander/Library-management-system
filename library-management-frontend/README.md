# Library Management Frontend

Standalone React, Vite, and Tailwind application for the existing Laravel library API.

## Run locally

```powershell
cd library-management-frontend
npm install
Copy-Item .env.example .env
npm run dev
```

The default API URL is `http://127.0.0.1:8000/api`. Override it in `.env` with
`VITE_API_BASE_URL` when the backend runs elsewhere. Start the Laravel API in
another terminal from `library-management-system-backend`.

The development server binds to `127.0.0.1:5173` so its origin matches the API
host for Laravel's session cookie. The frontend uses that session cookie and a
CSRF token; do not disable credentials or change the configured CORS origin.
Apply the backend migration for existing databases to make the legacy member
location columns nullable while preserving their values. From the backend
directory, apply it with:

```powershell
php artisan migrate --path=database/migrations/2026_12_07_140000_make_user_location_columns_nullable.php
```

The backend daily fine rate can be configured with `LIBRARY_DAILY_FINE_RATE`
in the Laravel environment file.

Member registration is available at `POST /api/auth/register`. It creates a
normal `user` account only and signs the new member in. Required profile fields
follow the existing `users` table: `full_name`, `father_name`,
`mobile_operator`, `phone` (11 digits), `email`, `cnic` (13 digits),
`issuance_date`, `lifetime_cnic`,
`current_address`, `permanent_address`, `password`, and
`password_confirmation`. Supply `expiry_date` unless `lifetime_cnic` is true.
Registration never accepts a caller-selected role.

Book titles, publisher names, category/author names, and person names accept
English letters (A-Z) and spaces between words only. React forms show inline
guidance and prevent invalid submissions, and the Laravel API enforces the same
rule for create/update requests.

## Checks

```powershell
npm run lint
npm test
npm run build
```

Existing database roles are `admin` and `user`. Members can use the dashboard,
browse the catalogue, and view only their own borrowings, requests, and fines.
They can request a book with an available copy from the Books page and mark one
of their own active borrowings returned. Admins retain
catalogue and member CRUD, all-member records, reports and payments, issuing and
returning books, and accepting or declining requests. Accepting a request
requires an available copy and due date and records the borrowing.

Admins can preview the live Library Management Summary in Reports and export it
as a PDF. It includes book and borrowing statistics, overdue borrowing details,
fine balances, and payment totals by method.

The Laravel API enforces these permissions as well as the React routes. Librarian
is not a separate role in the existing schema.
