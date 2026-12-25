import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "./client";
import * as t from "./types";

const FOREVER = Infinity; // dữ liệu tĩnh trong một phiên máy chủ

export const useDemoCases = () => useQuery({ queryKey: ["demo-cases"], queryFn: ({ signal }) => api(z.array(t.demoCaseSchema), "/v1/demo-cases", { signal }), staleTime: FOREVER });
export const useAgents = () => useQuery({ queryKey: ["agents"], queryFn: ({ signal }) => api(z.array(t.agentCardSchema), "/v1/agents", { signal }) });
export const useAgentGraph = () => useQuery({ queryKey: ["agent-graph"], queryFn: ({ signal }) => api(t.agentGraphSchema, "/v1/agents/graph", { signal }), staleTime: FOREVER });
export const useCases = (limit = 50) => useQuery({ queryKey: ["cases", limit], queryFn: ({ signal }) => api(z.array(t.caseRowSchema), "/v1/cases", { query: { limit }, signal }) });
export const useCase = (id: string | null | undefined) => useQuery({ queryKey: ["case", id], enabled: !!id, queryFn: ({ signal }) => api(t.analysisSchema, `/v1/cases/${encodeURIComponent(id ?? "")}`, { signal }), staleTime: FOREVER });
export const useAudit = (limit = 50) => useQuery({ queryKey: ["audit", limit], queryFn: ({ signal }) => api(z.array(t.auditRowSchema), "/v1/audit", { query: { limit }, signal }) });
export const usePharmacy = (query: { drug_id?: string; q?: string } = {}) => useQuery({ queryKey: ["pharmacy", query], queryFn: ({ signal }) => api(t.pharmacySchema, "/v1/pharmacy", { query, signal }), staleTime: FOREVER, placeholderData: keepPreviousData });
export const useDrugs = () => useQuery({ queryKey: ["drugs"], queryFn: ({ signal }) => api(z.array(t.drugSchema), "/v1/drugs", { signal }), staleTime: FOREVER });
export const useFoods = (q = "", limit = 60) => useQuery({ queryKey: ["foods", q, limit], queryFn: ({ signal }) => api(t.foodsSchema, "/v1/foods", { query: { q, limit }, signal }), staleTime: FOREVER, placeholderData: keepPreviousData });
/** Biên máy chủ nhận: cao 120 đến 210 cm, nặng 30 đến 200 kg. */
export const useMenu = (body: { height_cm: number; weight_kg: number; ckd?: boolean } | null) =>
  useQuery({ queryKey: ["menu", body], enabled: !!body, queryFn: ({ signal }) => api(t.menuPlanSchema, "/v1/menu", { query: body ?? {}, signal }), staleTime: FOREVER, placeholderData: keepPreviousData });

export const useAnalyze = () => useMutation({ mutationFn: (body: { profile: t.Profile; session_id?: string | null }) => api(t.analysisSchema, "/v1/analyze", { json: body }) });
export const usePredict = (profile: t.Profile | null) =>
  useQuery({ queryKey: ["predict", profile], enabled: !!profile, queryFn: ({ signal }) => api(t.predictSchema, "/predict", { json: { profile }, signal }), staleTime: FOREVER, placeholderData: keepPreviousData });
export const useWhatIf = () => useMutation({ mutationFn: (body: { profile: t.Profile; changes: Partial<t.Profile> }) => api(t.whatIfSchema, "/whatif", { json: body }) });
export const useScreenNext = (answers: Record<string, number>, sessionId?: string) =>
  useQuery({ queryKey: ["screen", answers], queryFn: ({ signal }) => api(t.questionSchema, "/screen/next", { json: { answers, session_id: sessionId ?? null }, signal }), staleTime: FOREVER, placeholderData: keepPreviousData });

export const useRetinaSamples = () => useQuery({ queryKey: ["retina-samples"], queryFn: ({ signal }) => api(t.retinaSamplesSchema, "/retina/samples", { signal }), staleTime: FOREVER });
export const useGradeRetina = () => useMutation({
  mutationFn: (file: Blob) => {
    const form = new FormData();
    form.append("file", file, "day-mat.jpg");
    return api(t.retinaSchema, "/retina", { form });
  },
});

export const useSearch = (q: string, mode = "hybrid", k = 8) => useQuery({ queryKey: ["search", q, mode, k], enabled: q.trim().length > 0, queryFn: ({ signal }) => api(t.searchSchema, "/search", { query: { q, mode, k }, signal }), staleTime: FOREVER, placeholderData: keepPreviousData });
export const useGraphOverview = (query: { label?: string; limit?: number; origin?: "clinical" } = {}) => useQuery({ queryKey: ["graph-overview", query], queryFn: ({ signal }) => api(t.graphOverviewSchema, "/graph/overview", { query, signal }), staleTime: FOREVER, placeholderData: keepPreviousData });
export const useGraphAround = (query: { q?: string; id?: string; hops?: number; limit?: number } | null) => useQuery({ queryKey: ["graph", query], enabled: !!(query?.q || query?.id), queryFn: ({ signal }) => api(t.graphSchema, "/graph", { query: query ?? {}, signal }), staleTime: FOREVER, placeholderData: keepPreviousData });
export const useGraphPath = (a: string | null, b: string | null) => useQuery({ queryKey: ["graph-path", a, b], enabled: !!a && !!b && a !== b, queryFn: ({ signal }) => api(t.graphPathSchema, "/viz/path", { query: { a, b }, signal }), staleTime: FOREVER });
export const useSuggest = (q: string) => useQuery({ queryKey: ["suggest", q], enabled: q.trim().length > 1, queryFn: ({ signal }) => api(z.array(t.graphNodeSchema), "/viz/suggest", { query: { q: q.trim() }, signal }), staleTime: FOREVER, placeholderData: keepPreviousData });

export const usePatients = () => useQuery({ queryKey: ["patients"], queryFn: ({ signal }) => api(t.patientsSchema, "/viz/patients", { signal }), staleTime: FOREVER });
export type SurfacePerson = { age: number; sex: "male" | "female"; bmi: number; hypertension?: 0 | 1; heart_disease?: 0 | 1; smoking?: string };
export const useSurface = (person: SurfacePerson) => useQuery({ queryKey: ["surface", person], queryFn: ({ signal }) => api(t.surfaceSchema, "/viz/surface", { json: person, signal }), staleTime: FOREVER, placeholderData: keepPreviousData });

export const useDbTables = () => useQuery({ queryKey: ["db"], queryFn: ({ signal }) => api(z.array(t.dbTableSchema), "/db", { signal }) });
export const useDbPage = (table: string, limit = 50, offset = 0) => useQuery({ queryKey: ["db", table, limit, offset], enabled: !!table, queryFn: ({ signal }) => api(t.dbPageSchema, `/db/${encodeURIComponent(table)}`, { query: { limit, offset }, signal }), placeholderData: keepPreviousData });
export const useDbStats = (table: string, col?: string) => useQuery({ queryKey: ["db-stats", table, col], enabled: !!table, queryFn: ({ signal }) => api(t.dbStatsSchema, `/db/${encodeURIComponent(table)}/stats`, { query: { col }, signal }), staleTime: FOREVER, placeholderData: keepPreviousData });

export const useMetricNames = () => useQuery({ queryKey: ["metrics"], queryFn: ({ signal }) => api(t.metricListSchema, "/metrics", { signal }) });
/** Tệp số đo tự do: trang tự truyền lược đồ của tệp mình cần. */
export const useMetric = <S extends z.ZodType>(name: string, schema: S) => useQuery({ queryKey: ["metric", name], queryFn: ({ signal }) => api(schema, `/metrics/${encodeURIComponent(name)}`, { signal }), staleTime: FOREVER });

/** Bốn con số quy mô hệ thống cho trang chủ. */
export const useStatus = () => useQuery({ queryKey: ["status"], queryFn: ({ signal }) => api(t.statusSchema, "/status", { signal }), staleTime: 60_000 });
export const useHealth = () => useQuery({ queryKey: ["health"], queryFn: ({ signal }) => api(t.healthSchema, "/v1/health", { signal }), staleTime: 60_000 });
export const sendFeedback = (sessionId: string, rating: 1 | -1, comment = "") => api(z.object({ ok: z.boolean() }), "/feedback", { json: { session_id: sessionId, rating, comment } });
