import type { BedKind, Gender, JobStatus, Kind, Method, PayMethod } from '../types';

/** เวลาเปิดและปิดร้าน นับเป็นนาทีหลังเที่ยงคืน */
export const OPEN = 660;
export const CLOSE = 1260;

export const METHODS: Method[] = ['cash', 'promptpay', 'card', 'alipay'];
export const METHOD_LABEL: Record<Method, string> = { cash: 'เงินสด', promptpay: 'PromptPay', card: 'บัตร', alipay: 'Alipay' };
export const PAY_LABEL: Record<PayMethod, string> = { ...METHOD_LABEL, course: 'ตัดคอร์ส' };
export const PAY_ICON: Record<PayMethod, string> = { cash: 'payments', promptpay: 'qr_code_2', card: 'credit_card', alipay: 'account_balance_wallet', course: 'card_membership' };
export const STATUS_LABEL: Record<JobStatus, string> = { pend: 'รอยืนยัน', in: 'กำลังนวดอยู่', paid: 'จ่ายแล้ว' };
export const GENDER_LABEL: Record<Gender, string> = { F: 'หญิง', M: 'ชาย', O: 'อื่นๆ' };
export const BED_LABEL: Record<BedKind, string> = { thai: 'เตียงไทย', oil: 'เตียง Oil', foot: 'เก้าอี้นวดเท้า', spare: 'ฟูกสำรอง' };
export const KIND_LABEL: Record<Kind, string> = { thai: 'นวดไทย', oil: 'นวดน้ำมัน', foot: 'นวดเท้า' };
export const TIERS = ['Standard Guest', 'Walk-in Guest', 'Silver Member', 'Gold Member', 'VIP Member'];
export const SALARY = 'เงินเดือนพนักงาน';
/** หมวดรายจ่าย: ชื่อที่บันทึก ไอคอน และตัวอย่างรายละเอียด เรียงจากที่จ่ายบ่อย */
export const EXPENSE_CATEGORIES: { name: string; icon: string; example: string }[] = [
  { name: 'สมุนไพรและน้ำมัน', icon: 'spa', example: 'ลูกประคบ 10 ลูก' },
  { name: 'ซักรีด', icon: 'local_laundry_service', example: 'ซักผ้าปูเตียง 20 ผืน' },
  { name: 'ค่าน้ำ / ค่าไฟ', icon: 'bolt', example: 'ค่าไฟเดือนนี้' },
  { name: SALARY, icon: 'badge', example: 'เงินเดือนนก' },
  { name: 'ซ่อมบำรุง / อื่นๆ', icon: 'build', example: 'ซ่อมแอร์ห้องนวด' },
];
