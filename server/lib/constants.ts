export const RATE = 40; // ค่ามือ % ของราคาหลังหักส่วนลด
export const METHODS = ['cash', 'promptpay', 'card', 'alipay'] as const;
export type Method = (typeof METHODS)[number];
export const DEFAULT_FLOAT = 1000;
export const KINDS = ['thai', 'oil', 'foot'] as const;
/** ชื่อที่ใช้แทนลูกค้าที่ขอให้ลบข้อมูลแล้ว ในงานและบัญชีเก่า */
export const DELETED_CUSTOMER = 'ลูกค้าที่ลบข้อมูลแล้ว';
export const TIERS = ['Standard Guest', 'Walk-in Guest', 'Silver Member', 'Gold Member', 'VIP Member'] as const;
export const CONDITIONS = ['ความดันสูง / ต่ำเกินเกณฑ์', 'โรคผิวหนัง / แพ้ผลิตภัณฑ์', 'ปัญหาหัวใจ', 'อาการทางสมอง / ระบบประสาท', 'เส้นเลือดขอด / ปัญหาเส้นเลือด', 'ปัญหาเอ็น ข้อ กระดูก', 'ผ่าตัดภายใน 6 เดือนที่ผ่านมา', 'ตั้งครรภ์', 'ประจำเดือน', 'เจ็บปวดหรือมีจุดที่ต้องเลี่ยง'] as const;
