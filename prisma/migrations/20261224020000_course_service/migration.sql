-- คอร์สผูกกับโปรแกรมและเวลาที่ขาย ตัดได้เฉพาะงานที่ตรงกัน
-- service_id ใช้เทียบ (โปรแกรมเปลี่ยนชื่อแล้วยังตรงกัน) ชื่อและเวลาเป็นสำเนา ณ วันที่ขาย ใช้เมื่อแถวใน services ถูกลบแล้วสร้างใหม่
-- คอร์สที่ขายก่อนหน้านี้มีแค่ชื่อที่พิมพ์เอง เดาโปรแกรมให้ไม่ได้ จึงปล่อยว่างและตัดได้ทุกโปรแกรมเหมือนเดิม
ALTER TABLE courses
  ADD service_id uuid REFERENCES services ON DELETE SET NULL, ADD service_name text, ADD minutes int CHECK (minutes > 0),
  ADD CONSTRAINT courses_service_check CHECK ((service_name IS NULL) = (minutes IS NULL) AND (service_id IS NULL OR service_name IS NOT NULL));
ALTER TABLE jobs ADD service_id uuid REFERENCES services ON DELETE SET NULL;
UPDATE jobs j SET service_id = s.id FROM services s WHERE s.name = j.service_name AND s.minutes = j.minutes;
