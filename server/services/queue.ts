// กติกาจัดคิวหมอนวดที่ร้านยืนยันแล้ว (ดู mockups/queue-logic.html)
export const WAIT = 10; // นาทีที่ลูกค้ารอได้ เพื่อให้หมอที่ถึงคิวก่อนไม่เสียคิว
export const OPEN = 11 * 60;
export const CLOSE = 21 * 60;

export interface QueueTherapist { id: number; name: string; gender: string; sort: number; arrived?: number | null; left_at?: number | null }
export interface QueueBed { id: number; name: string; kind: string }
export interface QueueJob { therapist_id: number; bed_id: number; start_min: number; end_min: number; status: string }
export interface QueueItem { gender: string; kind: string; minutes: number; price: number; start: number; therapistId?: number; bedId?: number; rush?: boolean }
/** now = นาทีปัจจุบัน หรือ null ถ้าไม่ใช่วันนี้ */
export interface QueueContext { therapists: QueueTherapist[]; beds: QueueBed[]; jobs: QueueJob[]; now: number | null }
interface Turn { t: QueueTherapist; wait: number; n: number }
interface Failed { error: string }
export interface Placed { error?: undefined; therapist: QueueTherapist; bed: QueueBed; start: number; end: number; wait: number; ask: boolean; waitUntil: number | null }

// งานที่นวดเกินเวลายังถือว่าไม่ว่าง จนกว่าจะกดเก็บเงิน
const endOf = (j: QueueJob, now: number | null) => (j.status === 'in' && now != null ? Math.max(j.end_min, now + 1) : j.end_min);
const isFree = (ctx: QueueContext, key: 'therapist_id' | 'bed_id', id: number, s: number, e: number) => !ctx.jobs.some((j) => j[key] === id && s < endOf(j, ctx.now) && j.start_min < e);
const canWork = (ctx: QueueContext, t: QueueTherapist, s: number) => (ctx.now == null ? true : t.left_at == null && (s > ctx.now + WAIT || t.arrived != null));
const byTurn = (a: Pick<Turn, 't' | 'n'>, b: Pick<Turn, 't' | 'n'>) => a.n - b.n || (a.t.arrived ?? 9999) - (b.t.arrived ?? 9999) || a.t.sort - b.t.sort;

/** หมอที่ว่าง หรือเสร็จภายใน 10 นาที: งานน้อยกว่าก่อน เท่ากันดูเวลามาถึงร้าน */
export function line(ctx: QueueContext, { start, minutes, rush }: Pick<QueueItem, 'start' | 'minutes' | 'rush'>) {
  const out: Turn[] = [];
  for (const t of ctx.therapists) {
    if (!canWork(ctx, t, start)) continue;
    for (let wait = 0; wait <= (rush ? 0 : WAIT); wait++) {
      if (!isFree(ctx, 'therapist_id', t.id, start + wait, start + wait + minutes)) continue;
      out.push({ t, wait, n: ctx.jobs.filter((j) => j.therapist_id === t.id && j.start_min < start).length });
      break;
    }
  }
  return out.sort(byTurn);
}

export const freeBeds = (ctx: QueueContext, kind: string, s: number, e: number) =>
  ctx.beds.filter((b) => (b.kind === kind || (kind === 'thai' && b.kind === 'spare')) && isFree(ctx, 'bed_id', b.id, s, e));

function pick(ctx: QueueContext, item: QueueItem, femalesLeft: number): Failed | Placed {
  let choice: Pick<Turn, 't' | 'wait'> | undefined;
  let ask = false;
  let waitUntil: number | null = null;
  if (item.start < OPEN) return { error: 'ร้านเปิด 11:00' };
  if (item.therapistId) {
    const t = ctx.therapists.find((x) => x.id === item.therapistId);
    if (!t) return { error: 'ไม่พบหมอนวดคนนี้' };
    if (!canWork(ctx, t, item.start)) return { error: `${t.name} ยังไม่ได้ลงเวลาถึงร้าน หรือกลับแล้ว` };
    if (!isFree(ctx, 'therapist_id', t.id, item.start, item.start + item.minutes)) return { error: `${t.name} ไม่ว่างเวลานี้` };
    choice = { t, wait: 0 };
  } else {
    const q = line(ctx, item);
    choice = q[0];
    if (item.gender === 'F') {
      const f = q.find((x) => x.t.gender === 'F');
      if (f) choice = f;
      else if (choice) {
        ask = true;
        const ends = ctx.therapists.filter((t) => t.gender === 'F' && canWork(ctx, t, item.start))
          .flatMap((t) => ctx.jobs.filter((j) => j.therapist_id === t.id && j.start_min <= item.start && endOf(j, ctx.now) > item.start).map((j) => endOf(j, ctx.now)));
        waitUntil = ends.length ? Math.min(...ends) : null;
      }
    } else if (choice?.t.gender === 'F' && q.filter((x) => x.t.gender === 'F').length <= femalesLeft) {
      choice = q.find((x) => x.t.gender === 'M') || choice; // เก็บหมอหญิงไว้ให้ลูกค้าหญิงที่มาพร้อมกัน
    }
    if (!choice) return { error: item.rush ? 'ไม่มีหมอนวดว่างทันที' : 'ไม่มีหมอนวดว่าง หรือเสร็จภายใน 10 นาที' };
  }
  const start = item.start + choice.wait;
  const end = start + item.minutes;
  if (end > CLOSE) return { error: 'นวดเสร็จหลังร้านปิด 21:00' };
  const beds = freeBeds(ctx, item.kind, start, end);
  const bed = item.bedId ? beds.find((b) => b.id === item.bedId) : beds[0];
  if (!bed) return { error: item.bedId ? 'จุดบริการนี้ไม่ว่าง' : 'จุดบริการเต็มเวลานี้' };
  return { therapist: choice.t, bed, start, end, wait: choice.wait, ask, waitUntil };
}

/** ลูกค้ามาพร้อมกันหลายคน: คนที่ระบุหมอก่อน แล้วงานราคาสูงได้หมอคิวต้น */
export function assign(ctx: QueueContext, items: QueueItem[]) {
  const jobs = [...ctx.jobs];
  const order = items.map((_, i) => i).sort((a, b) => Number(Boolean(items[b].therapistId)) - Number(Boolean(items[a].therapistId)) || items[b].price - items[a].price || a - b);
  const out: (Failed | Placed)[] = [];
  order.forEach((i, k) => {
    const femalesLeft = order.slice(k + 1).filter((x) => items[x].gender === 'F' && !items[x].therapistId).length;
    const r = pick({ ...ctx, jobs }, items[i], femalesLeft);
    if (r.error === undefined) jobs.push({ therapist_id: r.therapist.id, bed_id: r.bed.id, start_min: r.start, end_min: r.end, status: 'pend' });
    out[i] = r;
  });
  return out;
}

/** จัดไม่ได้หรือเริ่มไม่พร้อมกัน: หาเวลาเร็วสุดที่ทุกคนเริ่มพร้อมกันได้ และหมอที่ว่างตอนนี้แต่รับได้สั้นกว่า */
export function suggest(ctx: QueueContext, items: QueueItem[]) {
  const from = Math.max(...items.map((x) => x.start));
  let earliest: { start: number; therapists: string[] } | null = null;
  for (let s = from; s < CLOSE && earliest == null; s = Math.floor(s / 5) * 5 + 5) {
    const r = assign(ctx, items.map((x) => ({ ...x, start: s })));
    if (r.every((x): x is Placed => x.error === undefined && !x.ask && x.start === s)) earliest = { start: s, therapists: r.map((x) => x.therapist.name) };
  }
  const x = items.at(-1)!;
  const short = x.therapistId ? [] : ctx.therapists.filter((t) => canWork(ctx, t, x.start) && isFree(ctx, 'therapist_id', t.id, x.start, x.start + 1))
    .map((t) => ({ name: t.name, minutes: Math.min(CLOSE, ...ctx.jobs.filter((j) => j.therapist_id === t.id && j.start_min > x.start).map((j) => j.start_min)) - x.start }))
    .filter((t) => t.minutes >= 30 && t.minutes < x.minutes).sort((a, b) => b.minutes - a.minutes);
  return { earliest, short: short[0] || null };
}

/** ลำดับที่แสดงบนหน้าคิว ณ ตอนนี้ */
export function ranking(ctx: QueueContext) {
  const now = ctx.now ?? OPEN;
  return ctx.therapists.map((t) => {
    const mine = ctx.jobs.filter((j) => j.therapist_id === t.id);
    const cur = mine.find((j) => j.status === 'in');
    const wait = cur ? Math.max(1, cur.end_min - now) : 0;
    const off = ctx.now != null && (t.arrived == null || t.left_at != null);
    return { t, n: mine.filter((j) => j.status !== 'pend').length, wait, off };
  }).sort((a, b) => Number(a.off) - Number(b.off) || Number(a.wait > WAIT) - Number(b.wait > WAIT) || (a.wait > WAIT ? a.wait - b.wait : 0) || byTurn(a, b))
    .map((x) => ({ id: x.t.id, n: x.n, off: x.off }));
}
