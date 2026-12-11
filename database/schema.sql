CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO businesses (id, name)
VALUES ('default', 'My Business')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL DEFAULT 'default'
    REFERENCES businesses (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  threshold INTEGER NOT NULL DEFAULT 0 CHECK (threshold >= 0),
  price NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL DEFAULT 'default'
    REFERENCES businesses (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  balance NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL DEFAULT 'default'
    REFERENCES businesses (id) ON DELETE CASCADE,
  product_id TEXT REFERENCES products (id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(14, 2) NOT NULL CHECK (unit_price >= 0),
  total NUMERIC(14, 2) NOT NULL CHECK (total >= 0),
  paid NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (paid >= 0 AND paid <= total),
  method TEXT NOT NULL,
  payment_reference TEXT NOT NULL DEFAULT '',
  customer_id TEXT REFERENCES customers (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE sales
  ADD COLUMN IF NOT EXISTS payment_reference TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL DEFAULT 'default'
    REFERENCES businesses (id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  method TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL DEFAULT 'default'
    REFERENCES businesses (id) ON DELETE CASCADE,
  customer_id TEXT REFERENCES customers (id) ON DELETE SET NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL DEFAULT 'default'
    REFERENCES businesses (id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  product_id TEXT REFERENCES products (id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_read BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS expiry_items (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL DEFAULT 'default'
    REFERENCES businesses (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  batch TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  expiry_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS products_business_id_idx ON products (business_id);
CREATE INDEX IF NOT EXISTS customers_business_id_idx ON customers (business_id);
CREATE INDEX IF NOT EXISTS sales_business_date_idx ON sales (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS expenses_business_date_idx ON expenses (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payments_business_date_idx ON payments (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_business_unread_idx
  ON notifications (business_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS expiry_items_business_date_idx
  ON expiry_items (business_id, expiry_date);
