# Database and payment setup

The business app stores sales and customer data in browser `localStorage`.
The included PostgreSQL schema is not connected to the app. The Mobile Money
test backend stores payment attempts and provider confirmations in an ignored
local JSON file at `database/payment-transactions.json`.

## Run the Mobile Money sandbox

Use Node.js 20.6 or newer. Copy `.env.example` to `.env`, then enter the
sandbox/UAT credentials from the MTN MoMo and Airtel developer portals:

```powershell
Copy-Item .env.example .env
node --env-file=.env server.js
```

Open `http://127.0.0.1:3000` (or the configured `PAYMENT_PORT`). The server
initiates a provider payment request and checks the provider's status before
the app records a successful sale. A payment reference is saved with each
sale. No sale is recorded when the provider rejects or fails the payment.

The MTN MoMo integration uses the Collection sandbox; Airtel uses its UAT
endpoint. Create test credentials in the official portals:
[MTN MoMo Developer Portal](https://momodeveloper.mtn.com/) and
[Airtel Africa Developer Portal](https://developers.airtel.africa/).
Credentials stay in the server-side `.env`; never commit them or enter them
in browser code.

This backend is bound to `127.0.0.1` and is for local sandbox testing only.
Do not expose it publicly or use it for production payments: a production
deployment needs authenticated users, protected server hosting, persistent
database storage, and provider-approved production credentials and callbacks.

## Create the database

With PostgreSQL installed and its command-line tools available:

```powershell
createdb sme360
psql -d sme360 -f database/schema.sql
```

The schema creates a default business and tables for products, customers, sales,
expenses, payments, notifications, and expiry tracking. Sales include a payment
reference for Mobile Money receipts. The schema can be applied again without
recreating existing tables or indexes.

The `DATABASE_URL` setting remains reserved for a future PostgreSQL connection;
the current app does not load it.
