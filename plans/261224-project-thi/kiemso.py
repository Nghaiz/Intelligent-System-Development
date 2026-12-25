"""Đối chiếu các con số viết tay trong lời văn với outputs/metrics; sai một mục là thoát mã 1."""
import json
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
M = Path(__file__).resolve().parents[2] / "src" / "Project 01" / "outputs" / "metrics"
L = lambda n: json.loads((M / f"{n}.json").read_text(encoding="utf-8"))
demo, nh, rl, cmp8, rlc, re_, ed = (L(n) for n in ("demo_cases", "bench_nhanes", "rl_followup", "ml_compare8", "rl_compare", "rag_eval", "data_summary"))
c1, c2, c3 = (c["result"] for c in demo["cases"])
item = {i["drug_id"]: i for i in c2["plan"]["items"]}
sw = {s["food"]: s for s in c3["nutrition"]["swaps"]}
full = cmp8["tasks"]["full"]
tune, seeds = L("ml_tune")["models"], L("ml_seeds")["models"]
gain = lambda k: seeds[k]["test_pr_auc_diff"]
ci = seeds["xgboost"]["vs_served_xgboost"]["val"]
sd = {k: seeds[k]["current"]["test_pr_auc"]["std"] for k in seeds}
cur = {k: seeds[k]["current"]["test_pr_auc"]["mean"] for k in seeds}
menu3 = [m["options"] for m in c3["nutrition"]["menus"]]
OK = [
    ("Ca 1 xác suất 4,9 %, ngưỡng 23 %", round(100 * c1["risk"]["prob"], 1) == 4.9 and c1["risk"]["threshold"] == .23),
    ("Ca 1 thiếu 18/21 đặc trưng", len(c1["risk"]["imputed"]) == 18 and len(c1["risk"]["shap"]) == 21),
    ("Ca 1 FINDRISC 12, thiếu 4 mục, tối đa 22", c1["risk"]["score"]["total"] == 12 and len(c1["risk"]["score"]["missing"]) == 4 and "22" in c1["risk"]["score"]["notes"][0]),
    ("Ca 1 khóa thuốc, hẹn 1 tháng rút còn 2 tuần", c1["plan"]["status"] == "locked" and (c1["followup"]["q_action"], c1["followup"]["action_id"]) == ("A2", "A3")),
    ("Ca 1 BMI 27,8", c1["profile"]["bmi"] == 27.8),
    ("Ca 2 xác suất 99,5 %, 5/5 đồng thuận, HbA1c +6,93", c2["risk"]["prob"] == .995 and c2["risk"]["agreement"] == 1 and round(c2["risk"]["shap"][0]["contribution"], 2) == 6.93),
    ("Ca 2 trần metformin 1000, thêm SGLT2, một vòng", item["metformin"]["cap_mg_day"] == 1000 and "sglt2" in item and len(c2["plan"]["revisions"]) == 1),
    ("Ca 2 1500 kcal, đạm 13 %", c2["nutrition"]["kcal"] == 1500 and c2["nutrition"]["macros"]["protein_pct"] == 13),
    ("Ca 2 11 sản phẩm, hẹn 1 tháng", len(c2["pharmacy"]["products"]) == 11 and c2["followup"]["window"] == "1 tháng"),
    ("Ca 3 xác suất 0,5 %, 1350 kcal, lối sống", c3["risk"]["prob"] == .005 and c3["nutrition"]["kcal"] == 1350 and c3["plan"]["status"] == "lifestyle"),
    ("Ca 3 phở GI 40, cơm 73 -> 58, hẹn 3 tháng", sw["Bánh phở tươi"]["gi"] == 40 and (sw["Cơm gạo trắng"]["gi"], sw["Cơm gạo trắng"]["swap_gi"]) == (73, 58) and c3["followup"]["window"] == "3 tháng"),
    ("NHANES 81 / 60 / 129", (nh["diagnosis_vs_self_report"]["self_yes|lab_no"], nh["diagnosis_vs_self_report"]["self_yes_lab_no_on_drugs"], nh["diagnosis_vs_self_report"]["self_no|lab_yes"]) == (81, 60, 129)),
    ("NHANES vòng sửa 47 và 4, tổng 51", (nh["rounds"]["1"], nh["rounds"]["2"]) == (47, 4) and not any(nh["plan_leaks"].values())),
    ("NHANES loại 2 hồ sơ, huyết áp 8 và 12", nh["n_rejected"] == 2 and sorted(v[0]["value"] for v in nh["rejected_or_degraded"].values()) == [8, 12]),
    ("Risk chiếm ba phần tư", .72 < nh["latency_ms"]["per_agent_mean"]["Risk"] / nh["latency_ms"]["mean"] < .78),
    ("RL 92,5 %, -44,19, -44,00, -64,97", rl["agree_mean"] == .925 and [round(x, 2) for x in (rl["value_ql"]["mean"], rl["value_star"], rl["value_fixed"]["A0"])] == [-44.19, -44.0, -64.97]),
    ("RL chính sách 12 tháng, 3 tháng, 1 tháng, 2 tuần", rl["policy_mean"] == ["A0", "A1", "A2", "A3"] == rl["policy_star"]),
    ("1D-CNN F1 cao nhất, XGBoost ROC-AUC và PR-AUC cao nhất", max(full, key=lambda k: full[k]["f1"]) == "cnn1d" and max(full, key=lambda k: full[k]["roc_auc"]) == "xgboost" == max(full, key=lambda k: full[k]["pr_auc"])),
    ("Chênh RRF 0,01 đến 0,02", all(.0095 < re_["modes"]["hybrid"]["all"]["mrr"] - v["mrr"] < .0205 for k, v in re_["ablation"].items() if k != "full")),
    ("Ca 2 tự đo 3 lần/tuần, 13 que; thực đơn sát 1500, đạm 13 đến 14 %, natri dưới 2000", (c2["lifestyle"]["monitoring"]["times_per_week"], c2["lifestyle"]["monitoring"]["strips_per_month"]) == (3, 13)
     and all(abs(o["total"]["kcal"] - 1500) < 20 and o["total"]["protein_pct"] in (13, 14) and o["total"]["sodium_mg"] < 2000 for m in c2["nutrition"]["menus"] for o in m["options"][:1])),
    ("Ca 2 Forxiga hai phần ba chi phí", .64 < c2["pharmacy"]["cost"]["items"][1]["monthly_vnd"] / L("ca2")["total"] < .69),
    ("Ca 3 chín thực đơn 1350 kcal, chưa cần tự đo", [len(o) for o in menu3] == [3, 3, 3] and all(o["total"]["kcal"] == 1350 for m in menu3 for o in m) and not c3["lifestyle"]["monitoring"]["needed"]),
    ("Dò XGBoost 60 lượt, +0,0008 (-0,0005; 0,0022), kiểm tra -0,0012", tune["xgboost"]["n_trials"] == 60 and round(ci["gain"], 4) == .0008 and [round(x, 4) for x in ci["ci95"]] == [-.0005, .0022] and round(gain("xgboost")["mean"], 4) == -.0012),
    ("Rừng ngẫu nhiên +0,0051 ở 5/5 lần, vẫn sau XGBoost", round(gain("random_forest")["mean"], 4) == .0051 and gain("random_forest")["n_better"] == 5 and seeds["random_forest"]["tuned"]["test_pr_auc"]["mean"] < cur["xgboost"]),
    ("Độ lệch chuẩn XGBoost 0,0006, cách LightGBM 0,0048, MLP và ResNet gấp khoảng năm", round(sd["xgboost"], 4) == .0006 and sorted(cur, key=cur.get)[-2:] == ["lightgbm", "xgboost"]
     and round(cur["xgboost"] - cur["lightgbm"], 4) == .0048 and all(4.5 < sd[k] / sd["xgboost"] < 5.6 for k in ("mlp", "resnet"))),
]
for name, ok in OK:
    print({True: "ĐÚNG", False: "SAI ", None: "BỎ QUA"}[ok if ok is None else bool(ok)], name)
sys.exit(any(ok is not None and not ok for _, ok in OK))
