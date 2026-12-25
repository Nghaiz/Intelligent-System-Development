import { fixed, num } from "./format";
import { toMg, toMmol } from "./health";
import { prefs } from "./prefs";

/** Mọi đường huyết trong mã là mg/dL; hook này đổi sang đơn vị người dùng chọn khi hiện và khi nhập. */
export function useGlucose() {
  const { unit } = prefs.use();
  const mmol = unit === "mmol";
  const format = (mg: number) => (mmol ? fixed(toMmol(mg), 1) : num(mg, 0));
  return {
    label: mmol ? "mmol/L" : "mg/dL",
    digits: mmol ? 1 : 0,
    fromMg: (mg: number) => (mmol ? toMmol(mg) : mg),
    toMg: (shown: number) => (mmol ? toMg(shown) : shown),
    format,
    withUnit: (mg: number) => `${format(mg)} ${mmol ? "mmol/L" : "mg/dL"}`,
  };
}
