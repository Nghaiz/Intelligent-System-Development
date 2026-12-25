# Hợp đồng đợt 2: bù các phần còn thiếu so với bài tupv và khoipv

Gốc mã `P` = `src/Project 01`. Python: `.venv/Scripts/python.exe` ở gốc repo, chạy từ `P`. Quy tắc chung giữ như `contract.md`.
Mỗi làn chỉ sửa tệp của mình. Không commit, không push. Chỉ ghi ổ D; tệp tạm ở `D:/DevCache/tmp/<làn>`, xong thì xóa.
Không tắt tiến trình không phải do mình bật. Lệnh dài chạy nền; `jupyter nbconvert` trên máy này có thể không chạy mà vẫn báo 0, dùng `nbclient`.
Mã có dấu `\` thì viết bằng Write/Edit, không qua heredoc. Không bịa số: số nào không có nguồn thì bỏ.

## Các khóa thêm vào kết quả `analyze()` (làn B ghi, làn D đọc)

```jsonc
"nutrition": {                       // giữ nguyên các khóa cũ
  "menus": [                         // đúng 3 kiểu, theo thứ tự; [] khi thiếu chiều cao hoặc hồ sơ ngoài phạm vi
    {"id": "com_nha", "label": "Cơm nhà", "note": "một câu: hợp với ai",
     "options": [                    // 1 đến 3 phương án khác nhau để nút "Đổi thực đơn" xoay vòng
       {"meals": [
          {"slot": "sang|trua|toi|phu", "label": "Bữa sáng", "kcal": 343,
           "items": [{"name": "Phở gà", "kcal": 343, "protein_g": 15.2, "fat_g": 9.5, "carb_g": 49.1, "code": "VPF-000278", "portion": "1 phần"}]}],
        "total": {"kcal": 1480, "protein_g": 61, "fat_g": 44, "carb_g": 205, "carb_pct": 55, "protein_pct": 17, "fat_pct": 28},
        "fit": {"kcal_gap_pct": -1.3, "protein_ok": true}}]},
    {"id": "mon_nuoc", "label": "Món nước", ...},
    {"id": "it_thit", "label": "Ít thịt", ...}],
  "menu_source": "Viện Dinh dưỡng Quốc gia, Giá trị dinh dưỡng thực phẩm", "menu_url": "..."},
"lifestyle": {                       // giữ nguyên các khóa cũ
  "monitoring": {"needed": true, "schedule": ["Lúc đói buổi sáng", ...], "times_per_week": 3, "strips_per_month": 13,
                 "targets": [{"when": "Lúc đói", "range": "80 đến 130 mg/dL", "source": "QĐ 5481/QĐ-BYT, trang N"}], "source": "..."},
  "hypo": {"at_risk": true, "why": "đang dùng ...", "signs": ["..."], "steps": ["..."], "source": "QĐ 5481/QĐ-BYT, trang N"},
  "foot_care": [{"text": "...", "source": "..."}]},
"pharmacy": {                        // giữ nguyên các khóa cũ
  "products": [{..., "declared_price_vnd": 20063, "declared_unit": "viên", "declared_date": "2020-07-23", "reg_no": "VN3-37-18"}],  // null khi không khớp chắc chắn
  "cost": {"items": [{"drug_id": "sglt2", "product": "Forxiga 10mg", "unit_price_vnd": 20063, "units_per_day": 1, "monthly_vnd": 601890, "basis": "QĐ 5481, trang N"}],
           "strips": {"product": "...", "box_price_vnd": 347000, "strips_per_box": 25, "strips_per_month": 13, "monthly_vnd": 180440},
           "range_vnd": [min, max],  // thấp nhất và cao nhất khi đổi sản phẩm cùng hoạt chất
           "note": "Giá bán buôn kê khai của Cục Quản lý Dược, không phải giá bán lẻ; liều do bác sĩ quyết định."}}
```

Khóa thuốc (`plan.status != "draft"`): `products` rỗng như cũ, `cost.items` rỗng, chỉ còn `strips`.

## Làn B: tư vấn (sở hữu `dnx/agents/care.py`, `catalog.py`, `analyze.py`, `dnx/kb/clinical.py`, `data/clinical/**`, `scripts/clin_*.py`, `tests/test_analyze.py`, `tests/test_clinical.py`)

1. **Thực đơn**. Nguồn: `https://viendinhduong.vn/api/fe/tool/getPageFoodData?page=N&pageSize=100&energy=0` (công khai, 1.092 món, theo khẩu phần). Bản tải thử ở `D:/DevCache/tmp/nguon/nin.json`.
   - `carb_g` thường trống: tính `(kcal - 4*đạm - 9*béo)/4`. Loại món có số mâu thuẫn (đạm và béo cho năng lượng lớn hơn kcal, kcal trống). Có dòng bị lệch cột, đừng tin mù.
   - Chọn tay một danh mục món hợp với người đái tháo đường (không chè, nước ngọt, chiên rán, món rất nhiều muối), gắn bữa và kiểu; lưu `data/clinical/menu_dishes.json` kèm mã nguồn để đối chiếu lại được.
   - Bộ lập thực đơn là hàm thuần, tất định: duyệt tổ hợp, tối thiểu độ lệch với `kcal`, tỉ lệ đường bột/đạm/béo và mức đạm khi có bệnh thận; mọi bữa chính có rau. QĐ 5481 trang 32 (in) nói về ba bữa chính và khi nào cần bữa phụ: theo đúng đó.
   - Thêm vào mỗi thực đơn không quá vài mili giây; luồng A hiện 18 ms một hồ sơ, đừng làm nó vượt 25 ms (dùng bảng tính sẵn hoặc cache theo kcal và cờ thận).
2. **Tự đo đường huyết, hạ đường huyết, bàn chân**: lấy câu từ QĐ 5481 (PDF trong `data/clinical/qd5481.pdf`; trang in khoảng 17, 27, 32, 41, 51, 72), thêm vào `guideline.json` qua `clin_build.py` để câu trích được kiểm tự động như 40 khuyến cáo đang có. Quy tắc 15 g, 15 phút: chỉ viết phần văn bản thật sự có; phần thiếu lấy từ nguồn khác thì ghi đúng nguồn đó.
3. **Giá thuốc**: `POST https://dichvucong.dav.gov.vn/api/services/app/quanLyGiaThuoc/GetListCongBoPublicPaging`, cần cookie và header `X-XSRF-TOKEN` lấy từ trang `/congbogiathuoc/index`; mẫu chạy được ở `D:/DevCache/tmp/nguon/gia.py`. Khớp 33 thuốc của danh mục theo tên và hàm lượng, lấy bản kê khai mới nhất có `giaBanBuon` hoặc `giaBanBuonDuKien`, giữ số đăng ký và ngày. Không chắc thì để null. Nghỉ ít nhất 1 giây giữa hai lần gọi.
4. Nạp thêm vào Neo4j qua `clin_graph.py` những gì cần cho đồ thị (giá kê khai là thuộc tính của Product). **Xuất lớp lâm sàng ra `neo4j/clinical_layer.cypher`** (ràng buộc, nút, cạnh, `MERGE` theo lô) và viết `scripts/clin_graph_check.py`: nạp lại, so số nút và cạnh với phần đầu tệp, mọi cạnh có nguồn, vài truy vấn mẫu trả kết quả; ghi `outputs/metrics/clin_graph_check.json`.
5. Kiểm thử ngắn cho từng phần. Chạy lại `clin_safety_eval.py`, `bench_nhanes.py`; `demo_cases.json` cho ba ca. Báo lại các số cũ nào đã đổi.

## Làn C: huấn luyện (sở hữu `scripts/ml_tune.py`, `scripts/ml_seeds.py`, `scripts/ml_tune_figs.py`, `notebooks/01_*`)

1. Dò siêu tham số bằng Optuna (TPE, cắt sớm) cho tám mô hình của bài toán có xét nghiệm (`full`), mục tiêu PR-AUC trên tập kiểm định; số lượt vừa đủ để xong trong khoảng 30 phút.
2. Chạy lại cấu hình tốt nhất và cấu hình đang dùng qua 5 seed; báo trung bình ± độ lệch chuẩn của PR-AUC, ROC-AUC, F1 trên kiểm định và kiểm tra. Tập kiểm tra chỉ mở một lần, không dùng để chọn.
3. So cấu hình sau dò với XGBoost đang phục vụ bằng đúng quy tắc sẵn có (`paired_pr_gain`, cận dưới KTC 95 % lớn hơn 0). **Không thay mô hình đang phục vụ**; nếu quy tắc cho phép thay thì báo lại để tôi quyết định.
4. Ghi `outputs/metrics/ml_tune.json`, `ml_seeds.json`; hình `ml_tune.pdf` (PR-AUC tốt nhất theo lượt thử) và `ml_seeds.pdf` vào `Report/Project Thi/figures`, cùng kiểu với `ml_figs8.py`. Thêm một mục ngắn vào notebook 01 và chạy thật.
5. GPU 8 GB dùng chung với LLM: bắt buộc đi qua khóa GPU sẵn có (`dnx.mem.slot`, khóa trong `dnx`).

## Làn D: website (sở hữu `web/**`)

1. Trang kết quả: khối thực đơn (ba kiểu, nút đổi phương án, tổng năng lượng và ba chất so với mục tiêu), khối tự theo dõi (lịch đo, mức đích, xử trí hạ đường huyết từng bước, bàn chân), khối chi phí tháng (theo thuốc, que thử, khoảng thấp nhất đến cao nhất, ghi rõ là giá bán buôn kê khai). Trang nhà thuốc hiện giá kê khai, số đăng ký, ngày kê khai. Trang dinh dưỡng cho lập thực đơn không cần ca.
2. Khung hỏi đáp: gửi kèm `session_id` để có nhớ lượt trước (phía `dnx` do tôi làm), hiện số giây của lượt.
3. Trong lúc làn B chưa xong thì dựng bằng dữ liệu mẫu đúng hình ở trên; khi B báo xong thì nối dữ liệu thật rồi chụp ảnh.
4. `web/screenshots.py`: thêm ảnh `web_menu`, `web_followcare`, `web_cost`; chạy `--check` đủ trang.

## Việc của tôi (điều phối): `dnx/agents/graph.py`, `writer.py`, `textcheck.py`, `nodes.py`, `topics.py`, `state.py`, `web/api/chat.py`, `web/api/lazy.py`, `scripts/agent_*.py`, notebook 03 và 04, toàn bộ `Report/`
