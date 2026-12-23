-- ลูกค้ามาถึงแล้วแต่หมอนวดหรือเตียงยังไม่ว่าง (นาทีของวัน)
ALTER TABLE jobs ADD COLUMN here_min int CHECK (here_min BETWEEN 0 AND 1439);
-- ค่ามือที่จ่ายช้ากว่าวันทำงาน: day = วันที่เงินออก, for_day = วันที่ทำงาน (ว่าง = วันเดียวกัน)
ALTER TABLE payouts ADD COLUMN for_day date CHECK (for_day <= day);
ALTER TABLE closings ADD COLUMN note text NOT NULL DEFAULT '';
-- งานที่ลืมเก็บเงินเมื่อวาน ต้องไม่ทำให้วันนี้ลงคิวหมอหรือเตียงนั้นไม่ได้
DROP INDEX therapist_one_active;
DROP INDEX bed_one_active;
CREATE UNIQUE INDEX therapist_one_active ON jobs (day, therapist_id) WHERE status = 'in';
CREATE UNIQUE INDEX bed_one_active ON jobs (day, bed_id) WHERE status = 'in';
