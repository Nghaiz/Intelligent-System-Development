import type { Analysis } from "@/api/types";
import { date, num } from "@/lib/format";
import { caseLine, headline, visitDate } from "./facts";

/** Bản chữ gọn để dán cho bác sĩ. */
export function summaryText(r: Analysis) {
  const p = r.profile, plan = r.plan, lines = [
    `TÓM TẮT CA KHÁM, ${date(new Date().toISOString())}`, `${caseLine(p)}${p.height_cm && p.weight_kg ? `, cao ${num(p.height_cm)} cm, nặng ${num(p.weight_kg)} kg` : ""}`,
    p.glucose ? `Đường huyết ${p.glucose_kind === "fasting" ? "lúc đói " : ""}${num(p.glucose)} mg/dL` : "", r.symptoms.length ? `Triệu chứng: ${r.symptoms.join(", ")}` : "",
    p.meds?.length ? `Thuốc đang dùng: ${p.meds.join(", ")}${p.metformin_mg_day ? ` (metformin ${num(p.metformin_mg_day, 0)} mg/ngày)` : ""}` : "", "",
    `Nhận định: ${headline(r)}`, ...(r.diagnosis?.basis ?? []).map((b) => `- ${b.test} ${num(b.value)} ${b.unit} (${b.source})`),
    ...(plan?.items.length ? ["Phương án để bác sĩ cân nhắc:", ...plan.items.map((i) => `- ${i.name}: ${i.dose_note ?? ""}`)] : []),
    ...(plan?.missing_tests.length ? [`Xét nghiệm nên làm: ${plan.missing_tests.map((t) => t.test).join(", ")}`] : []),
    ...(r.safety?.alerts.filter((a) => a.severity !== "info").map((a) => `Lưu ý: ${a.message}`) ?? []),
    r.followup ? `Hẹn: ${r.followup.action} (khoảng ${date(visitDate(r.followup.window).toISOString())})` : "", "", `Mã ca ${r.case_id}. DiaNexus chỉ để tham khảo.`,
  ];
  return lines.filter((l, i) => l || lines[i - 1]).join("\n");
}

const stamp = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
const esc = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, "\\n");

/** Tệp lịch: ngày khám lại, có nhắc trước một ngày. */
export function downloadIcs(r: Analysis, on: Date) {
  if (!r.followup) return;
  const next = new Date(on); next.setDate(next.getDate() + 1);
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//DiaNexus//VI", "BEGIN:VEVENT", `UID:${r.case_id}@dianexus`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART;VALUE=DATE:${stamp(on)}`, `DTEND;VALUE=DATE:${stamp(next)}`,
    "SUMMARY:Khám lại đái tháo đường", `DESCRIPTION:${esc(r.followup.education.join("\n"))}`, "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P1D", "DESCRIPTION:Ngày mai khám lại", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([body], { type: "text/calendar;charset=utf-8" }));
  link.download = "kham-lai.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
