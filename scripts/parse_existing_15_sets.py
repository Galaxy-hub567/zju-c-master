# -*- coding: utf-8 -*-
"""
Parse ALL 15 existing problem sets (452 problems) from:
  c:/Users/hp/Desktop/PTA复习包（全册校对版）/
combining PTA 原始导出/*.md + 复习 PDF/*.pdf + curated testpoints from pta-array-quiz.
Outputs: D:/AntigravityProjects/zju-c-final-prep/data/existing_15_sets.json
"""
import json
import os
import re
import sys
import fitz

# Reuse proven helpers from pta-array-quiz/scripts/extract_array_bank.py
sys.path.insert(0, r"D:\AntigravityProjects\pta-array-quiz\scripts")
import extract_array_bank as eab

SRC_ROOT = r"c:\Users\hp\Desktop\PTA复习包（全册校对版）"
MD_DIR = os.path.join(SRC_ROOT, "PTA 原始导出")
PDF_DIR = os.path.join(SRC_ROOT, "复习 PDF")
ARRAY_QUIZ_JSON = r"D:\AntigravityProjects\pta-array-quiz\data\questions.json"
OUT_PATH = r"D:\AntigravityProjects\zju-c-final-prep\data\existing_15_sets.json"

SET_SPECS = [
    ("题集1", "题集1.md", "题集1 · 原题与订正.pdf", "2100089594701574144", "C语言入门基础"),
    ("作业01", "作业01.md", "作业01 · 原题与订正.pdf", "2102399192637693952", "数据类型、运算符与表达式"),
    ("练习02", "练习02.md", "练习02 · 原题与订正.pdf", "2102641964279980032", "基础输入输出与算术运算"),
    ("作业02", "作业02.md", "作业02 · 原题与订正.pdf", "2104403784015601664", "分支结构与条件判断"),
    ("练习03", "练习03.md", "练习03 · 原题与订正.pdf", "2104407994677387264", "分支与循环进阶训练"),
    ("作业03", "作业03.md", "作业03 · 原题与订正.pdf", "2110238867707994112", "循环结构与嵌套循环"),
    ("练习04", "练习04.md", "练习04 · 原题与订正.pdf", "2108731984157188096", "循环算法与数值计算"),
    ("作业04", "作业04.md", "作业04 · 原题与订正.pdf", "2112351257968214016", "函数定义、调用与作用域"),
    ("练习05", "练习05.md", "练习05 · 原题与订正.pdf", "2112350494831378432", "函数题专项训练"),
    ("作业05", "作业05.md", "作业05 · 原题与订正.pdf", "2113837075697627136", "数据类型进阶与位/字符处理"),
    ("练习06", "练习06.md", "练习06 · 原题与订正.pdf", "2113837358733455360", "一维数组与字符串基础"),
    ("作业06", "作业06.md", "作业06 · 原题与订正.pdf", "2117419485921951744", "一维数组、排序与查找"),
    ("练习07", "练习07.md", "练习07 · 原题与订正.pdf", "2117414666959474688", "数组与矩阵综合编程"),
    ("作业07", "作业07.md", "作业07 · 原题与订正.pdf", "2122894634207334400", "二维数组、字符串与指针入门"),
    ("练习08", "练习08.md", "练习08 · 原题与订正.pdf", "2122896323694559232", "字符串与二维矩阵函数/编程"),
]

KIND_TO_PREFIX = {
    "判断题": 1,
    "单选题": 2,
    "多选题": 3,
    "填空题": 4,
    "程序填空": 5,
    "函数题": 6,
    "编程题": 7,
}

KIND_ORDER = ["判断题", "单选题", "多选题", "填空题", "程序填空", "函数题", "编程题"]


def classify_full_topic(set_key: str, title: str, stem: str) -> str:
    txt = f"{title}\n{stem}"
    if any(k in txt for k in ["struct ", "结构体", "链表", "typedef struct", "->next"]):
        return "结构体与链表"
    if any(k in txt for k in ["指针", "*p", "**p", "malloc", "calloc", "free(", "(*p)", "char *"]):
        return "指针专题"
    if any(k in txt for k in ["数组", "矩阵", "方阵", "字符串", "字符数组", "strlen", "strcmp", "strcpy", "strcat", "冒泡", "选择法", "二分查找", "gets(", "puts(", "二维"]):
        return "数组与字符串"
    if any(k in txt for k in ["递归", "函数", "形参", "实参", "局部变量", "全局变量", "static ", "宏定义", "#define", "void ", "return "]):
        return "函数与递归"
    if any(k in txt for k in ["for(", "for (", "while(", "while (", "do{", "do {", "switch", "break", "continue", "if(", "if (", "循环", "分支", "素数", "阶乘", "水仙花"]):
        return "分支与循环"
    if set_key in ("作业01", "题集1", "练习02"):
        return "语法基础与表达式"
    if set_key in ("作业02", "作业03", "练习03", "练习04"):
        return "分支与循环"
    if set_key in ("作业04", "练习05"):
        return "函数与递归"
    if set_key in ("作业05",):
        return "语法基础与表达式"
    if set_key in ("作业06", "练习06", "练习07", "练习08"):
        return "数组与字符串"
    if set_key in ("作业07",):
        return "指针专题"
    return "语法基础与表达式"


def parse_code_blank_md(raw_body: str, answers_list):
    """Extract clean intro and codeTemplate with {{BLANK_k}} from MD code_blank rawBody."""
    body = eab.clean_md_prose(raw_body)
    m_code = re.search(r"```c?\n(.*?)```", body, re.S)
    if m_code:
        intro = body[:m_code.start()].strip()
        code = m_code.group(1)
        # Deduplicate if MD repeated the block twice before options
        # Replace `@[](N)` or `____` or blank comment lines with {{BLANK_k}}
        cnt = [0]
        def repl(m):
            cnt[0] += 1
            return f"{{{{BLANK_{cnt[0]}}}}}"
        tpl = re.sub(r"_{3,}|@\[]\(\d+\)|/\*\s*空\s*\d*\s*\*/", repl, code)
        if cnt[0] == 0 and answers_list:
            # Sometimes PTA MD strips input boxes into empty spaces inside code
            tpl = code
        return intro, tpl.strip("\n")
    return body, ""


def extract_images_from_text(text: str):
    imgs = []
    for m in re.finditer(r"!\[[^\]]*\]\(([^)]+)\)", text or ""):
        bn = os.path.basename(m.group(1))
        if bn not in imgs:
            imgs.append(bn)
    return imgs


def main():
    # Load curated array quiz overrides for reuse
    curated_by_key = {}
    if os.path.exists(ARRAY_QUIZ_JSON):
        aq = json.load(open(ARRAY_QUIZ_JSON, encoding="utf-8"))
        for q in aq.get("questions", []):
            for src_str in q.get("sources") or [q.get("source", "")]:
                m = re.match(r"^(\S+)\s*·\s*(\S+)第\s*(\d+)\s*题", src_str)
                if m:
                    curated_by_key[(m.group(1), m.group(2), int(m.group(3)))] = q

    all_sets = []
    total = 0
    missing_ans = []
    missing_exp = []
    missing_ref = []

    for set_key, md_name, pdf_name, pid, subtitle in SET_SPECS:
        md_path = os.path.join(MD_DIR, md_name)
        pdf_path = os.path.join(PDF_DIR, pdf_name)
        md_items = eab.parse_md_file(md_path)
        pdf_items = eab.parse_pdf_knowledge(pdf_path, pdf_name)

        # Sort keys by KIND_ORDER then num
        sorted_keys = sorted(
            md_items.keys(),
            key=lambda k: (KIND_ORDER.index(k[0]) if k[0] in KIND_ORDER else 99, k[1]),
        )

        problems = []
        for (kind, num) in sorted_keys:
            mi = md_items[(kind, num)]
            pi = pdf_items.get((kind, num), {})
            cur = curated_by_key.get((set_key, kind, num))
            qtype = eab.KIND_TO_TYPE[kind]
            label = f"{KIND_TO_PREFIX[kind]}-{num}"

            # If already curated in pta-array-quiz, borrow its cleaned stem/options/codeTemplate/judgeTemplate/testpoints!
            if cur:
                stem = cur.get("stem", "")
                options = cur.get("options", [])
                answer = cur.get("answer")
                explanation = cur.get("explanation", "") or pi.get("explanation", "")
                algorithm = cur.get("algorithm", "") or pi.get("algorithm", "")
                snippet = cur.get("snippet", "") or pi.get("snippet", "")
                ref_code = cur.get("referenceCode", "") or pi.get("referenceCode", "")
                input_spec = cur.get("inputSpec", "")
                output_spec = cur.get("outputSpec", "")
                interface_spec = cur.get("interfaceSpec", "")
                judge_tpl = cur.get("judgeTemplate", "")
                code_tpl = cur.get("codeTemplate", "") or cur.get("compileTemplate", "")
                samples = cur.get("samples", [])
                testpoints = cur.get("testpoints", [])
                imgs = extract_images_from_text(stem + "\n" + "\n".join(o.get("text", "") for o in options))
                entry = {
                    "kind": kind,
                    "type": qtype,
                    "label": label,
                    "num": num,
                    "title": cur.get("title") or mi["title"],
                    "score": cur.get("score") or mi["score"],
                    "stem": stem,
                    "options": options,
                    "answer": answer,
                    "explanation": explanation,
                    "algorithm": algorithm,
                    "snippet": snippet,
                    "edgeTest": pi.get("boundaryNote", ""),
                    "referenceCode": ref_code,
                    "inputSpec": input_spec,
                    "outputSpec": output_spec,
                    "interfaceSpec": interface_spec,
                    "judgeTemplate": judge_tpl,
                    "codeTemplate": code_tpl,
                    "blankCount": len(answer) if isinstance(answer, list) else 0,
                    "samples": samples,
                    "testpoints": testpoints,
                    "images": imgs,
                    "topic": classify_full_topic(set_key, cur.get("title") or mi["title"], stem),
                }
            else:
                # Parse fresh from MD + PDF
                if qtype in ("tf", "single", "multi"):
                    stem, options = eab.parse_choice_or_tf(mi["rawBody"], kind)
                    ans = pi.get("answer", "")
                    if qtype == "multi" and isinstance(ans, str):
                        ans = list(ans)
                    imgs = extract_images_from_text(stem + "\n" + "\n".join(o.get("text", "") for o in options))
                    entry = {
                        "kind": kind,
                        "type": qtype,
                        "label": label,
                        "num": num,
                        "title": mi["title"],
                        "score": mi["score"],
                        "stem": stem,
                        "options": options,
                        "answer": ans,
                        "explanation": pi.get("explanation", ""),
                        "images": imgs,
                        "topic": classify_full_topic(set_key, mi["title"], stem),
                    }
                elif qtype in ("blank", "code_blank"):
                    ans = pi.get("answer", [])
                    if isinstance(ans, str):
                        ans = [ans] if ans else []
                    # Deduplicate MD repeated blocks in fill/code_blank
                    raw_b = mi["rawBody"]
                    paras = [x.strip() for x in re.split(r"\n{2,}", raw_b) if x.strip()]
                    if len(paras) >= 2:
                        half = len(paras) // 2
                        h1 = "\n\n".join(paras[:half])
                        h2 = "\n\n".join(paras[half:])
                        if re.sub(r"[\s`\\]", "", h1) == re.sub(r"[\s`\\]", "", h2):
                            raw_b = h2
                    stem = eab.clean_md_prose(raw_b)
                    intro, tpl = parse_code_blank_md(raw_b, ans) if qtype == "code_blank" else ("", "")
                    imgs = extract_images_from_text(stem)
                    entry = {
                        "kind": kind,
                        "type": qtype,
                        "label": label,
                        "num": num,
                        "title": mi["title"],
                        "score": mi["score"],
                        "stem": stem,
                        "codeTemplate": tpl,
                        "blankCount": len(ans),
                        "answer": ans,
                        "explanation": pi.get("explanation", ""),
                        "referenceCode": pi.get("referenceCode", ""),
                        "images": imgs,
                        "topic": classify_full_topic(set_key, mi["title"], stem),
                    }
                else:
                    # function or coding
                    parsed_cf = eab.parse_coding_or_fn_md(mi["rawBody"], kind)
                    jt = parsed_cf["judgeDisplay"]
                    # Normalize judge placeholder to /* YOUR_CODE_HERE */
                    jt_exec = re.sub(
                        r"/\*\s*(?:你的代码将被嵌在这里|请在这里填写答案|您提交的代码将放置在这里)\s*\*/",
                        "/* YOUR_CODE_HERE */",
                        jt,
                    )
                    imgs = extract_images_from_text(parsed_cf["stem"])
                    entry = {
                        "kind": kind,
                        "type": qtype,
                        "label": label,
                        "num": num,
                        "title": mi["title"],
                        "score": mi["score"],
                        "stem": parsed_cf["stem"],
                        "inputSpec": parsed_cf["inputSpec"],
                        "outputSpec": parsed_cf["outputSpec"],
                        "interfaceSpec": parsed_cf["interfaceSpec"],
                        "judgeTemplate": jt_exec,
                        "samples": parsed_cf["samples"],
                        "referenceCode": pi.get("referenceCode", ""),
                        "explanation": pi.get("explanation", ""),
                        "algorithm": pi.get("algorithm", ""),
                        "snippet": pi.get("snippet", ""),
                        "edgeTest": pi.get("boundaryNote", ""),
                        "images": imgs,
                        "topic": classify_full_topic(set_key, mi["title"], parsed_cf["stem"]),
                    }

            # Track missing fields
            if qtype in ("tf", "single", "multi", "blank", "code_blank") and not entry.get("answer"):
                missing_ans.append(f"{set_key} {kind}#{num}")
            if qtype in ("function", "coding") and not entry.get("referenceCode"):
                missing_ref.append(f"{set_key} {kind}#{num}")
            if not entry.get("explanation") and not entry.get("algorithm"):
                missing_exp.append(f"{set_key} {kind}#{num}")

            problems.append(entry)

        total += len(problems)
        all_sets.append({
            "setKey": set_key,
            "fullTitle": f"ZJU-NWZ-2026秋冬-C程序设计基础-{set_key}",
            "problemSetId": pid,
            "url": f"https://pintia.cn/problem-sets/{pid}/overview",
            "topicSubtitle": subtitle,
            "problems": problems,
        })
        print(f"  {set_key:6s}: {len(problems):3d} problems parsed")

    print(f"\nTOTAL EXISTING 15 SETS: {total}")
    print(f"Missing answers ({len(missing_ans)}): {missing_ans[:20]}")
    print(f"Missing refCode ({len(missing_ref)}): {missing_ref[:20]}")
    print(f"Missing explanation ({len(missing_exp)}): {missing_exp[:20]}")

    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump({"sets": all_sets, "totalProblems": total}, f, ensure_ascii=False, indent=2)
    print(f"Saved: {OUT_PATH}")


if __name__ == "__main__":
    main()
