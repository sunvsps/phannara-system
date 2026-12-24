CREATE TABLE customers (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  gender text NOT NULL DEFAULT 'F' CHECK (gender IN ('F','M','O')),
  age int CHECK (age BETWEEN 1 AND 120),
  country text NOT NULL DEFAULT '',
  tier text NOT NULL DEFAULT 'Standard Guest',
  notes text NOT NULL DEFAULT '',
  health jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE therapists
  ADD phone text NOT NULL DEFAULT '', ADD age int, ADD years int, ADD languages text NOT NULL DEFAULT '',
  ADD specialty text NOT NULL DEFAULT '', ADD bio text NOT NULL DEFAULT '', ADD cert text NOT NULL DEFAULT '', ADD photo bytea;
ALTER TABLE users ADD name text NOT NULL DEFAULT '';

CREATE TABLE promotions (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  detail text NOT NULL DEFAULT '',
  type text NOT NULL CHECK (type IN ('discount','bonus')),
  pct int CHECK (pct BETWEEN 1 AND 100),
  tier text,
  from_min int, to_min int,
  kinds text[],
  buy int CHECK (buy > 0), free int CHECK (free > 0),
  active boolean NOT NULL DEFAULT true,
  CHECK ((type = 'discount') = (pct IS NOT NULL)),
  CHECK ((type = 'bonus') = (buy IS NOT NULL AND free IS NOT NULL)),
  CHECK ((from_min IS NULL) = (to_min IS NULL) AND (from_min IS NULL OR from_min < to_min))
);
INSERT INTO promotions(name, detail, type, pct, tier, from_min, to_min, kinds, buy, free) VALUES
  ('Happy Hour 10% (11:00–13:00)', 'ส่วนลดนวดเท้าและนวดไทยช่วงกลางวัน', 'discount', 10, NULL, 660, 780, '{thai,foot}', NULL, NULL),
  ('Home Stay Guest 10% Off', 'สำหรับผู้เข้าพัก Ban Thong U Home Stay', 'discount', 10, NULL, NULL, NULL, NULL, NULL, NULL),
  ('Gold Member 10%', 'ส่วนลดสำหรับสมาชิกระดับ Gold', 'discount', 10, 'Gold Member', NULL, NULL, NULL, NULL, NULL),
  ('Package 10 แถม 1', 'ซื้อคอร์ส 10 ครั้ง รับฟรี 1 ครั้ง (อายุ 1 ปี)', 'bonus', NULL, NULL, NULL, NULL, NULL, 10, 1);

-- เงินค่าคอร์สเป็นรายรับในวันที่ขาย (sold_day) วันที่มาใช้คอร์สไม่มีรายรับ แต่มีค่ามือ
-- pay_method ว่าง = ขายก่อนเริ่มใช้ระบบ ไม่นับเป็นรายรับ
CREATE TABLE courses (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id int NOT NULL REFERENCES customers,
  package text NOT NULL,
  total int NOT NULL CHECK (total > 0),
  remaining int NOT NULL CHECK (remaining BETWEEN 0 AND total),
  price int NOT NULL CHECK (price >= 0),
  sold_day date NOT NULL,
  expires date NOT NULL,
  pay_method text CHECK (pay_method IN ('cash','promptpay','card','alipay')),
  active boolean NOT NULL DEFAULT true,
  voided boolean NOT NULL DEFAULT false
);
CREATE INDEX courses_customer ON courses (customer_id);
CREATE INDEX courses_sold ON courses (sold_day);

ALTER TABLE jobs
  ADD customer_id int REFERENCES customers, ADD kind text, ADD oil text NOT NULL DEFAULT '', ADD note text NOT NULL DEFAULT '',
  ADD promo_id int REFERENCES promotions, ADD promo_name text NOT NULL DEFAULT '', ADD course_id int REFERENCES courses,
  DROP CONSTRAINT jobs_pay_method_check, DROP CONSTRAINT jobs_gender_check,
  ADD CONSTRAINT jobs_pay_method_check CHECK (pay_method IN ('cash','promptpay','card','alipay','course')),
  ADD CONSTRAINT jobs_gender_check CHECK (gender IN ('F','M','O')),
  ADD CONSTRAINT jobs_course_check CHECK ((pay_method IS NOT DISTINCT FROM 'course') = (course_id IS NOT NULL));
CREATE INDEX jobs_customer ON jobs (customer_id);
UPDATE jobs SET kind = CASE WHEN b.kind = 'spare' THEN 'thai' ELSE b.kind END FROM beds b WHERE b.id = bed_id;
ALTER TABLE jobs ALTER kind SET NOT NULL;

CREATE TABLE course_log (
  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  course_id int NOT NULL REFERENCES courses,
  delta int NOT NULL,
  remaining int NOT NULL,
  action text NOT NULL,
  job_id int REFERENCES jobs,
  user_id int REFERENCES users
);
-- รูปใบกรอกข้อมูลลูกค้า (ลายมือ)
CREATE TABLE job_forms (job_id int PRIMARY KEY REFERENCES jobs ON DELETE CASCADE, image bytea NOT NULL);
CREATE INDEX audit_user ON audit (user_id, id);
