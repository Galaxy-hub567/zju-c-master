# -*- coding: utf-8 -*-
"""
Compile and execute ALL coding, function, code_blank, and multi-file completion
problems across the 7 newly extracted PTA sets using local TinyCC (tcc.exe).
"""
import json
import os
import re
import subprocess
import tempfile

TCC = r"D:\AntigravityProjects\pta-array-quiz\compiler\tcc\tcc.exe"
DATA = r"D:\AntigravityProjects\zju-c-final-prep\data\new_7_sets.json"

GETS_SHIM = r"""#include <stdio.h>
static char *__pta_gets(char *s) {
    if (!fgets(s, 4096, stdin)) return NULL;
    size_t i = 0;
    while (s[i] && s[i] != '\n' && s[i] != '\r') i++;
    s[i] = '\0';
    return s;
}
#define gets(s) __pta_gets(s)
"""

READSTRING_SHIM = r"""
void ReadString( char s[] ) {
    if (!fgets(s, 1024, stdin)) { s[0] = '\0'; return; }
    int i = 0;
    while (s[i] && s[i] != '\n' && s[i] != '\r') i++;
    s[i] = '\0';
}
"""

def norm_out(s: str) -> str:
    s = s.replace("\r\n", "\n").replace("\r", "\n")
    return "\n".join(line.rstrip(" \t") for line in s.split("\n")).rstrip("\n")

def build_source(set_key: str, p: dict) -> str:
    t = p["type"]
    if t == "coding":
        src = p["referenceCode"]
    elif t == "function":
        jt = p.get("judgeTemplate", "")
        ref = p["referenceCode"]
        # Replace placeholder comment in judgeTemplate
        replaced = False
        for pat in [
            r"/\*\s*你的代码将被嵌在这里\s*\*/",
            r"/\*\s*请在这里填写答案\s*\*/",
            r"/\*\s*您提交的代码将放置在这里\s*\*/",
            r"/\*\s*YOUR_CODE_HERE\s*\*/",
        ]:
            if re.search(pat, jt):
                src = re.sub(pat, lambda _: ref, jt, count=1)
                replaced = True
                break
        if not replaced:
            src = jt + "\n" + ref
        # Provide ReadString implementation if declared as `由裁判实现`
        if "void ReadString(" in src and "void ReadString( char s[] ) {" not in src:
            src += "\n" + READSTRING_SHIM
    elif t == "code_blank":
        if p.get("referenceCode"):
            src = p["referenceCode"]
        else:
            tpl = p["codeTemplate"]
            for i, ans in enumerate(p["answer"], 1):
                tpl = tpl.replace(f"{{{{BLANK_{i}}}}}", ans)
            src = tpl
            # If code_blank is only a function (e.g. HW11 5-1 sum, 5-2 fact), add a simple main driver
            if "main" not in src:
                if "double sum(" in src:
                    src = "#include <stdio.h>\n" + src + '\nint main(void){ printf("%.0f\\n", sum(10)); return 0; }\n'
                elif "double  fact(" in src or "double fact(" in src:
                    src = "#include <stdio.h>\n" + src + '\nint main(void){ printf("%.0f\\n", fact(5)); return 0; }\n'
    else:
        return ""
    if re.search(r"\bgets\s*\(", src):
        src = GETS_SHIM + "\n" + src
    # Fix missing stdlib/string if needed for function templates where user used strncmp etc.
    if "strncmp" in src and "<string.h>" not in src:
        src = "#include <string.h>\n" + src
    return src

def test_compile_run(src: str, stdin_data: str = ""):
    td = tempfile.mkdtemp()
    try:
        cfile = os.path.join(td, "sol.c")
        exe = os.path.join(td, "sol.exe")
        with open(cfile, "w", encoding="utf-8") as f:
            f.write(src)
        cp = subprocess.run([TCC, cfile, "-o", exe], capture_output=True, text=True, timeout=10)
        if cp.returncode != 0:
            return False, "CE", (cp.stderr or cp.stdout)[:300]
        try:
            rp = subprocess.run([exe], input=stdin_data, capture_output=True, text=True, timeout=3)
        except subprocess.TimeoutExpired:
            return False, "TLE", "Timed out (needs stdin or infinite loop)"
        # In C89/TCC, main() without explicit `return 0;` returns printf's char count; accept if stderr is empty and stdout non-empty or rc==0
        if rp.returncode != 0 and (rp.stderr.strip() or not rp.stdout.strip()):
            return False, f"RE({rp.returncode})", rp.stdout + "\n" + rp.stderr
        return True, "OK", rp.stdout
    finally:
        import shutil
        shutil.rmtree(td, ignore_errors=True)

def main():
    d = json.load(open(DATA, encoding="utf-8"))
    passed = 0
    failed = 0
    results_log = []
    for s in d["sets"]:
        sk = s["setKey"]
        for p in s["problems"]:
            if p["type"] not in ("coding", "function", "code_blank"):
                continue
            src = build_source(sk, p)
            samples = p.get("samples", [])
            if samples:
                all_ok = True
                err_msg = ""
                for si, sm in enumerate(samples):
                    exp = sm["output"]
                    if "(空行)" in exp:
                        exp = exp.replace("(空行)", "")
                    ok, st, out = test_compile_run(src, sm["input"] + "\n")
                    if not ok:
                        all_ok = False
                        err_msg = f"sample#{si+1} {st}: {out}"
                        break
                    if norm_out(out) != norm_out(exp):
                        all_ok = False
                        err_msg = f"sample#{si+1} WA: got={norm_out(out)!r} exp={norm_out(exp)!r}"
                        break
                if all_ok:
                    passed += 1
                    results_log.append(f"{sk}-{p['kind']}-{p['num']} ({p['label']} {p['title']}) PASS {len(samples)} sample(s)")
                else:
                    failed += 1
                    print(f"[FAIL] {sk} {p['label']} {p['title']}: {err_msg}")
            else:
                # Compile & smoke run check
                smoke_in = ""
                if sk == "作业08" and p["label"] == "5-1": smoke_in = "3 5\n"
                elif sk == "作业08" and p["label"] == "5-2": smoke_in = "  abccba  \n"
                elif sk == "作业08" and p["label"] == "5-4": smoke_in = "knowledge\n"
                elif sk == "作业12" and p["label"] == "5-1": smoke_in = "2 10\n2 5\n"
                elif sk == "练习09" and p["label"] == "9-6": smoke_in = "3\n"
                elif sk == "练习09" and p["label"] == "9-9": smoke_in = "5 A\n"
                elif sk == "练习09" and p["label"] == "9-10": smoke_in = "4 2\n"
                elif sk == "练习09" and p["label"] == "9-11": smoke_in = "0.5 0.0001\n"
                elif sk == "练习09" and p["label"] == "9-12": smoke_in = "abcdef\n"
                elif sk == "练习09" and p["label"] == "9-13": smoke_in = "5\n1 3 5 7 9\n7\n"
                elif sk == "练习09" and p["label"] == "9-14": smoke_in = "12 18\n"
                elif sk == "练习09" and p["label"] == "9-15": smoke_in = "60\n"
                elif sk == "练习09" and p["label"] == "9-17": smoke_in = "2 4\n"
                elif sk == "练习09" and p["label"] == "9-18": smoke_in = "abcaab#\n"
                elif sk == "练习10" and p["label"] == "9-1": smoke_in = "7\n"
                elif sk == "练习10" and p["label"] == "9-3": smoke_in = "6\n"
                elif sk == "练习10" and p["label"] == "9-4": smoke_in = "5\n"
                elif sk == "练习10" and p["label"] == "9-5": smoke_in = "A\n"
                elif sk == "练习10" and p["label"] == "9-6": smoke_in = "4\n"
                elif sk == "练习10" and p["label"] == "9-7": smoke_in = "17\n"
                elif sk == "练习10" and p["label"] == "9-8": smoke_in = "1 5 S\n0 0 Q\n"
                elif sk == "练习10" and p["label"] == "9-9": smoke_in = "a1b2c3\n"
                elif sk == "练习10" and p["label"] == "9-11": smoke_in = "hello\nworld\n2\n"
                elif sk == "练习10" and p["label"] == "9-14": smoke_in = "program\nr g\n"
                elif sk == "练习10" and p["label"] == "9-15": smoke_in = "12 18\n"
                elif sk == "练习10" and p["label"] == "9-16": smoke_in = "12345\n"
                elif sk == "练习10" and p["label"] == "9-17": smoke_in = "abc\n3\n"
                ok, st, out = test_compile_run(src, smoke_in)
                if ok:
                    passed += 1
                    results_log.append(f"{sk}-{p['kind']}-{p['num']} ({p['label']} {p['title']}) COMPILE+RUN OK -> {norm_out(out)[:45]!r}")
                else:
                    failed += 1
                    print(f"[FAIL-SMOKE] {sk} {p['label']} {p['title']}: {st}: {out}")

    print(f"\n=== CODE VERIFICATION COMPLETE: {passed} PASSED, {failed} FAILED ===")
    for r in results_log[:15]:
        print(" ", r)
    if len(results_log) > 15:
        print(f"  ... ({len(results_log)} total verified)")

if __name__ == "__main__":
    main()
