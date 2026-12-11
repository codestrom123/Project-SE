# Online Property Tax Management System (OPMS)

Prototype for the ESC591 Software Engineering mini project by **Deep Chandra Das** (Techno Main Salt Lake).

OPMS lets a property owner register, add their properties, see how the yearly property tax is worked out,
pay it online and download a receipt. The tax office (administrator) verifies properties, sets the tax rates,
watches payments and downloads a payments report. The municipality used here, "Sample Municipal
Corporation", is made up for the demo, and so are all names, Property IDs and addresses.
 
## Tech stack

| Part | Used |
| --- | --- |
| Front end | React 19 with React Router, built with Vite |
| Back end | Node.js 22 and Express 5 (REST API under `/api`) |
| Database | SQLite through Node's built-in `node:sqlite` |
| Login | express-session cookie, passwords hashed with scrypt (`node:crypto`) |
| Tests | Node's built-in test runner (`node --test`) |

The SRS lists HTML/CSS/JavaScript, PHP or Python and MySQL as suggested technologies that "can be changed
according to the actual project implementation". This prototype uses JavaScript end to end (React in the
browser, Node.js on the server) and SQLite, which needs no separate database server, so the whole project runs
with one command on any laptop. Moving to MySQL later only means changing `server/db.js`.

## Run it

Needs Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5106 . On the first run the database (`data/opms.db`) is created and filled with demo data.

Other commands:

```bash
npm test         # the 25 automated API tests
npm run seed     # wipe the database and load the demo data again
npm run build    # build the React pages into dist/
npm start        # serve the built pages and the API on one port (run npm run build first)
```

## Demo logins

| Role | Email | Mobile | Password |
| --- | --- | --- | --- |
| Administrator (tax office) | admin@opms.test | 9000000001 | admin123 |
| Owner: 1 paid, 1 due | ritika@opms.test | 9830012345 | owner123 |
| Owner: 1 due (failed attempt), 1 waiting | arnab@opms.test | 9831054321 | owner123 |
| Owner: 1 rejected, 1 waiting | farhan@opms.test | 9874011223 | owner123 |

You can sign in with either the email or the mobile number.

## How the tax is worked out

```
annual value  = area (sq ft) x base rate for the zone and property type (rupees per sq ft per year)
property tax  = annual value x tax rate %      (rounded to the nearest rupee)
```

There are three zones (A central, B middle, C outer wards) and four property types (residential,
commercial, industrial, vacant land). The administrator can change every base rate and the tax rate.
A payment stores the rate that applied when it was made, so later changes do not alter old receipts.
Example: 1200 sq ft residential in Zone A = 1200 x 30 = 36,000 annual value; 12% = Rs 4,320.

## Features mapped to the SRS

| SRS | Feature in the prototype |
| --- | --- |
| 3.2.1.1 User registration | Register page: full name, email, mobile, address, password with checks; email and mobile must be unique |
| 3.2.1.2 / 3.2.1.3 Login, logout | Sign in with email or mobile and password; sign out ends the session |
| 3.2.2.1 Add property details | Property ID, owner name, address, property type, zone and area; live tax preview while typing |
| 3.2.2.2 View property details | Property page with details, the tax breakdown and the payments for that property |
| 3.2.3 Property tax calculation | Rule above, shown step by step to the owner; public calculator and rate card on the home page |
| 3.2.4.1 View tax amount | Owner home shows the amount due per property and in total |
| 3.2.4.2 Make online payment | Test gateway with UPI, debit card and net banking; outcome can be success or failure |
| 3.2.4.3 Generate payment receipt | Receipt with transaction ID, property ID, owner name, amount, date and status; print or save as PDF |
| 3.2.5 Payment history | Payments page for the owner with every completed or failed attempt |
| 3.2.5 Admin: users and properties | Owners list; property list with Waiting / Verified / Rejected tabs and search |
| 3.2.5 Admin: verify property | Verify, or reject with a reason the owner sees; only verified properties can be paid |
| 3.2.5 Admin: update tax information | Tax rates page: base rate grid and tax rate |
| 3.2.5 Admin: monitor payments, reports | Payments page with year and status filters, totals and CSV download |
| 3.3.6 Reliability | One successful payment per property per tax year (checked in code and by a unique index); failed attempts are stored as Failed |
| 4.1 User interfaces | Home, Registration, Login, User Dashboard, Property Details, Payment, Receipt and Admin Dashboard pages |

## Tests

`npm test` runs 25 API tests. Each test file starts the API on a free port with a fresh temporary database and
calls it with `fetch`, the same way the React pages do. They cover registration and login (email and mobile),
property add and validation, verification, the tax rule, a successful payment, a failed payment, the duplicate
payment block, receipt access, payment history, the admin-only routes, rate changes and the CSV report.

## Putting it online (Render)

The repository has a `render.yaml` Blueprint, so Render can set everything up from it.

1. Push this repository to GitHub.
2. In the Render dashboard choose **New > Blueprint** and pick the repository.
3. Render reads `render.yaml`: it installs the packages, builds the React pages (`npm run build`) and starts the
   server with `npm start`. It also creates a random `SESSION_SECRET`.
4. When the deploy finishes, open the `onrender.com` link and sign in with the demo logins above.

Notes:

- The free plan has no lasting disk. The SQLite file is created again with the demo data whenever the service
  restarts, redeploys or wakes up after about 15 minutes with no visitors. The demo logins always work.
- To keep data, add a Render disk (paid plan) mounted at `/var/data` and set `OPMS_DB=/var/data/opms.db`.
- On Render the server listens on the `PORT` Render gives it, and the login cookie is sent over HTTPS only.

## Project layout

```
server/
  index.js          starts Express; Vite inside it in dev, dist/ in production
  app.js            sessions, JSON-only check, all /api routes
  db.js             SQLite schema and helpers, local dates, tax year, paise
  tax.js            the tax rule and rate card
  seed.js           demo data
  routes/           auth, public (rates, calculator), properties, payments, admin
shared/labels.js    names for zones, types and statuses (server and pages)
src/
  pages/            Public (home, sign in, register, rate card), Owner, Admin
  components/       Layout and small shared pieces
tests/              API tests
```

## Limits of this prototype

- Payments go through a test gateway inside the app. No real payment gateway is connected and no money moves.
- No SMS or email notifications (listed as future work in the SRS).
- No OTP login, mobile app, QR receipts or complaint module (future work in the SRS).
- Property verification is a manual check by the administrator; there is no link to real municipal records.
