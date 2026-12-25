# Hợp đồng Project Thi (DiaNexus bản hoàn thiện)

Gốc: `D:\Python\Intelligent-System-Development`. Mã: `src/Project 01/` (viết tắt `P/`), nâng cấp tại chỗ. Báo cáo mới: `Report/Project Thi/`, tệp nộp `projectThi_CT_07_nghiand.pdf`.
Mẫu để bám: `tmp/project_thi/projectThi_CT_02_tupv.pdf` (chính), `..._CT_03_khoipv.447.pdf` (đối chiếu), mã của tupv ở `tmp/tupv_repo/Diabetes_MultiAgent_System/`.

## 1. Quy tắc chung

- Lấy cách làm của hai bạn, **không chép** mã, câu chữ, số liệu hay bảng dữ liệu tự soạn của họ. Mọi con số phải do mã của mình chạy ra và lưu ở `P/outputs/metrics/*.json`. Nguồn nào lấy từ web thì ghi URL và ngày lấy.
- Không bịa: không lấy được giá thuốc, chỉ số GI hay ngưỡng thì để `null` và nói rõ, không điền số phỏng đoán.
- Python: `D:\Python\Intelligent-System-Development\.venv\Scripts\python.exe`, chạy từ `P/`. Đặt `PYTHONIOENCODING=utf8`. Cài gói thiếu vào venv đó được phép.
- Chỉ ghi trên ổ D. Commit của Windows chỉ còn khoảng 17 GB: mỗi làn tối đa một tiến trình nặng, việc nặng bọc `dnx.mem.slot(gb, nhãn)`, GPU qua `dnx.gpu`. Không tự ý dừng tiến trình của người khác. Chờ bằng một lệnh dài, không thăm dò dày.
- Neo4j: container `dnx-neo4j` (docker compose trong `P/`). Không đụng container khác. Ollama: `P/scripts/ollama_serve.ps1`, mô hình `qwen2.5:7b`. Phiên chính bật cả hai.
- Không sửa `Report/Project 01`, `Report/TieuLuan *`, `src/TieuLuan *`, `on_thi_*.html`. Không commit, không đổi nhánh (phiên chính commit). Chỉ ghi tệp thuộc làn mình.
- Mã có dấu `\` viết bằng Write/Edit, không heredoc. Mỗi tệp mã ≤ 200 dòng khi hợp lý, docstring tiếng Việt ngắn gọn như mã sẵn có. Không để comment kể lại quá trình sửa.
- Kiểm thử: chỉ vài test cho hành vi mới. `python -m pytest tests -q` phải xanh khi xong.
- Kịch bản kiểm tra hay đo nên xong trong khoảng một phút, trừ khi cần lâu hơn mới tin được. Việc độc lập thì chạy song song trong một lệnh.
- Notebook trong `P/notebooks/`: gọi lại mô-đun `dnx`, có lời dẫn ngắn, **chạy thật** bằng `jupyter nbconvert --execute --inplace` để giữ đầu ra. Không chạy lại huấn luyện dài trong notebook: huấn luyện mô hình nhỏ ngay trong đó, mô hình lớn thì nạp trọng số và lịch sử đã lưu rồi chấm lại.

## 2. Tác tử (14)

Có sẵn 8: `Supervisor` (điều phối), `Intake`, `Risk`, `Retina`, `Knowledge`, `RuleGuard`, `Advisor`, `Critic`.
Thêm 6: `Treatment` (phân tầng và phương án tham khảo theo QĐ 5481/QĐ-BYT), `Nutrition`, `Lifestyle`, `Pharmacy`, `FollowUp` (Q-learning lịch tái khám, chỉ mô phỏng), `Monitor` (kiểm toán). `RuleGuard` thêm việc soát phương án của `Treatment` bằng luật và cạnh Neo4j, trả vi phạm về để `Treatment` sửa, tối đa 2 vòng.

Hai luồng:
- **A, phân tích hồ sơ**: `dnx.agents.analyze.analyze(profile, session_id=None, on_event=None) -> dict`. Tất định, không gọi LLM.
  Supervisor → Intake (kiểm biên, sai thì dừng ngay) → Risk → Retina (nếu có ảnh) → Treatment ⇄ RuleGuard → Nutrition → Lifestyle → Pharmacy → FollowUp → Monitor.
- **B, hỏi đáp**: `dnx.agents.graph.run(...)` như cũ, thêm tham số `case` (kết quả luồng A của cùng phiên) làm ngữ cảnh. Câu hỏi về món ăn, thuốc ở nhà thuốc, vận động đi thêm qua Nutrition/Pharmacy/Lifestyle để lấy dữ kiện đồ thị làm bằng chứng có trích dẫn.

An toàn: chưa có xét nghiệm (không HbA1c, không đường huyết đói) thì khóa hoàn toàn thuốc kê đơn. Thẻ phương án chỉ nêu hoạt chất, nhóm thuốc, trần liều lấy từ QĐ 5481, luôn kèm nguồn và nhãn "tham khảo để trao đổi với bác sĩ". Văn do LLM viết vẫn bị Critic cấm nêu liều. Cờ `requires_human_review`.

## 3. Hồ sơ vào (`profile`)

Khóa cũ giữ nguyên (`age, sex: male|female, bmi, hba1c %, glucose mg/dL, glucose_kind: fasting|ogtt|random, sbp, dbp, hypertension, heart_disease, high_chol, smoking, egfr, creatinine, potassium, meds[], pregnant, phys_activity`, các khóa BRFSS). Thêm:
`height_cm`, `weight_kg` (suy ra `bmi`), `waist_cm`, `alcohol: none|sometimes|regular`, `comorbidities: [ckd|ascvd|hf|liver]`, `metformin_mg_day`, `symptoms_text`, `foods: [chuỗi]`, `case_name`.
`meds` dùng id: `metformin, sglt2, dpp4, glp1, sulfonylurea, tzd, acarbose, insulin, acei_arb, nsaid`.

Biên hợp lệ: tuổi 1–120, cao 50–250 cm, nặng 10–350 kg, BMI 8–80, HbA1c 2,5–25 %, đường huyết 20–1200 mg/dL, eGFR 2–200, huyết áp 50–300/30–200, vòng eo 30–250.

## 4. Kết quả `analyze`

```jsonc
{
 "request_id": "req_ab12cd34", "case_id": "case_...", "session_id": "..."|null,
 "status": "ok"|"invalid", "lab_mode": "none"|"partial"|"full",
 "validation": {"ok": true, "errors": [{"field","value","message"}], "notes": ["..."]},
 "profile": {...đã chuẩn hóa, có bmi...},
 "symptoms": ["khát nước nhiều", ...],
 "risk": {"prob","label","threshold","mode":"full"|"screening","model","shap":[{"feature","label_vi","value","contribution"}],
          "models":[{"name","label","prob"}],          // XGBoost, LightGBM, FT-Transformer, 1D-CNN, MLP; prob đã hiệu chỉnh
          "ensemble_prob", "agreement": 0..1,          // tỉ lệ mô hình cùng phía với kết luận
          "score": {"total","max","band":"low|moderate|high","items":[{"label","points","max"}],"source"}|null}, // FINDRISC, khi lab_mode = none|partial
 "diagnosis": {"code":"unknown|normal|prediabetes|diabetes","label","basis":[{"test","value","unit","threshold","meaning","source"}],"confirm_note"},
 "plan": {"status":"locked|none|lifestyle|draft","tier","target":{"hba1c","fpg","source"},
          "items":[{"drug_id","name","drug_class","role","dose_note","reason","source"}],
          "avoided":[{"drug_id","name","reason","source"}], "missing_tests":[{"test","why"}],
          "revisions":[{"round":1,"violations":[{"id","message","path","source"}],"changes":["..."]}]},
 "nutrition": {"kcal","kcal_basis","macros":{"carb_pct","protein_pct","fat_pct"},"renal_adjusted","notes":[{"text","source"}],
               "swaps":[{"food","gi","gl","swap","swap_gi","swap_gl","source"}]},
 "lifestyle": {"fitt":{"frequency","intensity","time","type"},"items":[{"title","text","source"}]},
 "pharmacy": {"locked":true|false,"products":[{"id","drug_id","name","ingredient","manufacturer","price_vnd"|null,"unit","rx","url","fetched_at"}],"devices":[...cùng dạng],"note"},
 "safety": {"passed","alerts":[{"id","severity":"info|warning|urgent","message","source","path"}],"requires_human_review","reasons":["..."]},
 "followup": {"state","action","window","education":["..."],"q":{"A0":0.0,...},"simulation_only":true},
 "audit": {"messages":[AgentMessage],"latency_ms","per_agent":{"Risk":3.1,...}}
}
```
`AgentMessage = {"request_id","agent","status":"ok|warning|veto|error|skipped","payload":{},"evidence":["..."],"version":"2.0","latency_ms"}`. `path` của luật đồ thị dạng `(Metformin)-[:CONTRAINDICATED_IN]->(eGFR < 30)`.
Khi `status = "invalid"`, các khối sau `validation` bằng `null`, `audit` vẫn có.

## 5. Tri thức mới (Làn A viết, làn khác gọi)

`dnx/kb/clinical.py`, đọc Neo4j; mất kết nối thì đọc cùng dữ liệu từ `P/data/clinical/*.json` và ghi cảnh báo một lần:
- `drugs() -> [{"drug_id","name","drug_class","dose_note","renal":[{"egfr_lt"|"egfr_from"/"egfr_to","action":"avoid|reduce|caution","max_mg_day"|null,"message","source"}],"benefits":["ckd","ascvd","hf","weight"],"risks":[...],"source"}]`
- `drug_safety(drug_ids, egfr=None, comorbidities=(), alcohol=None, pregnant=False, doses=None) -> [{"id","drug_id","severity","message","path","source"}]`
- `products(drug_ids) -> [...]`, `devices() -> [...]` (dạng sản phẩm ở mục 4)
- `food_swaps(names=None, limit=4) -> [...]` (dạng swaps), `find_food(text) -> [tên]`
- `targets(profile) -> {"hba1c","fpg","source"}`, `diagnosis_thresholds() -> [...]`, `guideline(topic) -> [{"text","page","source"}]`
- `stats() -> {"nodes","rels","labels":{},"relations":{}}` của phần lâm sàng mới.

Nhãn mới trong Neo4j: `DrugClass, Drug, Product, Device, Food, Nutrient(nếu cần), Condition, GuidelineRule, Guideline`; quan hệ `IN_CLASS, DISPENSED_AS, CONTRAINDICATED_IN, CAUTION_IN, RECOMMENDED_FOR, RISK_OF, CAN_BE_REPLACED_BY, CITED_FROM, HAS_TARGET`, có `origin='clinical'` để xóa nạp lại được mà không đụng 108.749 nút cũ.

## 6. API web (Làn B viết `web/api/clinical.py`, Làn D gọi)

- `POST /api/v1/analyze` thân `{"profile":{...},"session_id":null}` → kết quả mục 4 (HTTP 200 cả khi `invalid`).
- `POST /api/v1/analyze/stream` cùng thân → SSE, sự kiện `agent` (AgentMessage rút gọn khi mỗi tác tử xong), cuối cùng `result` (kết quả đủ).
- `GET /api/v1/agents` → `[{"id","label_vi","group":"điều phối|lâm sàng|tri thức|an toàn|vận hành","role","inputs":[],"outputs":[],"tools":[],"tech","llm":bool,"flow":["A","B"],"calls_total","avg_ms"}]`
- `GET /api/v1/agents/graph` → `{"A":{"nodes","edges":[{"source","target","label","back":bool}]},"B":{...}}`
- `GET /api/v1/cases?limit=` , `GET /api/v1/cases/{case_id}` (ảnh chụp kết quả đã lưu), `GET /api/v1/audit?limit=`
- `GET /api/v1/pharmacy?drug_id=&q=`, `GET /api/v1/foods?q=`, `GET /api/v1/drugs`
- `GET /api/v1/health` → trạng thái từng thành phần. `GET /api/v1/demo-cases` → `[{"id","title","subtitle","profile"}]` ba ca mẫu.
- Hỏi đáp dùng endpoint sẵn có, thêm trường `case_id` tùy chọn.

Ba ca mẫu (hồ sơ do mình soạn): **Ca 1** nữ 47 tuổi, 154 cm, 66 kg, vòng eo 90 cm, mẹ bị đái tháo đường, ghi chú "khát nước, tiểu đêm 2 lần, sụt 3kg trong một tháng", chưa xét nghiệm. **Ca 2** nam 62 tuổi, 165 cm, 71 kg, HbA1c 8,4 %, đường huyết đói 168 mg/dL, eGFR 38, metformin 2000 mg/ngày, rượu thường xuyên, tăng huyết áp. **Ca 3** nữ 55 tuổi, 158 cm, 58 kg, HbA1c 6,1 %, đường huyết đói 112 mg/dL, hay ăn phở và cơm trắng. Khóa `family_history: 0|1` cho tiền sử gia đình.

## 7. Phân làn

| Làn | Việc | Tệp được ghi |
|---|---|---|
| A tri thức | QĐ 5481, thực phẩm GI, sản phẩm nhà thuốc, Neo4j, `clinical.py`, đánh giá truy xuất lại, notebook 02 | `dnx/kb/`, `scripts/kb_*`, `scripts/clin_*`, `data/clinical/`, `notebooks/02_*`, `tests/test_clinical.py`, `outputs/metrics/{kg_,kb_,rag_,clin_}*` |
| B tác tử | 6 tác tử mới, luồng A, vòng soát, Q-learning, kiểm toán, API v1, benchmark NHANES, notebook 03 và 04 | `dnx/agents/`, `dnx/rules*`, `dnx/rl/followup.py`, `dnx/db.py`, `web/api/`, `web/server.py`, `scripts/{agent_,bench_,rl_follow}*`, `tests/`, `notebooks/03_*`, `04_*` |
| C mô hình | LightGBM, 1D-CNN, phục vụ 5 mô hình, notebook 01, hình ML | `dnx/ml/`, `scripts/ml_*`, `models/ml/`, `tests/test_ml.py`, `notebooks/01_*`, `outputs/metrics/{ml_,dl_}*` |
| D website | Làm lại toàn bộ giao diện | `web/static/`, `web/screenshots.py`, `P/README.md` |
| Chính | Báo cáo, sơ đồ, dựng PDF, commit | `Report/Project Thi/`, `dnx/common.py`, `dnx/plot_style.py` |

Hình số liệu của làn A, B, C ghi vào `Report/Project Thi/figures/` qua `dnx.common.FIGS` (đã trỏ sang đó), tiền tố `kb_, kg_, rag_, agent_, rl_, ml_, dl_`. Hình dùng `dnx/plot_style.py`: rộng 6,3 inch (cả trang) hoặc 3,1 inch (nửa trang), chữ 10–11 pt, tiếng Việt, không tiêu đề trong hình.

## 8. Văn phong trong giao diện, notebook, báo cáo

Trước khi viết chữ cho người đọc: nạp skill `humanizer` và `t1k-human-writing`; quy tắc tiếng Việt ở `plans/261224-tieuluan-thi/van-phong.md`. Viết thẳng ý, có số, không sáo rỗng, không gạch ngang dài, không nhắc "vấn đáp", không nhắc bài của bạn học.

## 9. Báo lại khi xong (dưới 40 dòng)

Tệp đã ghi, số liệu chính kèm tên tệp JSON và khóa, lệnh kiểm đã chạy và kết quả, chỗ khác với hợp đồng, điều chưa làm được và lý do.

## 10. Yêu cầu bổ sung của người dùng (ưu tiên cao)

- Báo cáo và hình trong báo cáo **không** ghi cấu hình máy (GPU, RAM, số luồng, commit), cấu trúc thư mục, đường dẫn tệp, địa chỉ localhost, chú thích quá trình làm. Bám cách trình bày của tupv và khoipv.
- Nội dung phải **đủ nhất**: giữ mọi thứ Project 01 đã có (ba bài toán bảng, chéo miền, võng mạc, Double DQN, KG, RAG, cắt bỏ), kể cả hai bạn không có, cộng phần mới. Không thêm thứ thừa.
- Ảnh chụp web dùng cho báo cáo không để lộ tên GPU, dung lượng bộ nhớ, đường dẫn máy.
