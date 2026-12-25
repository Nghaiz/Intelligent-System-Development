"""Chạy toàn bộ kiểm thử rồi ghi số lượng theo nhóm vào outputs/metrics/tests_summary.json."""
import json
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GROUPS = {"analyze": ("Luồng phân tích", ("analyze", "care")), "chat": ("Luồng hỏi đáp", ("agents", "dialogue", "followup_chat", "real_questions")),
          "critic": ("Kiểm văn bản của Critic", ("textcheck",)), "rules": ("Bộ luật và đồ thị lâm sàng", ("rules", "clinical")),
          "ml": ("Mô hình dự đoán", ("ml",)), "rl": ("Học tăng cường", ("rl",))}

with tempfile.TemporaryDirectory(dir=ROOT / "outputs") as tmp:
    xml = Path(tmp) / "r.xml"
    code = subprocess.run([sys.executable, "-m", "pytest", "tests", "-q", f"--junitxml={xml}"], cwd=ROOT).returncode
    cases = [(c.get("classname").rsplit(".", 1)[-1].removeprefix("test_"), c.find("failure") is None and c.find("error") is None) for c in ET.parse(xml).iter("testcase")]
count = Counter(f for f, _ in cases)
lack = set(count) - {f for _, fs in GROUPS.values() for f in fs}
if lack:
    sys.exit(f"Tệp kiểm thử chưa xếp nhóm: {lack}")
out = {"n": len(cases), "passed": sum(ok for _, ok in cases), "groups": {k: {"label": v, "n": sum(count[f] for f in fs)} for k, (v, fs) in GROUPS.items()}}
(ROOT / "outputs" / "metrics" / "tests_summary.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print(out)
sys.exit(code)
