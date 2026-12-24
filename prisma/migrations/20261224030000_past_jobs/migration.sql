-- งานที่เจ้าของร้านลงย้อนหลัง (source = 'past') ไม่มีใครถามข้อมูลสุขภาพไว้ จึงเว้นว่างได้ งานปกติยังต้องมีเหมือนเดิม
ALTER TABLE jobs DROP CONSTRAINT jobs_source_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_source_check CHECK (source IN ('booking','walkin','past'));
ALTER TABLE jobs DROP CONSTRAINT jobs_check1;
ALTER TABLE jobs ADD CONSTRAINT jobs_health_check CHECK (status NOT IN ('in','paid') OR health IS NOT NULL OR source = 'past');
