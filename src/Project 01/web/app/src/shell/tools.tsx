import { ALargeSmall, Moon, Settings2, Square, Volume2 } from "lucide-react";
import type { ReactNode } from "react";
import { prefs, toggleTheme, useTheme, type GlucoseUnit } from "@/lib/prefs";
import { canSpeak, useSpeech } from "@/lib/speech";
import { Button } from "@/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/popover";
import { Segmented } from "@/ui/segmented";
import { Switch } from "@/ui/switch";

const Line = ({ label, icon, children }: { label: string; icon?: ReactNode; children: ReactNode }) => (
  <div className="flex min-h-12 items-center justify-between gap-4"><span className="flex items-center gap-3 font-semibold [&_svg]:size-5 [&_svg]:text-deep">{icon}{label}</span>{children}</div>
);

/** Chỉ đọc phần chữ chính của trang, bỏ nút và nhãn biểu đồ. */
const pageText = () => [...document.querySelectorAll("main h1, main h2, main h3, main p, main li")].filter((el) => !el.closest("[data-mute]")).map((el) => el.textContent?.trim()).filter(Boolean).join(". ").slice(0, 6000);

export function Tools() {
  const { largeText, unit } = prefs.use();
  const dark = useTheme() === "dark";
  const { speaking, toggle } = useSpeech();
  return (
    <Popover>
      <PopoverTrigger asChild><Button variant="ghost" size="icon" aria-label="Tiện ích: đơn vị, cỡ chữ, sáng tối, đọc to"><Settings2 /></Button></PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-1 px-5 py-4">
        <Line label="Đơn vị">
          <Segmented<GlucoseUnit> label="Đơn vị đường huyết" size="sm" value={unit} onChange={(v) => prefs.set((p) => ({ ...p, unit: v }))} options={[{ value: "mg", label: "mg/dL" }, { value: "mmol", label: "mmol/L" }]} />
        </Line>
        <Line label="Chữ lớn" icon={<ALargeSmall />}><Switch aria-label="Chữ lớn" checked={largeText} onCheckedChange={(v) => prefs.set((p) => ({ ...p, largeText: v }))} /></Line>
        <Line label="Nền tối" icon={<Moon />}><Switch aria-label="Nền tối" checked={dark} onCheckedChange={toggleTheme} /></Line>
        {canSpeak() ? (
          <Button variant="secondary" className="mt-2 w-full" onClick={() => toggle(pageText())}>{speaking ? <Square /> : <Volume2 />}{speaking ? "Dừng đọc" : "Đọc to trang này"}</Button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
