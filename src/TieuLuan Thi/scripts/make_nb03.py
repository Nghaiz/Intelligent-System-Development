"""Soạn và chạy notebook 03 (câu 19-38): python "src/TieuLuan Thi/scripts/make_nb03.py"

Cần Docker (container tlthi-neo4j, tự khởi động) và Ollama có qwen2.5:7b. Mật khẩu Neo4j ở src/TieuLuan Thi/.env.
"""
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import nbformat
from nbclient import NotebookClient
from nbformat.v4 import new_code_cell, new_markdown_cell, new_notebook

HERE = Path(__file__).resolve().parents[1]
OUT = HERE / "notebooks" / "03_kg_rag_agent_rl_q19_q38.ipynb"
cells = []


def md(text):
    cells.append(new_markdown_cell(text.strip()))


def code(text):
    cells.append(new_code_cell(text.strip("\n")))


md("""
# Câu 19-38: đồ thị tri thức, RAG, tác tử, học tăng cường
Chạy lại các ví dụ trong phần Examination của Chương 5 và Chương 6. Đồ thị là đồ thị y tế ở Mục 5.4, nạp vào Neo4j;
bệnh nhân BN01 là hồ sơ giả định.
""")
code("""
import gc, json, sys
from pathlib import Path
import numpy as np, pandas as pd
SRC = Path.cwd().resolve().parents[1]
for p in ("TieuLuan 02", "TieuLuan Final", "TieuLuan Thi/scripts"):
    sys.path.insert(0, str(SRC / p))
pd.set_option("display.max_colwidth", 110)
metric = lambda folder, name: json.loads((SRC / folder / "outputs/metrics" / f"{name}.json").read_text(encoding="utf-8"))
""")
code("""
# Trọng số e5 và bge-reranker lấy từ thư mục mô hình của TieuLuan Final; Qwen2.5-1.5B gọi qua Ollama
import tl2.common as C
W = SRC / "TieuLuan Final/models/hf"
C.hf_path = lambda name: str(W / ("e5-base" if "e5-base" in name else "bge-reranker"))
from tl2.agent import ReActAgent
from tl2.llm import SYSTEM_GROUNDED
from tlf.llm import LLM

class Qwen15:
    # cùng giao diện với LocalLLM của trợ lý: trả (văn bản, số token, giây)
    def __init__(self): self.m = LLM("qwen2.5-1.5b")
    def chat(self, user, system=SYSTEM_GROUNDED, max_new_tokens=320):
        t, sec, n = self.m.timed(user, system, max_new_tokens)
        return t, n, sec

agent = ReActAgent(use_llm=False); agent.llm = Qwen15()
print(len(agent.chunks), "đoạn văn bản |", len(agent.tools), "công cụ")
""")

md("## Câu 19, 20, 21. Nút, cạnh, thuộc tính và bộ ba")
code("""
import ch5_neo4j as N
from tl2.kg_health import build_health_kg
N.container(); drv = N.connect(); kg = build_health_kg()
def cy(q, **kw):
    with drv.session() as s:
        return [dict(r) for r in s.run(q, **kw)]
with drv.session() as s:
    s.run("MATCH (n) DETACH DELETE n").consume()
    first = s.run(N.CYPHER["create"]).consume().counters
    second = s.run(N.CYPHER["create"]).consume().counters
    N.load(s, kg); s.run(N.CYPHER["profile"]).consume()
print("nút", cy("MATCH (n:Entity) RETURN count(n) AS n")[0]["n"], "| cạnh", cy("MATCH (:Entity)-[r]->(:Entity) RETURN count(r) AS n")[0]["n"])
print("nhãn của Metformin:", cy("MATCH (n {id:'Metformin'}) RETURN labels(n) AS l")[0]["l"])
display(pd.DataFrame(cy("MATCH (s)-[p]->(o) WHERE s.id IN ['Metformin','HbA1c_Cao','Ruou_Bia','BN01','Beo_Phi'] RETURN s.id AS s, type(p) AS p, o.id AS o, properties(p) AS thuoc_tinh ORDER BY s, p, o")))
""")

md("## Câu 22. Tạo Patient, Disease, quan hệ, rồi đọc lại")
code("""
print(N.CYPHER["create"])
print("lần 1:", first.nodes_created, "nút,", first.relationships_created, "cạnh | lần 2:", second.nodes_created, "nút")
print(N.CYPHER["read"]); display(pd.DataFrame(cy(N.CYPHER["read"])))
assert (first.nodes_created, first.relationships_created, second.nodes_created) == (2, 1, 0)
""")

md("## Câu 23, 24. Thiết kế đồ thị và duyệt nhiều bước")
code("""
for k in ("design", "warn", "alt"):
    print(N.CYPHER[k]); display(pd.DataFrame(cy(N.CYPHER[k])))
""")

md("## Câu 26, 27. Từ khóa, vector, lai và xếp lại trên cùng câu hỏi")
code("""
hy = agent.rag.first
QS = ["Ngưỡng HbA1c chẩn đoán đái tháo đường là bao nhiêu?", "đường máu cao thì có dấu hiệu gì", "Metformin có gây nhiễm toan lactic không?"]
rows = []
for q in QS:
    for name, r in {"BM25": hy.retrievers[0], "vector": hy.retrievers[1], "lai (RRF)": hy, "lai + xếp lại": agent.rag}.items():
        c, score = r.search(q, 1)[0]
        rows.append({"câu hỏi": q, "cách": name, "đứng đầu": c.text.replace("\\n", " ")[:90], "điểm": round(score, 4)})
display(pd.DataFrame(rows))
""")
code("""
# Hit@1 của năm cách phân mảnh và các bộ truy xuất trên kho tiếng Việt
g = metric("TieuLuan 02", "retrieval_grid")["grid"]
display(pd.DataFrame({k: {m: v["hit@1"] for m, v in r.items() if isinstance(v, dict) and "hit@1" in v} for k, r in g.items()}).T.round(4))
""")

md("## Câu 25, 28. GraphRAG: quan hệ từ Neo4j, đoạn văn từ kho, câu trả lời có trích dẫn")
code("""
print(N.CYPHER["ground"]); display(pd.DataFrame(cy(N.CYPHER["ground"], ids=["Metformin", "Ruou_Bia"])))
q = "Tôi đang uống metformin, tối nay uống bia được không?"
r = agent.run(q)
for i, (src, txt) in enumerate(r["evidence"], 1): print(f"[{i}] {src}: {txt[:150]}")
print("\\nCâu trả lời:", r["answer"][:900]); print("kiểm chứng:", {k: r["verification"].get(k) for k in ("used", "has_citation", "citations_valid", "numeric_faithfulness")})
print("\\nKhông RAG:", agent.llm.chat(q, system="Trả lời bằng tiếng Việt, 2 đến 3 câu.", max_new_tokens=160)[0])
""")

md("## Câu 29, 30, 37. Vết Thought, Action, Observation của trợ lý")
code("""
r = agent.run("Tôi đang uống Metformin 500mg, tối nay đi liên hoan có uống bia và ăn gà rán được không?",
              profile={"age": 52, "gender": "Male", "bmi": 26.5, "HbA1c_level": 7.3, "blood_glucose_level": 138,
                       "hypertension": 0, "heart_disease": 0, "smoking_history": "never"}, synthesize=False)
for t in r["trace"]: print({k: (str(v)[:170]) for k, v in t.items()})
""")
code("""
# trả bộ nhớ GPU trước khi gọi Qwen2.5-7B ở phần sau
import torch
from tl2.retrieval import Embedder, Reranker
drv.close(); Embedder._cache.clear(); Reranker._model = None
del agent, r, hy; gc.collect(); torch.cuda.empty_cache()
from tlf.ch6_llm import open_llm
llm = open_llm("qwen2.5-7b")
""")

md("## Câu 31, 32, 33, 34, 38. Trao đổi thông điệp trong hội đồng ba tác tử\nChạy lại một quyết định của thí nghiệm ở Mục hội đồng tranh luận, bằng cùng hàm `council`.")
code("""
import finance_debate as fd
from tlf.ch6_core import run_to_end
item = next(x for x in fd.items() if x["id"] == "VN30-2026-04-01")
run = run_to_end(fd.council(item), llm)
display(pd.DataFrame([{k: m[k] for k in ("from", "to", "tokens", "content")} for m in run.messages]))
print("vòng", run.result["rounds"], "| quyết định", run.result["answer"], "| thật", f"{100 * item['fwd']:+.1f}%")
""")
code("""
# Biên bản đã lưu của đúng quyết định đó, bản được trích trong báo cáo (Ollama không cho kết quả giống hệt giữa các lần chạy)
path = SRC / "TieuLuan Thi/outputs/metrics/finance_debate_traces.jsonl"
saved = next(d for d in map(json.loads, path.read_text(encoding="utf-8").splitlines()) if d["id"] == "VN30-2026-04-01" and "first" in d)
for m in saved["messages"]: print(m["from"], "|", m["content"][-170:].replace("\\n", " "))
D = metric("TieuLuan Thi", "finance_debate")
display(pd.DataFrame(D["systems"]).T[["hits", "acc", "ret_sig", "tokens", "seconds"]])
print(D["process"]); print(D["pairs"]["single"], D["pairs"]["momentum"])
C = metric("TieuLuan Final", "ch6_compare")["summary"]
display(pd.DataFrame([{"bộ": d, "kiến trúc": a, "độ đúng": v["accuracy"], "token so với ReAct": v.get("tokens_x_s")} for d, x in C.items() for a, v in x.items()]))
""")

md("## Câu 35. Tác tử định giá học bằng Q-learning qua tương tác với thị trường mô phỏng")
code("""
from tlf.ch8_agents import QLearningAgent, RuleBasedAgent
from tlf.ch8_market import MarketConfig
from tlf.ch8_training import evaluate, train
cfg = MarketConfig(); rl = QLearningAgent(seed=12026)   # lượt tham chiếu của Chương 8
steps = []
hist = train(cfg, [rl, RuleBasedAgent()], episodes=5000, seed=2026, on_update=lambda s, a, r, n, done, td: steps.append((s, a, float(r), round(float(td), 2))) if len(steps) < 5 else None)
print("năm bước đầu (trạng thái, hành động, thưởng, sai số TD):", steps)
print("bảng Q:", {s: q.round(2).tolist() for s, q in rl.q.items()}, "| chính sách", rl.policy_string())
assert rl.policy_string() == "0000"
print("thưởng 500 lượt đầu / cuối:", hist["reward"][:500, 0].mean().round(2), hist["reward"][-500:, 0].mean().round(2))
print("đánh giá:", evaluate(cfg, [rl, RuleBasedAgent()], seed=1)["mean"])
""")

md("## Câu 36. Value iteration và Q-learning trên MDP hai trạng thái của cửa hàng")
code("""
import ex8_mdp
P, R = ex8_mdp.shop_mdp()
V, Q, n = ex8_mdp.value_iteration(P, R, 0.9)
print("R =", R.tolist()); print("V* =", V.round(3), "sau", n, "vòng; tính tay 330 và 370"); print("Q* =", Q.round(2).tolist())
print("Q-learning, không biết P và R:", ex8_mdp.q_learning_shop(5000).round(2).tolist())
assert abs(V[0] - 330) < 1e-6 and abs(V[1] - 370) < 1e-6
""")

def ollama_up():
    try:
        return urllib.request.urlopen("http://127.0.0.1:11434/api/version", timeout=3).status == 200
    except OSError:
        return False


own = None
if not ollama_up():                 # chỉ tắt máy chủ do chính script này mở
    own = subprocess.Popen(["pwsh", "-NoProfile", "-File", str(HERE.parent / "TieuLuan Final/scripts/ollama_serve.ps1")],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(60):
        if ollama_up():
            break
        time.sleep(1)

nb = new_notebook(cells=cells, metadata={"kernelspec": {"name": "python3", "display_name": "Python 3 (.venv)", "language": "python"}})
t0 = time.time()
try:
    NotebookClient(nb, timeout=280, kernel_name="python3", resources={"metadata": {"path": str(OUT.parent)}}).execute()
finally:
    nbformat.write(nb, OUT)
    if own:
        subprocess.run(["taskkill", "/PID", str(own.pid), "/T", "/F"], stdout=subprocess.DEVNULL)
    subprocess.run(["docker", "stop", "tlthi-neo4j"], stdout=subprocess.DEVNULL)
print(f"xong {time.time() - t0:.0f}s", sys.executable)
