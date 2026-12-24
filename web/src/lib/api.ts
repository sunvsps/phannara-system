/** ข้อผิดพลาดที่มีข้อความภาษาไทยพร้อมแสดงให้ผู้ใช้เห็น */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}
/** 'online' | 'offline' | 'unauthorized' */
export const apiEvents = new EventTarget();
const emit = (name: string) => apiEvents.dispatchEvent(new Event(name));

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';
export async function api<T = unknown>(method: HttpMethod, path: string, body?: object): Promise<T> {
  const file = body instanceof Blob;
  let r: Response;
  try {
    r = await fetch(`/api${path}`, { method, ...(body && { headers: { 'Content-Type': file ? 'image/jpeg' : 'application/json' }, body: file ? body : JSON.stringify(body) }) });
  } catch {
    emit('offline');
    throw new ApiError('เชื่อมต่อระบบไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่', 0);
  }
  emit('online');
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') emit('unauthorized');
  if (!r.ok) throw new ApiError(data.error || (r.status === 429 ? 'ลองหลายครั้งเกินไป รอสักครู่' : 'ระบบขัดข้อง กรุณาลองใหม่'), r.status, data.code);
  return data as T;
}
export const get = <T,>(path: string) => api<T>('GET', path);
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export const query = (params: Record<string, string | number | null | undefined>) =>
  new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== '').map(([k, v]) => [k, String(v)])).toString();

/** ดาวน์โหลดไฟล์จาก API โดยใช้ชื่อไฟล์ที่เซิร์ฟเวอร์ตั้งให้ */
export async function download(path: string) {
  const r = await fetch(`/api${path}`);
  if (!r.ok) throw new ApiError((await r.json().catch(() => ({}))).error || 'สร้างไฟล์ไม่สำเร็จ กรุณาลองใหม่', r.status);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob());
  a.download = decodeURIComponent(r.headers.get('Content-Disposition')?.split("UTF-8''")[1] || 'phannara.xlsx');
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return a.download;
}
