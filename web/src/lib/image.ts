/** รูปจากกล้องใหญ่มาก ย่อก่อนส่ง */
export async function toJpeg(file: File, max = 1400): Promise<Blob> {
  let img: ImageBitmap;
  try { img = await createImageBitmap(file); } catch { throw new Error('เปิดรูปนี้ไม่ได้ ลองใช้รูป JPEG หรือ PNG'); }
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * scale), height: Math.round(img.height * scale) });
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => { canvas.toBlob((b) => (b ? ok(b) : fail(new Error('แปลงรูปไม่สำเร็จ'))), 'image/jpeg', 0.8); });
}
