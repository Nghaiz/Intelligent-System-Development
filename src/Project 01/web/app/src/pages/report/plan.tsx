import { FlaskConical, ShieldCheck, XCircle } from "lucide-react";
import { useState } from "react";
import type { Analysis } from "@/api/types";
import { num } from "@/lib/format";
import { AppLink } from "@/shell/link";
import { Band, Heading } from "@/ui/band";
import { ChangeList, type Change } from "@/ui/before-after";
import { Chip, Tag } from "@/ui/chips";
import { PathLine, type PathNode } from "@/ui/path-line";
import { Row, Rows } from "@/ui/rows";
import { SourceDot } from "@/ui/sources";
import { DoseByKidney, DoseReview } from "./dose";
import { cap, doseCut, lockedWhy, readPath, RELATION, type Step } from "./facts";

export function PlanBand({ r }: { r: Analysis }) {
  const plan = r.plan;
  if (!plan) return null;
  const draft = plan.status === "draft";
  return (
    <Band id="thuoc" tone="mint" fill="soft" data-shot="case-plan">
      <div className="wrap">{draft ? <Draft r={r} /> : <NoDrug r={r} />}</div>
    </Band>
  );
}

function Draft({ r }: { r: Analysis }) {
  const plan = r.plan, cut = doseCut(r);
  if (!plan) return null;
  const first = plan.revisions[0]?.violations[0];
  const changes: Change[] = plan.revisions.flatMap((v) => [...v.violations.map((x): Change => ({ id: `${v.round}${x.id}`, text: x.message, note: x.source ?? undefined, state: "removed" })), ...v.changes.map((c): Change => ({ id: `${v.round}${c}`, text: c, state: "added" }))]);
  return (
    <>
      <Heading title={`${num(plan.items.length)} nhóm thuốc để bàn với bác sĩ`}>{plan.tier?.replace(/^Bậc \d+:\s*/, (m) => m) ?? null}. <SourceDot sources={[{ title: plan.source ?? "QĐ 5481/QĐ-BYT" }]} /></Heading>
      <div className="mt-12 grid gap-x-16 gap-y-16 lg:grid-cols-12">
        <div className="lg:col-span-6">
          {cut ? <><h3 className="mb-4 text-xl">Metformin bị trả lại một lần</h3><DoseReview cut={cut} why={first?.message ?? "Đã hạ về trần an toàn."} source={first?.source} /></>
            : changes.length ? <><h3 className="mb-4 text-xl">Soát luật đã sửa</h3><ChangeList changes={changes} /></>
            : <div className="flex items-start gap-4"><ShieldCheck className="mt-1 size-9 shrink-0 text-deep" aria-hidden /><p className="text-xl font-semibold">Soát luật không tìm thấy điều gì phải sửa.</p></div>}
        </div>
        <div className="lg:col-span-6"><DoseByKidney r={r} /></div>
        <div className="lg:col-span-12">
          <Rows>
            {plan.items.map((i) => (
              <Row key={i.drug_id} id={i.drug_id} title={i.name} note={i.dose_note} value={<Tag>{cap(i.role)}</Tag>}>
                <p className="max-w-[46rem]">{i.reason} <SourceDot sources={[{ title: i.source }]} /></p>
              </Row>
            ))}
            {plan.avoided.map((a) => <Row key={a.drug_id} id={a.drug_id} icon={XCircle} tone="coral" title={`Không chọn ${a.name}`} note={a.reason}>{a.source ? <p>Theo {a.source}.</p> : null}</Row>)}
            {plan.missing_tests.map((t) => <Row key={t.test} id={t.test} icon={FlaskConical} tone="sky" title={`Nên làm ${t.test}`} note={cap(t.why)} />)}
          </Rows>
        </div>
      </div>
      <Routes r={r} />
    </>
  );
}

/** Chọn một luật để xem nó đi qua những nút nào trong đồ thị tri thức. */
function Routes({ r }: { r: Analysis }) {
  const steps = [...(r.safety?.alerts ?? [])].flatMap((a) => { const s = readPath(a.path); return s ? [{ id: a.id, step: s, message: a.message }] : []; });
  const [at, setAt] = useState(0);
  const now = steps[at];
  if (!now) return null;
  const { nodes, links } = trace(now.step, r);
  return (
    <div className="mt-20">
      <h3 className="text-xl">Luật nằm ở đâu trong đồ thị</h3>
      {steps.length > 1 ? <div className="mt-4 flex flex-wrap gap-2">{steps.map((s, i) => <Chip key={s.id} on={i === at} onChange={() => setAt(i)}>{s.step.subject}, {shortObject(s.step.object)}</Chip>)}</div> : null}
      <PathLine key={now.id} className="mt-10 max-w-5xl" nodes={nodes} links={links} />
      <p className="mt-8 text-ink-2">{now.message} <AppLink to="/graph" className="font-semibold text-deep underline underline-offset-4">Mở cả đồ thị</AppLink></p>
    </div>
  );
}
const shortObject = (s: string) => s.charAt(0).toLowerCase() + s.slice(1).replace(/ < /, " dưới ");

function trace(s: Step, r: Analysis): { nodes: PathNode[]; links: string[] } {
  const p = r.profile, isEgfr = /^eGFR/i.test(s.object), cut = doseCut(r);
  const own: PathNode = isEgfr ? { id: "me", name: `eGFR ${num(p.egfr ?? 0, 0)}`, kind: "Của người này", tone: "sky" } : { id: "me", name: "Hồ sơ", kind: "Của người này", tone: "sky" };
  const nodes: PathNode[] = [own, { id: "o", name: s.object, kind: "Tình trạng", tone: "coral" }, { id: "s", name: s.subject, kind: "Nhóm thuốc", tone: "mint" }];
  const links = [isEgfr ? "rơi vào khoảng" : "có ghi", RELATION[s.relation] ?? "liên quan"];
  if (cut && isEgfr && s.subject === cut.name) { nodes.push({ id: "d", name: `${num(cut.to, 0)} mg mỗi ngày`, kind: "Trần mới", tone: "honey" }); links.push("hạ trần còn"); }
  return { nodes, links };
}

function NoDrug({ r }: { r: Analysis }) {
  const plan = r.plan;
  if (!plan) return null;
  const locked = plan.status === "locked";
  return (
    <div className="grid gap-x-16 gap-y-12 lg:grid-cols-12">
      <div className="lg:col-span-5">
        <Heading title={locked ? "Xét nghiệm trước, thuốc tính sau" : "Chưa cần thuốc"}>{locked ? lockedWhy(plan) : "Ở mức này hướng dẫn ưu tiên đổi cách ăn và vận động."}</Heading>
      </div>
      {plan.missing_tests.length ? (
        <ol className="border-t lg:col-span-7">{plan.missing_tests.map((t) => (
          <li key={t.test} className="flex items-start gap-5 border-b py-6"><span className="grid size-14 shrink-0 place-items-center rounded-full bg-strong text-on-strong"><FlaskConical className="size-6" aria-hidden /></span><span><span className="block font-display text-xl font-bold tracking-tight">{t.test}</span><span className="mt-1 block text-ink-2">{cap(t.why)}.</span></span></li>
        ))}</ol>
      ) : null}
    </div>
  );
}
