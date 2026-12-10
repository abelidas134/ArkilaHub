# ArkilaHub – Front-end

Plain HTML, CSS and JavaScript (no build step). Design follows the taxi-road mock-up:
maroon `#451010`, yellow `#FFC000`, cream `#F8F7DE`, Archivo Black + Poppins.

## Run it
Open the folder with VS Code **Live Server** (or `python -m http.server`) and go to `index.html`.
Opening the files directly (file://) also works in most browsers.

## Demo mode
`js/store.js` has `USE_MOCK = true`, so every screen runs on demo data kept in the browser.
Demo accounts (password `password123`):

| Role | Email |
|---|---|
| Customer | juan@example.com |
| Staff | staff@arkilahub.ph |
| Admin | admin@arkilahub.ph |

"Reset demo data" is under *Demo accounts* on the log-in page.

## Connecting the back-end later
Set `USE_MOCK = false`. Every function in `js/api.js` already names the REST endpoint
from SRS 7.3 (`/api/v1/...`) it should call, so the pages don't need to change.
Note: the current `backend/server.js` still uses `/api` and username login; the SRS says
`/api/v1` and email login.

## Files
- `css/base.css` – colors, buttons, forms, tables, status labels (shared)
- `css/auth.css` – log in, register, password reset, landing
- `css/app.css` – customer screens
- `css/admin.css` – staff/admin screens
- `js/store.js` – session, formatting, status colors, toast/modal helpers
- `js/api.js` – data layer (demo data now, REST later)
- `js/layout.js` – top bar (customers) and side menu (staff/admin), role checks
- `images/` – logo, scenes from the design, car illustrations

## Screens (part 1)
Public: Landing, Log In, Register, Forgot Password, Reset Password
Customer: Browse Vehicles, Car Details, Book a Car, My Bookings, Pay Online, Rental Agreement, My Payments (receipts/invoices), Rental History, My Profile
Staff: Dashboard, All Bookings, Record Pickup, Record Return, Fleet List, Maintenance Entry, Payment Records, Incident Report
Admin: Dashboard, All Bookings, Fleet List, Maintenance Entry, Payment Records, Incident Reports

## Part 2 (marked "soon" in the admin menu)
Manage Accounts, Manage Vehicles & Rates, Sales Report, Maintenance Cost Report.
