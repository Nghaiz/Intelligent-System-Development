"""Phục vụ năm mô hình: khớp với lúc huấn luyện, hồ sơ thiếu một xét nghiệm và hợp đồng khóa trả về."""
import math

import numpy as np
import pytest

from dnx.ml import serve
from dnx.ml.ensemble import NAMES, raw_probs
from dnx.ml.tasks import PRED_DIR, SPEC, frame

CASE = {"age": 62, "sex": "male", "bmi": 26.1, "hba1c": 8.4, "glucose": 168, "hypertension": 1}


@pytest.mark.parametrize("task", ["full", "screening", "full_no_hba1c", "full_no_glucose"])
def test_serving_matches_training(task):
    """Sai thứ tự cột, sai chuẩn hóa hay dùng thừa cây sau dừng sớm đều làm lệch xác suất đã lưu."""
    d = frame(task)
    rows = d.loc[d["split"] == "test", SPEC[task]["num"] + SPEC[task]["cat"]]
    saved = {m: np.load(PRED_DIR / f"{task}_{m}.npz")["pt"] for m in NAMES}
    for i in np.random.default_rng(0).choice(len(rows), 40, replace=False):
        row = {k: None if serve._na(v) else v for k, v in rows.iloc[i].to_dict().items()}
        X = serve._transform(task, row)
        raw = raw_probs(task, X, [row], [serve._score(task, X)[0]])
        for m in NAMES:
            assert raw[m][0] == pytest.approx(saved[m][i], abs=2e-4), m


def test_predict_contract():
    r = serve.predict(CASE)
    assert [m["name"] for m in r["models"]] == list(NAMES.values())
    assert r["models"][0]["prob"] == pytest.approx(r["prob"]) and r["models"][0]["label"] == r["label"]
    assert r["agreement"] == sum(m["label"] == r["label"] for m in r["models"]) / 5
    margin = sum(s["contribution"] for s in r["shap"]) + r["base_value"]
    assert margin == pytest.approx(math.log(r["raw_prob"] / (1 - r["raw_prob"])), abs=1e-2)


@pytest.mark.parametrize("lab,variant", [("hba1c", "full_no_hba1c"), ("glucose", "full_no_glucose")])
def test_one_lab_missing(lab, variant):
    r = serve.predict({k: v for k, v in CASE.items() if k != lab})
    assert (r["mode"], r["variant"]) == ("full", variant)
    assert lab in r["imputed"] and lab not in {s["feature"] for s in r["shap"]}


def test_no_labs():
    p = {"age": 47, "sex": "female", "bmi": 27.8}
    assert serve.predict(p)["mode"] == "screening"
    with pytest.raises(ValueError):
        serve.predict(p, mode="full")
