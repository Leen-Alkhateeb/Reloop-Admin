# RELOOP Admin Dashboard

Admin dashboard for the **RELOOP** Masterpiece Project (a circular-tech platform: device inspection, marketplace, rewards and drop-off hubs). Built with **Laravel**, **MySQL**, RESTful JSON APIs in `routes/api.php`, and a responsive Blade + JavaScript (Fetch) UI.

## Features

- Admin login / logout (admins only, active and verified accounts only)
- Dashboard with statistics, financial summary, recent inspections and recent activity
- CRUD: categories, listings, drop-off hubs, rewards
- Inspections review (approve / reject, awards points), users and roles, orders and sales, community reports
- Audited, append-only wallet and sale adjustments
- Search + pagination on list endpoints
- Arabic / English (RTL) and light / dark themes

## Requirements

PHP 8.2+, Composer, Node.js + npm, MySQL 8+.

## Setup

```bash
composer install
npm ci
cp .env.example .env
php artisan key:generate
```

Create the database and set the credentials in `.env`:

```sql
CREATE DATABASE reloop_admin CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

```bash
php artisan migrate
php artisan db:seed      # fictional demo data (see database/seeders/DatabaseSeeder.php)
npm run build
php artisan serve
```

Open http://127.0.0.1:8000 and sign in at `/login`.

To use your own admin account instead of the seeded one:

```bash
php artisan tinker
>>> $u = App\Models\User::create(['name' => 'Admin', 'email' => 'you@example.com', 'password' => 'choose-a-strong-password']);
>>> $u->forceFill(['role' => 'admin', 'is_active' => true, 'email_verified_at' => now()])->save();
```

Seeded accounts are for local review only. Remove them before deploying.

## Architecture

| Layer | Location |
|---|---|
| Web routes (login, admin pages) | `routes/web.php` |
| REST API routes | `routes/api.php` (`/api/admin/*`) |
| API controllers | `app/Http/Controllers/Api/` |
| Models and relationships | `app/Models/` |
| Migrations / seeders / factories | `database/` |
| Admin views | `resources/views/admin/` |
| Frontend API calls (Fetch) | `resources/js/features/admin-dashboard.js` |
| Tests | `tests/Feature/` |

All `/api/admin/*` endpoints require an authenticated, active, verified user with the `admin` role. The UI uses the web session with Laravel's CSRF token, sends `Accept: application/json`, and every request is validated on the server.

## API

| Resource | Endpoints |
|---|---|
| Dashboard | `GET /api/admin/dashboard` |
| Categories | `GET/POST /api/admin/categories`, `GET/PUT/PATCH/DELETE /api/admin/categories/{id}` |
| Listings | `GET/POST /api/admin/listings`, `GET/PUT/PATCH/DELETE /api/admin/listings/{id}` |
| Hubs | `GET/POST /api/admin/hubs`, `GET/PUT/PATCH/DELETE /api/admin/hubs/{id}` |
| Rewards | `GET/POST /api/admin/rewards`, `GET/PUT/PATCH/DELETE /api/admin/rewards/{id}` |
| Inspections | `GET /api/admin/inspections`, `GET /api/admin/inspections/{id}`, `PATCH /api/admin/inspections/{id}/review` |
| Users | `GET /api/admin/users`, `PATCH /api/admin/users/{id}/role`, `PATCH /api/admin/users/{id}/active` |
| Orders and sales | `GET /api/admin/orders`, `GET /api/admin/sales` |
| Reports | `GET /api/admin/reports`, `PATCH /api/admin/reports/{id}` |
| Corrections | `POST /api/admin/wallet-adjustments`, `POST /api/admin/sales/{id}/adjustments` |

## Tests

```bash
php artisan test
```

Tests run on an isolated in-memory SQLite database (see `phpunit.xml`).
