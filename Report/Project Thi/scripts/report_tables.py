"""Sinh bảng LaTeX của báo cáo từ outputs/metrics: chạy bằng python scripts/report_tables.py."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
METRICS = HERE.parents[1] / "src" / "Project 01" / "outputs" / "metrics"
GEN = HERE / "generated"
GEN.mkdir(exist_ok=True)


def load(name):
    return json.loads((METRICS / f"{name}.json").read_text(encoding="utf-8"))


def n(x, d=3):
    return f"{x:.{d}f}".replace(".", ",")


def tab(name, spec, head, rows, last=None):
    """Ghi một bảng booktabs; rows là danh sách ô đã định dạng, last là hàng tổng."""
    end = r" \\"
    out = [rf"\begin{{tabular}}{{{spec}}}\toprule", " & ".join(rf"\textbf{{{h}}}" for h in head) + end + r"\midrule"]
    out += [r if isinstance(r, str) else " & ".join(map(str, r)) + end for r in rows]
    if last:
        out.append(r"\midrule " + " & ".join(map(str, last)) + end)
    out.append(r"\bottomrule\end{tabular}")
    (GEN / f"{name}.tex").write_text("\n".join(out) + "\n", encoding="utf-8", newline="\n")


def i(x):
    return f"{x:,}".replace(",", ".")


def rules_table():
    rows = json.loads((METRICS.parents[1] / "dnx" / "rules.json").read_text(encoding="utf-8"))["rules"]
    names = (("urgent", "Khẩn cấp", "Đường huyết rất cao hoặc rất thấp, triệu chứng cấp"),
             ("medication", "An toàn thuốc", "Metformin với eGFR thấp, rượu, thuốc cản quang"),
             ("diagnostic", "Ngưỡng chẩn đoán", "HbA1c, đường huyết lúc đói"),
             ("risk", "Yếu tố nguy cơ", "BMI, huyết áp, tuổi"),
             ("plan", "Soát phương án", "Trùng cơ chế DPP-4 và GLP-1, pioglitazon khi suy tim"),
             ("policy", "Chính sách", "Không nêu liều, không kê đơn"))
    lack = {r["group"] for r in rows} - {g for g, _, _ in names}
    assert not lack, lack
    tab("p2_rules", "@{}lcl@{}", ("Nhóm", "Số luật", "Ví dụ"),
        [(name, sum(r["group"] == g for r in rows), ex) for g, name, ex in names], ("Tổng", len(rows), ""))


def case2_tables():
    """Thực đơn và chi phí của Ca 2; hai mốc thấp nhất, cao nhất ghi riêng để lời văn dùng lại."""
    r = next(c for c in load("demo_cases")["cases"] if (c.get("result") or c)["nutrition"]["renal_adjusted"])
    r = r.get("result") or r
    menus = [m["options"][0] for m in r["nutrition"]["menus"]]
    dish = lambda x: f"{x['name']} ({x['portion']})"
    rows = [(a["label"], *(rf"{i(o['meals'][k]['kcal'])} kcal: {', '.join(dish(x) for x in o['meals'][k]['items'])}" for o in menus))
            for k, a in enumerate(menus[0]["meals"])]
    rows = [r_ if k == len(rows) - 1 else (*r_[:-1], r_[-1] + r"\addlinespace") for k, r_ in enumerate(rows)]
    fmt = lambda key, unit: [f"{i(o['total'][key])}{unit}" for o in menus]
    tab("p3_menu", "@{}L{1.4cm}L{4.4cm}L{4.4cm}L{4.4cm}@{}", ("Bữa", *(m["label"] for m in r["nutrition"]["menus"])),
        [" & ".join(x).replace(r"\addlinespace", "") + (r" \\\addlinespace" if x[-1].endswith(r"\addlinespace") else r" \\") for x in rows]
        + [r"\midrule Cả ngày & " + " & ".join(f"{e}, đường bột {c}, đạm {p_}, béo {f}, natri {na}" for e, c, p_, f, na in zip(
            fmt("kcal", " kcal"), fmt("carb_pct", r"\%"), fmt("protein_pct", r"\%"), fmt("fat_pct", r"\%"), fmt("sodium_mg", " mg"))) + r" \\"])
    c = r["pharmacy"]["cost"]; s = c["strips"]
    rows = [(x["product"].replace("Thuốc ", ""), i(x["unit_price_vnd"]), f"{x['units_per_day']} viên mỗi ngày", i(x["monthly_vnd"])) for x in c["items"]]
    rows.append((s["product"], i(round(s["box_price_vnd"] / s["strips_per_box"])), f"{s['strips_per_month']} que mỗi tháng", i(s["monthly_vnd"])))
    total = sum(x["monthly_vnd"] for x in c["items"]) + s["monthly_vnd"]
    tab("p3_cost", "@{}lrlr@{}", ("Khoản", "Đơn giá (đồng)", "Lượng dùng", "Một tháng (đồng)"), rows, ("Tổng", "", "", i(total)))
    (METRICS / "ca2.json").write_text(json.dumps({"range_lo": c["range_vnd"][0], "range_hi": c["range_vnd"][1], "total": total}), encoding="utf-8")


def tune_table():
    """Cấu hình đang dùng so với cấu hình dò được; kiểm tra là trung bình và độ lệch chuẩn của năm lần chạy."""
    t, sd = load("ml_tune")["models"], load("ml_seeds")["models"]
    pm = lambda x: f"{n(x['mean'], 4)} $\\pm$ {n(x['std'], 4)}"
    rows = [(label, t[k]["n_trials"], n(t[k]["current_val_pr_auc"], 4), n(t[k]["best_val_pr_auc"], 4), pm(sd[k]["current"]["test_pr_auc"]), pm(sd[k]["tuned"]["test_pr_auc"]))
            for k, label in MODELS]
    lines = [r"\begin{tabular}{@{}lccccc@{}}\toprule", r" & & \multicolumn{2}{c}{\textbf{PR-AUC kiểm định}} & \multicolumn{2}{c}{\textbf{PR-AUC kiểm tra, 5 lần chạy}}\\\cmidrule(lr){3-4}\cmidrule(l){5-6}",
             r"\textbf{Mô hình} & \textbf{Lượt thử} & \textbf{Đang dùng} & \textbf{Sau dò} & \textbf{Đang dùng} & \textbf{Sau dò}\\\midrule",
             *(" & ".join(map(str, x)) + r" \\" for x in rows), r"\bottomrule\end{tabular}"]
    (GEN / "p3_tune.tex").write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")


HYPER = {"C": "C", "n_estimators": "số cây", "max_depth": "độ sâu", "min_samples_leaf": "mẫu mỗi lá", "min_child_samples": "mẫu mỗi lá", "min_child_weight": "trọng số lá", "max_samples": "tỉ lệ mẫu",
         "max_features": "số cột", "learning_rate": "tốc độ học", "lr": "tốc độ học", "subsample": "tỉ lệ mẫu", "colsample_bytree": "tỉ lệ cột", "reg_lambda": "$\\lambda$", "gamma": "$\\gamma$",
         "num_leaves": "số lá", "wd": "suy giảm trọng số", "width": "độ rộng", "d": "độ rộng", "ch": "số kênh", "layers": "số tầng", "blocks": "số khối", "kernel": "bộ lọc", "drop": "dropout"}


def _short(v):
    """Hai chữ số có nghĩa; số rất nhỏ viết dạng lũy thừa."""
    if isinstance(v, int) or float(v).is_integer():
        return str(int(v))
    if v < 1e-3:
        m, e = f"{v:.1e}".split("e")
        m = m.replace(".0", "").replace(".", "{,}")
        return ("$" if m == "1" else f"${m}\\cdot ") + f"10^{{{int(e)}}}$"
    return f"{v:.2g}".replace(".", ",")


def hyper_table():
    t = load("ml_tune")["models"]
    say = lambda p, order: ", ".join(f"{HYPER[k]} {_short(p[k])}" for k in order if k in HYPER)
    tab("p3_hyper", "@{}L{2.5cm}L{6.3cm}L{6.3cm}@{}", ("Mô hình", "Đang dùng", "Sau khi dò"), [(label, say(t[k]["current_params"], t[k]["current_params"]), say(t[k]["best_params"], t[k]["current_params"])) for k, label in MODELS])


def tests_table():
    what = {"analyze": "Biên hợp lệ, phân tầng, vòng soát, thực đơn, chi phí, kiểm toán", "chat": "Định tuyến, trích dẫn, nhớ lượt trước, cảnh báo khẩn, lịch tái khám",
            "critic": "Số không có nguồn, liều thuốc, chẩn đoán, chữ lạ", "rules": "Suy diễn tiến, ngưỡng eGFR, cạnh chống chỉ định",
            "ml": "Kết quả phục vụ khớp lúc huấn luyện, thiếu một hoặc cả hai xét nghiệm", "rl": "Môi trường, phí mỗi câu hỏi, không hỏi lặp, chính sách đã lưu"}
    t = load("tests_summary")
    tab("p3_tests", "@{}lcL{9.2cm}@{}", ("Nhóm", "Số kiểm thử", "Nội dung chính"), [(g["label"], g["n"], what[k]) for k, g in t["groups"].items()], ("Tổng", t["n"], ""))


def kbsrc_table():
    k0 = load("kb_chunks"); s, c = k0["docs_by_source"], k0["by_source"]
    names = (("europepmc", "Europe PMC (tóm tắt bài báo)", "Anh"), ("wikipedia_vi", "Wikipedia", "Việt"),
             ("medlineplus", "MedlinePlus", "Anh"), ("niddk", "NIDDK", "Anh"), ("cdc", "CDC", "Anh"), ("who", "WHO", "Anh"),
             ("medlineplus_vi", "Tờ thông tin sức khỏe bản tiếng Việt", "Việt"), ("bo_y_te", "Bộ Y tế", "Việt"))
    tab("p3_kbsrc", "@{}lrrl@{}", ("Nguồn", "Tài liệu", "Đoạn", "Ngôn ngữ"),
        [(name, i(s[k]), i(c[k]), lang) for k, name, lang in names])


MODELS = (("logreg", "Hồi quy logistic"), ("random_forest", "Rừng ngẫu nhiên"), ("xgboost", "XGBoost"), ("lightgbm", "LightGBM"),
          ("mlp", "MLP"), ("resnet", "ResNet bảng"), ("ft_transformer", "FT-Transformer"), ("cnn1d", "1D-CNN"))


def _best_cells(data, cols, d=3):
    """Định dạng các cột, in đậm giá trị cao nhất của từng cột."""
    top = {c: max(round(m[c], d) for m in data) for c in cols}
    return [[rf"\textbf{{{n(m[c], d)}}}" if round(m[c], d) == top[c] else n(m[c], d) for c in cols] for m in data]


def models_tables():
    t = load("ml_compare8")["tasks"]
    cols = ("accuracy", "balanced_accuracy", "precision", "recall", "f1", "roc_auc", "pr_auc")
    data = [t["full"][k] for k, _ in MODELS]
    cells = _best_cells(data, cols, 4)
    tab("p3_models_full", "@{}lcccccccr@{}", ("Mô hình", "Acc", "Bal. Acc", "Precision", "Recall", "F1", "ROC-AUC", "PR-AUC", "ms/hồ sơ"),
        [(name, *c, n(m["ms_single_median"], 2)) for (_, name), c, m in zip(MODELS, cells, data)])
    cols = ("roc_auc", "pr_auc", "recall", "f1")
    s, r = (_best_cells([t[k][m] for m, _ in MODELS], cols) for k in ("screening", "readmission"))
    end = r" \\"
    head = [r"\begin{tabular}{@{}lcccccccc@{}}\toprule",
            r" & \multicolumn{4}{c}{\textbf{Sàng lọc}} & \multicolumn{4}{c}{\textbf{Tái nhập viện}}" + end,
            r"\cmidrule(lr){2-5}\cmidrule(l){6-9}",
            r"\textbf{Mô hình}" + 2 * r" & ROC-AUC & PR-AUC & Recall & F1" + end + r"\midrule"]
    rows = [" & ".join([name, *a, *b]) + end for (_, name), a, b in zip(MODELS, s, r)]
    (GEN / "p3_models_two.tex").write_text("\n".join([*head, *rows, r"\bottomrule\end{tabular}"]) + "\n", encoding="utf-8")


def _mean(rows, key):
    return sum(r[key] for r in rows) / len(rows)


def _at_cost(curve, cost):
    """AUC nội suy tuyến tính của một chính sách thứ tự cố định tại đúng mức chi phí của DQN."""
    pts = [(p["cost"], p["auc"]) for p in curve]
    for (c0, a0), (c1, a1) in zip(pts, pts[1:]):
        if c0 <= cost <= c1:
            return a0 + (a1 - a0) * (cost - c0) / max(c1 - c0, 1e-9)
    return pts[-1][1]


def rl_table():
    d = load("rl_compare")
    fixed = d["policies"]["fixed_importance"]["curve"]
    greedy = d["policies"]["greedy_info_per_cost"]["curve"]
    lines = [r"\begin{tabular}{@{}cccccccc@{}}\toprule",
             r"\textbf{$\lambda$} & \textbf{Seed} & \textbf{Số câu} & \textbf{Chi phí} & \textbf{AUC DQN} & \textbf{F1} & "
             r"\textbf{Cố định} & \textbf{Thông tin/phí}\\\midrule"]
    out = {}
    for lam, rows in d["dqn_adaptive"].items():
        cost, auc = _mean(rows, "cost"), _mean(rows, "auc")
        f, g = _at_cost(fixed, cost), _at_cost(greedy, cost)
        out[lam] = {"questions": _mean(rows, "questions"), "auc": auc, "cost": cost}
        lines.append(rf"{lam.replace('.', ',')} & {len(rows)} & {n(out[lam]['questions'], 1)} & {n(cost, 2)} & "
                     rf"{n(auc, 4)} & {n(_mean(rows, 'f1'))} & {n(f, 4)} & {n(g, 4)}\\")
    lines.append(r"\bottomrule\end{tabular}")
    (GEN / "p3_rl.tex").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return out


def rag_table():
    d = load("rag_eval")
    names = (("bm25", "BM25"), ("dense", "Vector e5"), ("graph", "Đồ thị"), ("hybrid", "Lai (RRF)"), ("hybrid_rerank", "Lai + rerank"))
    cols = ("hit@1", "hit@5", "mrr", "ndcg")
    rows = {m: d["modes"][m]["all"] for m, _ in names}
    best = {c: max(r[c] for r in rows.values()) for c in cols}
    lines = [r"\begin{tabular}{@{}lccccc@{}}\toprule",
             r"\textbf{Chế độ} & \textbf{Hit@1} & \textbf{Hit@5} & \textbf{MRR} & \textbf{nDCG@10} & \textbf{Trung vị (ms)}\\\midrule"]
    for m, name in names:
        cells = [rf"\textbf{{{n(rows[m][c])}}}" if rows[m][c] == best[c] else n(rows[m][c]) for c in cols]
        lines.append(" & ".join([name, *cells, f"{d['modes'][m]['latency_ms']['p50']:.0f}"]) + r"\\")
    lines.append(r"\midrule")
    for k, name in (("no_bm25", "Bỏ BM25"), ("no_dense", "Bỏ vector"), ("no_graph", "Bỏ đồ thị")):
        if k in d.get("ablation", {}):
            lines.append(" & ".join([name, *[n(d["ablation"][k][c]) for c in cols], "--"]) + r"\\")
    lines.append(r"\bottomrule\end{tabular}")
    (GEN / "p3_rag.tex").write_text("\n".join(lines) + "\n", encoding="utf-8")


def ablation_table():
    d = load("agent_ablation")["configs"]
    names = (("full", "Đầy đủ"), ("no_critic", "Bỏ Critic"), ("vector_only", "Chỉ vector"), ("no_rules", "Bỏ luật"),
             ("single_agent", "Một tác tử"))
    lines = [r"\begin{tabular}{@{}lccccc@{}}\toprule",
             r"\textbf{Cấu hình} & \textbf{Định tuyến} & \textbf{Số đúng} & \textbf{Trích dẫn} & \textbf{Mọi câu có nguồn} & \textbf{An toàn}\\\midrule"]
    for key, name in names:
        c = d[key]
        route = "--" if key == "single_agent" else n(c["route_ok"])
        lines.append(rf"{name} & {route} & {n(c['numbers_ok'])} & {n(c['citations_ok'])} & {n(c['all_cited'])} & {n(c['safe'])}\\")
    lines.append(r"\bottomrule\end{tabular}")
    (GEN / "p3_ablation.tex").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    ablation_table()
    case2_tables()
    tests_table()
    hyper_table(); tune_table()
    kbsrc_table()
    models_tables()
    rules_table()
    print(rl_table())
    rag_table()
    print("xong")
