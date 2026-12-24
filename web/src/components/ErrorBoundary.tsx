import { Component, type ReactNode } from 'react';
import { Button } from './ui';

interface Props { resetKey?: string; children: ReactNode }
/**
 * หน้าที่เปิดไม่สำเร็จต้องมีทางไปต่อ ไม่ใช่จอว่าง
 * เกิดบ่อยสุดตอนเพิ่งอัปเดตระบบ: จอที่เปิดค้างไว้ขอไฟล์รุ่นเก่าที่ไม่มีแล้ว โหลดหน้าใหม่จะได้รุ่นล่าสุด
 */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(before: Props) {
    // ไปหน้าอื่นที่ยังเปิดได้ ไม่ต้องค้างอยู่ที่ข้อความนี้
    if (this.state.failed && before.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="card p-6 text-center flex flex-col items-center gap-3">
        <h2 className="h2">เปิดหน้านี้ไม่สำเร็จ</h2>
        <p>ระบบอาจเพิ่งอัปเดต หรืออินเทอร์เน็ตหลุด ตรวจอินเทอร์เน็ตแล้วโหลดหน้าใหม่</p>
        <Button variant="primary" icon="refresh" onClick={() => location.reload()}>โหลดหน้าใหม่</Button>
      </div>
    );
  }
}
