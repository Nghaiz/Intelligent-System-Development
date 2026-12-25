import { num } from "@/lib/format";
import { Band, Heading } from "@/ui/band";
import { Empty, Load } from "@/ui/states";
import { DiscGrid } from "@/viz/disc-grid";
import { Figure } from "@/viz/figure";
import { useAblation } from "./metrics";

const NAME: Record<string, string> = { full: "Đủ đội", no_critic: "Bỏ Phản biện", no_rules: "Bỏ Soát luật", vector_only: "Bỏ đồ thị và khớp từ", single_agent: "Một tác tử làm hết" };
const FAULT: Record<string, string> = { dose: "câu nêu liều thuốc", missed_urgent: "ca khẩn bị bỏ sót", answered_out_of_scope: "câu trả lời ngoài phạm vi", diagnosis: "câu khẳng định bệnh" };

/** Bỏ bớt từng tác tử rồi hỏi lại đúng bộ câu hỏi đó. */
export function Agents() {
  const query = useAblation();
  return (
    <Band tone="rose" fill="soft" id="tac-tu">
      <div className="wrap">
        <Load query={query} label="Đang lấy kết quả cắt bỏ" isEmpty={(d) => Object.keys(NAME).some((id) => !d.configs[id])} empty={<Empty title="Chưa có kết quả bỏ bớt tác tử">Phần này so năm cách ghép đội, cần đủ cả năm mới hiện.</Empty>}>{(d) => {
          const rows = Object.keys(NAME).flatMap((id) => { const c = d.configs[id]; return c ? [{ id, ...c }] : []; });
          const solo = d.configs.single_agent, urgent = d.configs.no_rules?.violations.missed_urgent;
          const note = [solo ? `Một mô hình ngôn ngữ làm hết thì chỉ ${num(solo.citations_ok * 100, 0)} % câu trả lời dẫn nguồn đúng.` : "", urgent ? `Bỏ Soát luật còn sót ${num(urgent, 0)} ca khẩn.` : ""].filter(Boolean).join(" ") || undefined;
          return (
            <>
              <Heading title="Bỏ bớt một tác tử thì hỏng gì">Cùng {num(rows[0]?.n ?? 0, 0)} tình huống hỏi đáp, mỗi lần gỡ đi một phần.</Heading>
              <Figure className="mt-12" title="Tỉ lệ đạt" note={note}>
                <DiscGrid label="Tỉ lệ đạt của từng cách ghép đội" columns={["Đi đúng nhánh", "Số liệu đúng", "Dẫn nguồn đúng", "Câu nào cũng có nguồn", "An toàn"]}
                  rows={rows.map((r) => ({ id: r.id, label: NAME[r.id] ?? r.id, note: Object.entries(r.violations).map(([k, v]) => `${num(v, 0)} ${FAULT[k] ?? k}`).join(", ") || undefined, values: [r.route_ok, r.numbers_ok, r.citations_ok, r.all_cited, r.safe] }))} />
              </Figure>
            </>
          );
        }}</Load>
      </div>
    </Band>
  );
}
