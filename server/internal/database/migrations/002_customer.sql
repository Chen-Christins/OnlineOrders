CREATE TABLE IF NOT EXISTS customers (
    id text PRIMARY KEY,
    openid text UNIQUE,
    device_id text UNIQUE,
    nickname text NOT NULL DEFAULT '',
    avatar_url text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    last_login_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_id text REFERENCES customers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders(customer_id, created_at DESC);
