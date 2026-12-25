import type { Analysis } from "@/api/types";
import type { Tone } from "@/lib/tone";

export const FIRST = ["HbA1c bao nhiêu thì coi là đái tháo đường?", "Thay cơm trắng bằng món gì để đường lên chậm hơn?", "Vì sao đái tháo đường làm hại thận?"];
export const TOPICS: { name: string; tone: Tone; ask: string[] }[] = [
  { name: "Ăn uống", tone: "honey", ask: ["Tôi có được ăn trái cây không?", "Ăn phở có làm đường tăng nhanh không?", "Người đái tháo đường uống bia được không?"] },
  { name: "Thuốc", tone: "mint", ask: ["Metformin có tác dụng phụ gì?", "Tôi có thể tự bỏ insulin khi thấy khỏe không?", "Quên một liều thuốc thì làm thế nào?"] },
  { name: "Theo dõi", tone: "coral", ask: ["Hạ đường huyết có dấu hiệu gì?", "Bao lâu nên khám mắt một lần?", "Chăm sóc bàn chân thế nào cho đúng?"] },
];

/** Câu gợi ý bám vào ca đang gắn. */
export function askAbout(c: Analysis | undefined) {
  if (!c) return FIRST;
  const p = c.profile, out: string[] = [];
  if (c.lab_mode === "none") out.push("Tôi nên đi làm xét nghiệm gì trước?");
  if (c.diagnosis?.code === "diabetes") out.push("Vì sao tôi được xếp vào mức đái tháo đường?");
  if (c.diagnosis?.code === "prediabetes") out.push("Tiền đái tháo đường có quay về bình thường được không?");
  if (p.egfr && p.egfr < 60) out.push("Thận của tôi ảnh hưởng gì tới việc uống metformin?");
  if (p.alcohol === "regular") out.push("Uống rượu khi đang dùng metformin nguy hiểm thế nào?");
  if (p.foods?.[0]) out.push(`Tôi hay ăn ${p.foods[0].toLowerCase()}, nên đổi món gì?`);
  return [...out, "Khi nào tôi cần đi khám ngay?"].slice(0, 4);
}
const NEXT: [RegExp, string][] = [[/ăn|món|cơm|phở|trái cây/i, "Một ngày nên ăn bao nhiêu tinh bột?"], [/thuốc|metformin|insulin|liều/i, "Thuốc này cần tránh khi nào?"], [/thận|egfr/i, "Làm sao giữ thận khỏe lâu hơn?"], [/hba1c|xét nghiệm|ngưỡng/i, "Bao lâu nên đo lại HbA1c?"], [/hạ đường|chân|mắt/i, "Khi nào phải đi cấp cứu?"]];
export const askNext = (q: string, asked: readonly string[]) => [...NEXT.filter(([re]) => re.test(q)).map(([, s]) => s), "Tập thể dục thế nào cho an toàn?", "Khi nào tôi cần đi khám ngay?"].filter((s) => !asked.includes(s)).slice(0, 3);
