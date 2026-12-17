"""Verify ALL 164 lab problems (coding + function + code_blank) with TCC against testpoint 0."""
import json
import re
import subprocess
import tempfile
from pathlib import Path

TCC = r"D:\AntigravityProjects\pta-array-quiz\compiler\tcc\tcc.exe"
BANK = Path(r"D:\AntigravityProjects\zju-c-final-prep\public\data\bank.json")
BASE_TMP = Path(r"D:\AntigravityProjects\zju-c-final-prep\.tmp_verify")
BASE_TMP.mkdir(parents=True, exist_ok=True)

data = json.loads(BANK.read_text(encoding="utf-8"))
qs = data["questions"]

# Also print q-0097 stem to diagnose why TP0 had '-281'
q97 = next(q for q in qs if q["id"] == "q-0097")
print("q-0097 title:", q97["title"], "| stem:", q97["stem"][:220])
print("q-0097 testpoints:", q97["testpoints"])

def sanitize_c(code: str) -> str:
    return (
        code.replace("\u201c", '"').replace("\u201d", '"')
        .replace("\u2018", "'").replace("\u2019", "'")
        .replace("\u00a0", " ")
    )

def run_c(code: str, stdin_data: str = "", timeout_s: float = 2.5):
    with tempfile.TemporaryDirectory(dir=BASE_TMP, ignore_cleanup_errors=True) as td:
        src = Path(td) / "main.c"
        exe = Path(td) / "main.exe"
        src.write_text(sanitize_c(code), encoding="utf-8")
        c = subprocess.run([TCC, str(src), "-o", str(exe)], capture_output=True, text=True, timeout=5)
        if c.returncode != 0:
            return {"ok": False, "stage": "compile", "stderr": (c.stderr or c.stdout)[:300]}
        p = subprocess.Popen([str(exe)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        try:
            out, err = p.communicate(input=stdin_data, timeout=timeout_s)
            return {"ok": True, "rc": p.returncode, "stdout": out}
        except subprocess.TimeoutExpired:
            p.kill()
            try: p.communicate(timeout=1)
            except Exception: pass
            return {"ok": False, "stage": "timeout", "stderr": "timeout"}

tested = passed = 0
failures = []
by_type = {"coding": [0, 0], "function": [0, 0], "code_blank": [0, 0]}

for q in qs:
    t = q["type"]
    if t not in ("coding", "function", "code_blank"):
        continue
    if not q.get("testpoints"):
        continue
    full = ""
    if t == "coding" and q.get("referenceCode"):
        full = q["referenceCode"]
    elif t == "function" and q.get("judgeTemplate") and q.get("referenceCode"):
        jt = q["judgeTemplate"]
        for marker in ("/* YOUR_CODE_HERE */", "/* 你的代码将被嵌在这里 */", "/* 请在这里填写答案 */"):
            if marker in jt:
                full = jt.replace(marker, q["referenceCode"])
                break
    elif t == "code_blank" and q.get("codeTemplate") and isinstance(q.get("answer"), list):
        full = q["codeTemplate"]
        for idx, ans in enumerate(q["answer"], 1):
            full = full.replace(f"{{{{BLANK_{idx}}}}}", str(ans))

    if not full or "main" not in full:
        failures.append((q["id"], q["setKey"], q["label"], t, "no_assembly", ""))
        continue

    tested += 1
    by_type[t][0] += 1
    tp = q["testpoints"][0]
    res = run_c(full, tp.get("input", ""))
    if res["ok"]:
        got = res["stdout"].strip().replace("\r\n", "\n")
        exp = (tp.get("expectedOutput") or "").strip().replace("\r\n", "\n")
        if got == exp or (exp and re.sub(r"\s+", " ", got) == re.sub(r"\s+", " ", exp)):
            passed += 1
            by_type[t][1] += 1
        else:
            failures.append((q["id"], q["setKey"], q["label"], t, "wa", f"got={got[:80]!r} vs exp={exp[:80]!r}"))
    else:
        failures.append((q["id"], q["setKey"], q["label"], t, res["stage"], res["stderr"][:140]))

print(f"\nALL LAB VERIFICATION: {passed}/{tested} PASSED (by type: {by_type})")
for f in failures:
    print("  FAIL:", f)
