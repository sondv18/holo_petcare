// SPDX-License-Identifier: GPL-3.0-or-later
// Migration chỉ THÊM MỚI, không sửa migration đã phát hành. Thời gian lưu mili-giây UTC.
// Bảng nghiệp vụ thú cưng ở 0002, xem docs/02-dac-ta.md mục 7.

export interface Migration {
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    name: '0001_init',
    sql: `
CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at INTEGER NOT NULL);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','manager','cashier','groomer','caretaker')),
  active INTEGER NOT NULL DEFAULT 1,
  last_login_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  meta_json TEXT,
  ip TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_audit_time ON audit_log(created_at);
`,
  },
  {
    // Giai đoạn 1 (0.1): chủ nuôi, thú cưng, tiêm phòng, bảng giá theo loài + hạng cân, chuồng, hàng hóa,
    // phiếu grooming / lưu trú / bán hàng, thanh toán, nhật ký chăm sóc, thu chi, tiền công.
    name: '0002_petcare_core',
    sql: `
CREATE TABLE services (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'groom' CHECK (kind IN ('groom','addon','stay')),
  price INTEGER NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 30,
  coat_surcharge INTEGER NOT NULL DEFAULT 1,
  commission_kind TEXT NOT NULL DEFAULT 'percent' CHECK (commission_kind IN ('percent','fixed')),
  commission_value INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE service_prices (
  service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  species TEXT NOT NULL CHECK (species IN ('dog','cat','other')),
  size TEXT NOT NULL CHECK (size IN ('S','M','L','XL','XXL')),
  price INTEGER NOT NULL,
  minutes INTEGER NOT NULL,
  PRIMARY KEY (service_id, species, size)
);

CREATE TABLE staff (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  user_id TEXT REFERENCES users(id),
  is_groomer INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE staff_service_rates (
  staff_id TEXT NOT NULL REFERENCES staff(id),
  service_id TEXT NOT NULL REFERENCES services(id),
  kind TEXT NOT NULL CHECK (kind IN ('percent','fixed')),
  value INTEGER NOT NULL,
  PRIMARY KEY (staff_id, service_id)
);

CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX idx_customers_phone ON customers(phone) WHERE phone <> '';

CREATE TABLE pets (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  name TEXT NOT NULL,
  species TEXT NOT NULL CHECK (species IN ('dog','cat','other')),
  breed TEXT NOT NULL DEFAULT '',
  sex TEXT NOT NULL DEFAULT 'unknown',
  birth_day TEXT,
  weight_g INTEGER NOT NULL DEFAULT 0,
  long_coat INTEGER NOT NULL DEFAULT 0,
  color TEXT NOT NULL DEFAULT '',
  neutered INTEGER NOT NULL DEFAULT 0,
  temper TEXT NOT NULL DEFAULT 'friendly',
  bite_warning INTEGER NOT NULL DEFAULT 0,
  allergies TEXT NOT NULL DEFAULT '',
  health_note TEXT NOT NULL DEFAULT '',
  care_note TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_pets_customer ON pets(customer_id);

CREATE TABLE vaccinations (
  id TEXT PRIMARY KEY,
  pet_id TEXT NOT NULL REFERENCES pets(id),
  vaccine TEXT NOT NULL,
  given_day TEXT NOT NULL,
  expires_day TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX idx_vaccinations_pet ON vaccinations(pet_id);

-- Ảnh: hồ sơ thú cưng (pet), tình trạng khi nhận / khi giao (order), nhật ký chăm sóc (care)
CREATE TABLE photos (
  id TEXT PRIMARY KEY,
  owner_type TEXT NOT NULL CHECK (owner_type IN ('pet','order','care')),
  owner_id TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_photos_owner ON photos(owner_type, owner_id);

CREATE TABLE kennels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  size TEXT NOT NULL CHECK (size IN ('S','M','L','XL','XXL')),
  species TEXT NOT NULL DEFAULT 'any' CHECK (species IN ('any','dog','cat')),
  daily_rate INTEGER NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sku TEXT NOT NULL DEFAULT '',
  grp TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL,
  cost INTEGER NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE stock_moves (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  kind TEXT NOT NULL CHECK (kind IN ('in','adjust','sale','return')),
  qty INTEGER NOT NULL,
  order_id TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_stock_moves_product ON stock_moves(product_id, created_at);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('groom','stay','retail')),
  status TEXT NOT NULL,
  day TEXT NOT NULL,
  customer_id TEXT REFERENCES customers(id),
  pet_id TEXT REFERENCES pets(id),
  subtotal INTEGER NOT NULL DEFAULT 0,
  discount INTEGER NOT NULL DEFAULT 0,
  discount_reason TEXT NOT NULL DEFAULT '',
  total INTEGER NOT NULL DEFAULT 0,
  forfeit INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  client_key TEXT NOT NULL UNIQUE,
  closed_day TEXT,
  closed_at INTEGER,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  updated_by TEXT,
  updated_at INTEGER NOT NULL,
  cancelled_by TEXT,
  cancelled_at INTEGER,
  cancel_reason TEXT
);
CREATE INDEX idx_orders_day ON orders(day);
CREATE INDEX idx_orders_closed ON orders(closed_day);
CREATE INDEX idx_orders_pet ON orders(pet_id);
CREATE INDEX idx_orders_customer ON orders(customer_id);

CREATE TABLE groom_jobs (
  order_id TEXT PRIMARY KEY REFERENCES orders(id),
  scheduled_at INTEGER NOT NULL,
  minutes INTEGER NOT NULL,
  groomer_id TEXT REFERENCES staff(id),
  weight_g INTEGER NOT NULL DEFAULT 0,
  size TEXT NOT NULL,
  long_coat INTEGER NOT NULL DEFAULT 0,
  intake_note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_groom_jobs_time ON groom_jobs(scheduled_at);

CREATE TABLE stays (
  order_id TEXT PRIMARY KEY REFERENCES orders(id),
  kennel_id TEXT NOT NULL REFERENCES kennels(id),
  start_day TEXT NOT NULL,
  end_day TEXT NOT NULL,
  checkin_at INTEGER,
  checkout_at INTEGER,
  daily_rate INTEGER NOT NULL,
  feeding TEXT NOT NULL DEFAULT ''
);
CREATE INDEX idx_stays_kennel ON stays(kennel_id, start_day);

CREATE TABLE order_lines (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  kind TEXT NOT NULL CHECK (kind IN ('service','product','boarding','surcharge')),
  ref_id TEXT,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  qty INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  minutes INTEGER NOT NULL DEFAULT 0,
  staff_id TEXT,
  discount_share INTEGER NOT NULL DEFAULT 0,
  commission INTEGER NOT NULL DEFAULT 0,
  approval TEXT NOT NULL DEFAULT 'none' CHECK (approval IN ('none','pending','approved','declined')),
  approval_note TEXT NOT NULL DEFAULT '',
  client_key TEXT UNIQUE,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_order_lines_order ON order_lines(order_id);

CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  kind TEXT NOT NULL CHECK (kind IN ('deposit','payment','refund')),
  method TEXT NOT NULL CHECK (method IN ('cash','transfer','card')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  day TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  client_key TEXT UNIQUE,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_payments_order ON payments(order_id);
CREATE INDEX idx_payments_day ON payments(day);

CREATE TABLE order_events (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  kind TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_order_events_order ON order_events(order_id, created_at);

CREATE TABLE incidents (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  note TEXT NOT NULL,
  client_key TEXT UNIQUE,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  ack_at INTEGER,
  ack_note TEXT NOT NULL DEFAULT '',
  ack_by TEXT
);
CREATE INDEX idx_incidents_order ON incidents(order_id);

-- Điều chỉnh phiếu đã chốt: chứng từ trả lại khách, liên kết phiếu gốc (BR-36)
CREATE TABLE adjustments (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  method TEXT NOT NULL,
  day TEXT NOT NULL,
  client_key TEXT UNIQUE,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_adjustments_day ON adjustments(day);

CREATE TABLE stay_meds (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  name TEXT NOT NULL,
  dose TEXT NOT NULL,
  schedule TEXT NOT NULL,
  source TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE care_logs (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('meal','potty','med','walk','note')),
  med_id TEXT REFERENCES stay_meds(id),
  note TEXT NOT NULL DEFAULT '',
  photo_id TEXT,
  client_key TEXT UNIQUE,
  created_by TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_care_logs_order ON care_logs(order_id, created_at);

CREATE TABLE cash_entries (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('in','out')),
  category TEXT NOT NULL,
  amount INTEGER NOT NULL,
  method TEXT NOT NULL DEFAULT 'cash' CHECK (method IN ('cash','transfer','card')),
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL,
  deleted_by TEXT,
  deleted_at INTEGER
);
CREATE INDEX idx_cash_entries_day ON cash_entries(day);
CREATE TABLE cash_counts (
  day TEXT PRIMARY KEY,
  counted INTEGER NOT NULL,
  expected INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE payroll_items (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL REFERENCES staff(id),
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('bonus','penalty','advance','salary')),
  amount INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX idx_payroll_items_day ON payroll_items(day);
CREATE TABLE payroll_periods (
  id TEXT PRIMARY KEY,
  from_day TEXT NOT NULL,
  to_day TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'closed' CHECK (status IN ('closed','reopened')),
  closed_by TEXT,
  closed_at INTEGER NOT NULL,
  reopened_by TEXT,
  reopened_at INTEGER,
  reopen_reason TEXT
);
CREATE TABLE staff_salaries (
  staff_id TEXT NOT NULL REFERENCES staff(id),
  from_day TEXT NOT NULL,
  amount INTEGER NOT NULL,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (staff_id, from_day)
);
`,
  },
];
