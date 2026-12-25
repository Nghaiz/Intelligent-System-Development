"""Thẻ của 14 tác tử và đồ thị hai luồng, dùng cho API, giao diện và sơ đồ báo cáo. Công cụ đọc thẳng từ tools.TOOLS."""
from .tools import TOOLS

FLOW_A = [("Supervisor", "Intake", "nhận hồ sơ", False), ("Intake", "Monitor", "sai biên, dừng", False), ("Intake", "Risk", "hồ sơ hợp lệ", False),
          ("Risk", "Retina", "có ảnh", False), ("Risk", "Knowledge", "mô hình và xét nghiệm mâu thuẫn", False), ("Risk", "Treatment", "đã có mức nguy cơ", False),
          ("Retina", "Treatment", "đã chấm ảnh", False), ("Knowledge", "Treatment", "đã có ngưỡng", False), ("Treatment", "RuleGuard", "phương án", False),
          ("RuleGuard", "Treatment", "vi phạm, tối đa 2 vòng", True), ("RuleGuard", "Nutrition", "đã soát", False), ("Nutrition", "Lifestyle", "khẩu phần", False),
          ("Lifestyle", "Pharmacy", "vận động", False), ("Pharmacy", "FollowUp", "danh mục", False), ("FollowUp", "Monitor", "lịch hẹn", False)]


def _a(name, vi, group, role, inputs, outputs, tech, flow, llm=False):
    return {"id": name, "label_vi": vi, "group": group, "role": role, "inputs": inputs, "outputs": outputs, "tech": tech, "llm": llm, "flow": flow}


AGENTS = [
    _a("Supervisor", "Điều phối", "điều phối", "Xác định loại yêu cầu và luồng xử lý.", ["câu hỏi", "hồ sơ", "ảnh"], ["ý định", "chủ đề"],
       "Từ khóa, hỏi LLM khi câu không có từ y tế", ["A", "B"], True),
    _a("Intake", "Tiếp nhận", "lâm sàng", "Kiểm biên, chuẩn hóa hồ sơ, đọc triệu chứng; trong hỏi đáp thì chọn câu hỏi thêm.", ["hồ sơ", "câu hỏi"],
       ["hồ sơ chuẩn hóa", "triệu chứng", "mức theo xét nghiệm"], "Biểu thức chính quy, CKD-EPI 2021, chính sách DQN", ["A", "B"]),
    _a("Risk", "Nguy cơ", "lâm sàng", "Ước lượng xác suất và giải thích; thiếu xét nghiệm thì thêm điểm FINDRISC.", ["hồ sơ chuẩn hóa"],
       ["xác suất", "đóng góp SHAP", "điểm FINDRISC"], "XGBoost hiệu chỉnh isotonic, các mô hình đối chiếu", ["A", "B"]),
    _a("Retina", "Võng mạc", "lâm sàng", "Chấm mức tổn thương võng mạc từ ảnh đáy mắt.", ["ảnh đáy mắt"], ["mức 0 đến 4", "Grad-CAM"], "EfficientNet-B0", ["A", "B"]),
    _a("Knowledge", "Tri thức", "tri thức", "Tìm đoạn văn bản và ngưỡng có nguồn làm bằng chứng.", ["câu hỏi", "thực thể"], ["bằng chứng có trích dẫn"],
       "BM25, e5, đồ thị Neo4j, gộp RRF", ["A", "B"]),
    _a("Treatment", "Phương án", "lâm sàng", "Chọn bậc điều trị theo QĐ 5481 rồi sửa theo vi phạm bị trả về.", ["mức theo xét nghiệm", "thuốc đang dùng", "vi phạm"],
       ["phương án tham khảo", "thuốc cần tránh"], "Lộ trình Hình 2 của QĐ 5481, danh mục thuốc trên Neo4j", ["A"]),
    _a("RuleGuard", "Soát luật", "an toàn", "Kiểm phương án và hồ sơ bằng luật và cạnh an toàn thuốc, có quyền trả lại hoặc khóa thuốc.",
       ["phương án", "hồ sơ", "câu hỏi"], ["vi phạm", "cảnh báo"], "Suy diễn tiến trên rules.json, Cypher trên Neo4j", ["A", "B"]),
    _a("Nutrition", "Dinh dưỡng", "lâm sàng", "Tính năng lượng, lập ba kiểu thực đơn một ngày và gợi ý món thay thế.", ["cân nặng, chiều cao", "món hay ăn"],
       ["khẩu phần", "thực đơn", "món thay thế"], "Công thức QĐ 5481, duyệt tổ hợp món của Viện Dinh dưỡng, cạnh CAN_BE_REPLACED_BY", ["A", "B"]),
    _a("Lifestyle", "Lối sống", "lâm sàng", "Lịch vận động theo khung FITT, lịch tự đo đường huyết, xử trí hạ đường huyết và chăm sóc bàn chân.", ["tuổi, bệnh kèm", "thuốc"], ["FITT", "lịch tự đo", "xử trí hạ đường huyết", "lưu ý"], "Mục 5, phần 6 và phần 10 của QĐ 5481", ["A", "B"]),
    _a("Pharmacy", "Nhà thuốc", "tri thức", "Tra tên, hoạt chất, giá của thuốc trong phương án, thiết bị đo và ước tính chi phí một tháng.", ["phương án đã soát"],
       ["sản phẩm", "thiết bị", "chi phí tháng"], "Nút Product, Device trên Neo4j, giá công bố của Cục Quản lý Dược", ["A", "B"]),
    _a("FollowUp", "Tái khám", "vận hành", "Đề xuất khoảng hẹn; cảnh báo an toàn được rút ngắn lịch.", ["trạng thái nguy cơ", "cảnh báo"], ["khoảng hẹn", "bảng Q"],
       "Q-learning trên MDP mô phỏng", ["A"]),
    _a("Monitor", "Kiểm toán", "vận hành", "Ghi thời gian, trạng thái từng tác tử và ảnh chụp ca.", ["kết quả"], ["bản ghi kiểm toán"], "SQLite, JSONL", ["A", "B"]),
    _a("Advisor", "Soạn trả lời", "tri thức", "Viết phần chắc chắn bằng mã, nhờ LLM chọn câu trong tài liệu cho phần giải thích; câu nào cũng có trích dẫn.", ["bằng chứng", "dữ liệu ca"], ["bản nháp"],
       "Qwen2.5 7B qua Ollama", ["B"], True),
    _a("Critic", "Phản biện", "an toàn", "Kiểm số, trích dẫn, liều thuốc và câu khẳng định bệnh; sai thì trả lại.", ["bản nháp"], ["đạt hoặc lỗi cần sửa"],
       "Kiểm bằng mã", ["B"]),
]


def agents(usage=None):
    usage = usage or {}
    return [{**a, "tools": TOOLS[a["id"]], **usage.get(a["id"], {"calls_total": 0, "avg_ms": None})} for a in AGENTS]


def graphs():
    from .graph import AGENT_NAME, END, GRAPH
    order = list(GRAPH) + [END]
    name = {**AGENT_NAME, END: "Kết thúc"}
    b = {}
    for src, edges in GRAPH.items():
        for _, dst, label in edges:
            key = (name[src], name[dst])
            b.setdefault(key, {"source": key[0], "target": key[1], "labels": [], "back": _back(src, dst, order)})["labels"].append(label)
    edges_b = [{"source": e["source"], "target": e["target"], "label": ", ".join(dict.fromkeys(e["labels"])), "back": e["back"]} for e in b.values()]
    edges_a = [dict(zip(("source", "target", "label", "back"), e)) for e in FLOW_A]
    return {k: {"nodes": list(dict.fromkeys(x for e in es for x in (e["source"], e["target"]))), "edges": es} for k, es in (("A", edges_a), ("B", edges_b))}


BACK_PAIRS = {("risk", "intake"), ("knowledge", "knowledge"), ("critic", "knowledge"), ("critic", "advisor")}


def _back(src, dst, order):
    return (src, dst) in BACK_PAIRS
