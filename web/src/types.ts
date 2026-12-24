// รูปร่างข้อมูลที่ API ส่งมา (ดู server/app.js, server/admin.js, server/reports.js)
export type Role = 'owner' | 'reception';
export type Gender = 'F' | 'M' | 'O';
export type Method = 'cash' | 'promptpay' | 'card' | 'alipay';
export type PayMethod = Method | 'course';
export type JobStatus = 'pend' | 'in' | 'paid';
export type Kind = 'thai' | 'oil' | 'foot';
export type BedKind = Kind | 'spare';

export interface Support { name: string; phone: string }
export interface Me { username: string; name: string; role: Role }
export interface Health { flag: boolean; conditions: string[]; note: string; /** ลูกค้ายินยอมให้เก็บรายละเอียดไหม ไม่มีค่า = ยังไม่ได้ถาม */ consent?: boolean }

export interface Therapist { id: string; name: string; nick: string; gender: Gender; photo: string | null; arrived: number | null; left_at: number | null }
export interface Bed { id: string; name: string; kind: BedKind }
export interface Service { id: string; name: string; kind: Kind; minutes: number; price: number }
/** โปรแกรมนวดหนึ่งตัวพร้อมทุกเวลาและราคา สำหรับหน้าจัดการ */
export interface Program { id: string; name: string; kind: Kind; active: boolean; options: { minutes: number; price: number }[] }
export interface PunchRow { day: string; therapist_id: string; name: string; nick: string; arrived: number; left_at: number | null; /** ลืมตอกออก ระบบใส่เวลาให้ */ auto_left: boolean }
export interface Attendance { month: string; therapists: { id: string; name: string; nick: string }[]; rows: PunchRow[] }
export interface Promotion {
  id: string; name: string; detail: string; pct: number | null; type: 'discount' | 'bonus'; active: boolean;
  tier: string | null; kinds: Kind[] | null; from_min: number | null; to_min: number | null;
}
/** service_name ว่าง = คอร์สเก่าที่ไม่ได้ผูกโปรแกรม */
export interface DayCourse { id: string; customer_id: string; package: string; remaining: number; service_id: string | null; service_name: string | null; minutes: number | null }
export interface Job {
  id: string; day: string; start_min: number; end_min: number; minutes: number; service_name: string; price: number;
  customer: string; gender: Gender; therapist_id: string; bed_id: string; source: 'booking' | 'walkin' | 'past'; requested: boolean;
  status: JobStatus; health: Health | null; known_health: Health | null; net: number | null; commission: number | null;
  pay_method: PayMethod | null; kind: Kind; oil: string; note: string; promo_id: string | null; promo_name: string | null;
  service_id: string | null; course_id: string | null; course_package: string | null; customer_id: string | null; here_min: number | null;
  therapist: string; therapist_nick: string; bed: string; phone: string | null; tier: string | null; age: number | null;
  country: string | null; has_form: boolean;
}
/** ลำดับคิวจากเซิร์ฟเวอร์ n = จำนวนงานที่รับแล้ว, off = ยังไม่มาหรือกลับแล้ว */
export interface Rank { id: string; n: number; off: boolean }
export interface Day {
  day: string; today: string; clock: number; closed: boolean; therapists: Therapist[]; beds: Bed[]; services: Service[];
  jobs: Job[]; ranking: Rank[]; promotions: Promotion[]; courses: DayCourse[]; conditions: string[];
}

export interface PreviewResult { error?: string; therapist: string; bed: string; start: number; end: number; wait: number; ask?: boolean; waitUntil?: number | null; price: number }
export interface Hint { short?: { name: string; minutes: number } | null; earliest?: { start: number; therapists: string[] } | null }
export interface Preview { hint: Hint | null; results: PreviewResult[]; line: { id: string; n: number; wait: number }[]; beds: string[] }

export type ByMethod = Record<Method, number>;
export interface Expense { id: string; title: string; category: string; amount: number; method: Method }
export interface Payout { id: string; therapist_id: string; therapist: string; amount: number; method: Method; for_day: string | null }
export interface Commission { id: string; name: string; nick: string; jobs: number; earned: number; owed: number }
export interface Backlog { day: string; id: string; name: string; owed: number }
export interface CourseSale { id: string; customer: string; package: string; total: number; price: number; pay_method: Method }
export interface Closing { expected: ByMethod; counted: ByMethod; diff: number; closed_at: string; note: string; closed_by: string }
export interface Accounts {
  day: string; who: Record<string, string>; revenue: number; courseRevenue: number; commission: number; expense: number;
  paidCount: number; openCount: number; openAmount: number; float: number; flow: Record<Method, { in: number; out: number }>;
  expected: ByMethod; expenses: Expense[]; payouts: Payout[]; therapists: Commission[]; backlog: Backlog[]; unclosed: string[];
  courseSales: CourseSale[]; closing: Closing | null;
}
export interface PeriodRow { day: string; jobs: number; revenue: number; commission: number; expense: number; open: number; days: number; closed: number; diff: number }
export interface Period { rows: PeriodRow[]; cats: { category: string; n: number; amount: number }[]; expenses: (Expense & { day: string })[] }
export interface TherapistJobs { jobs: { day: string; start_min: number; service_name: string; minutes: number; customer: string; pay_method: PayMethod; net: number; commission: number }[]; paid: number }

export type ColumnType = 'text' | 'int' | 'money' | 'day' | 'time';
export interface ReportColumn { h: string; k: string; t: ColumnType; sum?: boolean }
export type ReportRow = Record<string, string | number | null>;
export interface Report { key: string; title: string; cols: ReportColumn[]; rows: ReportRow[] }

export interface CustomerCourse { id: string; package: string; remaining: number; total: number; expires: string }
export interface Customer {
  id: string; name: string; phone: string; gender: Gender; age: number | null; country: string; tier: string; health: Health | null; notes: string;
  visits: number; last: { day: string; service: string; therapist: string } | null; courses: CustomerCourse[];
}
export interface Visit { service_name: string; minutes: number; day: string; start_min: number; nick: string; bed: string; promo_name: string | null; pay_method: PayMethod; net: number }
export interface CustomerDetail extends Omit<Customer, 'visits' | 'last'> { history: Visit[] }
export interface CustomerList { customers: Customer[]; tiers: string[] }

export interface Course { id: string; customer: string; phone: string; tier: string; package: string; total: number; remaining: number; price: number; expires: string; pay_method: Method | null; service_name: string | null }
export interface CourseLog { customer: string; action: string; package: string; therapist: string | null; remaining: number; total: number; at: string }
export interface Courses { courses: Course[]; promotions: Promotion[]; log: CourseLog[]; tiers: string[] }

export interface StaffMember {
  id: string; name: string; nick: string; gender: Gender; age: number | null; years: number | null; specialty: string; languages: string; cert: string; bio: string; phone: string;
  photo: string | null; active: boolean; arrived: number | null; left_at: number | null; jobs: number; earned: number; owed: number;
}
export interface User { id: string; username: string; name: string; role: Role; active: boolean }
export interface Staff { month: string; therapists: StaffMember[]; users: User[] }

export interface AuditRow {
  id: string; at: string; action: string; user: string | null; detail: Record<string, any> | null; customer: string | null; service_name: string | null;
  job_day: string | null; start_min: number; therapist: string | null; package: string | null; promotion: string | null; target: string | null;
}
/** สิ่งที่คนอื่นเพิ่งทำ */
export interface AlertRow { id: string; action: string; user: string | null; customer: string | null; day: string | null; start_min: number | null; therapist: string | null; source: string | null; net: number | null }
export interface Audit { rows: AuditRow[]; users: { id: string; name: string }[] }
