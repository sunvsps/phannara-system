// รูปร่างข้อมูลที่ API ส่งมา (ดู server/app.js, server/admin.js, server/reports.js)
export type Role = 'owner' | 'reception';
export type Gender = 'F' | 'M' | 'O';
export type Method = 'cash' | 'promptpay' | 'card' | 'alipay';
export type PayMethod = Method | 'course';
export type JobStatus = 'pend' | 'in' | 'paid';
export type Kind = 'thai' | 'oil' | 'foot';
export type BedKind = Kind | 'spare';

export interface Me { username: string; name: string; role: Role }
export interface Health { flag: boolean; conditions: string[]; note: string }

export interface Therapist { id: number; name: string; nick: string; gender: Gender; photo: string | null; arrived: number | null; left_at: number | null }
export interface Bed { id: number; name: string; kind: BedKind }
export interface Service { id: number; name: string; kind: Kind; minutes: number; price: number }
export interface Promotion {
  id: number; name: string; detail: string; pct: number | null; type: 'discount' | 'bonus'; active: boolean;
  tier: string | null; kinds: Kind[] | null; from_min: number | null; to_min: number | null;
}
export interface DayCourse { id: number; customer_id: number; package: string; remaining: number }
export interface Job {
  id: number; day: string; start_min: number; end_min: number; minutes: number; service_name: string; price: number;
  customer: string; gender: Gender; therapist_id: number; bed_id: number; source: 'booking' | 'walkin'; requested: boolean;
  status: JobStatus; health: Health | null; known_health: Health | null; net: number | null; commission: number | null;
  pay_method: PayMethod | null; kind: Kind; oil: string; note: string; promo_id: number | null; promo_name: string | null;
  course_id: number | null; course_package: string | null; customer_id: number | null; here_min: number | null;
  therapist: string; therapist_nick: string; bed: string; phone: string | null; tier: string | null; age: number | null;
  country: string | null; has_form: boolean;
}
/** ลำดับคิวจากเซิร์ฟเวอร์ n = จำนวนงานที่รับแล้ว, off = ยังไม่มาหรือกลับแล้ว */
export interface Rank { id: number; n: number; off: boolean }
export interface Day {
  day: string; today: string; clock: number; closed: boolean; therapists: Therapist[]; beds: Bed[]; services: Service[];
  jobs: Job[]; ranking: Rank[]; promotions: Promotion[]; courses: DayCourse[]; conditions: string[];
}

export interface PreviewResult { error?: string; therapist: string; bed: string; start: number; end: number; wait: number; ask?: boolean; waitUntil?: number | null; price: number }
export interface Hint { short?: { name: string; minutes: number } | null; earliest?: { start: number; therapists: string[] } | null }
export interface Preview { hint: Hint | null; results: PreviewResult[]; line: { id: number; n: number; wait: number }[]; beds: number[] }

export type ByMethod = Record<Method, number>;
export interface Expense { id: number; title: string; category: string; amount: number; method: Method }
export interface Payout { id: number; therapist_id: number; therapist: string; amount: number; method: Method; for_day: string | null }
export interface Commission { id: number; name: string; nick: string; jobs: number; earned: number; owed: number }
export interface Backlog { day: string; id: number; name: string; owed: number }
export interface CourseSale { id: number; customer: string; package: string; total: number; price: number; pay_method: Method }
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

export interface CustomerCourse { id: number; package: string; remaining: number; total: number; expires: string }
export interface Customer {
  id: number; name: string; phone: string; gender: Gender; age: number | null; country: string; tier: string; health: Health | null; notes: string;
  visits: number; last: { day: string; service: string; therapist: string } | null; courses: CustomerCourse[];
}
export interface Visit { service_name: string; minutes: number; day: string; start_min: number; nick: string; bed: string; promo_name: string | null; pay_method: PayMethod; net: number }
export interface CustomerDetail extends Omit<Customer, 'visits' | 'last'> { history: Visit[] }
export interface CustomerList { customers: Customer[]; tiers: string[] }

export interface Course { id: number; customer: string; phone: string; tier: string; package: string; total: number; remaining: number; price: number; expires: string; pay_method: Method | null }
export interface CourseLog { customer: string; action: string; package: string; therapist: string | null; remaining: number; total: number; at: string }
export interface Courses { courses: Course[]; promotions: Promotion[]; log: CourseLog[]; tiers: string[] }

export interface StaffMember {
  id: number; name: string; nick: string; gender: Gender; age: number | null; years: number | null; specialty: string; languages: string; cert: string; bio: string; phone: string;
  photo: string | null; active: boolean; arrived: number | null; left_at: number | null; jobs: number; earned: number; owed: number;
}
export interface User { id: number; username: string; name: string; role: Role; active: boolean }
export interface Staff { month: string; therapists: StaffMember[]; users: User[] }

export interface AuditRow {
  id: number; at: string; action: string; user: string | null; detail: Record<string, any> | null; customer: string | null; service_name: string | null;
  job_day: string | null; start_min: number; therapist: string | null; package: string | null; promotion: string | null; target: string | null;
}
export interface Audit { rows: AuditRow[]; users: { id: number; name: string }[] }
