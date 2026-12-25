import { useState } from "react";
import type { Analysis } from "@/api/types";
import { ms, num } from "@/lib/format";
import { agentLook } from "@/lib/agents";
import { cn } from "@/lib/utils";
import { AppLink } from "@/shell/link";
import { Band, Heading } from "@/ui/band";
import { DataTable } from "@/ui/data-table";
import { SourceDot } from "@/ui/sources";
import { Tabs } from "@/ui/tabs";
import { Bars } from "@/viz/bars";
import { Waterfall } from "@/viz/waterfall";
import { say } from "./agent-say";
import { cap } from "./facts";

type Tab = "can-cu" | "yeu-to" | "mo-hinh" | "diem" | "tac-tu";

export function Why({ r }: { r: Analysis }) {
  const k = r.risk, basis = r.diagnosis?.basis ?? [];
  const items: { value: Tab; label: string; content: React.ReactNode }[] = [];
  if (basis.length) items.push({ value: "can-cu", label: "Căn cứ", content: <Basis r={r} /> });
  if (k?.score) items.push({ value: "diem", label: "Từng điểm FINDRISC", content: <Points r={r} /> });
  if (k?.shap.length) items.push({ value: "yeu-to", label: "Yếu tố", content: <Factors r={r} /> });
  if (k?.models.length) items.push({ value: "mo-hinh", label: "Năm mô hình", content: <Models r={r} /> });
  items.push({ value: "tac-tu", label: "Từng bước", content: <Steps r={r} /> });
  const [tab, setTab] = useState<Tab>(items[0]?.value ?? "tac-tu");
  return (
    <Band id="vi-sao" tone="leaf" data-shot="case-why">
      <div className="wrap"><Heading title="Vì sao có kết quả này" /><Tabs className="mt-8" label="Giải thích" value={tab} onChange={setTab} items={items} /></div>
    </Band>
  );
}

function Basis({ r }: { r: Analysis }) {
  return (
    <ul className="grid gap-x-16 gap-y-10 lg:grid-cols-2">
      {r.diagnosis?.basis.map((b) => (
        <li key={b.test}><p className="font-display text-2xl font-bold tracking-tight">{b.test} {num(b.value)} {b.unit}</p><p className="mt-2 text-lg">{cap(b.meaning)}{b.threshold ? `, mốc là ${num(b.threshold)} ${b.unit}` : ""}. <SourceDot sources={[{ title: b.source }]} /></p></li>
      ))}
      {r.diagnosis?.confirm_note ? <li className="text-lg text-ink-2 lg:col-span-2">{r.diagnosis.confirm_note}</li> : null}
      {r.validation.notes.map((n) => <li key={n} className="text-ink-2 lg:col-span-2">{n}</li>)}
    </ul>
  );
}

const WORD: Record<string, string> = { male: "nam", female: "nữ", unknown: "chưa rõ", never: "chưa hút", former: "đã bỏ", current: "đang hút" };
function Factors({ r }: { r: Analysis }) {
  const k = r.risk;
  if (!k) return null;
  const read = (f: (typeof k.shap)[number]) => {
    if (f.feature === "age") return r.profile.age ? num(r.profile.age, 0) : undefined; // bộ sàng lọc dùng mã nhóm tuổi
    if (f.feature === "sex") return WORD[r.profile.sex ?? ""] ?? undefined;
    if (f.value === null) return "chưa có";
    if (typeof f.value === "string") return WORD[f.value] ?? f.value;
    return /bmi|hba1c|glucose/.test(f.feature) ? num(f.value) : f.value === 1 ? "có" : f.value === 0 ? "không" : num(f.value);
  };
  return (
    <div className="grid gap-x-16 gap-y-8 lg:grid-cols-12">
      <div className="lg:col-span-8"><Waterfall label="Các yếu tố đẩy kết quả lên hoặc kéo xuống" base={k.base_value ?? 0} keep={7} steps={k.shap.map((f) => ({ id: f.feature, label: f.label_vi, value: read(f), contribution: f.contribution }))} /></div>
      <div className="space-y-4 lg:col-span-4"><p className="text-lg">Thanh cam đẩy khả năng mắc bệnh lên, thanh xanh kéo xuống.</p><p className="text-ink-2">Cộng hết lại ra mức cuối, tính theo thang log-odds của XGBoost.{k.imputed.length ? ` ${num(k.imputed.length)} mục bỏ trống được điền bằng giá trị thường gặp.` : ""}</p></div>
    </div>
  );
}

function Models({ r }: { r: Analysis }) {
  const k = r.risk;
  if (!k) return null;
  return (
    <div className="grid gap-x-16 gap-y-8 lg:grid-cols-12">
      <Bars className="lg:col-span-8" label="Khả năng mắc bệnh theo từng mô hình" max={1} format={(v) => `${num(v * 100)} %`} rows={k.models.map((m) => ({ id: m.name, label: m.name, value: m.prob, tone: m.prob >= k.threshold ? "coral" : "mint" }))} />
      <div className="space-y-4 lg:col-span-4"><p className="text-lg">Vượt {num(k.threshold * 100, 0)} % thì coi là có nguy cơ.</p>{k.ensemble_prob ? <p className="text-ink-2">Trung bình cả nhóm {num(k.ensemble_prob * 100)} %. Kết luận chính vẫn dựa vào xét nghiệm.</p> : null}<p><AppLink to="/lab" className="font-semibold text-deep underline underline-offset-4">Điểm của từng mô hình</AppLink></p></div>
    </div>
  );
}

function Points({ r }: { r: Analysis }) {
  const s = r.risk?.score;
  if (!s) return null;
  return (
    <div className="grid gap-x-16 gap-y-8 lg:grid-cols-12">
      <ul className="border-t lg:col-span-8">{s.items.map((i) => (
        <li key={i.label} className="flex items-center justify-between gap-6 border-b py-3.5"><span className={cn(i.points === null && "text-ink-2")}>{i.label}</span><span className="flex shrink-0 items-center gap-1.5"><span aria-hidden className="flex gap-1">{Array.from({ length: i.max }, (_, n) => <span key={n} className={cn("size-3.5 rounded-full", i.points !== null && n < i.points ? "bg-strong" : "bg-ink/12")} />)}</span><span className="w-20 text-right font-semibold tabular-nums">{i.points === null ? "chưa rõ" : `${i.points}/${i.max}`}</span></span></li>
      ))}</ul>
      <div className="space-y-3 lg:col-span-4">{s.notes.map((n) => <p key={n} className="text-lg">{n}</p>)}<p className="text-ink-2">{s.source}</p></div>
    </div>
  );
}

const VISIT: Record<string, string> = { A0: "Sau 12 tháng", A1: "Sau 3 tháng", A2: "Sau 1 tháng", A3: "Trong 2 tuần" };
function Steps({ r }: { r: Analysis }) {
  const f = r.followup, slow = Math.max(...r.audit.messages.map((m) => m.latency_ms), 0.001);
  return (
    <div className="grid gap-x-16 gap-y-12 lg:grid-cols-12">
      <ol className="border-t lg:col-span-7">{r.audit.messages.filter((m) => m.status !== "skipped").map((m, i) => {
        const { icon: Icon, label } = agentLook(m.agent), bad = m.status === "veto" || m.status === "error";
        return (
          <li key={i} className="flex items-center gap-4 border-b py-3">
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", bad ? "bg-danger text-on-deep" : "bg-strong text-on-strong")}><Icon className="size-5" aria-hidden /></span>
            <span className="min-w-0 flex-1"><b className="font-semibold">{label}.</b> {say(m)}<span aria-hidden className="mt-1.5 block h-1 origin-left bg-strong" style={{ transform: `scaleX(${Math.max(0.004, m.latency_ms / slow)})` }} /></span>
            <span className="shrink-0 text-right text-sm text-ink-2 tabular-nums">{m.latency_ms < 0.1 ? "tức thì" : ms(m.latency_ms)}</span>
          </li>
        );
      })}</ol>
      <div className="lg:col-span-5">
        <p className="text-lg">Cả ca mất {ms(r.audit.latency_ms)}. Phần nào cũng ghi vào <AppLink to="/audit" className="font-semibold text-deep underline underline-offset-4">nhật ký</AppLink>.</p>
        {f ? <div className="mt-10"><h3 className="text-xl">Lịch hẹn được chọn thế nào</h3><p className="mt-2 text-ink-2">Chính sách học tăng cường chấm bốn lựa chọn trên người bệnh mô phỏng, điểm càng gần 0 càng tốt.{f.overridden && f.override_reason ? ` Lần này luật an toàn rút ngắn lịch vì ${f.override_reason}.` : ""}</p>
          <DataTable className="mt-4" caption="Điểm của từng lịch hẹn" rows={Object.entries(f.q)} rowKey={([id]) => id} columns={[{ key: "l", head: "Lịch", cell: ([id]) => `${VISIT[id] ?? id}${id === f.action_id ? ", đã chọn" : ""}` }, { key: "q", head: "Điểm", right: true, cell: ([, v]) => num(v, 2), sort: ([, v]) => v }]} /></div> : null}
      </div>
    </div>
  );
}
