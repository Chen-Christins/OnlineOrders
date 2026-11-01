CREATE TABLE IF NOT EXISTS schema_migrations (
    version text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS store_settings (
    id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    name text NOT NULL,
    slogan text NOT NULL DEFAULT '',
    notice text NOT NULL DEFAULT '',
    business_hours text NOT NULL DEFAULT '',
    phone text NOT NULL DEFAULT '',
    address text NOT NULL DEFAULT '',
    pay_timing text NOT NULL DEFAULT 'both' CHECK (pay_timing IN ('prepay', 'postpay', 'both')),
    service_call_enabled boolean NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO store_settings (id, name, slogan, notice, business_hours, phone, address, pay_timing, service_call_enabled)
VALUES (1, '小满食堂', '好好吃饭，慢慢生活', '本店所有菜品现点现做，高峰期请耐心等待 15-20 分钟。', '10:30 - 21:30', '0571-8888 6666', '杭州市西湖区文三路 88 号 1 层', 'both', true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS staff_users (
    id text PRIMARY KEY,
    username text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    name text NOT NULL DEFAULT '',
    role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'manager', 'staff')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS categories (
    id text PRIMARY KEY,
    name text NOT NULL,
    icon text NOT NULL DEFAULT '',
    sort integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS dishes (
    id text PRIMARY KEY,
    category_id text NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    name text NOT NULL,
    description text NOT NULL DEFAULT '',
    price_cents bigint NOT NULL CHECK (price_cents >= 0),
    image_url text NOT NULL DEFAULT '',
    emoji text NOT NULL DEFAULT '🍽️',
    color text NOT NULL DEFAULT '#FDE7E1',
    tags jsonb NOT NULL DEFAULT '[]'::jsonb,
    spec_groups jsonb NOT NULL DEFAULT '[]'::jsonb,
    status text NOT NULL DEFAULT 'on' CHECK (status IN ('on', 'off')),
    sold_out boolean NOT NULL DEFAULT false,
    sort integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS dishes_category_idx ON dishes(category_id, sort);

CREATE TABLE IF NOT EXISTS dining_tables (
    no text PRIMARY KEY,
    seats integer NOT NULL DEFAULT 4,
    zone text NOT NULL DEFAULT '大厅',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS table_sessions (
    id text PRIMARY KEY,
    table_no text NOT NULL,
    status text NOT NULL DEFAULT 'ordering' CHECK (status IN ('ordering', 'dining', 'settling', 'closed')),
    pay_timing text NOT NULL DEFAULT 'postpay' CHECK (pay_timing IN ('prepay', 'postpay')),
    pay_method text NOT NULL DEFAULT 'none',
    opened_at timestamptz NOT NULL DEFAULT now(),
    settled_at timestamptz,
    closed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS one_active_session_per_table
    ON table_sessions(table_no) WHERE status <> 'closed';

CREATE SEQUENCE IF NOT EXISTS order_no_seq;

CREATE TABLE IF NOT EXISTS orders (
    id text PRIMARY KEY,
    order_no text NOT NULL UNIQUE,
    session_id text NOT NULL REFERENCES table_sessions(id) ON DELETE CASCADE,
    table_no text NOT NULL,
    round integer NOT NULL,
    item_total_cents bigint NOT NULL CHECK (item_total_cents >= 0),
    note text NOT NULL DEFAULT '',
    status text NOT NULL CHECK (status IN ('pending_pay', 'pending_accept', 'cooking', 'served', 'cancelled')),
    pay_status text NOT NULL DEFAULT 'unpaid' CHECK (pay_status IN ('unpaid', 'paid', 'refunded')),
    pay_timing text NOT NULL CHECK (pay_timing IN ('prepay', 'postpay')),
    pay_method text NOT NULL DEFAULT 'none',
    created_at timestamptz NOT NULL DEFAULT now(),
    paid_at timestamptz,
    cooking_at timestamptz,
    served_at timestamptz,
    cancelled_at timestamptz,
    cancel_reason text NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS orders_session_idx ON orders(session_id, round);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status, created_at);
CREATE INDEX IF NOT EXISTS orders_table_idx ON orders(table_no, created_at);

CREATE TABLE IF NOT EXISTS order_items (
    id bigserial PRIMARY KEY,
    order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    dish_id text NOT NULL,
    name text NOT NULL,
    image_url text NOT NULL DEFAULT '',
    emoji text NOT NULL DEFAULT '',
    unit_price_cents bigint NOT NULL,
    qty integer NOT NULL CHECK (qty > 0),
    options jsonb NOT NULL DEFAULT '[]'::jsonb,
    note text NOT NULL DEFAULT '',
    amount_cents bigint NOT NULL
);

CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items(order_id);

CREATE TABLE IF NOT EXISTS service_calls (
    id text PRIMARY KEY,
    table_no text NOT NULL,
    session_id text NOT NULL REFERENCES table_sessions(id) ON DELETE CASCADE,
    type text NOT NULL CHECK (type IN ('service', 'checkout')),
    note text NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done')),
    created_at timestamptz NOT NULL DEFAULT now(),
    done_at timestamptz
);

CREATE INDEX IF NOT EXISTS service_calls_status_idx ON service_calls(status, created_at);

CREATE TABLE IF NOT EXISTS payments (
    id text PRIMARY KEY,
    order_id text REFERENCES orders(id) ON DELETE SET NULL,
    session_id text REFERENCES table_sessions(id) ON DELETE SET NULL,
    provider text NOT NULL,
    amount_cents bigint NOT NULL,
    status text NOT NULL CHECK (status IN ('created', 'paid', 'failed', 'refunded')),
    transaction_id text NOT NULL DEFAULT '',
    raw jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now(),
    paid_at timestamptz
);

CREATE INDEX IF NOT EXISTS payments_order_idx ON payments(order_id);
CREATE INDEX IF NOT EXISTS payments_session_idx ON payments(session_id);
