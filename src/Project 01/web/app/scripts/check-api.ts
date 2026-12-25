/** Đối chiếu lược đồ zod với phản hồi thật của máy chủ. Chạy: npm run check:api (cần API ở 8097). Không gọi /api/chat vì tốn LLM. */
import { z } from "zod";
import * as t from "../src/api/types.ts";

const BASE = process.env.DNX_WEB ?? "http://127.0.0.1:8097";
let bad = 0;

/** Trường máy chủ trả mà lược đồ không nhận: zod lặng lẽ bỏ, nên phải tự so để biết. */
function extras(raw: unknown, kept: unknown, path = ""): string[] {
  if (Array.isArray(raw) && Array.isArray(kept)) return raw.flatMap((x, i) => extras(x, kept[i], `${path}[]`));
  if (raw && kept && typeof raw === "object" && typeof kept === "object") {
    const known = new Map(Object.entries(kept));
    return Object.entries(raw).flatMap(([k, v]) => (known.has(k) ? extras(v, known.get(k), `${path}.${k}`) : [`${path}.${k}`]));
  }
  return [];
}

async function check<S extends z.ZodType>(name: string, schema: S, path: string, body?: unknown): Promise<z.infer<S> | null> {
  const res = await fetch(`${BASE}/api${path}`, body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const raw: unknown = await res.json();
  const parsed = schema.safeParse(raw);
  if (!res.ok || !parsed.success) {
    bad += 1;
    console.log(`HỎNG  ${name} (${res.status})`, parsed.success ? raw : parsed.error.issues.slice(0, 5));
    return null;
  }
  const more = [...new Set(extras(raw, parsed.data))];
  console.log(`đạt   ${name}${more.length ? `   bỏ qua: ${more.join(" ")}` : ""}`);
  return parsed.data;
}

const demos = await check("demo-cases", z.array(t.demoCaseSchema), "/v1/demo-cases");
for (const d of demos ?? []) {
  const r = await check(`analyze ${d.id}`, t.analysisSchema, "/v1/analyze", { profile: d.profile });
  if (r) await check(`cases/${d.id}`, t.analysisSchema, `/v1/cases/${r.case_id}`);
}
const strong = demos?.find((d) => d.id === "ca2");
if (strong) for (const meds of [["sulfonylurea", "nsaid"], ["insulin"]]) await check(`analyze ${meds.join("+")}, eGFR 22`, t.analysisSchema, "/v1/analyze", { profile: { ...strong.profile, case_name: "Kiểm lược đồ", egfr: 22, meds: [...meds, "metformin"], sbp: 190, dbp: 115, potassium: 5.8 } });
await check("analyze hồ sơ sai biên", t.analysisSchema, "/v1/analyze", { profile: { age: 300 } });
await check("agents", z.array(t.agentCardSchema), "/v1/agents");
await check("agents/graph", t.agentGraphSchema, "/v1/agents/graph");
await check("audit", z.array(t.auditRowSchema), "/v1/audit?limit=500");
await check("pharmacy", t.pharmacySchema, "/v1/pharmacy");
await check("drugs", z.array(t.drugSchema), "/v1/drugs");
await check("foods", t.foodsSchema, "/v1/foods?limit=200");
await check("foods không khớp", t.foodsSchema, "/v1/foods?q=zzzz");
await check("menu", t.menuPlanSchema, "/v1/menu?height_cm=158&weight_kg=58");
await check("menu bệnh thận", t.menuPlanSchema, "/v1/menu?height_cm=165&weight_kg=71&ckd=true");
await check("health", t.healthSchema, "/v1/health");
await check("status", t.statusSchema, "/status");
await check("viz/patients", t.patientsSchema, "/viz/patients");
await check("viz/surface", t.surfaceSchema, "/viz/surface", {});
await check("viz/suggest", z.array(t.graphNodeSchema), "/viz/suggest?q=metformin");
await check("viz/path", t.graphPathSchema, "/viz/path?a=D:metformin&b=CON:ckd");
await check("graph", t.graphSchema, "/graph?q=metformin");
await check("graph/overview", t.graphOverviewSchema, "/graph/overview?origin=clinical&limit=60");
await check("retina/samples", t.retinaSamplesSchema, "/retina/samples");
await check("search", t.searchSchema, "/search?q=metformin&k=5");
await check("predict", t.predictSchema, "/predict", { profile: { age: 52, sex: "female", bmi: 26, hba1c: 6.8, glucose: 140 } });
await check("whatif", t.whatIfSchema, "/whatif", { profile: { age: 52, sex: "female", bmi: 26, hba1c: 6.8, glucose: 140 }, changes: { bmi: 23 } });

// Trả lời "Không" tới khi chính sách dừng, để kiểm cả câu hỏi nhiều lựa chọn lẫn màn kết thúc
const answers: Record<string, number> = {};
for (let i = 0; i < 25; i += 1) {
  const q = await check(`screen/next câu ${i + 1}`, t.questionSchema, "/screen/next", { answers });
  if (!q || q.stop || !q.feature) { if (q) console.log(`      dừng sau ${i} câu, nguy cơ ${q.prob}`); break; }
  answers[q.feature] = q.options?.at(-1)?.value ?? 0;
}

// Các ca và vết hỏi đáp cũ đã lưu cũng phải đọc được
for (const c of (await check("cases", z.array(t.caseRowSchema), "/v1/cases?limit=500"))?.slice(0, 40) ?? []) await check(`ca cũ ${c.case_id}`, t.analysisSchema, `/v1/cases/${c.case_id}`);
const talks = await check("sessions", z.object({ sessions: z.array(z.object({ id: z.string() })) }), "/sessions");
for (const s of talks?.sessions ?? []) await check(`vết ${s.id.slice(0, 8)}`, z.object({ events: z.array(t.chatEventSchema) }), `/sessions/${s.id}`);

const names = await check("metrics", t.metricListSchema, "/metrics");
if (names?.names[0]) await check(`metrics/${names.names[0]}`, z.unknown(), `/metrics/${names.names[0]}`);
const tables = await check("db", z.array(t.dbTableSchema), "/db");
for (const x of tables?.filter((v) => v.rows > 0) ?? []) {
  await check(`db/${x.name}`, t.dbPageSchema, `/db/${x.name}?limit=5`);
  await check(`db/${x.name}/stats`, t.dbStatsSchema, `/db/${x.name}/stats`);
}
console.log(bad ? `\n${bad} chỗ lệch` : "\nMọi phản hồi khớp lược đồ");
process.exit(bad ? 1 : 0);
