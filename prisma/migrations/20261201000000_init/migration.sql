CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS users (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username text NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('reception','owner')),
  pass_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id int NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS therapists (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE,
  nick text NOT NULL,
  gender text NOT NULL CHECK (gender IN ('F','M')),
  sort int NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS attendance (
  day date NOT NULL,
  therapist_id int NOT NULL REFERENCES therapists,
  arrived int NOT NULL CHECK (arrived BETWEEN 0 AND 1439),
  left_at int CHECK (left_at >= arrived),
  PRIMARY KEY (day, therapist_id)
);
CREATE TABLE IF NOT EXISTS beds (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('thai','oil','foot','spare')),
  sort int NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS services (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('thai','oil','foot')),
  minutes int NOT NULL CHECK (minutes > 0),
  price int NOT NULL CHECK (price > 0),
  sort int NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  UNIQUE (name, minutes)
);
-- Times are minutes after midnight, Bangkok time. Money is whole baht.
CREATE TABLE IF NOT EXISTS jobs (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  day date NOT NULL,
  start_min int NOT NULL CHECK (start_min BETWEEN 0 AND 1439),
  end_min int NOT NULL,
  minutes int NOT NULL,
  service_name text NOT NULL,
  price int NOT NULL,
  customer text NOT NULL,
  gender text NOT NULL CHECK (gender IN ('F','M')),
  therapist_id int NOT NULL REFERENCES therapists,
  bed_id int NOT NULL REFERENCES beds,
  source text NOT NULL CHECK (source IN ('booking','walkin')),
  requested boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pend' CHECK (status IN ('pend','in','paid','cancelled')),
  health jsonb,
  discount_pct int NOT NULL DEFAULT 0 CHECK (discount_pct BETWEEN 0 AND 100),
  net int,
  commission int,
  pay_method text CHECK (pay_method IN ('cash','promptpay','card','alipay')),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  slot tsrange GENERATED ALWAYS AS (tsrange(
    day + start_min * interval '1 minute', day + end_min * interval '1 minute')) STORED,
  CHECK (end_min > start_min),
  CHECK (status NOT IN ('in','paid') OR health IS NOT NULL),
  CHECK ((status = 'paid') = (net IS NOT NULL AND commission IS NOT NULL AND pay_method IS NOT NULL)),
  CONSTRAINT therapist_overlap EXCLUDE USING gist (therapist_id WITH =, slot WITH &&) WHERE (status <> 'cancelled'),
  CONSTRAINT bed_overlap EXCLUDE USING gist (bed_id WITH =, slot WITH &&) WHERE (status <> 'cancelled')
);
CREATE INDEX IF NOT EXISTS jobs_day ON jobs (day);
CREATE UNIQUE INDEX IF NOT EXISTS therapist_one_active ON jobs (therapist_id) WHERE status = 'in';
CREATE UNIQUE INDEX IF NOT EXISTS bed_one_active ON jobs (bed_id) WHERE status = 'in';

CREATE TABLE IF NOT EXISTS expenses (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  day date NOT NULL,
  title text NOT NULL,
  category text NOT NULL,
  amount int NOT NULL CHECK (amount > 0),
  method text NOT NULL CHECK (method IN ('cash','promptpay','card'))
);
CREATE INDEX IF NOT EXISTS expenses_day ON expenses (day);
CREATE TABLE IF NOT EXISTS payouts (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  day date NOT NULL,
  therapist_id int NOT NULL REFERENCES therapists,
  amount int NOT NULL CHECK (amount > 0),
  method text NOT NULL CHECK (method IN ('cash','promptpay'))
);
CREATE INDEX IF NOT EXISTS payouts_day ON payouts (day);
CREATE TABLE IF NOT EXISTS floats (day date PRIMARY KEY, amount int NOT NULL CHECK (amount >= 0));
CREATE TABLE IF NOT EXISTS closings (
  day date PRIMARY KEY,
  expected jsonb NOT NULL,
  counted jsonb NOT NULL,
  diff int NOT NULL,
  closed_by int NOT NULL REFERENCES users,
  closed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  user_id int REFERENCES users,
  action text NOT NULL,
  detail jsonb NOT NULL
);
