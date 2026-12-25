import { Check, RotateCcw } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { createStored } from "@/lib/stored";
import { cn } from "@/lib/utils";
import { Alert } from "@/ui/alert";
import { Button } from "@/ui/button";
import { SourceDot } from "@/ui/sources";

type State = "ok" | "wound";
const ZONES = [
  { id: "ngon", name: "Ngón và kẽ ngón", path: "M52 70c0-14 8-26 18-26s17 8 16 22-8 24-18 24-16-8-16-20zM92 50c1-10 7-17 14-16s12 8 11 18-7 17-14 16-12-8-11-18zM121 56c2-9 7-14 13-13s9 8 8 16-7 15-13 14-9-8-8-17zM145 70c2-8 7-12 12-11s8 7 6 14-6 13-11 12-8-7-7-15zM163 90c3-7 7-10 11-8s6 7 3 13-6 11-11 9-5-7-3-14z" },
  { id: "dem", name: "Đệm trước", path: "M48 128c0-22 14-34 40-36 36-3 78 6 82 36 2 20-6 34-20 40-30 10-70 10-86 0-12-8-16-22-16-40z" },
  { id: "long", name: "Lòng", path: "M64 176c18 10 60 10 86 0 0 24-10 40-14 70-16 6-40 6-52 0 2-26-18-42-20-70z" },
  { id: "got", name: "Gót", path: "M82 254c14 6 40 6 54 0 6 18 10 34 6 50-6 18-20 26-34 26s-28-10-32-28c-2-16 2-32 6-48z" },
] as const;
const FEET = [{ id: "trai", name: "Trái", flip: true }, { id: "phai", name: "Phải", flip: false }] as const;
const today = () => new Date().toISOString().slice(0, 10);
const log = createStored("dnx.feet", z.object({ day: z.string(), marks: z.record(z.string(), z.enum(["ok", "wound"])) }), { day: "", marks: {} });
const FILL: Record<State | "none", string> = { none: "color-mix(in oklab, var(--soft) 88%, var(--strong))", ok: "var(--mint)", wound: "var(--danger)" };

/** Bàn chân tích được: bấm một lần là đã xem, bấm lần nữa là có vết, lần ba thì bỏ. Mỗi ngày bắt đầu lại. */
export function FootCheck({ care }: { care: readonly { text: string; source: string }[] }) {
  const saved = log.use(), marks = saved.day === today() ? saved.marks : {};
  const [hot, setHot] = useState<string | null>(null);
  const total = ZONES.length * FEET.length, seen = Object.keys(marks).length, wounds = Object.entries(marks).filter(([, s]) => s === "wound").map(([k]) => k);
  const nameOf = (key: string) => { const [f, z] = key.split("-"); return `${ZONES.find((x) => x.id === z)?.name ?? ""} chân ${FEET.find((x) => x.id === f)?.name.toLowerCase() ?? ""}`; };
  const press = (key: string) => log.set(() => { const next = { ...marks }; if (!next[key]) next[key] = "ok"; else if (next[key] === "ok") next[key] = "wound"; else delete next[key]; return { day: today(), marks: next }; });
  const source = [...new Set(care.map((c) => c.source))].map((title) => ({ title }));
  return (
    <div className="wrap grid items-center gap-x-16 gap-y-10 pt-20 lg:grid-cols-12">
      <div className="no-print flex justify-center gap-2 lg:col-span-6">
        {FEET.map((f) => (
          <svg key={f.id} viewBox="30 20 160 325" className="h-96 min-w-0 lg:h-112" role="group" aria-label={`Bàn chân ${f.name.toLowerCase()}`}>
            <g transform={f.flip ? "matrix(-1 0 0 1 220 0)" : undefined}>
              {ZONES.map((z) => {
                const key = `${f.id}-${z.id}`, s = marks[key];
                return <path key={z.id} d={z.path} role="button" tabIndex={0} aria-label={`${nameOf(key)}: ${s === "ok" ? "ổn" : s === "wound" ? "có vết" : "chưa xem"}`} fill={FILL[s ?? "none"]} stroke={hot === key ? "var(--deep)" : "var(--paper)"} strokeWidth={4} onPointerEnter={() => setHot(key)} onPointerLeave={() => setHot(null)} onFocus={() => setHot(key)} onBlur={() => setHot(null)} onClick={() => press(key)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); press(key); } }} className="origin-center cursor-pointer outline-none transition-[fill,stroke] duration-200" />;
              })}
            </g>
          </svg>
        ))}
      </div>
      <div className="lg:col-span-6">
        <h2 className="text-2xl">Xem bàn chân hôm nay</h2>
        <p className="no-print mt-3 text-lg text-ink-2">Bấm vào chỗ đã xem. Có vết thì bấm thêm lần nữa. <SourceDot sources={source} /></p>
        <p aria-live="polite" className="no-print mt-6 font-display text-xl font-bold">{hot ? nameOf(hot) : seen === total ? "Đã xem hết cả hai chân" : `Đã xem ${seen} trên ${total} chỗ`}</p>
        <div className="no-print mt-3 flex h-4 gap-1" aria-hidden>{Array.from({ length: total }, (_, i) => <span key={i} className={cn("flex-1 transition-colors duration-200", i < seen ? "bg-(--mint)" : "bg-soft")} />)}</div>
        {wounds.length ? <Alert className="mt-6" severity="warning" title={`Có vết ở ${wounds.map(nameOf).join(", ").toLowerCase()}`}>Giữ khô, đừng tự cắt hay chích. Cho bác sĩ xem sớm.</Alert> : null}
        <ul className="mt-7 space-y-2.5">{care.slice(1).map((c) => <li key={c.text} className="flex gap-3"><Check className="mt-0.5 size-5 shrink-0 text-deep" aria-hidden />{c.text}</li>)}</ul>
        {seen ? <Button variant="link" className="mt-5" onClick={() => log.set({ day: today(), marks: {} })}><RotateCcw />Xem lại từ đầu</Button> : null}
      </div>
    </div>
  );
}
