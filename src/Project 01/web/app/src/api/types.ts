import { z } from "zod";

// CSP cấm new Function nên phải tắt bộ biên dịch của zod trước khi tạo lược đồ nào
z.config({ jitless: true });

const text = z.string();
const n = z.number();
const maybe = n.nullish();
const flag = z.union([z.literal(0), z.literal(1)]);

// ---------- Hồ sơ gửi đi (contract.md mục 3) ----------
export const profileSchema = z.looseObject({
  case_name: text.nullish(),
  age: maybe, sex: z.enum(["male", "female"]).nullish(),
  height_cm: maybe, weight_kg: maybe, bmi: maybe, waist_cm: maybe,
  hba1c: maybe, glucose: maybe, glucose_kind: z.enum(["fasting", "ogtt", "random"]).nullish(),
  egfr: maybe, creatinine: maybe, potassium: maybe, sbp: maybe, dbp: maybe,
  hypertension: flag.nullish(), heart_disease: flag.nullish(), high_chol: flag.nullish(), family_history: flag.nullish(),
  smoking: text.nullish(), alcohol: z.enum(["none", "sometimes", "regular"]).nullish(), phys_activity: flag.nullish(),
  pregnant: z.union([z.boolean(), flag]).nullish(),
  meds: z.array(text).nullish(), metformin_mg_day: maybe,
  comorbidities: z.array(text).nullish(), foods: z.array(text).nullish(), symptoms_text: text.nullish(),
});
export type Profile = z.infer<typeof profileSchema>;

// ---------- Kết quả phân tích (contract.md mục 4, contract-2.md) ----------
export const agentStatusSchema = z.enum(["ok", "warning", "veto", "error", "skipped"]);
export type AgentStatus = z.infer<typeof agentStatusSchema>;

export const agentMessageSchema = z.object({
  request_id: text, agent: text, status: agentStatusSchema, payload: z.record(text, z.unknown()),
  evidence: z.array(text), version: text, latency_ms: n,
});
export type AgentMessage = z.infer<typeof agentMessageSchema>;

const shapSchema = z.object({ feature: text, label_vi: text, value: z.union([n, text, z.null()]), contribution: n });
const modelVoteSchema = z.object({ name: text, label: n, prob: n });
const scoreSchema = z.object({
  total: n, max: n, band: z.enum(["low", "moderate", "high"]), band_label: text.nullish(), ten_year: text.nullish(),
  items: z.array(z.object({ label: text, /** null: hồ sơ chưa có mục này, không phải 0 điểm */ points: n.nullable(), max: n })), missing: z.array(text).default([]),
  complete: z.boolean().nullish(), notes: z.array(text).default([]), source: text,
});
export const riskSchema = z.object({
  mode: z.enum(["full", "screening"]), prob: n, label: n, threshold: n, model: text, base_value: maybe,
  shap: z.array(shapSchema), models: z.array(modelVoteSchema).default([]), ensemble_prob: maybe, agreement: maybe,
  imputed: z.array(text).default([]), score: scoreSchema.nullish(),
});
export type Risk = z.infer<typeof riskSchema>;

export const retinaSchema = z.object({
  grade: n, label_vi: text, probs: z.array(n), gradcam_png_b64: text, input_png_b64: text.nullish(),
});
export type RetinaResult = z.infer<typeof retinaSchema>;

const diagnosisSchema = z.object({
  code: z.enum(["unknown", "normal", "prediabetes", "diabetes"]), label: text,
  basis: z.array(z.object({ test: text, value: n, unit: text, threshold: maybe, meaning: text, source: text })),
  confirm_note: text.nullish(),
});
const violationSchema = z.object({ id: text, message: text, path: text.nullish(), source: text.nullish() });
const planSchema = z.object({
  status: z.enum(["locked", "none", "lifestyle", "draft"]), tier: text.nullish(), pathway: text.nullish(), note: text.nullish(), source: text.nullish(),
  target: z.object({ group: text.nullish(), hba1c: text.nullish(), hba1c_max: maybe, fpg: text.nullish(), fpg_max: maybe, source: text }).nullable(),
  items: z.array(z.object({ drug_id: text, name: text, drug_class: text, role: text, dose_note: text.nullish(), reason: text, source: text, cap_mg_day: maybe })),
  avoided: z.array(z.object({ drug_id: text, name: text, reason: text, source: text.nullish(), path: text.nullish(), was_current: z.boolean().nullish() })),
  missing_tests: z.array(z.object({ test: text, why: text })),
  revisions: z.array(z.object({ round: n, violations: z.array(violationSchema), changes: z.array(text) })),
});
export type Plan = z.infer<typeof planSchema>;

const dishSchema = z.object({ name: text, kcal: n, protein_g: n, fat_g: n, carb_g: n, code: text, portion: text });
const mealSchema = z.object({ slot: z.enum(["sang", "trua", "toi", "phu"]), label: text, kcal: n, items: z.array(dishSchema) });
const menuOptionSchema = z.object({
  meals: z.array(mealSchema),
  total: z.object({ kcal: n, protein_g: n, fat_g: n, carb_g: n, carb_pct: n, protein_pct: n, fat_pct: n, sodium_mg: maybe }),
  fit: z.object({ kcal_gap_pct: n, protein_ok: z.boolean() }),
});
export const menuSchema = z.object({ id: text, label: text, note: text, options: z.array(menuOptionSchema) });
export type Menu = z.infer<typeof menuSchema>;
export type MenuOption = z.infer<typeof menuOptionSchema>;

export const swapSchema = z.object({
  food: text, gi: maybe, gl: maybe, swap: text.nullish(), swap_gi: maybe, swap_gl: maybe, note: text.nullish(), source: text, url: text.nullish(),
});
export type Swap = z.infer<typeof swapSchema>;

const macrosSchema = z.object({ carb_pct: n, protein_pct: n, fat_pct: n });
const nutritionSchema = z.object({
  kcal: maybe, kcal_basis: text.nullish(), macros: macrosSchema.nullish(), renal_adjusted: z.boolean(),
  notes: z.array(z.object({ text, source: text })), swaps: z.array(swapSchema),
  menus: z.array(menuSchema).default([]), menu_why: text.nullish(), menu_source: text.nullish(), menu_url: text.nullish(),
});

const lifestyleSchema = z.object({
  fitt: z.object({ frequency: text, intensity: text, time: text, type: text }),
  items: z.array(z.object({ title: text, text, source: text })),
  monitoring: z.object({
    needed: z.boolean(), why: text.nullish(), schedule: z.array(text), times_per_week: n, strips_per_month: n,
    targets: z.array(z.object({ when: text, range: text, source: text })), extra: text.nullish(), source: text.nullish(),
  }).nullish(),
  hypo: z.object({ at_risk: z.boolean(), why: text, signs: z.array(text), steps: z.array(text), source: text }).nullish(),
  foot_care: z.array(z.object({ text, source: text })).default([]),
});

export const productSchema = z.object({
  id: text, drug_id: text.nullable(), name: text, ingredient: text.nullish(), manufacturer: text.nullish(), price_vnd: maybe, unit: text.nullish(), rx: z.boolean(),
  url: text.nullish(), fetched_at: text.nullish(), declared_price_vnd: maybe, declared_unit: text.nullish(), declared_date: text.nullish(), reg_no: text.nullish(),
  kind: text.nullish(), strips_per_box: maybe,
});
export type Product = z.infer<typeof productSchema>;

const costSchema = z.object({
  /** Giá và số viên là null khi không tính được theo ngày (insulin, thuốc không có giá kê khai); drug_id đó nằm trong `missing`. */
  items: z.array(z.object({ drug_id: text, product: text, unit_price_vnd: n.nullable(), units_per_day: n.nullable(), monthly_vnd: n.nullable(), basis: text })),
  strips: z.object({ product: text, box_price_vnd: n, strips_per_box: n, strips_per_month: n, monthly_vnd: n }).nullable(),
  range_vnd: z.tuple([n, n]).nullable(), missing: z.array(text).default([]), note: text,
});
const pharmacyBlockSchema = z.object({
  locked: z.boolean(), products: z.array(productSchema), devices: z.array(productSchema), note: text, cost: costSchema.nullish(),
});

export const severitySchema = z.enum(["info", "warning", "urgent"]);
export type Severity = z.infer<typeof severitySchema>;
const safetySchema = z.object({
  passed: z.boolean(), requires_human_review: z.boolean(), reasons: z.array(text),
  alerts: z.array(z.object({ id: text, severity: severitySchema, message: text, source: text.nullish(), path: text.nullish() })),
});
const followupSchema = z.object({
  state: text, action: text, action_id: text.nullish(), window: text, education: z.array(text), q: z.record(text, n), simulation_only: z.boolean(),
  q_action: text.nullish(), overridden: z.boolean().nullish(), override_reason: text.nullish(),
});

export const analysisSchema = z.object({
  request_id: text, case_id: text, session_id: text.nullable(), status: z.enum(["ok", "invalid"]), lab_mode: z.enum(["none", "partial", "full"]),
  validation: z.object({ ok: z.boolean(), errors: z.array(z.object({ field: text, value: z.unknown(), message: text })), notes: z.array(text) }),
  profile: profileSchema, symptoms: z.array(text),
  // Các khối dưới đây là null khi status = "invalid"
  risk: riskSchema.nullable(), retina: retinaSchema.nullish(), diagnosis: diagnosisSchema.nullable(), plan: planSchema.nullable(),
  nutrition: nutritionSchema.nullable(), lifestyle: lifestyleSchema.nullable(), pharmacy: pharmacyBlockSchema.nullable(),
  safety: safetySchema.nullable(), followup: followupSchema.nullable(),
  audit: z.object({ messages: z.array(agentMessageSchema), latency_ms: n, per_agent: z.record(text, n) }),
});
export type Analysis = z.infer<typeof analysisSchema>;

export const demoCaseSchema = z.object({ id: text, title: text, subtitle: text, profile: profileSchema });
export type DemoCase = z.infer<typeof demoCaseSchema>;

// ---------- Tác tử, ca, nhật ký ----------
export const agentCardSchema = z.object({
  id: text, label_vi: text, group: z.enum(["điều phối", "lâm sàng", "tri thức", "an toàn", "vận hành"]), role: text,
  inputs: z.array(text), outputs: z.array(text), tools: z.array(text), tech: text, llm: z.boolean(), flow: z.array(z.enum(["A", "B"])), calls_total: n, avg_ms: n.nullable(),
});
export type AgentCard = z.infer<typeof agentCardSchema>;
const flowSchema = z.object({ nodes: z.array(text), edges: z.array(z.object({ source: text, target: text, label: text, back: z.boolean() })) });
export const agentGraphSchema = z.object({ A: flowSchema, B: flowSchema });
export const caseRowSchema = z.object({
  case_id: text, session_id: text.nullable(), created_at: text, case_name: text.nullable(), status: text, diagnosis: text.nullable(), lab_mode: text.nullable(),
  prob: n.nullable(), requires_human_review: z.boolean().nullable(), latency_ms: n.nullable(),
});
export const auditRowSchema = z.object({
  request_id: text, case_id: text.nullable(), session_id: text.nullable(), ts: text, flow: z.enum(["A", "B"]), status: text,
  agents: z.array(z.object({ agent: text, status: text, latency_ms: n.nullable() })), latency_ms: n.nullable(),
  requires_human_review: z.boolean(), reasons: z.array(text), alerts: z.array(text),
});

// ---------- Nhà thuốc, ăn uống ----------
export const pharmacySchema = z.object({ products: z.array(productSchema), devices: z.array(productSchema) });
export const drugSchema = z.object({
  drug_id: text, name: text, drug_class: text, dose_note: text.nullish(), ingredients: z.array(text), benefits: z.array(text), risks: z.array(text), source: text,
  renal: z.array(z.object({ egfr_lt: maybe, egfr_from: maybe, egfr_to: maybe, action: z.enum(["avoid", "reduce", "caution"]), max_mg_day: maybe, message: text, source: text })),
});
export type Drug = z.infer<typeof drugSchema>;
export const foodsSchema = z.object({ swaps: z.array(swapSchema), found: z.array(text) });
export const menuPlanSchema = z.object({
  kcal: n, kcal_basis: text, macros: macrosSchema, menus: z.array(menuSchema), menu_source: text.nullish(), menu_url: text.nullish(), menu_why: text.nullish(),
});

// ---------- Hỏi đáp ----------
export const citationSchema = z.object({ n, title: text, url: text.nullish(), quote: text.nullish() });
export type Citation = z.infer<typeof citationSchema>;
/** kind: start | end | tool | decision | llm | sentence | error | result | fatal */
export const chatEventSchema = z.object({ t: n, agent: text, kind: text, detail: text, data: z.record(text, z.unknown()) });
export type ChatEvent = z.infer<typeof chatEventSchema>;
const ruleHitSchema = z.looseObject({ rule_id: text, severity: text, message: text, source: text.nullish(), url: text.nullish() });
export const questionSchema = z.object({
  stop: z.boolean().optional(), feature: text.nullish(), question_vi: text.nullish(),
  options: z.array(z.object({ value: n, label: text })).nullish(), prob: maybe,
  q_values: z.record(text, n).default({}), labels: z.record(text, text).default({}),
});
export type ScreenQuestion = z.infer<typeof questionSchema>;
export const chatResultSchema = z.object({
  answer: text, citations: z.array(citationSchema), risk: riskSchema.nullish(), rules: z.array(ruleHitSchema).default([]), retina: retinaSchema.nullish(),
  trace: z.array(chatEventSchema), path: z.array(text), seconds: n, question: questionSchema.nullish(), profile: profileSchema, run_id: text, case_id: text.nullish(),
});
export type ChatResult = z.infer<typeof chatResultSchema>;

export const predictSchema = riskSchema.extend({ rules: z.array(ruleHitSchema).default([]) });
export const whatIfSchema = z.object({ before: n, after: n, delta: n });

// ---------- Đồ thị, tìm kiếm ----------
export const graphNodeSchema = z.object({ id: text, label: text, name: text });
export type GraphNode = z.infer<typeof graphNodeSchema>;
export const graphLinkSchema = z.object({ source: text, target: text, type: text });
export const graphSchema = z.object({ nodes: z.array(graphNodeSchema), links: z.array(graphLinkSchema), cypher: z.array(text).default([]), seeds: z.array(text).default([]) });
export const graphOverviewSchema = graphSchema.extend({
  labels: z.array(z.object({ label: text, count: n })), relations: z.array(z.object({ type: text, count: n })),
});
export const graphPathSchema = graphSchema.extend({ order: z.array(text) });
export const searchSchema = z.object({
  q: text, mode: text, seconds: n,
  results: z.array(z.object({
    chunk_id: text, text, title: text, source: text, url: text.nullish(), lang: text.nullish(), page: z.union([n, text]).nullish(), score: n, retrievers: z.array(text),
  })),
});

// ---------- Cảnh 3D ----------
/** Mỗi điểm: [hba1c, đường huyết, bmi, tuổi, xác suất, có bệnh] */
export const patientsSchema = z.object({ total: n, threshold: n, fields: z.array(text), points: z.array(z.tuple([n, n, n, n, n, n])) });
/** prob xếp theo hàng HbA1c rồi tới đường huyết: prob[i * glucose.length + j] */
export const surfaceSchema = z.object({ hba1c: z.array(n), glucose: z.array(n), threshold: n, prob: z.array(n) });

// ---------- Dữ liệu, tình trạng, số đo ----------
const columnSchema = z.object({ name: text, type: text });
export const dbTableSchema = z.object({ name: text, group: z.enum(["data", "ops"]), rows: n, columns: z.array(columnSchema) });
export const dbPageSchema = z.object({ table: text, columns: z.array(columnSchema), rows: z.array(z.record(text, z.unknown())), total: n, limit: n, offset: n });
export const dbStatsSchema = z.object({
  table: text, rows: n, columns: z.array(columnSchema),
  column: z.object({
    name: text, type: text, nulls: n, distinct: n, null_pct: n.nullable(), kind: z.enum(["num", "top"]), count: maybe, min: maybe, max: maybe, mean: maybe,
    hist: z.array(z.object({ x0: n, x1: n, n })).default([]), top: z.array(z.object({ value: text, n })).default([]),
  }),
});
export const retinaSamplesSchema = z.object({ samples: z.array(text) });
export const metricListSchema = z.object({ names: z.array(text) });
export const healthSchema = z.object({ status: z.enum(["ok", "degraded", "down"]), components: z.record(text, z.object({ ok: z.boolean(), detail: text })) });
/** Chỉ lấy phần được phép hiện; máy chủ còn trả thông tin máy nhưng giao diện không dùng. */
export const statusSchema = z.object({
  neo4j: z.object({ ok: z.boolean(), nodes: maybe, edges: maybe }), db: z.object({ ok: z.boolean(), rows: maybe }), chunks: maybe, runs: maybe, metrics: maybe,
});
