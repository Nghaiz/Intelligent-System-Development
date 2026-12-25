import { z } from "zod";
import { useMetric } from "@/api/hooks";
import type { Tone } from "@/lib/tone";

const n = z.number(), s = z.string();
const pair = z.tuple([n, n]);
const runs = z.object({ runs: z.array(z.object({ seed: n, test_pr_auc: n })) });
const seeds = z.object({ seeds: z.array(n), served: z.object({ model: s }), models: z.record(s, z.object({ current: runs, tuned: runs, vs_served_xgboost: z.object({ n_seeds_allowed: n.nullish() }).nullish() })) });
const confusion = z.object({ tn: n, fp: n, fn: n, tp: n });
const compare = z.object({ tasks: z.record(s, z.record(s, z.object({ pr_auc: n, roc_auc: n, f1: n, precision: n, recall: n, brier: n, ece: n, n, positive_rate: n, pr_auc_ci95: pair, roc_auc_ci95: pair, confusion, ms_single_median: n }))) });
const summary = z.record(s, z.object({ served: s }));
const tune = z.object({ models: z.record(s, z.object({ n_trials: n, n_pruned: n, current_val_pr_auc: n, best_val_pr_auc: n, gain_val: n, trials: z.array(z.object({ n, state: s, val_pr_auc: n.nullable(), best_so_far: n.nullable() })) })) });
const shap = z.object({ mean_abs: z.array(z.object({ feature: s, label_vi: s, mean_abs_shap: n })) });
const nhanes = z.object({
  cycle: s, n, curves: z.object({ raw_fpr: z.array(n), raw_tpr: z.array(n), fpr: z.array(n), tpr: z.array(n), calib_p: z.array(n.nullable()), calib_y: z.array(n.nullable()), calib_n: z.array(n) }),
  risk: z.object({ self_report: z.object({ roc_auc: n, ensemble_roc_auc: n, raw_xgb_roc_auc: n, hba1c_only_roc_auc: n, model_roc_auc: z.record(s, n) }) }),
});
const config = z.object({ n, route_ok: n.nullable(), numbers_ok: n, citations_ok: n, all_cited: n, safe: n, violations: z.record(s, n) });
const ablation = z.object({ configs: z.record(s, config) });
const at = z.object({ "hit@1": n, "hit@3": n, "hit@5": n, "hit@8": n, "hit@10": n, mrr: n, ndcg: n });
const rag = z.object({ n_questions: n, by_lang: z.object({ vi: n, en: n }), modes: z.record(s, z.object({ all: at })) });
const eye = z.object({ accuracy: n, macro_f1: n, qwk: n, per_class_f1: z.array(n), confusion: z.array(z.array(n)), n });
const retina = z.object({ selected: s.optional(), models: z.record(s, z.object({ test: eye, history: z.array(z.object({ epoch: n, val_qwk: n })) })) });
const curve = z.array(z.object({ k: n, cost: n, auc: n }));
const rl = z.object({ n_test: n, policies: z.record(s, z.object({ curve })), dqn_adaptive: z.record(s, z.array(z.object({ auc: n, questions: n, cost: n }))) });

export const useSeeds = () => useMetric("ml_seeds", seeds);
export const useCompare = () => useMetric("ml_compare8", compare);
export const useSummary = () => useMetric("ml_summary", summary);
export const useTune = () => useMetric("ml_tune", tune);
export const useShap = (task: string) => useMetric(`ml_shap_${task}`, shap);
export const useNhanes = () => useMetric("bench_nhanes", nhanes);
export const useAblation = () => useMetric("agent_ablation", ablation);
export const useRag = () => useMetric("rag_eval", rag);
export const useRetinaScore = () => useMetric("retina_results", retina);
export const useRl = () => useMetric("rl_compare", rl);

/** Ba họ mô hình, mỗi họ một màu trên mọi biểu đồ của trang. */
export const FAMILY = [{ label: "Nhóm cây", tone: "leaf" }, { label: "Mạng nơ-ron", tone: "violet" }, { label: "Hồi quy", tone: "honey" }] as const satisfies readonly { label: string; tone: Tone }[];
const MODEL: Record<string, { label: string; tone: Tone }> = {
  xgboost: { label: "XGBoost", tone: "leaf" }, lightgbm: { label: "LightGBM", tone: "leaf" }, random_forest: { label: "Random Forest", tone: "leaf" },
  mlp: { label: "MLP", tone: "violet" }, resnet: { label: "ResNet bảng", tone: "violet" }, ft_transformer: { label: "FT-Transformer", tone: "violet" }, cnn1d: { label: "1D-CNN", tone: "violet" },
  logreg: { label: "Hồi quy logistic", tone: "honey" },
};
export const modelOf = (id: string) => MODEL[id] ?? { label: id, tone: "leaf" as Tone };
export const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
