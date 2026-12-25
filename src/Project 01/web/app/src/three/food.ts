import { Color, Euler, Matrix4, Quaternion, Vector3 } from "three";
import type { ShapeName, VesselName } from "./food-shapes";
import { seeded } from "./motion";

export type Part = { shape: ShapeName; items: { m: Matrix4; c: Color }[] };
export type Dish = { vessel: VesselName | null; size: number; parts: Part[]; /** bán kính chỗ đứng trên mâm */ room: number; /** mặt nước dùng */ broth?: { y: number; r: number; color: string } };

type XYZ = readonly [number, number, number];
/** Gom các mảnh cùng khối để vẽ một lần; màu mỗi mảnh lệch nhẹ cho đỡ đều. */
class Cook {
  readonly rnd: () => number;
  private readonly bag = new Map<ShapeName, Part>();
  constructor(seed: number) { this.rnd = seeded(seed); }
  put(shape: ShapeName, color: string, at: XYZ, turn: XYZ | Quaternion = [0, 0, 0], size: number | XYZ = 1, vary = 0.05) {
    const part = this.bag.get(shape) ?? { shape, items: [] }; this.bag.set(shape, part);
    const s = typeof size === "number" ? new Vector3(size, size, size) : new Vector3(...size);
    const c = new Color(color).offsetHSL((this.rnd() - 0.5) * vary * 0.25, 0, (this.rnd() - 0.5) * vary * 1.6);
    part.items.push({ m: new Matrix4().compose(new Vector3(...at), turn instanceof Quaternion ? turn : new Quaternion().setFromEuler(new Euler(...turn, "YXZ")), s), c });
  }
  /** Rải n mảnh trong vòng tròn bán kính r, chất thành vồng cao `hill` ở giữa. */
  heap(n: number, r: number, y: number, hill: number, each: (at: XYZ, yaw: number, k: number) => void) {
    for (let i = 0; i < n; i += 1) {
      const u = (i + 0.5) / n; const a = i * 2.39996 + this.rnd() * 0.6; const d = Math.sqrt(1 - u) * r;
      each([Math.cos(a) * d, y + hill * (1 - (d / r) ** 2) * (0.75 + 0.25 * this.rnd()), Math.sin(a) * d], this.rnd() * 6.283, i);
    }
  }
  /** Xếp n lát gối nhau theo hàng hoặc hình quạt. */
  fan(n: number, spread: number, y: number, each: (at: XYZ, yaw: number, lean: number) => void, z = 0) {
    for (let i = 0; i < n; i += 1) { const u = n > 1 ? i / (n - 1) - 0.5 : 0; each([u * spread, y + 0.012 * i, z + u * u * spread * 0.25], -u * 0.5, 0.32); }
  }
  parts() { return [...this.bag.values()]; }
}

const GREEN = { dark: "#3f8a3a", mid: "#62a63f", light: "#9ccb5c", pale: "#cfe39a" };
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1;

export function dishOf(name: string, portion = ""): Dish {
  const low = name.normalize("NFC").toLowerCase(); const words = new Set(low.split(/[\s,]+/)); const has = (...k: string[]) => k.some((w) => (w.includes(" ") ? low.includes(w) : words.has(w)));
  const c = new Cook(hash(name));
  if (has("cơm")) return rice(c, portion.includes("lưng") ? 0.16 : 0.34);
  if (has("cháo")) return bigBowl(c, low, has);
  if (/^(bún|phở|bánh canh|bánh đa|hủ tiếu|mỳ|mì|miến)/.test(low)) return bigBowl(c, low, has);
  if (has("canh")) return soup(c, has);
  if (has("ngô")) return sweetcorn(c);
  if (has("khoai lang") && !has("rau")) return roots(c, "#b5546a", "#f3b64e", 2);
  if (has("củ từ", "khoai sọ", "khoai môn", "sắn")) return roots(c, "#cdb693", "#fbf4e2", 4);
  if (has("trứng") && !has("ngải") && !has("xào")) return eggs(c);
  if (has("sữa chua")) return yogurt(c);
  if (has("sữa")) return { vessel: "glass", size: 1, parts: [], room: 0.55 };
  const fruit = FRUIT.find((f) => has(f.name));
  if (fruit) return fruitPlate(c, fruit);
  if (has("dưa chuột")) return cucumber(c);
  if (low === "cà chua") return tomatoes(c);
  if (has("giá")) return sprouts(c);
  if (has("rau", "ngọn", "bắp cải", "bí", "su hào", "củ cải") || (has("đậu cove") && !has("thịt"))) return greens(c, low, has);
  return main(c, has);
}

const PLATE = 0.11; // mặt đĩa cỡ 1
function rice(c: Cook, hill: number): Dish {
  c.put("dome", "#e9dfc6", [0, 0.55, 0], [0, 0, 0], [0.84, hill * 0.95, 0.84], 0);
  c.heap(560, 0.83, 0.58, hill, (at, yaw) => c.put("grain", "#fffdf4", [at[0], at[1] + c.rnd() * 0.03, at[2]], [c.rnd() * 1.1 - 0.55, yaw, c.rnd() * 1.1 - 0.55], [0.088, 0.034, 0.034], 0.03));
  return { vessel: "bowl", size: 0.82, parts: c.parts(), room: 0.86 };
}

type Has = (...k: string[]) => boolean;
function scallion(c: Cook, n: number, r: number, y: number) { c.heap(n, r, y, 0.03, (at, yaw) => c.put("thin", c.rnd() > 0.4 ? GREEN.mid : GREEN.light, at, [0.4 * c.rnd(), yaw, 0.3 * c.rnd()], 0.045)); }
function herbs(c: Cook, n: number, r: number, y: number, color = GREEN.mid) { c.heap(n, r, y, 0.05, (at, yaw) => c.put("leaf", color, at, [0, yaw, 0.15 + c.rnd() * 0.3], 0.3)); }
function tomatoWedge(c: Cook, at: XYZ, yaw: number, s: number, tilt = 0.5) { c.put("wedgeSkin", "#e8492f", at, [tilt, yaw, 1.3], s); c.put("wedgeFace", "#f58a6a", at, [tilt, yaw, 1.3], s); }

function bigBowl(c: Cook, low: string, has: Has): Dish {
  const dry = has("nam bộ"); const porridge = has("cháo"); const crab = has("cua", "riêu"); const spicy = has("huế"); const y = 0.55;
  const color = porridge ? "#f6eedb" : crab ? "#ee9a52" : spicy ? "#e8854a" : dry ? "#e9c98f" : has("quảng") ? "#eab64a" : "#eec98a";
  if (!porridge) c.put(/^phở|đa cua/.test(low) ? "ribbon" : has("quảng") ? "ribbon" : low.startsWith("hủ") ? "glassy" : "noodle", has("đa") ? "#b98350" : has("quảng") ? "#f4cf5b" : "#fffaf0", [0, y - (dry ? 0.02 : 0.1), 0], [0, c.rnd() * 6, 0], [0.8, dry ? 1.1 : 0.8, 0.8], 0);
  const top = porridge ? y + 0.02 : dry ? y + 0.3 : y + 0.15; const ring = (n: number, r: number, from: number, each: (at: XYZ, yaw: number, i: number) => void) => { for (let i = 0; i < n; i += 1) { const a = from + i * 0.42; each([Math.cos(a) * r, top + 0.05 * c.rnd(), Math.sin(a) * r], -a, i); } };
  if (has("bò", "trâu")) ring(7, 0.42, 0.2, (at, yaw) => c.put("slab", spicy || dry ? "#9c5a45" : "#b9786a", at, [0.15, yaw, 0.35], [0.36, 0.045, 0.24]));
  if (has("gà", "ngan", "thang")) ring(6, 0.42, has("bò") ? 3 : 0.4, (at, yaw) => { c.put("slab", "#f3dcb9", at, [0.1, yaw, 0.3], [0.34, 0.06, 0.2]); c.put("slab", "#f0be5e", [at[0], at[1] + 0.035, at[2]], [0.1, yaw, 0.3], [0.34, 0.02, 0.2]); });
  if (has("thang")) { ring(14, 0.38, 2.9, (at, yaw, i) => c.put("stick", ["#f6cf4e", "#f0a7a0", "#f6cf4e"][i % 3]!, at, [1.5, yaw + c.rnd(), 0], [0.035, 0.36, 0.035])); }
  if (has("thịt") && !has("gà")) ring(6, 0.42, 0.4, (at, yaw) => c.put("slab", "#e2ab93", at, [0.1, yaw, 0.3], [0.32, 0.05, 0.2]));
  if (has("cá")) ring(4, 0.42, 0.4, (at, yaw) => c.put("slab", "#d9973f", at, [0.2, yaw, 0.2], [0.34, 0.14, 0.24]));
  if (has("tôm", "vang")) ring(4, 0.42, has("vang") ? 2.6 : 0.4, (at, yaw) => c.put("shrimp", "#f59a72", [at[0], at[1] + 0.06, at[2]], [-1.35, yaw * 2, 0], 0.42));
  if (has("sườn", "mọc")) ring(5, 0.4, 0.5, (at) => c.put("ball", "#c99078", [at[0], at[1] + 0.04, at[2]], [0, 0, 0], 0.12));
  if (crab) { ring(4, 0.4, 0.4, (at) => { for (let k = 0; k < 4; k += 1) c.put("ball", "#dd8d57", [at[0] + (c.rnd() - 0.5) * 0.16, at[1] + 0.02 + c.rnd() * 0.05, at[2] + (c.rnd() - 0.5) * 0.16], [0, 0, 0], 0.07 + c.rnd() * 0.05, 0.12); }); ring(3, 0.5, 2.6, (at, yaw) => tomatoWedge(c, at, yaw, 0.16)); }
  if (has("đậu") || (crab && !has("đa"))) ring(3, 0.42, 4.2, (at, yaw) => c.put("slab", "#efc267", [at[0], at[1] + 0.03, at[2]], [0, yaw, 0.1], [0.2, 0.15, 0.16]));
  if (has("ốc")) ring(3, 0.2, 1, (at) => { c.put("ball", "#7d6a55", at, [0, 0, 0], [0.1, 0.07, 0.1]); c.put("ring", "#a8947a", [at[0], at[1] + 0.05, at[2]], [0.3, 0, 0], 0.06); });
  if (has("măng")) ring(5, 0.4, 3.4, (at, yaw) => c.put("slab", "#ecd58a", at, [0.1, yaw, 0.2], [0.4, 0.05, 0.12]));
  if (has("lươn")) ring(9, 0.34, 0, (at, yaw) => c.put("stick", "#8b5a3a", at, [1.5, yaw + c.rnd(), 0], [0.07, 0.34, 0.07]));
  if (dry) { c.heap(16, 0.5, top + 0.1, 0.05, (at) => c.put("grain", "#d8a05c", at, [c.rnd(), c.rnd() * 6, 0], [0.05, 0.03, 0.03])); }
  herbs(c, 5, 0.32, top + 0.08); scallion(c, 16, 0.62, top + 0.02);
  return { vessel: "bowl", size: 1.28, parts: c.parts(), room: 1.3, broth: dry ? undefined : { y, r: 0.88, color } };
}

function soup(c: Cook, has: Has): Dish {
  const y = 0.52; const bottle = has("bầu"); const sour = has("chua");
  if (bottle) c.heap(26, 0.62, y, 0.07, (at, yaw) => c.put("slab", "#dcebb0", at, [0.2, yaw, 0.2 * c.rnd()], [0.3, 0.07, 0.07]));
  else {
    c.heap(24, 0.62, y, 0.1, (at, yaw) => c.put(has("ngót") ? "broad" : "leaf", c.rnd() > 0.4 ? GREEN.dark : GREEN.mid, at, [0.2, yaw, c.rnd() * 0.35], has("ngót") ? 0.24 : 0.36));
    if (has("nhút", "rút", "cải")) c.heap(12, 0.6, y, 0.06, (at, yaw) => c.put("stick", GREEN.light, at, [1.5, yaw, 0], [0.05, 0.34, 0.05]));
  }
  const add = (n: number, each: (at: XYZ, yaw: number) => void) => c.heap(n, 0.42, y + 0.07, 0.08, each);
  if (has("tôm")) add(4, (at, yaw) => c.put("shrimp", "#f59a72", at, [-1.3, yaw, 0], 0.34));
  if (has("thịt", "nạc")) add(9, (at, yaw) => c.put("ball", "#cf9a84", at, [0, yaw, 0], [0.1, 0.07, 0.08], 0.1));
  if (has("bò")) add(6, (at, yaw) => c.put("slab", "#a9685a", at, [0.2, yaw, 0.2], [0.26, 0.045, 0.18]));
  if (has("cá")) add(4, (at, yaw) => c.put("slab", "#f1e3cd", at, [0.1, yaw, 0.1], [0.3, 0.11, 0.2]));
  if (has("mực")) add(6, (at) => c.put("ring", "#fbeee6", at, [0.5 * c.rnd(), 0, 0.4], 0.12));
  if (has("cua")) add(12, (at) => c.put("ball", "#dd9a66", at, [0, 0, 0], 0.06 + c.rnd() * 0.05, 0.12));
  if (has("trai")) add(7, (at, yaw) => c.put("ball", "#ecc07c", at, [0, yaw, 0], [0.12, 0.06, 0.08]));
  if (sour) for (let i = 0; i < 3; i += 1) tomatoWedge(c, [Math.cos(i * 2 + 1) * 0.42, y + 0.05, Math.sin(i * 2 + 1) * 0.42], i, 0.15);
  return { vessel: "bowl", size: 0.98, parts: c.parts(), room: 1, broth: { y, r: 0.86, color: sour || has("cua") ? "#ecc07a" : "#dfe3a4" } };
}

function sweetcorn(c: Cook): Dish {
  c.put("corn", "#f7c93f", [0, 0.42, 0], [0, 0.35, 0], 0.98, 0); c.put("ball", "#f0ddb0", [0, 0.42, 0], [0, 0.35, 0], [0.92, 0.2, 0.2], 0);
  for (const [r, w] of [[-0.5, 0], [0.35, 0.3], [-0.1, -0.5]] as const) c.put("broad", GREEN.light, [0.86 * Math.cos(0.35), 0.22, -0.86 * Math.sin(0.35)], [w, 0.35 + r * 0.5 + Math.PI, 0.02], [1.1, 0.8, 0.75]);
  return { vessel: "plate", size: 0.98, parts: c.parts(), room: 1.02 };
}
function roots(c: Cook, skin: string, flesh: string, n: number): Dish {
  if (n === 2) {
    c.put("ball", skin, [-0.12, 0.34, -0.26], [0, 0.3, 0.05], [0.66, 0.25, 0.27]); c.put("dome", skin, [0.18, 0.3, 0.3], [0, -0.35, 1.75], [0.27, 0.62, 0.25]);
    c.put("face", flesh, [0.185, 0.302, 0.301], [0, -0.35, 1.75 + Math.PI], [0.255, 1, 0.235], 0); c.put("coin", flesh, [0.52, 0.22, 0.42], [0.3, 0, 0.25], [0.22, 0.07, 0.2]);
  } else for (const [x, z, a, s] of [[-0.35, -0.15, 0.3, 1], [0.3, -0.3, -0.5, 0.9], [0.05, 0.32, 0.9, 0.95], [0.5, 0.22, 0.2, 0.75]] as const) c.put("ball", c.rnd() > 0.5 ? flesh : skin, [x, 0.3, z], [0, a, 0.1], [0.36 * s, 0.2 * s, 0.22 * s]);
  return { vessel: "plate", size: 0.86, parts: c.parts(), room: 0.92 };
}
function eggs(c: Cook): Dish {
  c.put("ball", "#f3cfa9", [-0.3, 0.38, -0.12], [0, 0.5, 0.1], [0.36, 0.28, 0.28]);
  for (const [x, z, a] of [[0.3, -0.18, 0.3], [0.12, 0.4, -0.5]] as const) {
    c.put("dome", "#fffdf8", [x, 0.31, z], [0, a, Math.PI], [0.36, 0.2, 0.27], 0); c.put("face", "#fffdf8", [x, 0.311, z], [0, a, 0], [0.36, 1, 0.27], 0); c.put("dome", "#f7b733", [x, 0.31, z], [0, a, 0], [0.17, 0.05, 0.16], 0);
  }
  return { vessel: "plate", size: 0.78, parts: c.parts(), room: 0.84 };
}
function yogurt(c: Cook): Dish {
  c.put("dome", "#fffefb", [0, 0.585, 0], [0, 0, 0], [0.42, 0.06, 0.42], 0); c.put("ring", "#fffefb", [0.03, 0.62, 0], [0.08, 0, 0], [0.2, 0.09, 0.2], 0);
  c.put("stick", "#e9edf2", [0.2, 0.86, -0.08], [0.25, 0.4, -0.75], [0.075, 0.9, 0.03], 0);
  return { vessel: "cup", size: 1, parts: c.parts(), room: 0.58 };
}

type Fruit = { name: string; skin: string; flesh: string; core: string; seed: string };
const FRUIT: Fruit[] = [
  { name: "ổi", skin: "#a6cc5b", flesh: "#fbf1dc", core: "#f7d9c4", seed: "#e9c98f" }, { name: "táo", skin: "#dd4a3f", flesh: "#fff6de", core: "#f6e6bd", seed: "#6b3a22" }, { name: "cam", skin: "#f59a2f", flesh: "#fbb64c", core: "#ffe7b5", seed: "" },
  { name: "bưởi", skin: "#dfdc6a", flesh: "#f7a6a0", core: "#fff3e6", seed: "" }, { name: "lê", skin: "#d8d56a", flesh: "#fdf8e4", core: "#f3e9c0", seed: "#6b3a22" }, { name: "đu đủ", skin: "#e9a63a", flesh: "#f77f45", core: "#f4a35c", seed: "#2d2a28" },
  { name: "thanh long", skin: "#e8558f", flesh: "#ffffff", core: "#ffffff", seed: "#2b2b2b" }, { name: "quýt", skin: "#f08a24", flesh: "#f9a63c", core: "#ffe0a8", seed: "" },
];
function fruitPlate(c: Cook, f: Fruit): Dish {
  const long = f.name === "đu đủ" || f.name === "thanh long"; const pear = f.name === "lê"; const small = f.name === "quýt" ? 0.8 : f.name === "bưởi" ? 1.18 : 1; const s = 0.42 * small;
  const at: XYZ = [-0.26, 0.1 + s * 0.96, -0.16];
  c.put(pear ? "pear" : "ball", f.skin, at, [0, 0.4, long ? 0.2 : 0], long ? [s * 1.35, s * 0.9, s * 0.92] : [s, s * (f.name === "táo" ? 0.92 : 0.96), s], 0);
  if (f.name === "thanh long") for (let i = 0; i < 16; i += 1) { const a = i * 2.4; const h = 1 - (2 * (i + 0.5)) / 16; const r = Math.sqrt(1 - h * h); c.put("leaf", i % 2 ? "#a9c65a" : "#ef7fa9", [at[0] + h * s * 1.3, at[1] + Math.sin(a) * r * s * 0.86, at[2] + Math.cos(a) * r * s * 0.88], [Math.PI / 2 - a, 0.4, 0.5], 0.26); }
  else { const top = at[1] + s * (pear ? 1.4 : 0.9); c.put("stick", "#7a5a3a", [at[0], top + 0.06, at[2]], [0.1, 0, 0.15], [0.03, 0.15, 0.03]); if (f.name !== "bưởi") c.put("leaf", GREEN.mid, [at[0], top + 0.05, at[2]], [0, -0.5, 0.35], 0.32); }
  // nửa quả úp nghiêng, thấy ruột
  const q: XYZ = [0.36, 0.1 + s * 0.84, 0.28]; const tilt: XYZ = [1.02, 0.25, 0]; const e = long ? 1.25 : 1;
  c.put("dome", f.skin, q, [tilt[0] + Math.PI, tilt[1], 0], [s * 0.96 * e, s * 0.8, s * 0.96], 0);
  const n = new Vector3(0, 1, 0).applyEuler(new Euler(...tilt, "YXZ")); const lay = (d: number): XYZ => [q[0] + n.x * d, q[1] + n.y * d, q[2] + n.z * d];
  const citrus = f.name === "cam" || f.name === "bưởi" || f.name === "quýt";
  c.put("face", citrus ? "#fff1d8" : f.flesh, lay(0.004), tilt, [s * 0.95 * e, 1, s * 0.95], 0);
  const flat = new Quaternion().setFromEuler(new Euler(...tilt, "YXZ")); const on = (x: number, z: number, d: number): XYZ => { const v = new Vector3(x, d, z).applyQuaternion(flat); return [q[0] + v.x, q[1] + v.y, q[2] + v.z]; };
  if (citrus) for (let i = 0; i < 9; i += 1) { const a = (i / 9) * 6.2832; c.put("ball", f.flesh, on(Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5, 0.004), flat.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -a)), [s * 0.36, 0.016, s * 0.15], 0.04); }
  else {
    c.put("face", f.core, lay(0.008), tilt, [s * 0.42 * e, 1, s * 0.36], 0); const spread = f.name === "thanh long" ? 0.8 : f.name === "đu đủ" ? 0.34 : f.name === "ổi" ? 0.4 : 0.16; const count = f.name === "thanh long" ? 60 : f.name === "đu đủ" ? 22 : f.name === "ổi" ? 26 : 4;
    for (let i = 0; i < count; i += 1) { const a = i * 2.4; const d = Math.sqrt((i + 0.5) / count) * spread * s; c.put("grain", f.seed || f.core, on(Math.cos(a) * d * e, Math.sin(a) * d, 0.014), [0, a, 0], f.name === "đu đủ" ? 0.032 : 0.017); }
  }
  return { vessel: "plate", size: 0.86, parts: c.parts(), room: 0.92 };
}

function cucumber(c: Cook): Dish {
  const slice = (at: XYZ, turn: XYZ, s: number) => {
    c.put("coin", "#4f9a45", at, turn, [s, 0.05, s]); const n = new Vector3(0, 1, 0).applyEuler(new Euler(...turn, "YXZ"));
    c.put("coin", "#dff0b4", [at[0] + n.x * 0.004, at[1] + n.y * 0.004, at[2] + n.z * 0.004], turn, [s * 0.9, 0.054, s * 0.9]); c.put("coin", "#c4e08c", [at[0] + n.x * 0.007, at[1] + n.y * 0.007, at[2] + n.z * 0.007], turn, [s * 0.46, 0.055, s * 0.46]);
  };
  for (let i = 0; i < 13; i += 1) { const a = (i / 13) * 6.2832; slice([Math.cos(a) * 0.46, 0.2, Math.sin(a) * 0.46], [0.42 * Math.sin(a) + 0.02, 0, -0.42 * Math.cos(a)], 0.25); }
  for (let i = 0; i < 6; i += 1) { const a = i * 1.05; slice([Math.cos(a) * 0.17, 0.27 + 0.02 * i, Math.sin(a) * 0.17], [0.2 * Math.sin(a), 0, -0.2 * Math.cos(a)], 0.24); }
  return { vessel: "plate", size: 0.78, parts: c.parts(), room: 0.84 };
}
function tomatoes(c: Cook): Dish {
  c.put("ball", "#e5452f", [-0.28, 0.4, -0.2], [0, 0, 0.1], [0.34, 0.29, 0.34]); for (let i = 0; i < 5; i += 1) c.put("leaf", GREEN.mid, [-0.3, 0.67, -0.2], [0, i * 1.257, -0.15], 0.2);
  for (const [x, z, a] of [[0.34, -0.22, 0.5], [0.36, 0.3, -0.4], [-0.12, 0.42, 1.6], [0.08, 0.12, 2.4]] as const) tomatoWedge(c, [x, 0.3, z], a, 0.32);
  return { vessel: "plate", size: 0.78, parts: c.parts(), room: 0.84 };
}
function sprouts(c: Cook): Dish {
  c.heap(70, 0.55, 0.16, 0.3, (at, yaw) => { const t = c.rnd() * 0.5; c.put("stick", "#fbf8ea", at, [1.45, yaw, t], [0.045, 0.42, 0.045]); c.put("ball", "#f0dc7c", [at[0] + Math.sin(yaw) * 0.22, at[1] + 0.02, at[2] + Math.cos(yaw) * 0.22], [0, yaw, 0], [0.045, 0.035, 0.065]); });
  return { vessel: "plate", size: 0.78, parts: c.parts(), room: 0.84 };
}

function greens(c: Cook, low: string, has: Has): Dish {
  const fried = has("xào"); const y = PLATE + 0.06;
  if (has("bắp cải")) c.heap(38, 0.62, y, 0.3, (at, yaw) => c.put("curl", c.rnd() > 0.45 ? "#e3eec0" : "#bfdb86", at, [c.rnd() * 0.5, yaw, c.rnd() * 0.5], 0.36));
  else if (has("bí")) c.heap(22, 0.58, y, 0.2, (at, yaw) => { c.put("slab", "#e6f0cb", at, [0.15, yaw, 0.2], [0.36, 0.1, 0.2]); c.put("slab", "#86b862", [at[0] - Math.sin(yaw) * -0.1, at[1], at[2] - Math.cos(yaw) * -0.1], [0.15, yaw, 0.2], [0.36, 0.1, 0.03]); });
  else if (has("cove")) c.heap(40, 0.5, y, 0.26, (at, yaw) => c.put("stick", c.rnd() > 0.5 ? "#5fa445" : "#7cba55", at, [1.5, 0.5 + (yaw - 3.14) * 0.16, 0.1], [0.075, 0.62, 0.075]));
  else if (has("su hào")) c.heap(46, 0.56, y, 0.26, (at, yaw) => c.put("slab", c.rnd() > 0.5 ? "#f28c3c" : "#e8f0c6", at, [0.2, yaw, 0.2], [0.42, 0.08, 0.08]));
  else if (has("củ cải")) c.heap(20, 0.56, y, 0.22, (at, yaw) => { const t: XYZ = [0.3, yaw, 0.3 * c.rnd()]; c.put("coin", "#dfe5c4", at, t, [0.23, 0.085, 0.23], 0.02); c.put("coin", "#fbf9ee", at, t, [0.2, 0.092, 0.2], 0.02); });
  else {
    const red = has("dền"); const tip = has("su su"); const kind: ShapeName = has("ngót", "tơi") ? "broad" : "leaf"; const main = red ? "#7d3b52" : has("tơi") ? "#4f9a3f" : has("cải") ? "#6fb044" : GREEN.dark;
    c.heap(26, 0.54, y, 0.16, (at, yaw) => c.put("stick", red ? "#b0506f" : GREEN.light, at, [1.5, yaw, 0.15], [0.055, 0.6, 0.055]));
    c.heap(58, 0.6, y + 0.05, 0.3, (at, yaw) => c.put(kind, c.rnd() > 0.3 ? main : red ? "#5c8a3e" : GREEN.mid, at, [c.rnd() * 0.5 - 0.2, yaw, c.rnd() * 0.45], kind === "broad" ? 0.34 : 0.46));
    if (tip) for (let i = 0; i < 6; i += 1) { const a = i * 1.1; c.put("thin", GREEN.light, [Math.cos(a) * 0.42, y + 0.3, Math.sin(a) * 0.42], [1.2, a, 0], 0.08); }
  }
  if (fried || low.includes("tỏi")) c.heap(14, 0.46, y + 0.24, 0.1, (at) => c.put("slab", "#f4deaa", at, [c.rnd(), c.rnd() * 6, c.rnd()], [0.06, 0.035, 0.045]));
  return { vessel: "plate", size: 0.98, parts: c.parts(), room: 1.02 };
}

function main(c: Cook, has: Has): Dish {
  const y = PLATE + 0.03; const tomato = has("cà chua"); const braised = has("kho", "rim"); const fried = has("xào");
  const sauce = tomato ? "#e2583a" : braised ? "#9a5a2c" : null;
  if (sauce) { c.put("coin", sauce, [0, y, 0], [0, 0, 0], [0.66, 0.05, 0.62], 0); for (let i = 0; i < 5; i += 1) c.put("coin", sauce, [Math.cos(i * 1.3) * 0.5, y, Math.sin(i * 1.3) * 0.46], [0, 0, 0], [0.26, 0.045, 0.24], 0); }
  const strips = (n: number, color: string, hill = 0.24) => c.heap(n, 0.52, y + 0.05, hill, (at, yaw) => c.put("slab", color, at, [0.25, yaw, 0.35 * (c.rnd() - 0.3)], [0.32, 0.055, 0.17], 0.08));
  const slices = (color: string, rind: string | null) => { for (const row of [-0.24, 0.22]) c.fan(7, 1.05, y + 0.1, (at, yaw, lean) => { c.put("slab", color, at, [0, yaw, lean], [0.34, 0.055, 0.4]); if (rind) c.put("slab", rind, [at[0], at[1], at[2] - 0.2], [0, yaw, lean], [0.34, 0.06, 0.07]); }, row); };
  if (has("cá")) {
    const skin = braised ? "#a8703f" : "#9fb2bd"; const small = has("bống", "diếc"); const steak = has("thu", "ngừ");
    if (steak) for (const [x, z, a] of [[-0.36, -0.1, 0.3], [0.3, -0.26, -0.4], [0.12, 0.34, 0.8]] as const) { c.put("coin", "#8a5a34", [x, y + 0.12, z], [0, a, 0], [0.33, 0.16, 0.25]); c.put("coin", "#d9a878", [x, y + 0.13, z], [0, a, 0], [0.28, 0.17, 0.2]); c.put("ball", "#f6e7cc", [x, y + 0.215, z], [0, 0, 0], [0.05, 0.02, 0.05]); }
    else if (small) for (const [z, a, s] of [[-0.36, 0.12, 0.5], [0, -0.05, 0.56], [0.36, 0.1, 0.5]] as const) c.put("fish", skin, [0.05, y + 0.12, z], [0, a, 0], s);
    else c.put("fish", skin, [0.08, y + 0.18, 0], [0, 0.25, 0], 0.86);
  } else if (has("tôm")) { const col = has("nướng") ? "#ee7d45" : tomato ? "#ee6a47" : "#f59a72"; for (let i = 0; i < 7; i += 1) { const a = (i / 7) * 6.2832; c.put("shrimp", col, [Math.cos(a) * 0.42, y + 0.14, Math.sin(a) * 0.4], [-1.25, -a + 1.2, 0], 0.56); } c.put("shrimp", col, [0, y + 0.26, 0], [-1.3, 0.6, 0], 0.56); }
  else if (has("mực")) { c.heap(20, 0.52, y + 0.06, 0.2, (at) => c.put("ring", "#fdf0ea", at, [c.rnd() - 0.4, c.rnd() * 6, 0.5 * c.rnd()], 0.15)); for (let i = 0; i < 9; i += 1) c.put("stick", "#eec3c0", [0.36 + (c.rnd() - 0.5) * 0.3, y + 0.24, 0.24 + (c.rnd() - 0.5) * 0.3], [1.2 + c.rnd() * 0.5, c.rnd() * 6, 0], [0.05, 0.32, 0.05]); }
  else if (has("đậu phụ")) {
    const gold = tomato || braised; const at = [[-0.36, -0.3], [0.04, -0.34], [0.42, -0.24], [-0.4, 0.12], [0, 0.08], [0.42, 0.18], [-0.14, 0.44], [0.24, 0.5]] as const;
    for (const [x, z] of at) { const yaw = c.rnd() * 0.5 - 0.25; c.put("slab", gold ? "#eec06a" : "#fffaf0", [x, y + 0.15, z], [0, yaw, 0], [0.33, 0.24, 0.29]); if (has("nhồi")) c.put("slab", "#c08468", [x, y + 0.275, z], [0, yaw, 0], [0.19, 0.06, 0.16], 0.1); }
  } else if (has("mướp")) { c.heap(18, 0.52, y + 0.04, 0.2, (at) => c.put("ring", "#79b04a", at, [c.rnd() * 0.8 - 0.4, 0, c.rnd() * 0.6 - 0.3], [0.17, 0.2, 0.17])); c.heap(24, 0.5, y + 0.1, 0.24, (at) => c.put("ball", "#f8cd4c", at, [0, c.rnd() * 6, 0], [0.12, 0.06, 0.09], 0.08)); }
  else if (has("trứng")) { if (has("ngải")) { c.put("coin", "#eebd45", [0, y + 0.08, 0], [0, 0, 0], [0.66, 0.13, 0.64], 0); c.heap(46, 0.58, y + 0.15, 0, (at, yaw) => c.put("leaf", GREEN.dark, at, [0, yaw, 0.03], 0.16)); } else return eggs(c); }
  else if (has("gà")) { strips(20, "#e9b876"); c.heap(14, 0.46, y + 0.2, 0.12, (at, yaw) => c.put("stick", "#f0e6b4", at, [1.5, yaw, 0.2], [0.035, 0.24, 0.035])); }
  else if (has("bò", "trâu")) { if (fried) strips(18, "#9a5846"); else slices("#a8685a", null); }
  else if (has("lợn", "thịt")) { if (braised || tomato) strips(16, braised ? "#b06a3c" : "#d08a6c"); else slices("#eec3ac", "#f9e6d3"); }
  else { c.heap(24, 0.55, y + 0.04, 0.22, (at, yaw) => c.put("slab", "#d9a878", at, [0.2, yaw, 0.2], [0.28, 0.1, 0.2])); } // món lạ: phần thức ăn mặn chung
  if (has("dứa")) c.heap(12, 0.54, y + 0.14, 0.14, (at, yaw) => c.put("slab", "#f7cf45", at, [0.2, yaw, 0.2], [0.22, 0.11, 0.18]));
  if (has("nấm")) c.heap(12, 0.52, y + 0.16, 0.16, (at, yaw) => { c.put("dome", "#b88a5e", [at[0], at[1] + 0.05, at[2]], [0.3, yaw, 0.2], [0.13, 0.09, 0.13]); c.put("stick", "#f6ead2", at, [0.3, yaw, 0.2], [0.07, 0.14, 0.07]); });
  if (has("đậu cove")) c.heap(20, 0.52, y + 0.12, 0.18, (at, yaw) => c.put("stick", "#64a848", at, [1.5, yaw, 0.1], [0.065, 0.46, 0.065]));
  if (has("cần")) c.heap(24, 0.52, y + 0.12, 0.18, (at, yaw) => { if (c.rnd() > 0.4) c.put("stick", GREEN.light, at, [1.5, yaw, 0.1], [0.05, 0.4, 0.05]); else c.put("leaf", GREEN.mid, at, [0.1, yaw, 0.1], 0.26); });
  if (has("su su")) c.heap(20, 0.52, y + 0.12, 0.18, (at, yaw) => c.put("slab", "#d7ebae", at, [0.2, yaw, 0.15], [0.36, 0.07, 0.07]));
  if (has("muống")) c.heap(26, 0.54, y + 0.12, 0.18, (at, yaw) => c.put("leaf", GREEN.dark, at, [0.1, yaw, 0.25], 0.4));
  if (tomato) for (let i = 0; i < 4; i += 1) { const a = i * 1.7 + 0.5; tomatoWedge(c, [Math.cos(a) * 0.56, y + 0.14, Math.sin(a) * 0.52], a, 0.18); }
  scallion(c, 14, 0.5, y + 0.3); herbs(c, 3, 0.3, y + 0.32);
  return { vessel: "plate", size: 1.02, parts: c.parts(), room: 1.06 };
}
