import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useMenu } from "@/api/hooks";
import { lastProfile } from "@/lib/last-profile";
import { Band } from "@/ui/band";
import { Load } from "@/ui/states";
import { useSettled } from "@/ui/use-settled";
import { Day } from "./day";
import { type Body, Hero } from "./hero";
import { dayOf, type Slot, type Turns } from "./plan";
import { Swaps } from "./swaps";

const slotNow = (): Slot => { const h = new Date().getHours(); return h < 10 ? "sang" : h < 15 ? "trua" : "toi"; };

export default function NutritionPage() {
  const [params] = useSearchParams();
  const last = lastProfile.use()?.profile;
  const [body, setBody] = useState<Body>(() => ({ cm: Math.round(last?.height_cm ?? 160), kg: Math.round(last?.weight_kg ?? 58), ckd: last?.comorbidities?.includes("ckd") ?? false }));
  const [style, setStyle] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turns>({});
  const [slot, setSlot] = useState<Slot>(slotNow);
  const settled = useSettled(body, 120);
  const query = useMenu(useMemo(() => ({ height_cm: settled.cm, weight_kg: settled.kg, ckd: settled.ckd }), [settled]));
  const menu = query.data?.menus.find((m) => m.id === style) ?? query.data?.menus[0];
  const day = useMemo(() => (menu ? dayOf(menu, turns) : []), [menu, turns]);
  const turn = (s: Slot) => { setSlot(s); setTurns((t) => ({ ...t, [s]: (t[s] ?? 0) + 1 })); };
  return (
    <>
      <Hero body={body} onBody={setBody} kcal={query.data?.kcal} day={day} slot={slot} onSlot={setSlot} onTurn={turn} />
      <Band under="clear">
        <Load query={query} label="Đang lên thực đơn">{(plan) => (menu ? <Day plan={plan} menu={menu} day={day} onStyle={(id) => { setStyle(id); setTurns({}); }} onTurn={turn} /> : <p className="wrap text-lg">{plan.menu_why ?? "Chưa lập được thực đơn cho số đo này."}</p>)}</Load>
      </Band>
      <Swaps ask={params.get("food")} />
    </>
  );
}
