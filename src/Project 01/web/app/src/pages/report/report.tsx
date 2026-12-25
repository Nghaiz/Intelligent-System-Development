import { MessageCircleQuestion, PencilLine } from "lucide-react";
import { useMemo, useState } from "react";
import type { Analysis } from "@/api/types";
import { Button } from "@/ui/button";
import { SectionNav, type NavItem } from "@/ui/section-nav";
import { LinkButton } from "@/shell/link";
import { Care } from "./care";
import { firstBasket } from "./cost";
import { Cost } from "./cost-band";
import { Eating } from "./eating";
import { Labs } from "./labs";
import { PharmacyBand } from "./pharmacy";
import { PlanBand } from "./plan";
import { Verdict } from "./verdict";
import { Visit } from "./visit";
import { Why } from "./why";

/** Báo cáo của một ca. Mỗi phần mượn màu của nhóm chức năng cùng việc. */
export function Report({ r, onEdit }: { r: Analysis; onEdit: () => void }) {
  const [basket, setBasket] = useState(() => firstBasket(r));
  const costed = !!r.pharmacy?.cost?.items.length;
  const items = useMemo(() => [
    { id: "ket-luan", label: "Kết luận" }, { id: "thuoc", label: r.plan?.items.length ? "Thuốc" : "Việc cần làm", tone: "mint" }, { id: "nha-thuoc", label: "Nhà thuốc", tone: "mint" }, r.nutrition ? { id: "an-uong", label: "Ăn uống", tone: "honey" } : null,
    { id: "theo-doi", label: "Tự theo dõi", tone: "coral" }, costed ? { id: "chi-phi", label: "Chi phí", tone: "sky" } : null, { id: "vi-sao", label: "Vì sao", tone: "leaf" }, { id: "hen", label: "Hẹn khám" },
  ].filter((x): x is NavItem => !!x), [r, costed]);
  if (r.status === "invalid" || !r.diagnosis) return <Invalid r={r} onEdit={onEdit} />;
  return (
    <>
      <div data-shot="case-verdict"><Verdict r={r} /><Labs r={r} /></div>
      <SectionNav items={items} end={<div className="flex shrink-0 gap-1"><Button variant="ghost" size="icon" aria-label="Sửa hồ sơ" title="Sửa hồ sơ" onClick={onEdit}><PencilLine /></Button><LinkButton to="/chat" size="sm" className="max-sm:hidden"><MessageCircleQuestion />Hỏi về ca này</LinkButton></div>} />
      <PlanBand r={r} />
      <PharmacyBand r={r} basket={basket} onBasket={setBasket} />
      <Eating r={r} />
      <Care r={r} />
      {costed ? <Cost r={r} basket={basket} onBasket={setBasket} /> : null}
      <Why r={r} />
      <Visit r={r} onEdit={onEdit} />
    </>
  );
}

function Invalid({ r, onEdit }: { r: Analysis; onEdit: () => void }) {
  return (
    <section className="band py-20" data-fill="soft" data-paint="sky"><div className="wrap max-w-3xl">
      <h1 className="text-3xl">Hồ sơ có số đo chưa hợp lệ</h1>
      <ul className="mt-6 space-y-2 text-lg">{r.validation.errors.map((e) => <li key={e.field}>{e.message}</li>)}</ul>
      <Button size="lg" className="mt-8" onClick={onEdit}><PencilLine />Sửa hồ sơ</Button>
    </div></section>
  );
}
