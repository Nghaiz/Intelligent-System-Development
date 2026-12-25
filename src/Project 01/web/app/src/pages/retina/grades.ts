const RECHECK = "Bác sĩ chuyên khoa mắt quyết định lịch theo dõi, sát hơn người chưa có tổn thương.";
/** Thang ICDR năm mức. Lịch khám theo QĐ 5481/QĐ-BYT, trang 48. */
export const GRADES = [
  { short: "Không bệnh", sign: "Mạch máu và gai thị rõ, chưa có vết lạ.", next: "Tầm soát lại mỗi 1 đến 2 năm một lần." },
  { short: "Nhẹ", sign: "Vài túi phình nhỏ, trông như chấm đỏ.", next: RECHECK },
  { short: "Trung bình", sign: "Thêm xuất huyết và xuất tiết vàng.", next: RECHECK },
  { short: "Nặng", sign: "Xuất huyết lan nhiều phía của đáy mắt.", next: RECHECK },
  { short: "Tăng sinh", sign: "Mạch máu mới mọc, dễ vỡ.", next: "Đây là biến chứng nặng, có thể gây mù. Cần khám bác sĩ chuyên khoa mắt sớm." },
] as const;
export const gradeInfo = (i: number) => GRADES[i] ?? GRADES[0];
export const RECALL = { title: "QĐ 5481/QĐ-BYT, trang 48" };

/** Nhãn thật nằm trong tên ảnh mẫu của bộ dữ liệu: grade3_1.jpg là mức 3. */
export const labelOf = (src: string) => { const m = /grade(\d)_/.exec(src); return m?.[1] ? Number(m[1]) : null; };
