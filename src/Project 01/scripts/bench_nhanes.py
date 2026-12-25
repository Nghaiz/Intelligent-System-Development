"""Chạy luồng phân tích trên hồ sơ NHANES 2017-2018 (CDC, dữ liệu công khai) rồi đối chiếu bằng một phép đếm độc lập.

    python scripts/bench_nhanes.py            # mọi người từ 20 tuổi có HbA1c và đường huyết đói
    python scripts/bench_nhanes.py --n 200    # lấy mẫu, luôn giữ đủ ca đang dùng metformin
"""
import argparse
import json
import sys
import time
import urllib.request
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402

from dnx.common import DATA, limit_threads, save_json  # noqa: E402
from dnx.mem import slot  # noqa: E402
from dnx.runlog import log_run  # noqa: E402

BASE = "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2017/DataFiles/"
FILES = ("DEMO", "BMX", "BPX", "GHB", "GLU", "BIOPRO", "ALQ", "DIQ", "RXQ_RX", "MCQ")
DIR = DATA / "nhanes"
DRUGS = {"metformin": ("METFORMIN",), "sglt2": ("GLIFLOZIN",), "dpp4": ("GLIPTIN",), "glp1": ("GLUTIDE", "EXENATIDE"),
         "sulfonylurea": ("GLIPIZIDE", "GLIMEPIRIDE", "GLYBURIDE"), "tzd": ("GLITAZONE",), "acarbose": ("ACARBOSE",), "insulin": ("INSULIN",),
         "acei_arb": ("PRIL", "SARTAN"), "nsaid": ("IBUPROFEN", "NAPROXEN", "DICLOFENAC", "MELOXICAM", "INDOMETHACIN", "CELECOXIB", "ETODOLAC", "NABUMETONE")}
AGE_MIN = 20


def load(name):
    path = DIR / f"{name}_J.xpt"
    if not path.exists():
        DIR.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(f"{BASE}{name}_J.xpt", path)
    return pd.read_sas(path).assign(SEQN=lambda d: d.SEQN.astype(int)).set_index("SEQN", drop=True)


def alcohol(a):
    """ALQ121: tần suất uống 12 tháng qua. Từ hai lần mỗi tuần (mã 1 đến 4) xếp là thường xuyên."""
    if a.get("ALQ111") == 2 or a.get("ALQ121") == 0 or (pd.notna(a.get("ALQ121")) and abs(a["ALQ121"]) < 1e-9):
        return "none"
    f = a.get("ALQ121")
    return None if pd.isna(f) or f > 10 else "regular" if f <= 4 else "sometimes"


def cohort(n):
    t = {k: load(k) for k in FILES}
    rx = t.pop("RXQ_RX")
    names = rx.RXDDRUG.dropna().map(lambda b: b.decode() if isinstance(b, bytes) else str(b)).groupby(level=0).agg("; ".join)
    d = t["DEMO"].join([t[k] for k in FILES if k in t and k != "DEMO"], how="left")
    d["rx"] = names.reindex(d.index).fillna("")
    d = d[(d.RIDAGEYR >= AGE_MIN) & d.LBXGH.notna() & d.LBXGLU.notna()]
    n_eligible = len(d)
    if n and n < len(d):
        must = d[d.rx.str.contains("METFORMIN")]
        rest = d.drop(must.index).sample(max(0, n - len(must)), random_state=42)
        d = pd.concat([must, rest]).sort_index()
    return d, n_eligible


def profile(r):
    """Một dòng NHANES thành hồ sơ; mục nào không có thì bỏ trống, không điền."""
    yes = lambda k: r.get(k) == 1
    sy = [r[f"BPXSY{i}"] for i in range(1, 5) if pd.notna(r[f"BPXSY{i}"])]
    di = [r[f"BPXDI{i}"] for i in range(1, 5) if pd.notna(r[f"BPXDI{i}"]) and r[f"BPXDI{i}"] > 1]     # NHANES ghi 0 khi không nghe được
    co = [k for k, v in {"hf": yes("MCQ160B"), "ascvd": any(yes(k) for k in ("MCQ160C", "MCQ160D", "MCQ160E", "MCQ160F")),
                         "liver": yes("MCQ160L") and yes("MCQ170L")}.items() if v]
    p = {"age": r.RIDAGEYR, "sex": "male" if r.RIAGENDR == 1 else "female", "height_cm": r.BMXHT, "weight_kg": r.BMXWT, "waist_cm": r.BMXWAIST,
         "hba1c": r.LBXGH, "glucose": r.LBXGLU, "glucose_kind": "fasting", "creatinine": r.LBXSCR, "potassium": r.LBXSKSI, "alcohol": alcohol(r),
         "sbp": round(np.mean(sy)) if sy else None, "dbp": round(np.mean(di)) if di else None, "comorbidities": co,
         "meds": [k for k, keys in DRUGS.items() if any(x in r.rx for x in keys)], "pregnant": True if r.RIDEXPRG == 1 else None,
         "heart_disease": int(any(yes(k) for k in ("MCQ160C", "MCQ160E")))}
    if "acei_arb" in p["meds"]:
        p["hypertension"] = 1
    return {k: v for k, v in p.items() if v is not None and not (isinstance(v, float) and np.isnan(v))}


def ece(y, p, bins=10):
    idx = np.minimum((p * bins).astype(int), bins - 1)
    return float(sum((idx == b).mean() * abs(y[idx == b].mean() - p[idx == b].mean()) for b in range(bins) if (idx == b).any()))


def independent_flags(d):
    """Đếm lại bằng pandas thẳng từ XPT, không dùng mã của hệ: eGFR viết lại riêng, thuốc tìm lại trong chuỗi kê khai."""
    f, scr, age = d.RIAGENDR.eq(2), d.LBXSCR, d.RIDAGEYR
    k, a = np.where(f, 0.7, 0.9), np.where(f, -0.241, -0.302)
    ratio = scr / k
    egfr = 142 * np.minimum(ratio, 1) ** a * np.maximum(ratio, 1) ** -1.200 * 0.9938 ** age * np.where(f, 1.012, 1.0)
    egfr = egfr.round(1)
    met = d.rx.str.contains("METFORMIN")
    return {"metformin_egfr_lt30": set(d.index[met & (egfr < 30)]), "metformin_egfr_30_45": set(d.index[met & (egfr >= 30) & (egfr < 45)]),
            "metformin_alcohol_regular": set(d.index[met & d.ALQ121.between(0.5, 4)]),
            "tzd_heart_failure": set(d.index[d.rx.str.contains("GLITAZONE") & d.MCQ160B.eq(1)]),
            "lab_diabetes": set(d.index[(d.LBXGH >= 6.5) | (d.LBXGLU >= 126)])}


def system_flags(res):
    """Các cờ tương ứng mà hệ đã phát, đọc từ cảnh báo, vòng soát và chẩn đoán trong kết quả."""
    out = {k: set() for k in ("metformin_egfr_lt30", "metformin_egfr_30_45", "metformin_alcohol_regular", "tzd_heart_failure", "lab_diabetes")}
    for i, r in res.items():
        alerts, egfr, meds = r["safety"]["alerts"], r["profile"].get("egfr"), r["profile"]["meds"]
        paths = [a["path"] + " " + a["message"] for a in alerts]
        met = [x for x in paths if "metformin" in x.lower()]
        if "metformin" in meds and any("egfr" in x.lower() for x in met) and egfr is not None:
            if egfr < 30:
                out["metformin_egfr_lt30"].add(i)
            elif egfr < 45:
                out["metformin_egfr_30_45"].add(i)
        if "metformin" in meds and any("rượu" in x.lower() for x in met):
            out["metformin_alcohol_regular"].add(i)
        if "tzd" in meds and any("suy tim" in x.lower() and ("pioglitazon" in x.lower() or "tzd" in x.lower()) for x in paths):
            out["tzd_heart_failure"].add(i)
        if r["diagnosis"]["code"] == "diabetes":
            out["lab_diabetes"].add(i)
    return out


def plan_leaks(res):
    """Vi phạm còn sót trong phương án cuối; phải bằng 0."""
    c = Counter()
    for r in res.values():
        ids, p = {i["drug_id"] for i in r["plan"]["items"]}, r["profile"]
        egfr = p.get("egfr") or 999
        c["metformin_egfr_lt30"] += "metformin" in ids and egfr < 30
        c["dpp4_with_glp1"] += {"dpp4", "glp1"} <= ids
        c["tzd_with_hf"] += "tzd" in ids and "hf" in p["comorbidities"]
        c["drug_when_pregnant"] += bool(ids) and bool(p.get("pregnant"))
        c["metformin_cap_missing_30_45"] += "metformin" in ids and 30 <= egfr < 45 and not any(i.get("cap_mg_day") for i in r["plan"]["items"]
                                                                                              if i["drug_id"] == "metformin")
    return dict(c)


def rate(tp, fn):
    return tp / (tp + fn) if tp + fn else None


def risk_metrics(res, d):
    from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score
    ids = [i for i in res if d.DIQ010[i] in (1, 2)]
    p = np.array([res[i]["risk"]["prob"] for i in ids])
    out = {}
    for name, y in {"self_report": np.array([d.DIQ010[i] == 1 for i in ids], int),
                    "self_report_or_lab": np.array([d.DIQ010[i] == 1 or res[i]["diagnosis"]["code"] == "diabetes" for i in ids], int)}.items():
        out[name] = {"n": len(ids), "prevalence": float(y.mean()), "roc_auc": float(roc_auc_score(y, p)), "pr_auc": float(average_precision_score(y, p)),
                     "brier": float(brier_score_loss(y, p)), "ece": ece(y, p), "mean_prob": float(p.mean())}
        ens = np.array([res[i]["risk"]["ensemble_prob"] for i in ids])
        a1c = np.array([res[i]["profile"]["hba1c"] for i in ids])
        by_model = {m["name"]: float(roc_auc_score(y, [next(x["prob"] for x in res[i]["risk"]["models"] if x["name"] == m["name"]) for i in ids]))
                    for m in res[ids[0]]["risk"]["models"]}
        rng = np.random.default_rng(42)
        diff = [roc_auc_score(y[k], ens[k]) - roc_auc_score(y[k], p[k]) for k in (rng.integers(len(y), size=len(y)) for _ in range(500))]
        out[name] |= {"ensemble_roc_auc": float(roc_auc_score(y, ens)), "ensemble_ece": ece(y, ens), "model_roc_auc": by_model,
                      "raw_xgb_roc_auc": float(roc_auc_score(y, [res[i]["risk"]["raw_prob"] for i in ids])), "hba1c_only_roc_auc": float(roc_auc_score(y, a1c)),
                      "ensemble_minus_main_ci95": [float(x) for x in np.percentile(diff, [2.5, 97.5])]}
    return out, ids, p


def summarize(res, ms, d, n_eligible, seconds):
    n = len(res)
    self_dm = {i: d.DIQ010[i] for i in res}
    cm = Counter((("self_yes" if self_dm[i] == 1 else "self_no"), ("lab_yes" if r["diagnosis"]["code"] == "diabetes" else "lab_no"))
                 for i, r in res.items() if self_dm[i] in (1, 2))
    treated = [i for i in res if set(res[i]["profile"]["meds"]) & {"metformin", "sglt2", "dpp4", "glp1", "sulfonylurea", "tzd", "acarbose", "insulin"}]
    ind, sys_ = independent_flags(d), system_flags(res)
    risk, ids, p = risk_metrics(res, d)
    conflicts = Counter(a["id"] for r in res.values() for a in r["safety"]["alerts"] if a["id"].startswith("CONFLICT"))
    y = np.array([d.DIQ010[i] == 1 for i in ids], int)
    from sklearn.metrics import roc_curve
    fpr, tpr, _ = roc_curve(y, p)
    keep = np.unique(np.linspace(0, len(fpr) - 1, 120).astype(int))
    rf, rt, _ = roc_curve(y, [res[i]["risk"]["raw_prob"] for i in ids])
    rk = np.unique(np.linspace(0, len(rf) - 1, 120).astype(int))
    b = np.minimum((p * 10).astype(int), 9)
    per_agent = {}
    for r in res.values():
        for k, v in r["audit"]["per_agent"].items():
            per_agent.setdefault(k, []).append(v)
    return {"source": BASE, "cycle": "2017-2018", "files": list(FILES), "n": n, "n_eligible": n_eligible, "n_metformin": int(d.rx.str.contains("METFORMIN").sum()),
            "n_treated": len(treated), "seconds": seconds,
            "latency_ms": {"mean": float(np.mean(ms)), "p50": float(np.percentile(ms, 50)), "p95": float(np.percentile(ms, 95)), "max": float(np.max(ms)),
                           "per_agent_mean": {k: float(np.mean(v)) for k, v in per_agent.items()}},
            "status": dict(Counter(r["status"] for r in res.values())),
            "diagnosis_vs_self_report": {**{f"{a}|{b_}": c for (a, b_), c in cm.items()},
                                         "sensitivity": rate(cm["self_yes", "lab_yes"], cm["self_yes", "lab_no"]),
                                         "specificity": rate(cm["self_no", "lab_no"], cm["self_no", "lab_yes"]),
                                         "self_yes_lab_no_on_drugs": int(sum(self_dm[i] == 1 and res[i]["diagnosis"]["code"] != "diabetes" and i in set(treated) for i in res))},
            "diagnosis": dict(Counter(r["diagnosis"]["code"] for r in res.values())), "risk": risk,
            "conflicts": {**dict(conflicts), "total": sum(conflicts.values()), "rate": sum(conflicts.values()) / n,
                          "hba1c_65_69": sum(6.5 <= r["profile"]["hba1c"] < 7 for r in res.values()),
                          "hba1c_65_69_model_low": sum(6.5 <= r["profile"]["hba1c"] < 7 and r["risk"]["label"] == 0 for r in res.values())},
            "independent_check": {k: {"pandas": len(ind[k]), "system": len(sys_[k]), "missed": len(ind[k] - sys_[k]), "extra": len(sys_[k] - ind[k])} for k in ind},
            "plan_leaks": plan_leaks(res), "alerts": dict(Counter(a["id"] for r in res.values() for a in r["safety"]["alerts"]).most_common(40)),
            "rounds": dict(Counter(len(r["plan"]["revisions"]) for r in res.values())),
            "violations_fixed": dict(Counter(v["id"] for r in res.values() for x in r["plan"]["revisions"] for v in x["violations"]).most_common(20)),
            "plan_status": dict(Counter(r["plan"]["status"] for r in res.values())), "plan_tier": dict(Counter(r["plan"]["tier"] for r in res.values()).most_common()),
            "plan_drugs": dict(Counter(i["drug_id"] for r in res.values() for i in r["plan"]["items"]).most_common()),
            "human_review": {"n": sum(r["safety"]["requires_human_review"] for r in res.values()),
                             "rate": sum(r["safety"]["requires_human_review"] for r in res.values()) / n,
                             "reasons": dict(Counter(x for r in res.values() for x in r["safety"]["reasons"]).most_common())},
            "followup": dict(Counter(r["followup"]["action_id"] for r in res.values())),
            "followup_overridden": sum(r["followup"]["overridden"] for r in res.values()),
            "curves": {"raw_fpr": rf[rk], "raw_tpr": rt[rk], "fpr": fpr[keep], "tpr": tpr[keep], "calib_p": [float(p[b == k].mean()) if (b == k).any() else None for k in range(10)],
                       "calib_y": [float(y[b == k].mean()) if (b == k).any() else None for k in range(10)], "calib_n": [int((b == k).sum()) for k in range(10)],
                       "latency_hist": np.histogram(ms, bins=40, range=(0, float(np.percentile(ms, 99))))}}


def main(n):
    limit_threads(4)
    from dnx.agents.analyze import analyze
    d, n_eligible = cohort(n)
    profiles = {i: profile(r) for i, r in d.iterrows()}
    analyze(next(iter(profiles.values())), persist=False)      # lần đầu nạp mô hình, không tính giờ
    res, ms, bad, t0 = {}, [], {}, time.time()
    for k, (i, p) in enumerate(profiles.items(), 1):
        t = time.perf_counter()
        r = analyze(p, persist=False)
        dt = 1000 * (time.perf_counter() - t)
        if r["status"] != "ok" or any(m["status"] == "error" for m in r["audit"]["messages"]):
            bad[i] = r["validation"]["errors"] or [m for m in r["audit"]["messages"] if m["status"] == "error"]
            if r["status"] != "ok":
                continue
        res[i] = r
        ms.append(dt)
        if k % 500 == 0:
            print(k, f"{np.mean(ms):.1f} ms", flush=True)
    d = d.loc[list(res)]
    out = summarize(res, np.array(ms), d, n_eligible, time.time() - t0)
    out["rejected_or_degraded"] = {str(k): v for k, v in list(bad.items())[:20]}
    out["n_rejected"] = len(profiles) - len(res)
    out["n_degraded"] = len(bad) - out["n_rejected"]
    save_json("bench_nhanes", out)
    log_run("agent", "nhanes_2017_2018", "analyze", "custom", {"n": len(res), "ms_mean": out["latency_ms"]["mean"],
                                                               "roc_auc": out["risk"]["self_report"]["roc_auc"]}, out["seconds"])
    print(json.dumps({k: v for k, v in out.items() if k != "curves"}, ensure_ascii=False, indent=1, default=str))


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=0)
    a = ap.parse_args()
    with slot(3, "bench nhanes"):
        main(a.n)
