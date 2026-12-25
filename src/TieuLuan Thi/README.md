# Tiểu luận cuối kì: Phát triển các hệ thống thông minh

Phần thực hành đi kèm [`tieuluanThi_CT_07_nghiand.pdf`](../../Report/TieuLuan%20Thi/tieuluanThi_CT_07_nghiand.pdf).
Báo cáo gồm chín chương; cuối các chương 2 đến 6 là phần Examination trả lời câu 1-42.

| Notebook | Câu | Nội dung chạy lại |
|---|---|---|
| `notebooks/01_ml_dl_q01_q10.ipynb` | 1-10, 39, 40, 42 | CDC, hồ sơ tiểu đường, lan truyền ngược tính tay, ứng dụng web tiểu đường |
| `notebooks/02_cnn_rnn_q11_q18.ipynb` | 11-18 | tích chập và LSTM tính tay, EuroSAT, FPT, gradient theo độ trễ |
| `notebooks/03_kg_rag_agent_rl_q19_q38.ipynb` | 19-38 | đồ thị y tế trong Neo4j, truy xuất, trợ lý, hội đồng đầu tư, Q-learning, MDP |

`scripts/` chứa mã sinh notebook, hình và các thí nghiệm bổ sung; `outputs/metrics/` chứa số liệu mà báo cáo đọc.
Dữ liệu và mô hình đã huấn luyện nằm ở `data/` và `models/` của `TieuLuan 01`, `TieuLuan 02`, `TieuLuan 03`, `TieuLuan Final`.

Chạy lại notebook 03: tạo `.env` theo `.env.example`, mở Docker, rồi `python "src/TieuLuan Thi/scripts/make_nb03.py"`
(tự khởi động Neo4j và Ollama, xong thì tắt).

Dựng báo cáo: `cd "Report/TieuLuan Thi"` rồi `python build.py --inline`.
