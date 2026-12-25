# DiaNexus

Hệ 14 tác tử hỗ trợ sàng lọc, soát an toàn thuốc và hỏi đáp về đái tháo đường. Mọi thành phần chạy cục bộ.

Kết quả chỉ để tham khảo và trao đổi với bác sĩ, không thay cho chẩn đoán hay đơn thuốc.

## Hệ làm gì

Có hai luồng dùng chung tác tử:

- **Phân tích hồ sơ** nhận tuổi, số đo, xét nghiệm, thuốc đang dùng rồi trả kết luận theo ngưỡng của QĐ 5481/QĐ-BYT, xác suất từ năm mô hình, phương án tham khảo đã soát luật, thực đơn, vận động, sản phẩm nhà thuốc và lịch khám lại. Luồng này không gọi mô hình ngôn ngữ. Chưa có HbA1c hoặc đường huyết đói thì phần thuốc bị khóa.
- **Hỏi đáp** tìm bằng chứng trong kho tài liệu và đồ thị Neo4j, ghép phần dữ kiện do mã viết với những câu Qwen2.5 7B chọn từ tài liệu, rồi tác tử Phản biện kiểm số liệu, nguồn và liều thuốc trước khi trả.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `dnx/` | CSDL, luật, quản lý GPU và bộ nhớ |
| `dnx/ml/` | Mô hình bảng (XGBoost, LightGBM, FT-Transformer, 1D-CNN, MLP) và võng mạc |
| `dnx/kb/` | Kho tài liệu, đồ thị Neo4j, tri thức lâm sàng, tìm kiếm lai |
| `dnx/rl/` | Double DQN chọn câu hỏi sàng lọc, Q-learning chọn lịch khám lại |
| `dnx/agents/` | Các tác tử và hai luồng |
| `web/api/` | API FastAPI, nhóm `/api/v1` cho luồng phân tích |
| `web/app/` | Mã nguồn giao diện: React, TypeScript, Tailwind, shadcn/ui, three.js |
| `web/static/` | Bản dựng của `web/app`, máy chủ phát từ đây |
| `data/clinical/` | Danh mục thuốc, món ăn, sản phẩm nhà thuốc, luật trích từ hướng dẫn |
| `notebooks/` | Bốn notebook: dữ liệu và mô hình, kho tri thức, hệ tác tử, đánh giá |
| `scripts/` | Nạp dữ liệu, huấn luyện, đánh giá, vẽ hình |
| `tests/` | Kiểm thử |

`data/`, `models/` và `outputs/` phần lớn không đưa vào git.

## Chạy

Từ `src/Project 01`, dùng Python của `.venv` ở gốc repo:

```bash
docker compose up -d
powershell -File scripts/ollama_serve.ps1
python -m uvicorn web.server:app --host 127.0.0.1 --port 8097
```

Mở <http://127.0.0.1:8097>. Mô hình chỉ nạp ở yêu cầu đầu tiên cần đến nó, nên lượt đầu chậm hơn. Khi thiếu bộ nhớ, API trả 503 và trang báo phần đó chưa sẵn sàng.

Cần Neo4j ở cổng 7687, Ollama với `qwen2.5:7b`, mô hình trong `models/` và `src/TieuLuan Final/models/hf`.

## Các trang

| Trang | Việc làm được |
|---|---|
| Trang chủ | Kéo HbA1c xem đường trong máu, mở ba ca mẫu, xem thử thực đơn và mạng tác tử |
| Khám tổng hợp | Nhập hồ sơ hoặc chọn ca mẫu, xem từng tác tử chạy, đọc kết quả: thuốc, nhà thuốc, ăn uống, tự theo dõi, chi phí, lý do, lịch khám |
| Hỏi đáp | Hỏi tiếp về ca đang mở, câu trả lời hiện từng câu, nguồn nằm cạnh câu |
| Sàng lọc nhanh | Trả lời vài câu, không cần xét nghiệm |
| Thử chỉ số | Kéo HbA1c và đường huyết trên mặt nguy cơ 3D, xem yếu tố đẩy mạnh nhất |
| Ảnh võng mạc | Phân cấp ảnh đáy mắt, so ảnh gốc với vùng mô hình chú ý |
| Ăn uống | Thực đơn theo chiều cao, cân nặng; đổi món; tra chỉ số đường huyết của món |
| Sổ đường huyết | Ghi số đo, xem phần trăm trong khoảng, HbA1c ước tính, xuất CSV. Dữ liệu chỉ lưu trên máy người dùng |
| Nhà thuốc | Tìm theo hoạt chất hoặc biệt dược, giá kê khai, giới hạn theo chức năng thận |
| Tác tử, Nhật ký | Hai luồng, phát lại một ca, từng thông điệp giữa các tác tử |
| Đồ thị, Tài liệu | Tìm khái niệm, đường đi giữa hai khái niệm, đoạn trích khớp câu hỏi |
| Dữ liệu, Mô hình | Hồ sơ thật trên không gian ba chiều, kết quả đo của mọi mô hình |

Sửa giao diện: `npm install` rồi `npm run dev` trong `web/app/`, máy chủ API vẫn chạy ở cổng 8097. Dựng lại bản phát: `npm run build`. Cách ghép một trang mới nằm ở `web/app/README.md`.

## Kiểm thử

```bash
python -m pytest tests -q
python web/screenshots.py --check
```

Lệnh thứ hai cần máy chủ đang chạy. Nó mở mọi trang ở bốn cỡ 1440, 1280, 1024 và 390 px, nền sáng và nền tối, rồi ghi lỗi console, tràn ngang, chữ hỏng và tương phản dưới mức AA vào `outputs/metrics/web_check.json`. Bỏ `--check` để chụp thêm ảnh báo cáo.

## Dựng báo cáo

Từ `Report/Project Thi`:

```bash
python scripts/report_tables.py
python build.py
```

Số trong báo cáo lấy từ `outputs/metrics`, đoạn mã trích từ mã nguồn lúc dựng.
