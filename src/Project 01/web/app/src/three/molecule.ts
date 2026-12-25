import { Matrix3, Matrix4, Vector3 } from "three";

export type Atom = { el: string; p: Vector3; name: string };
export type Mol = { atoms: Atom[]; bonds: { a: number; b: number; order: number }[]; note: string };

const NAMES: Record<string, string> = { C: "Cacbon", H: "Hydro", N: "Nitơ", O: "Oxy", S: "Lưu huỳnh", F: "Flo", Cl: "Clo", P: "Photpho", Br: "Brom" };

/** Tên hoạt chất theo danh mục (tiếng Việt, viết thường) sang tên tệp của PubChem. */
const FILES: Record<string, { file: string; flat?: boolean }> = {
  metformin: { file: "metformin" }, gliclazid: { file: "gliclazide" }, glimepirid: { file: "glimepiride" }, glibenclamid: { file: "glibenclamide" }, glipizid: { file: "glipizide" },
  dapagliflozin: { file: "dapagliflozin" }, empagliflozin: { file: "empagliflozin" }, sitagliptin: { file: "sitagliptin" }, vildagliptin: { file: "vildagliptin" }, linagliptin: { file: "linagliptin" },
  saxagliptin: { file: "saxagliptin" }, pioglitazon: { file: "pioglitazone" }, acarbose: { file: "acarbose" }, acarbos: { file: "acarbose" },
  semaglutid: { file: "semaglutide", flat: true }, liraglutid: { file: "liraglutide", flat: true },
};
const keyOf = (drug: string) => { const k = drug.trim().toLowerCase(); return FILES[k] ? k : k.replace(/e$/, ""); };

/** null: không có cấu trúc cho hoạt chất này. */
export async function loadMolecule(drug: string, base: string, signal: AbortSignal): Promise<Mol | null> {
  const key = keyOf(drug);
  if (key.startsWith("insulin")) return insulin();
  const entry = FILES[key];
  if (!entry) return null;
  const r = await fetch(`${base}molecules/${entry.file}.sdf`, { signal });
  if (!r.ok) return null;
  const mol = parseSdf(await r.text(), !entry.flat);
  return { ...mol, note: `PubChem ${mol.cid}${entry.flat ? ", hình phẳng" : ""}` };
}

/** Đọc bảng nguyên tử và liên kết của tệp SDF V2000. */
function parseSdf(text: string, hydrogens: boolean) {
  const line = text.split(/\r?\n/); const head = line[3] ?? "";
  const na = Number(head.slice(0, 3)); const nb = Number(head.slice(3, 6));
  const all = Array.from({ length: na }, (_, i) => {
    const s = line[4 + i] ?? ""; const el = s.slice(31, 34).trim();
    return { el, name: NAMES[el] ?? el, p: new Vector3(Number(s.slice(0, 10)), Number(s.slice(10, 20)), Number(s.slice(20, 30))) };
  });
  const keep = new Map<number, number>(); const atoms: Atom[] = [];
  all.forEach((a, i) => { if (hydrogens || a.el !== "H") { keep.set(i, atoms.length); atoms.push(a); } });
  const bonds = Array.from({ length: nb }, (_, i) => {
    const s = line[4 + na + i] ?? "";
    return { a: keep.get(Number(s.slice(0, 3)) - 1), b: keep.get(Number(s.slice(3, 6)) - 1), order: Number(s.slice(6, 9)) };
  }).flatMap(({ a, b, order }) => (a === undefined || b === undefined ? [] : [{ a, b, order }]));
  layFlat(atoms);
  return { atoms, bonds, cid: (line[0] ?? "").trim() };
}

/** Xoay phân tử cho trục dài nằm ngang, trục mỏng hướng về người xem. */
function layFlat(atoms: Atom[]) {
  const mid = atoms.reduce((s, a) => s.add(a.p), new Vector3()).divideScalar(atoms.length || 1);
  const c = new Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0); const e = c.elements;
  for (const a of atoms) { const v = a.p.sub(mid).toArray(); for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) e[i * 3 + j]! += v[i]! * v[j]!; }
  const top = (m: Matrix3, seed: Vector3, away?: Vector3) => {
    const v = seed.clone();
    for (let k = 0; k < 60; k += 1) { if (away) v.addScaledVector(away, -v.dot(away)); v.applyMatrix3(m); if (v.lengthSq() < 1e-9) return seed.clone(); v.normalize(); }
    return v;
  };
  const x = top(c, new Vector3(1, 0.3, 0.2)); let y = top(c, new Vector3(0.1, 1, 0.3), x);
  y = y.addScaledVector(x, -y.dot(x)).normalize();
  const z = x.clone().cross(y); const m = new Matrix4().makeBasis(x, y, z).invert();
  for (const a of atoms) a.p.applyMatrix4(m);
}

const AMINO: Record<string, string> = {
  G: "Glycin", I: "Isoleucin", V: "Valin", E: "Axit glutamic", Q: "Glutamin", C: "Cystein", T: "Threonin", S: "Serin", L: "Leucin", Y: "Tyrosin", N: "Asparagin", F: "Phenylalanin", H: "Histidin", A: "Alanin", R: "Arginin", P: "Prolin", K: "Lysin",
};
/** Insulin người: 51 axit amin trong hai chuỗi, ba cầu nối lưu huỳnh. Đúng trình tự và cầu nối, cách uốn là vẽ minh họa. */
function insulin(): Mol {
  const A = "GIVEQCCTSICSLYQLENYCN"; const B = "FVNQHLCGSHLVEALYLVCGERGFFYTPKT"; const atoms: Atom[] = []; const bonds: Mol["bonds"] = [];
  const run = (seq: string, x0: number, y0: number, chain: string) => {
    const at = atoms.length;
    [...seq].forEach((k, i) => {
      atoms.push({ el: k === "C" ? "S" : chain, name: `${AMINO[k] ?? k} ${chain}${i + 1}`, p: new Vector3(x0 + i * 0.92, y0 + 0.62 * Math.sin(i * 1.05) + 0.7 * Math.sin(i * 0.2), 0.85 * Math.cos(i * 1.05)) });
      if (i) bonds.push({ a: at + i - 1, b: at + i, order: 1 });
    });
    return at;
  };
  const a = run(A, -9.6, 2.1, "A"); const b = run(B, -10.6, -2.1, "B");
  for (const [p, q] of [[a + 5, a + 10], [a + 6, b + 6], [a + 19, b + 18]] as const) bonds.push({ a: p, b: q, order: 0 });
  return { atoms, bonds, note: "Insulin người, mỗi hạt một axit amin" };
}
