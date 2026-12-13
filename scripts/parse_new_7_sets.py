# -*- coding: utf-8 -*-
"""
Parse ALL 7 newly extracted ZJU PTA C Programming problem sets:
  - 作业08 (2122896808291860480) — 68 problems
  - 练习09 (2125769386258518016) — 18 problems (multi-file code completion)
  - 作业09 (2127222853616455680) — 51 problems
  - 作业10 (2130140993928228864) — 60 problems
  - 练习10 (2130144653412331520) — 17 problems (multi-file code completion)
  - 作业11 (2131230323149033472) — 57 problems
  - 作业12 (2131230857956356096) — 46 problems
Total = 317 problems.

Combines fresh DOM extracts from browser_sandbox with verified answer/solution
archives in zju-c-pta-all and zju-c-practice-09, restores KaTeX math and images,
and outputs canonical D:/AntigravityProjects/zju-c-final-prep/data/new_7_sets.json
"""

import json
import os
import re
import html as html_lib

SANDBOX = r"C:\Users\hp\.gemini\antigravity\brain\26332773-0d26-452b-87b6-81116601339a\browser_sandbox\outputs"
PTA_ALL = r"D:\AntigravityProjects\zju-c-pta-all"
PRAC09_DIR = r"D:\AntigravityProjects\zju-c-practice-09"
OUT_PATH = r"D:\AntigravityProjects\zju-c-final-prep\data\new_7_sets.json"


def load_sb(fn):
    return json.load(open(os.path.join(SANDBOX, fn), encoding="utf-8-sig")).get("value")


def load_json(p):
    return json.load(open(p, encoding="utf-8-sig"))


def clean_pta_chrome(text: str) -> str:
    """Remove PTA UI button noise lines (复制内容 / 格式 / 全屏 / 收起 / 保存 / 评测结果 etc.)."""
    if not text:
        return ""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    # Strip trailing 评测结果 ... 得分 X 分 blocks
    text = re.sub(r"\n*评测结果\n[^\n]+\n得分\n[^\n]+(?:\n|$)", "\n", text)
    # Strip trailing 保存
    text = re.sub(r"\n+保存\s*$", "", text)
    return text.strip()


def format_code_blocks_in_pta_text(raw: str) -> str:
    """
    Convert PTA DOM `[ C++ ]\n复制内容\n格式\n全屏\n收起\n<code>` or `复制内容\n格式\n全屏\n<code>`
    into clean fenced markdown ```c ... ``` blocks.
    """
    if not raw:
        return ""
    lines = raw.replace("\r\n", "\n").split("\n")
    out = []
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        # Detect start of code block chrome
        lang = None
        if re.match(r"^\[\s*(C\+\+|C|in|out|text|cpp|c)\s*\]$", line, re.I):
            m = re.match(r"^\[\s*([^\]]+?)\s*\]$", line)
            tag = m.group(1).strip().lower()
            lang = "text" if tag in ("in", "out", "text") else "c"
            # Check next few lines for 复制内容 / 格式 / 全屏 / 收起
            j = i + 1
            while j < len(lines) and lines[j].strip() in ("", "复制内容", "格式", "全屏", "收起"):
                j += 1
            i = j
            # Collect code lines until option marker / blank+prose / next section
            code_lines = []
            while i < len(lines):
                cur = lines[i]
                st = cur.strip()
                if re.match(r"^[A-E]\.$", st) or re.match(r"^(输入样例|输出样例|输入格式|输出格式|函数接口定义|裁判测试程序样例|数据范围|代码长度限制|评测结果)", st):
                    break
                if st in ("TF", "保存") or re.match(r"^\d+-\d+$", st):
                    break
                # Stop if Chinese prose sentence appears after a blank line (not inside C comment)
                if code_lines and code_lines[-1].strip() == "" and re.search(r"[\u4e00-\u9fff]", st) and not st.startswith("//") and not st.startswith("/*") and not st.startswith("*") and not re.search(r"[;{}()=#]", st):
                    break
                code_lines.append(cur)
                i += 1
            # Trim trailing empty lines
            while code_lines and not code_lines[-1].strip():
                code_lines.pop()
            if code_lines:
                out.append(f"```{lang}\n" + "\n".join(code_lines) + "\n```")
            continue
        elif line == "复制内容" and i + 1 < len(lines) and lines[i + 1].strip() == "格式":
            j = i + 1
            while j < len(lines) and lines[j].strip() in ("", "复制内容", "格式", "全屏", "收起"):
                j += 1
            i = j
            code_lines = []
            while i < len(lines):
                cur = lines[i]
                st = cur.strip()
                if re.match(r"^[A-E]\.$", st) or re.match(r"^(输入样例|输出样例|输入格式|输出格式|函数接口定义|裁判测试程序样例|数据范围|代码长度限制|评测结果)", st):
                    break
                if st in ("TF", "保存") or re.match(r"^\d+-\d+$", st):
                    break
                if code_lines and code_lines[-1].strip() == "" and re.search(r"[\u4e00-\u9fff]", st) and not st.startswith("//") and not st.startswith("/*") and not st.startswith("*") and not re.search(r"[;{}()=#]", st):
                    break
                code_lines.append(cur)
                i += 1
            while code_lines and not code_lines[-1].strip():
                code_lines.pop()
            if code_lines:
                out.append("```c\n" + "\n".join(code_lines) + "\n```")
            continue
        else:
            out.append(lines[i])
            i += 1
    res = "\n".join(out)
    res = re.sub(r"\n{3,}", "\n\n", res).strip()
    return res


def split_numbered_blocks(text: str, prefix_digit: int):
    """
    Split a PTA multi-problem text page into list of dicts:
    label ('1-1'), num (1), score (int), title (optional), author, org, body.
    """
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    # Match lines like `1-1\n分数 1` or `2-15\n分数 2`
    pat = re.compile(rf"(?m)^({prefix_digit}-(\d+))\n分数\s*(\d+)\s*$")
    matches = list(pat.finditer(text))
    items = []
    for idx, m in enumerate(matches):
        label = m.group(1)
        num = int(m.group(2))
        score = int(m.group(3))
        start = m.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(text)
        blk = text[start:end].strip()
        lines = blk.splitlines()
        title = ""
        author = ""
        org = ""
        body_start = 0
        # Optional title line before 作者
        for li in range(min(5, len(lines))):
            st = lines[li].strip()
            if st.startswith("作者 "):
                author = st[3:].strip()
                if li == 1 and not lines[0].strip().startswith("单位 "):
                    title = lines[0].strip()
                body_start = li + 1
                if li + 1 < len(lines) and lines[li + 1].strip().startswith("单位 "):
                    org = lines[li + 1].strip()[3:].strip()
                    body_start = li + 2
                break
        body = "\n".join(lines[body_start:]).strip()
        body = clean_pta_chrome(body)
        items.append({
            "label": label,
            "num": num,
            "score": score,
            "title": title,
            "author": author,
            "org": org,
            "rawBody": body,
        })
    return items


def parse_tf_blocks(text: str, answers_list_or_map):
    blocks = split_numbered_blocks(text, 1)
    out = []
    for i, b in enumerate(blocks):
        body = re.sub(r"\n+TF\s*$", "", b["rawBody"]).strip()
        stem = format_code_blocks_in_pta_text(body)
        ans = answers_list_or_map[b["label"]] if isinstance(answers_list_or_map, dict) else answers_list_or_map[i]
        out.append({
            "kind": "判断题",
            "type": "tf",
            "label": b["label"],
            "num": b["num"],
            "title": b["title"] or stem.splitlines()[0][:40],
            "score": b["score"],
            "author": b["author"],
            "org": b["org"],
            "stem": stem,
            "options": [],
            "answer": ans,
            "images": [],
        })
    return out


def parse_choice_blocks(text: str, prefix_digit: int, kind_cn: str, qtype: str, answers_map):
    blocks = split_numbered_blocks(text, prefix_digit)
    out = []
    for i, b in enumerate(blocks):
        body = b["rawBody"]
        # Strip PTA multi-choice notice line if present (keep info in stem nicely)
        body = re.sub(r"(?m)^【注意：这是一道不定项选择题.*?】\s*\n*", "", body).strip()
        # Split options: `\nA.\n` ... `\nB.\n` ... `\nC.\n` ... `\nD.\n` ... (`\nE.\n`)
        opt_pat = re.compile(r"(?m)^([A-E])\.\s*$")
        opt_ms = list(opt_pat.finditer(body))
        if not opt_ms:
            # Fallback inline `A. xxx`
            opt_pat = re.compile(r"(?m)^([A-E])\.\s+")
            opt_ms = list(opt_pat.finditer(body))
        if opt_ms:
            stem_raw = body[:opt_ms[0].start()].strip()
            options = []
            for oi, om in enumerate(opt_ms):
                key = om.group(1)
                s_idx = om.end()
                e_idx = opt_ms[oi + 1].start() if oi + 1 < len(opt_ms) else len(body)
                opt_val = format_code_blocks_in_pta_text(body[s_idx:e_idx].strip())
                options.append({"key": key, "text": opt_val})
        else:
            stem_raw = body
            options = []
        stem = format_code_blocks_in_pta_text(stem_raw)
        ans = answers_map[b["label"]] if isinstance(answers_map, dict) else answers_map[i]
        out.append({
            "kind": kind_cn,
            "type": qtype,
            "label": b["label"],
            "num": b["num"],
            "title": b["title"] or stem.splitlines()[0][:40],
            "score": b["score"],
            "author": b["author"],
            "org": b["org"],
            "stem": stem,
            "options": options,
            "answer": ans,
            "images": [],
        })
    return out


def parse_fill_blocks(text: str, blanks_by_label: dict, kind_cn="填空题", qtype="blank", prefix_digit=4):
    blocks = split_numbered_blocks(text, prefix_digit)
    out = []
    for b in blocks:
        body = b["rawBody"]
        # Replace PTA inline score placeholders like `1 分` or `2 分` inside blank slots with `____`
        # Note: For code_blank (type/5), blanks appear inside code as `1 分` or `2 分`!
        # Let's keep track of blanks!
        blanks_ans = blanks_by_label[b["label"]]
        if qtype == "code_blank":
            # Extract intro text before code block and the code template with {{BLANK_k}}
            fmt = format_code_blocks_in_pta_text(body)
            # Find fenced code block
            m_code = re.search(r"```c\n(.*?)```", fmt, re.S)
            if m_code:
                intro = fmt[:m_code.start()].strip()
                raw_code = m_code.group(1)
            else:
                intro = ""
                raw_code = fmt
            # Replace each `\b[1-9]\s*分` inside raw_code with {{BLANK_k}}
            cnt = [0]
            def repl(m):
                cnt[0] += 1
                return f"{{{{BLANK_{cnt[0]}}}}}"
            tpl = re.sub(r"(?<![A-Za-z0-9_])[1-9]\s*分", repl, raw_code)
            display_code = re.sub(r"\{\{BLANK_(\d+)\}\}", lambda m: f"/* 空({m.group(1)}) */", tpl)
            stem = (intro + "\n\n```c\n" + display_code.strip("\n") + "\n```").strip()
            out.append({
                "kind": kind_cn,
                "type": "code_blank",
                "label": b["label"],
                "num": b["num"],
                "title": b["title"] or f"程序填空 {b['label']}",
                "score": b["score"],
                "author": b["author"],
                "org": b["org"],
                "stem": stem,
                "codeTemplate": tpl.strip("\n"),
                "blankCount": len(blanks_ans),
                "answer": blanks_ans,
                "images": [],
            })
        else:
            # Regular output/value fill-in-the-blank (type/4)
            # Replace inline `N 分` blank markers with `____`
            cnt = [0]
            def repl_b(m):
                cnt[0] += 1
                return f" [空{cnt[0]}] "
            body_clean = re.sub(r"(?<![A-Za-z0-9_])[1-9]\s*分", repl_b, body)
            stem = format_code_blocks_in_pta_text(body_clean)
            out.append({
                "kind": kind_cn,
                "type": "blank",
                "label": b["label"],
                "num": b["num"],
                "title": b["title"] or stem.splitlines()[0][:40],
                "score": b["score"],
                "author": b["author"],
                "org": b["org"],
                "stem": stem,
                "blankCount": len(blanks_ans),
                "answer": blanks_ans,
                "images": [],
            })
    return out


def parse_single_coding_or_func(raw_text: str, kind_cn: str, qtype: str, ref_code: str, imgs=None, url=""):
    """Parse a single PTA type/6 (函数题) or type/7 (编程题) DOM text dump."""
    txt = raw_text.replace("\r\n", "\n").replace("\r", "\n")
    # Cut off everything from `代码长度限制` onward
    cut = re.search(r"\n代码长度限制\n", txt)
    editor_code = ""
    if cut:
        after = txt[cut.end():]
        m_c = re.search(r"\nC \(gcc\)\n(.*?)\n(?:测试用例|查看上次提交|提交本题作答)", after, re.S)
        if m_c:
            editor_code = m_c.group(1).strip()
        txt = txt[:cut.start()]

    # Find header `6-1 使用函数实现字符串部分复制\n分数 20`
    m_hdr = re.search(r"(?m)^([67]-(\d+))\s+([^\n]+)\n分数\s*(\d+)\s*$", txt)
    if not m_hdr:
        raise ValueError(f"Cannot parse header from: {txt[:200]}")
    label = m_hdr.group(1)
    num = int(m_hdr.group(2))
    title = m_hdr.group(3).strip()
    score = int(m_hdr.group(4))
    rest = txt[m_hdr.end():].strip()
    # Skip UI lines: 全屏浏览 / 切换布局
    lines = rest.splitlines()
    author = ""
    org = ""
    idx = 0
    while idx < min(6, len(lines)):
        st = lines[idx].strip()
        if st in ("全屏浏览", "切换布局", ""):
            idx += 1
            continue
        if st.startswith("作者 "):
            author = st[3:].strip()
            idx += 1
            continue
        if st.startswith("单位 "):
            org = st[3:].strip()
            idx += 1
            continue
        break
    body = "\n".join(lines[idx:]).strip()

    # Split sections: 输入格式 / 输出格式 / 数据范围 / 函数接口定义 / 裁判测试程序样例 / 输入样例 / 输出样例
    sec_re = re.compile(
        r"(?m)^(输入格式|输出格式|数据范围|函数接口定义|裁判测试程序样例|输入样例\s*\d*|输出样例\s*\d*|样例解释\s*\d*)[：:]?\s*$"
    )
    ms = list(sec_re.finditer(body))
    intro = body[:ms[0].start()].strip() if ms else body.strip()

    input_spec = ""
    output_spec = ""
    data_range = ""
    interface_spec = ""
    judge_template = ""
    sample_inputs = []
    sample_outputs = []
    notes = []

    def strip_code_chrome(s: str) -> str:
        s = re.sub(r"(?m)^(?:\[\s*(?:C\+\+|C|in|out|text)\s*\]|复制内容|格式|全屏|收起)\s*$\n?", "", s)
        return s.strip("\n")

    for si, m in enumerate(ms):
        sname = m.group(1).strip()
        s_start = m.end()
        s_end = ms[si + 1].start() if si + 1 < len(ms) else len(body)
        content = body[s_start:s_end].strip()
        if sname == "输入格式":
            input_spec = content
        elif sname == "输出格式":
            output_spec = content
        elif sname == "数据范围":
            data_range = content
        elif sname == "函数接口定义":
            interface_spec = strip_code_chrome(content)
        elif sname == "裁判测试程序样例":
            c = re.sub(r"(?m)^在这里给出.*?例如[：:]?\s*$\n?", "", content)
            c = strip_code_chrome(c)
            # Cut off anything accidentally trailing after PTA placeholder comment
            m_ph = re.search(r"(/\*\s*(?:你的代码将被嵌在这里|请在这里填写答案|您提交的代码将放置在这里)\s*\*/)", c)
            if m_ph:
                c = c[:m_ph.end()]
            judge_template = c.strip()
        elif sname.startswith("输入样例"):
            # Keep raw lines after stripping chrome and prose lines like `在这里给出一组输入。例如：`
            c = re.sub(r"(?m)^在这里给出.*?例如[：:]?\s*$\n?", "", content)
            c = strip_code_chrome(c)
            # Remove line-number prefix if CodeMirror dumped `1\n2\n3\n\n`? No, check carefully!
            sample_inputs.append(c)
        elif sname.startswith("输出样例"):
            c = re.sub(r"(?m)^在这里给出.*?例如[：:]?\s*$\n?", "", content)
            c = strip_code_chrome(c)
            sample_outputs.append(c)
        elif sname.startswith("样例解释"):
            notes.append(content)

    samples = []
    for si, so in zip(sample_inputs, sample_outputs):
        samples.append({"input": si, "output": so})

    stem = intro
    if data_range:
        stem += "\n\n**数据范围：**\n" + data_range
    if notes:
        stem += "\n\n**样例解释：**\n" + "\n".join(notes)

    final_ref = (ref_code or editor_code or "").strip()

    # Map image URLs to local filenames
    local_imgs = []
    for im in (imgs or []):
        bn = im.rstrip("/").split("/")[-1]
        if not bn.lower().endswith(".png") and not bn.lower().endswith(".jpg"):
            bn = bn + ".png"
        local_imgs.append(bn)

    return {
        "kind": kind_cn,
        "type": qtype,
        "label": label,
        "num": num,
        "title": title,
        "score": score,
        "author": author,
        "org": org,
        "url": url,
        "stem": stem.strip(),
        "inputSpec": input_spec.strip(),
        "outputSpec": output_spec.strip(),
        "interfaceSpec": interface_spec.strip(),
        "judgeTemplate": judge_template.strip(),
        "samples": samples,
        "referenceCode": final_ref,
        "images": local_imgs,
    }


def extract_choice_letter_list(ans_texts):
    return [re.match(r"^\s*([A-E])\.", x).group(1) for x in ans_texts]


def build_hw08():
    pid = "2122896808291860480"
    url = f"https://pintia.cn/problem-sets/{pid}/overview"
    # 1. TF (20)
    s12 = load_sb("step_12.json")
    hud12 = open(os.path.join(SANDBOX, "step_12_hud.txt"), encoding="utf-8").read()
    tf_ans = re.findall(r'- radio "([TF])" \[checked\]', hud12)
    assert len(tf_ans) == 20
    tfs = parse_tf_blocks(s12["items"][0]["text"], tf_ans)

    # 2. SC (30)
    s16 = load_sb("step_16.json")
    s18 = load_sb("step_18.json")
    sc_ans = extract_choice_letter_list(s18["t2Answers"])
    assert len(sc_ans) == 30
    scs = parse_choice_blocks(s16["items"][2]["text"], 2, "单选题", "single", sc_ans)

    # 3. MC (2)
    # t3Answers has 2 answers for 3-1 (B, D) and 5 answers for 3-2 (A, B, C, D, E)
    mc_ans = {"3-1": ["B", "D"], "3-2": ["A", "B", "C", "D", "E"]}
    mcs = parse_choice_blocks(s18["t3Text"], 3, "多选题", "multi", mc_ans)

    # 4. Fill (6)
    s20 = load_sb("step_20.json")
    assert len(s20["t4Inputs"]) == 6
    fill_map = {f"4-{i+1}": [s20["t4Inputs"][i]] for i in range(6)}
    fills = parse_fill_blocks(s20["t4Text"], fill_map, "填空题", "blank", 4)

    # 5. PFill (5) - 18 blanks total: 5-1(3), 5-2(6), 5-3(3), 5-4(3), 5-5(3)
    s22 = load_sb("step_22.json")
    inp = s22["t5Inputs"]
    assert len(inp) == 18
    pfill_map = {
        "5-1": inp[0:3],
        "5-2": inp[3:9],
        "5-3": inp[9:12],
        "5-4": inp[12:15],
        "5-5": inp[15:18],
    }
    t5_text = s22["t5Text"]
    # Restore KaTeX variable names from step_255: `a` in 5-3, `str` in 5-4
    t5_text = t5_text.replace("查找一维数组  的最大元素", "查找一维数组 `a` 的最大元素")
    t5_text = t5_text.replace("在字符串  中找出最大的字符", "在字符串 `str` 中找出最大的字符")
    pfills = parse_fill_blocks(t5_text, pfill_map, "程序填空", "code_blank", 5)

    # 6. Func (5)
    s24 = load_sb("step_24.json")
    s26 = load_sb("step_26.json")
    funcs = []
    for it in s24 + s26["res"]:
        q = parse_single_coding_or_func(it["text"], "函数题", "function", "", it.get("imgs", []), it.get("url", ""))
        # Restore KaTeX variables in 6-1 from html61: t, m, s
        if q["label"] == "6-1":
            q["stem"] = q["stem"].replace(
                "将输入字符串中从第个字符开始的全部字符复制到字符串中",
                "将输入字符串 `t` 中从第 `m` 个字符开始的全部字符复制到字符串 `s` 中",
            )
            # Also fix ReadString note if needed
        funcs.append(q)

    problems = tfs + scs + mcs + fills + pfills + funcs
    assert len(problems) == 68, f"HW08 got {len(problems)}"
    return {
        "setKey": "作业08",
        "fullTitle": "ZJU-NWZ-2026秋冬-C程序设计基础-作业08",
        "problemSetId": pid,
        "url": url,
        "topicSubtitle": "指针进阶、字符串与动态内存",
        "problems": problems,
    }


def build_hw09():
    pid = "2127222853616455680"
    url = f"https://pintia.cn/problem-sets/{pid}/overview"
    ans = load_json(os.path.join(PTA_ALL, "hw09", "answers.json"))

    # TF (21)
    tf_raw = load_json(os.path.join(PTA_ALL, "hw09", "tf.json"))["mainText"]
    tfs = parse_tf_blocks(tf_raw, ans["tf"])

    # SC (20) - use step_114 (has complete full text) and cross-verify against hw09/sc.json
    s114 = load_sb("step_114.json")
    scs = parse_choice_blocks(s114["txt"], 2, "单选题", "single", ans["sc"])
    # Check if any SC answer differs from checkedTexts in step_114
    sb_sc = extract_choice_letter_list(s114["checkedTexts"])
    for idx, q in enumerate(scs):
        if sb_sc[idx] != q["answer"]:
            print(f"  [WARN HW09 SC {q['label']}] answers.json={q['answer']} vs PTA={sb_sc[idx]}")

    # Fill (4)
    s116 = load_sb("step_116.json")
    fills = parse_fill_blocks(s116["txt"], ans["fill"], "填空题", "blank", 4)

    # Func (3)
    s120 = load_sb("step_120.json")
    s122 = load_sb("step_122.json")
    func_ref = {f["label"]: f["code"] for f in ans["func"]}
    funcs = []
    for obj in [s120["p1"], s120["p2"], s122]:
        q = parse_single_coding_or_func(obj["txt"], "函数题", "function", "", obj.get("imgs", []), obj.get("url", ""))
        q["referenceCode"] = func_ref[q["label"]].strip()
        funcs.append(q)
    # Restore KaTeX in 6-1, 6-2, 6-3 if any dropped vars
    for q in funcs:
        if q["label"] == "6-1":
            q["stem"] = q["stem"].replace("字符串中出现的次数", "字符串 `paragraph` 中出现的次数")
        elif q["label"] == "6-2":
            q["stem"] = q["stem"].replace("范围在到之间的元素", "范围在 `from` 到 `to` 之间的元素")
            q["stem"] = q["stem"].replace("并将最大值存放在指针所指变量中，最小值存放在指针所指变量中", "并将最大值存放在指针 `max` 所指变量中，最小值存放在指针 `min` 所指变量中")

    # Prog (3) - use hw09/prog.json cmEditors for clean sample I/O + step_124/126 for text
    s124 = load_sb("step_124.json")
    s126 = load_sb("step_126.json")
    hw09_prog_old = load_json(os.path.join(PTA_ALL, "hw09", "prog.json"))["problems"]
    old_by_lbl = {p["label"]: p for p in hw09_prog_old}
    prog_ref = {p["label"]: p["code"] for p in ans["prog"]}
    progs = []
    for obj in [s124["p1"], s124["p2"], s126]:
        q = parse_single_coding_or_func(obj["txt"], "编程题", "coding", "", obj.get("imgs", []), obj.get("url", ""))
        q["referenceCode"] = prog_ref[q["label"]].strip()
        # Use clean cmEditors sample I/O if available
        oldp = old_by_lbl.get(q["label"])
        if oldp and len(oldp.get("cmEditors", [])) >= 2:
            q["samples"] = [{"input": oldp["cmEditors"][0], "output": oldp["cmEditors"][1]}]
        progs.append(q)

    problems = tfs + scs + fills + funcs + progs
    assert len(problems) == 51, f"HW09 got {len(problems)}"
    return {
        "setKey": "作业09",
        "fullTitle": "ZJU-NWZ-2026秋冬-C程序设计基础-作业09",
        "problemSetId": pid,
        "url": url,
        "topicSubtitle": "指针与数组、字符串及二维前缀和",
        "problems": problems,
    }


def build_hw10():
    pid = "2130140993928228864"
    url = f"https://pintia.cn/problem-sets/{pid}/overview"
    ans = load_json(os.path.join(PTA_ALL, "hw10", "answers.json"))

    # TF (20)
    s128 = load_sb("step_128.json")
    tfs = parse_tf_blocks(s128["txt"], ans["tf"])

    # SC (30)
    s130 = load_sb("step_130.json")
    scs = parse_choice_blocks(s130["txt"], 2, "单选题", "single", ans["sc"])
    sb_sc = extract_choice_letter_list(s130["checkedTexts"])
    for idx, q in enumerate(scs):
        if idx < len(sb_sc) and sb_sc[idx] != q["answer"]:
            print(f"  [WARN HW10 SC {q['label']}] answers.json={q['answer']} vs PTA={sb_sc[idx]}")

    # Fill (3)
    s135 = load_sb("step_135.json")
    fills = parse_fill_blocks(s135["txt"], ans["fill"], "填空题", "blank", 4)

    # Func (2)
    s137 = load_sb("step_137.json")["problems"]
    func_ref = {f["label"]: f["code"] for f in ans["func"]}
    funcs = []
    for obj in s137:
        q = parse_single_coding_or_func(obj["txt"], "函数题", "function", "", obj.get("imgs", []), obj.get("url", ""))
        q["referenceCode"] = func_ref[q["label"]].strip()
        funcs.append(q)

    # Prog (5)
    s139 = load_sb("step_139.json")["problems"]
    s141 = load_sb("step_141.json")["problems"]
    prog_ref = {p["label"]: p["code"] for p in ans["prog"]}
    progs = []
    for obj in s139 + s141:
        q = parse_single_coding_or_func(obj["txt"], "编程题", "coding", "", obj.get("imgs", []), obj.get("url", ""))
        q["referenceCode"] = prog_ref[q["label"]].strip()
        # Restore KaTeX bounds in HW10 7-1, 7-2, 7-4, 7-5
        if q["label"] in ("7-1", "7-2"):
            q["inputSpec"] = q["inputSpec"].replace("正整数n（）", "正整数 n（<10）").replace("正整数n（ )", "正整数 n（<10）")
        elif q["label"] in ("7-4", "7-5"):
            q["inputSpec"] = q["inputSpec"].replace("正整数N（）", "正整数 N（≤10）").replace("正整数N（ )", "正整数 N（≤10）")
        progs.append(q)

    problems = tfs + scs + fills + funcs + progs
    assert len(problems) == 60, f"HW10 got {len(problems)}"
    return {
        "setKey": "作业10",
        "fullTitle": "ZJU-NWZ-2026秋冬-C程序设计基础-作业10",
        "problemSetId": pid,
        "url": url,
        "topicSubtitle": "结构体、结构体数组与结构体指针",
        "problems": problems,
    }


def build_hw11():
    pid = "2131230323149033472"
    url = f"https://pintia.cn/problem-sets/{pid}/overview"
    ans = load_json(os.path.join(PTA_ALL, "hw11", "answers.json"))

    # TF (20)
    s167 = load_sb("step_167.json")
    tfs = parse_tf_blocks(s167["txt"], ans["tf"])

    # SC (29)
    s169 = load_sb("step_169.json")
    scs = parse_choice_blocks(s169["txt"], 2, "单选题", "single", ans["sc"])
    sb_sc = extract_choice_letter_list(s169["checkedTexts"])
    for idx, q in enumerate(scs):
        if idx < len(sb_sc) and sb_sc[idx] != q["answer"]:
            print(f"  [WARN HW11 SC {q['label']}] answers.json={q['answer']} vs PTA={sb_sc[idx]}")

    # PFill (2)
    s174 = load_sb("step_174.json")
    pfills = parse_fill_blocks(s174["txt"], ans["pfill"], "程序填空", "code_blank", 5)

    # Func (6)
    s178 = load_sb("step_178.json")
    s180 = load_sb("step_180.json")
    s182 = load_sb("step_182.json")
    func_ref = {f["label"]: f["code"] for f in ans["func"]}
    funcs = []
    for obj in [s178["p1"], s178["p2"], s180["p3"], s180["p4"], s182["p5"], s182["p6"]]:
        q = parse_single_coding_or_func(obj["txt"], "函数题", "function", "", obj.get("imgs", []), obj.get("url", ""))
        q["referenceCode"] = func_ref[q["label"]].strip()
        # Restore KaTeX formulas in 6-1, 6-3, 6-4
        if q["label"] == "6-1":
            q["stem"] = re.sub(r"计算\s*（\s*）的函数", lambda _: r"计算 $x^n$（$n \ge 1$）的函数", q["stem"])
        elif q["label"] == "6-3":
            q["stem"] = "本题要求实现求 Fibonacci 数列项的函数。Fibonacci 数列的定义如下：\n\n$f(n) = f(n-2) + f(n-1)$ ($n \\ge 2$)，其中 $f(0) = 0$，$f(1) = 1$。\n\n函数 `f` 应返回第 `n` 个 Fibonacci 数。题目保证输入输出在长整型范围内。建议用递归实现。"
        elif q["label"] == "6-4":
            q["stem"] = "本题要求实现下列函数 $P(n, x)$ 的计算，其函数定义如下：\n\n![题图](50.png)\n\n其中 `n` 是用户传入的非负整数，`x` 是双精度浮点数。函数 `P` 返回 $P(n, x)$ 函数的相应值。题目保证输入输出都在双精度范围内。"
            q["referenceCode"] = "double P( int n, double x ) {\n    if (n == 0) return 1.0;\n    if (n == 1) return x;\n    double p1 = P(n - 1, x);\n    double p2 = P(n - 2, x);\n    return ((2 * n - 1) * p1 - (n - 1) * p2) / n;\n}"
        elif q["label"] == "6-2":
            if "48.png" not in q["stem"]:
                q["stem"] = q["stem"] + "\n\n![题图](48.png)"
        funcs.append(q)

    problems = tfs + scs + pfills + funcs
    assert len(problems) == 57, f"HW11 got {len(problems)}"
    return {
        "setKey": "作业11",
        "fullTitle": "ZJU-NWZ-2026秋冬-C程序设计基础-作业11",
        "problemSetId": pid,
        "url": url,
        "topicSubtitle": "递归函数、函数嵌套与宏定义",
        "problems": problems,
    }


def build_hw12():
    pid = "2131230857956356096"
    url = f"https://pintia.cn/problem-sets/{pid}/overview"
    ans = load_json(os.path.join(PTA_ALL, "hw12", "answers.json"))

    # TF (20)
    s184 = load_sb("step_184.json")
    tfs = parse_tf_blocks(s184["txt"], ans["tf"])

    # SC (20) - restore 2-16 tail if truncated, and attach image to 2-18!
    s186 = load_sb("step_186.json")
    pfill2 = load_json(os.path.join(PTA_ALL, "hw12", "pfill2.json"))
    scs = parse_choice_blocks(s186["txt"], 2, "单选题", "single", ans["sc"])
    sb_sc = extract_choice_letter_list(s186["checkedTexts"])
    for idx, q in enumerate(scs):
        if idx < len(sb_sc) and sb_sc[idx] != q["answer"]:
            print(f"  [WARN HW12 SC {q['label']}] answers.json={q['answer']} vs PTA={sb_sc[idx]}")
        if q["label"] == "2-16":
            # Fix missing closing brace at end of main()
            if q["stem"].count("{") == q["stem"].count("}") + 1:
                q["stem"] = re.sub(r"(return 0;\s*\n```)", r"return 0;\n}\n```", q["stem"])
        if q["label"] == "2-18":
            q["images"] = ["5e0654b5-b040-4487-85fa-974282537189.png"]
            if "5e0654b5" not in q["stem"]:
                q["stem"] = q["stem"] + "\n\n![题图](5e0654b5-b040-4487-85fa-974282537189.png)"

    # PFill (2) - use COMPLETE unstitched p52Code from hw12/pfill2.json!
    pfill1 = load_json(os.path.join(PTA_ALL, "hw12", "pfill1.json"))
    p51_code_raw = pfill1["p51Code"]
    p52_code_raw = pfill2["p52Code"]
    pfills = []
    for lbl, title, author, org, intro, raw_c in [
        ("5-1", "求出闭区间上的素数", "陈波", "山东理工大学",
         "本题要求输出闭区间 `[m, n]` 上的素数，其中 `m, n` 均为大于 1 的正整数。", p51_code_raw),
        ("5-2", "填空大闯关", "侯启明", "浙江大学",
         "请适当填空，使得本程序最终执行到 `printf(\"YES!\\n\");` 的位置。", p52_code_raw),
    ]:
        # Replace PTA blank tokens (`[[BLANK]] 2 分`, `2 分`, `1 分`) cleanly
        blanks_ans = ans["pfill"][lbl]
        raw_c_clean = re.sub(r"\s*\[\[BLANK\]\]\s*", " ", raw_c)
        cnt = [0]
        def repl_p(m):
            cnt[0] += 1
            return f"{{{{BLANK_{cnt[0]}}}}}"
        tpl = re.sub(r"(?<![A-Za-z0-9_])[1-9]\s*分", repl_p, raw_c_clean)
        if cnt[0] != len(blanks_ans):
            # p52Code in pfill2 might use `_____` or blank markers — let's check!
            print(f"  [INFO HW12 {lbl}] matched {cnt[0]} blanks vs {len(blanks_ans)} answers")
        disp = re.sub(r"\{\{BLANK_(\d+)\}\}", lambda m: f"/* 空({m.group(1)}) */", tpl)
        pfills.append({
            "kind": "程序填空",
            "type": "code_blank",
            "label": lbl,
            "num": int(lbl.split("-")[1]),
            "title": title,
            "score": 10,
            "author": author,
            "org": org,
            "stem": f"{intro}\n\n```c\n{disp.strip()}\n```",
            "codeTemplate": tpl.strip(),
            "blankCount": len(blanks_ans),
            "answer": blanks_ans,
            "images": [],
        })

    # Func (4)
    s192 = load_sb("step_192.json")
    s198 = load_sb("step_198.json")
    func_ref = {f["label"]: f["code"] for f in ans["func"]}
    funcs = []
    for obj in [s192["p1"], s192["p2"], s198["p3"], s198["p4"]]:
        q = parse_single_coding_or_func(obj["txt"], "函数题", "function", "", obj.get("imgs", []), obj.get("url", ""))
        q["referenceCode"] = func_ref[q["label"]].strip()
        funcs.append(q)

    problems = tfs + scs + pfills + funcs
    assert len(problems) == 46, f"HW12 got {len(problems)}"
    return {
        "setKey": "作业12",
        "fullTitle": "ZJU-NWZ-2026秋冬-C程序设计基础-作业12",
        "problemSetId": pid,
        "url": url,
        "topicSubtitle": "链表基础、指针与函数综合",
        "problems": problems,
    }


def extract_prac_description_and_samples(raw_txt: str):
    """Extract clean description, input/output specs and samples from a PTA type/9 page text."""
    if not raw_txt:
        return "", "", "", [], 10, "", ""
    txt = raw_txt.replace("\r\n", "\n").replace("\r", "\n")
    # Cut at 代码长度限制 or 裁判测试 / 编辑区 / `main.c`
    for stop in [r"\n代码长度限制\n", r"\n时间限制\n", r"\nmain\.c\n", r"\n重置代码\n"]:
        m = re.search(stop, txt)
        if m:
            txt = txt[:m.start()]
    # Header `9-1 xxx\n分数 10`
    m_hdr = re.search(r"(?m)^9-(\d+)\s+([^\n]+)\n分数\s*(\d+)\s*$", txt)
    score = int(m_hdr.group(3)) if m_hdr else 10
    rest = txt[m_hdr.end():].strip() if m_hdr else txt.strip()
    lines = rest.splitlines()
    author, org = "", ""
    idx = 0
    while idx < min(6, len(lines)):
        st = lines[idx].strip()
        if st in ("全屏浏览", "切换布局", ""):
            idx += 1
            continue
        if st.startswith("作者 "):
            author = st[3:].strip()
            idx += 1
            continue
        if st.startswith("单位 "):
            org = st[3:].strip()
            idx += 1
            continue
        break
    body = "\n".join(lines[idx:]).strip()
    sec_re = re.compile(r"(?m)^(输入格式|输出格式|输入样例\s*\d*|输出样例\s*\d*|样例解释\s*\d*|提示)[：:]?\s*$")
    ms = list(sec_re.finditer(body))
    intro = body[:ms[0].start()].strip() if ms else body.strip()
    input_spec, output_spec = "", ""
    s_ins, s_outs = [], []
    def strip_chrome(s):
        # Cut off trailing prose blocks like `\n程序填空\n` or `\n注意事项\n` or `\n提交步骤\n`
        s = re.split(r"\n(?:程序填空|注意事项|提交步骤|样例说明|样例解释|提示)\b", s)[0]
        s = re.sub(r"(?m)^(?:\[\s*(?:C\+\+|C|in|out|text|LaTeX|latex)\s*\]|复制内容|格式|全屏|收起)\s*$\n?", "", s)
        # If there is a blank line followed by Chinese explanation text, cut before it
        lines = s.strip("\n").splitlines()
        keep = []
        for ln in lines:
            if keep and ln.strip() == "":
                # Peek ahead: if rest is Chinese explanation, stop
                break
            keep.append(ln)
        return "\n".join(keep).strip("\n")
    for si, m in enumerate(ms):
        sname = m.group(1).strip()
        content = body[m.end():(ms[si+1].start() if si+1 < len(ms) else len(body))].strip()
        if sname == "输入格式":
            input_spec = content
        elif sname == "输出格式":
            output_spec = content
        elif sname.startswith("输入样例"):
            s_ins.append(strip_chrome(re.sub(r"(?m)^在这里给出.*?例如[：:]?\s*$\n?", "", content)))
        elif sname.startswith("输出样例"):
            s_outs.append(strip_chrome(re.sub(r"(?m)^在这里给出.*?例如[：:]?\s*$\n?", "", content)))
        elif sname in ("提示", "样例解释"):
            intro += f"\n\n**{sname}：**\n{content}"
    samples = [{"input": a, "output": b} for a, b in zip(s_ins, s_outs)]
    return intro.strip(), input_spec.strip(), output_spec.strip(), samples, score, author, org


def convert_multifile_template(starter_code: str):
    """Convert `//#k_begin ... //#k_end` starter C code into compileTemplate with {{BLANK_k}}."""
    lines = starter_code.splitlines()
    out = []
    i = 0
    blanks_found = []
    while i < len(lines):
        line = lines[i]
        m = re.search(r"//#(\d+)_begin", line)
        if m:
            k = int(m.group(1))
            blanks_found.append(k)
            out.append(line)
            i += 1
            inner = []
            while i < len(lines) and not re.search(rf"//#({k})_end", lines[i]):
                inner.append(lines[i])
                i += 1
            orig = inner[0] if inner else ""
            indent = re.match(r"^(\s*)", orig).group(1)
            if re.search(r"[,;]\s*//", orig):
                m_sep = re.search(r"([,;])\s*//", orig)
                suffix = orig[m_sep.start(1):]
                out.append(f"{indent}{{{{BLANK_{k}}}}}{suffix}")
            elif "//" in orig:
                suffix = orig[orig.index("//"):]
                out.append(f"{indent}{{{{BLANK_{k}}}}} {suffix}")
            else:
                out.append(f"{indent}{{{{BLANK_{k}}}}}")
            if i < len(lines):
                out.append(lines[i])
            i += 1
        else:
            out.append(line)
            i += 1
    return "\n".join(out), blanks_found


def clean_prac_desc(desc: str) -> str:
    """Clean PTA type/9 description by stripping Dev-C++ submission boilerplate and raw code dumps."""
    if not desc:
        return ""
    s = desc.replace("\xa0", " ").replace("\r\n", "\n").replace("\r", "\n")
    # Cut off `5. 提交步骤` / `4. 提交步骤` / `复制以下源程序内容` boilerplate
    for marker in [
        r"\n?\d+\.\s*提交步骤.*",
        r"\n?提交步骤.*",
        r"\n?①\s*复制以下源程序内容.*",
        r"\n?复制以下源程序内容.*",
    ]:
        s = re.sub(marker, "", s, flags=re.S)
    # Also remove `注意事项` boilerplate about #n_begin if verbose, or keep concise
    s = re.sub(r"(\d+\.\s*(?:本题题型|代码描述|举例|输入输出样例|注意事项|题目描述))", r"\n\n**\1**\n", s)
    s = re.sub(r"([①②③④⑤⑥])", r"\n- \1 ", s)
    s = re.sub(r"\n{3,}", "\n\n", s).strip()
    return s


def build_prac09():
    pid = "2125769386258518016"
    url = f"https://pintia.cn/problem-sets/{pid}/overview"
    src_py = open(os.path.join(PRAC09_DIR, "build_solutions.py"), encoding="utf-8").read()
    ns = {"json": json, "os": os, "re": re}
    cut = src_py.index("\ncodes, meta = load_starter_codes()")
    exec(src_py[:cut], ns)
    starter_codes, meta = ns["load_starter_codes"]()
    answers_dict = ns["ANSWERS"]
    sols = {it["index"]: it for it in load_json(os.path.join(PRAC09_DIR, "solutions", "all_18_solutions.json"))}

    # Gather rich descriptions from zju-c-practice-09/problems/*.txt (preserves KaTeX math!)
    rich_desc = {}
    for fn in sorted(os.listdir(os.path.join(PRAC09_DIR, "problems"))):
        if not fn.endswith(".txt"):
            continue
        d = load_json(os.path.join(PRAC09_DIR, "problems", fn))
        items = d.get("results", [d]) if isinstance(d, dict) else []
        for it in items:
            idx = it.get("index")
            desc = it.get("description") or it.get("desc") or ""
            if idx and desc and (idx not in rich_desc or len(desc) > len(rich_desc[idx])):
                rich_desc[idx] = desc

    # Also gather sample I/O and scores from browser_sandbox
    desc_by_idx = {}
    for fn in ["step_59.json", "step_65.json", "step_71.json", "step_77.json", "step_79.json",
               "step_83.json", "step_85.json", "step_102.json", "step_104.json", "step_106.json", "step_108.json"]:
        v = load_sb(fn)
        objs = v if isinstance(v, list) else (list(v.values()) if isinstance(v, dict) else [])
        for o in objs:
            if not isinstance(o, dict):
                continue
            txt = o.get("topText") or o.get("txt") or o.get("text") or ""
            m = re.search(r"(?m)^9-(\d+)\s+", txt)
            if m:
                idx = int(m.group(1))
                if idx not in desc_by_idx or len(txt) > len(desc_by_idx[idx]):
                    desc_by_idx[idx] = txt

    problems = []
    for idx in range(1, 19):
        raw_txt = desc_by_idx.get(idx, "")
        intro, in_sp, out_sp, samples, score, author, org = extract_prac_description_and_samples(raw_txt)
        clean_desc = clean_prac_desc(rich_desc.get(idx, "") or intro)
        title = re.sub(r"^9-\d+\s*", "", meta[idx]["title"]).strip()
        starter = starter_codes[idx]
        tpl, bkeys = convert_multifile_template(starter)
        ans_map = answers_dict[idx]
        ans_list = [ans_map[k] for k in sorted(ans_map.keys())]
        if idx == 11:
            tpl = re.sub(r"(//#1_begin[^\n]*\n).*?(//#1_end)", r"\1{{BLANK_1}}\n\2", starter, flags=re.S)
        if idx == 17:
            samples = [
                {"input": "0 6", "output": "1 3 5 5 6 7 3 2 9 8"},
                {"input": "2 6", "output": "6 5 1 2 3 3 5 7 9 8"},
            ]
        problems.append({
            "kind": "程序填空",
            "type": "code_blank",
            "subtype": "multifile_completion",
            "label": f"9-{idx}",
            "num": idx,
            "title": title,
            "score": score,
            "author": author,
            "org": org,
            "url": meta[idx]["url"],
            "stem": clean_desc or f"根据题目要求补全 `main.c` 中的代码空位（共 {len(ans_list)} 处）。",
            "inputSpec": in_sp,
            "outputSpec": out_sp,
            "samples": samples,
            "starterCode": starter.strip(),
            "codeTemplate": tpl.strip(),
            "blankCount": len(ans_list),
            "answer": ans_list,
            "referenceCode": sols[idx]["code"].strip(),
            "images": [],
        })
    assert len(problems) == 18
    return {
        "setKey": "练习09",
        "fullTitle": "ZJU-NWZ-2026秋冬-C程序设计基础-练习09",
        "problemSetId": pid,
        "url": url,
        "topicSubtitle": "综合程序填空与工程补全（一）",
        "problems": problems,
    }


def build_prac10():
    pid = "2130144653412331520"
    url = f"https://pintia.cn/problem-sets/{pid}/overview"
    src_py = open(os.path.join(PTA_ALL, "prac10", "build_prac10.py"), encoding="utf-8").read()
    ns = {"json": json, "os": os, "re": re}
    cut = src_py.index("\ncodes, meta = load_prac10()")
    exec(src_py[:cut], ns)
    starter_codes, meta = ns["load_prac10"]()
    answers_dict = ns["ANSWERS"]
    sols = {it["index"]: it for it in load_json(os.path.join(PTA_ALL, "prac10", "solutions", "all_17_solutions.json"))}

    # Load clean katexClean descriptions from browser_sandbox step_151..165
    desc_by_idx = {}
    katex_by_idx = {}
    for fn in ["step_151.json", "step_153.json", "step_155.json", "step_157.json",
               "step_159.json", "step_161.json", "step_163.json", "step_165.json"]:
        v = load_sb(fn)
        objs = v if isinstance(v, list) else (list(v.values()) if isinstance(v, dict) else [])
        for o in objs:
            if not isinstance(o, dict):
                continue
            txt = o.get("txt") or o.get("topText") or o.get("text") or ""
            m = re.search(r"(?m)^9-(\d+)\s+", txt)
            if m:
                idx = int(m.group(1))
                if idx not in desc_by_idx or len(txt) > len(desc_by_idx[idx]):
                    desc_by_idx[idx] = txt
                kc = o.get("katexClean") or []
                if kc:
                    katex_by_idx[idx] = "\n\n".join(x for x in kc if not re.match(r"^\s*\d+\.\s*提交步骤|^\s*②\s*在桌面空白处", x))

    problems = []
    for idx in range(1, 18):
        raw_txt = desc_by_idx.get(idx, "")
        intro, in_sp, out_sp, samples, score, author, org = extract_prac_description_and_samples(raw_txt)
        clean_desc = clean_prac_desc(katex_by_idx.get(idx, "") or intro)
        title = re.sub(r"^9-\d+\s*", "", meta[idx]["title"]).strip()
        starter = starter_codes[idx]
        tpl, bkeys = convert_multifile_template(starter)
        ans_map = answers_dict[idx]
        ans_list = [ans_map[k] for k in sorted(ans_map.keys())]
        problems.append({
            "kind": "程序填空",
            "type": "code_blank",
            "subtype": "multifile_completion",
            "label": f"9-{idx}",
            "num": idx,
            "title": title,
            "score": score,
            "author": author,
            "org": org,
            "url": meta[idx]["url"],
            "stem": clean_desc or f"根据题目要求补全 `main.c` 中的代码空位（共 {len(ans_list)} 处）。",
            "inputSpec": in_sp,
            "outputSpec": out_sp,
            "samples": samples,
            "starterCode": starter.strip(),
            "codeTemplate": tpl.strip(),
            "blankCount": len(ans_list),
            "answer": ans_list,
            "referenceCode": sols[idx]["code"].strip(),
            "images": [],
        })
    assert len(problems) == 17
    return {
        "setKey": "练习10",
        "fullTitle": "ZJU-NWZ-2026秋冬-C程序设计基础-练习10",
        "problemSetId": pid,
        "url": url,
        "topicSubtitle": "综合程序填空与工程补全（二）",
        "problems": problems,
    }


def main():
    sets = [
        build_hw08(),
        build_prac09(),
        build_hw09(),
        build_hw10(),
        build_prac10(),
        build_hw11(),
        build_hw12(),
    ]
    total = 0
    print("=== PARSE SUMMARY FOR 7 NEW SETS ===")
    for s in sets:
        by_kind = {}
        for p in s["problems"]:
            by_kind[p["kind"]] = by_kind.get(p["kind"], 0) + 1
        total += len(s["problems"])
        print(f"  {s['setKey']}: {len(s['problems'])} problems -> {by_kind}")
        # Audit quality
        empty_stems = [p["label"] for p in s["problems"] if not p.get("stem")]
        empty_opts = [p["label"] for p in s["problems"] if p["type"] in ("single", "multi") and len(p.get("options", [])) < 2]
        empty_ans = [p["label"] for p in s["problems"] if p["type"] in ("tf", "single", "multi", "blank", "code_blank") and not p.get("answer")]
        empty_ref = [p["label"] for p in s["problems"] if p["type"] in ("function", "coding") and not p.get("referenceCode")]
        if empty_stems: print(f"    [ERR] empty_stems: {empty_stems}")
        if empty_opts:  print(f"    [ERR] empty_opts:  {empty_opts}")
        if empty_ans:   print(f"    [ERR] empty_ans:   {empty_ans}")
        if empty_ref:   print(f"    [ERR] empty_ref:   {empty_ref}")
    print(f"TOTAL NEW PROBLEMS: {total}")
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump({"sets": sets, "totalProblems": total}, f, ensure_ascii=False, indent=2)
    print(f"Saved: {OUT_PATH}")


if __name__ == "__main__":
    main()
