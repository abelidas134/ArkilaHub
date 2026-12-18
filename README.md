# ArkilaHub

ArkilaHub is a car rental website for our Software Engineering project. Customers can browse cars, book, and pay online. Staff handle pick-ups, returns and payments. Admins manage the cars, the accounts and the reports.

**Built with:** HTML, CSS, JavaScript · Node.js (Express) · MySQL (XAMPP) · JWT + bcrypt · PayMongo · PSGC API · Gmail (Nodemailer)

---

## How to run it

**You need:** XAMPP, Node.js, and VS Code with the **Live Server** extension.

1. Open XAMPP and click **Start** on **MySQL**.
2. Go to http://localhost/phpmyadmin → **Import** → choose `database/arkilahub.sql` → **Import**.
3. Open a terminal in the `backend` folder and run:
   ```
   copy .env.example .env
   npm install
   npm run seed
   npm start
   ```
   Before `npm start`, open `.env` and change `JWT_SECRET` to any random text.
4. In VS Code, right-click `index.html` → **Open with Live Server**.

Keep the terminal open while using the site. The backend stops if you close it.

### Next time you open the project
1. Start MySQL in XAMPP
2. In the `backend` folder, run `npm start`
3. Open `index.html` with Live Server

To reset the demo data, run `npm run seed` again.

---

## Demo accounts

All passwords: `password123`

| Role | Email |
|---|---|
| Admin | admin@arkilahub.ph |
| Staff | staff@arkilahub.ph |
| Customer | juan@example.com |

---

## What each user can do

**Customer:** register, browse and book cars, pay online, cancel or extend a booking, view the rental agreement, receipts and rental history

**Staff:** view all bookings, record cash payments, record pick-ups and returns, update maintenance, report incidents

**Admin:** everything staff can do, plus manage vehicles and rates, manage accounts, and view and export the sales and maintenance reports to PDF

---

## Optional setup

These work without setup, but to use the real services, add these to `backend/.env`:

- **Password reset emails:** `GMAIL_USER` and `GMAIL_APP_PASSWORD` (a Gmail App Password). Without them, the reset link shows in the terminal instead.
- **Online payment:** `PAYMONGO_SECRET_KEY` (a test key from the PayMongo dashboard). Without it, customers can still pay in cash through staff.

---

## Folders

```
ArkilaHub/
├── *.html        the pages
├── css/          the design
├── js/           the page scripts
├── images/       logo and car pictures
├── backend/      the API (Node.js)
├── database/     the SQL file
└── docs/         Postman collection for testing the API
```

---

## Notes

- Never upload `.env` to GitHub. It has your passwords and keys (`.gitignore` already blocks it).
- To try the UI without the backend, set `USE_MOCK = true` in `js/store.js`.