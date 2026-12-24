-- ทุกตารางมี id ของตัวเองเป็น UUID ข้อมูลเดิมอยู่ครบและยังอ้างถึงกันถูกตัว
-- UUID v7 ขึ้นต้นด้วยเวลา ตามด้วยเลขนับ จึงเรียงตาม id แล้วได้ลำดับที่บันทึก (หน้าประวัติและการแจ้งเตือนใช้ข้อนี้)
CREATE SEQUENCE uuid_v7_seq AS int MINVALUE 0 MAXVALUE 268435455 START 0 CYCLE;
CREATE FUNCTION uuid_v7() RETURNS uuid LANGUAGE plpgsql VOLATILE AS $$
DECLARE
  n text := lpad(to_hex(nextval('public.uuid_v7_seq')), 7, '0');
  ms text := lpad(to_hex(floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint), 12, '0');
BEGIN
  RETURN (ms || '7' || left(n, 3) || '8' || right(n, 4) || right(replace(gen_random_uuid()::text, '-', ''), 11))::uuid;
END $$;

-- เลขเดิม → UUID ใหม่ ตามลำดับเดิม
CREATE TEMP TABLE id_map (tbl text, old int, new uuid NOT NULL, PRIMARY KEY (tbl, old));
CREATE TEMP TABLE id_fks AS
  SELECT c.conrelid::regclass::text AS tbl, a.attname::text AS col, c.confrelid::regclass::text AS ref, c.conname::text AS name, pg_get_constraintdef(c.oid) AS def
  FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
  WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace;
CREATE FUNCTION pg_temp.new_id(t text, o int) RETURNS uuid LANGUAGE sql STABLE AS 'SELECT new FROM pg_temp.id_map WHERE tbl = t AND old = o';

-- เปลี่ยนชนิดของคอลัมน์เดิม index, CHECK และกฎห้ามคิวซ้อน (EXCLUDE) จึงยังอยู่ครบ
DO $$
DECLARE t text; f record;
BEGIN
  FOR f IN SELECT * FROM id_fks LOOP EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', f.tbl, f.name); END LOOP;
  FOREACH t IN ARRAY ARRAY['users','audit','therapists','beds','services','promotions','customers','jobs','courses','course_log','expenses','payouts'] LOOP
    EXECUTE format('INSERT INTO id_map SELECT %L, id, uuid_v7() FROM (SELECT id FROM %I ORDER BY id) s', t, t);
    EXECUTE format('ALTER TABLE %I ALTER id DROP IDENTITY', t);
    EXECUTE format('ALTER TABLE %I ALTER id TYPE uuid USING pg_temp.new_id(%L, id), ALTER id SET DEFAULT uuid_v7()', t, t);
  END LOOP;
  FOR f IN SELECT * FROM id_fks LOOP EXECUTE format('ALTER TABLE %I ALTER %I TYPE uuid USING pg_temp.new_id(%L, %I)', f.tbl, f.col, f.ref, f.col); END LOOP;
  FOR f IN SELECT * FROM id_fks LOOP EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I %s', f.tbl, f.name, f.def); END LOOP;
END $$;

-- ตารางที่เคยใช้วันที่หรือค่าอื่นเป็นรหัสหลัก ค่าเดิมยังห้ามซ้ำเหมือนเดิม
ALTER TABLE sessions DROP CONSTRAINT sessions_pkey, ADD id uuid DEFAULT uuid_v7() PRIMARY KEY, ADD CONSTRAINT sessions_token_hash_key UNIQUE (token_hash);
ALTER TABLE attendance DROP CONSTRAINT attendance_pkey, ADD id uuid DEFAULT uuid_v7() PRIMARY KEY, ADD CONSTRAINT attendance_day_therapist_id_key UNIQUE (day, therapist_id);
ALTER TABLE job_forms DROP CONSTRAINT job_forms_pkey, ADD id uuid DEFAULT uuid_v7() PRIMARY KEY, ADD CONSTRAINT job_forms_job_id_key UNIQUE (job_id);
ALTER TABLE floats DROP CONSTRAINT floats_pkey, ADD id uuid DEFAULT uuid_v7() PRIMARY KEY, ADD CONSTRAINT floats_day_key UNIQUE (day);
ALTER TABLE closings DROP CONSTRAINT closings_pkey, ADD id uuid DEFAULT uuid_v7() PRIMARY KEY, ADD CONSTRAINT closings_day_key UNIQUE (day);

-- ประวัติการทำงานเก็บเลขเดิมไว้ใน JSON ด้วย รายการที่ถูกลบไปแล้วไม่มี id ใหม่ให้ชี้ จึงเป็น null
CREATE FUNCTION pg_temp.swap(d jsonb, path text[], tbl text) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN tbl IS NOT NULL AND jsonb_typeof(d #> path) = 'number' THEN jsonb_set(d, path, coalesce(to_jsonb(pg_temp.new_id(tbl, (d #>> path)::int)), 'null')) ELSE d END $$;
UPDATE audit SET detail = pg_temp.swap(detail, '{id}', CASE split_part(action, '.', 1)
  WHEN 'therapist' THEN 'therapists' WHEN 'user' THEN 'users' WHEN 'customer' THEN 'customers' WHEN 'course' THEN 'courses' WHEN 'promotion' THEN 'promotions'
  WHEN 'expense' THEN 'expenses' WHEN 'expenses' THEN 'expenses' WHEN 'payout' THEN 'payouts' WHEN 'payouts' THEN 'payouts' END);
UPDATE audit SET detail = pg_temp.swap(pg_temp.swap(pg_temp.swap(pg_temp.swap(detail, '{jobId}', 'jobs'), '{therapistId}', 'therapists'), '{therapist_id}', 'therapists'), '{courseId}', 'courses');
UPDATE audit SET detail = pg_temp.swap(pg_temp.swap(pg_temp.swap(pg_temp.swap(detail, '{from,therapist}', 'therapists'), '{to,therapist}', 'therapists'), '{from,bed}', 'beds'), '{to,bed}', 'beds') WHERE action = 'job.edit';

DROP TABLE id_map, id_fks;
