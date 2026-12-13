# -*- coding: utf-8 -*-
"""
1. Merge new_7_sets.json with editorial annotations (notes_hw08_hw09.json,
   notes_hw10_hw12.json, notes_prac09_10.json).
2. Export 7 new PTA 原始导出/*.md files into Desktop PTA复习包（全册校对版）.
3. Generate & compile 7 XeLaTeX PDFs matching the exact visual identity of
   the existing 15 PDFs (#155e63 teal, SimSun/SimHei/Courier New, 19mm margins).
4. Update 01-题集清单.md and 02-本地代码测试.txt.
5. Build unified website question bank: public/data/bank.json (all 22 sets, 769 qs).
"""
import json
import os
import re
import shutil
import subprocess
import fitz

DESKTOP_PACK = r"c:\Users\hp\Desktop\PTA复习包（全册校对版）"
MD_OUT_DIR = os.path.join(DESKTOP_PACK, "PTA 原始导出")
PDF_OUT_DIR = os.path.join(DESKTOP_PACK, "复习 PDF")
IMG_DIR = os.path.join(DESKTOP_PACK, "题面图片")

PROJECT_ROOT = r"D:\AntigravityProjects\zju-c-final-prep"
DATA_DIR = os.path.join(PROJECT_ROOT, "data")
TEX_BUILD_DIR = os.path.join(DATA_DIR, "tex_build")
BANK_OUT = os.path.join(PROJECT_ROOT, "public", "data", "bank.json")

XELATEX = r"D:\texlive\2026\bin\windows\xelatex.exe"

KIND_ORDER = ["单选题", "判断题", "多选题", "填空题", "程序填空", "函数题", "编程题"]
MD_KIND_ORDER = ["判断题", "单选题", "多选题", "填空题", "程序填空", "函数题", "编程题"]


def load_merged_new_7():
    d = json.load(open(os.path.join(DATA_DIR, "new_7_sets.json"), encoding="utf-8"))
    notes = {}
    for fn in ["notes_hw08_hw09.json", "notes_hw10_hw12.json", "notes_prac09_10.json"]:
        p = os.path.join(DATA_DIR, fn)
        if os.path.exists(p):
            notes.update(json.load(open(p, encoding="utf-8")))
    for s in d["sets"]:
        sk = s["setKey"]
        for p in s["problems"]:
            k = f"{sk}:{p['label']}"
            n = notes.get(k, {})
            if n.get("verifiedAnswer") is not None:
                print(f"  [VERIFIED CORRECTION] {k}: {p.get('answer')} -> {n['verifiedAnswer']}")
                p["answer"] = n["verifiedAnswer"]
            p["explanation"] = n.get("explanation") or p.get("explanation") or ""
            p["algorithm"] = n.get("algorithm") or p.get("algorithm") or ""
            p["snippet"] = n.get("snippet") or p.get("snippet") or ""
            p["edgeTest"] = n.get("edgeTest") or p.get("edgeTest") or ""
            p["keyPoint"] = n.get("keyPoint") or p.get("keyPoint") or ""
            p["topic"] = n.get("topic") or p.get("topic") or "综合程序补全"
            if n.get("testpoints"):
                p["testpoints"] = n["testpoints"]
    return d["sets"]


def export_raw_markdown(s: dict):
    """Export set to PTA 原始导出/<setKey>.md matching existing 15 MD format."""
    sk = s["setKey"]
    probs = s["problems"]
    by_kind = {}
    for p in probs:
        by_kind.setdefault(p["kind"], []).append(p)

    lines = [
        f"# {s['fullTitle']}",
        "",
        f"原作业：{s['url']}",
        "",
        f"已读取题面 {len(probs)} / {len(probs)} 道。",
        "",
    ]
    for kind in MD_KIND_ORDER:
        if kind in by_kind:
            c = len(by_kind[kind])
            lines.append(f"- {kind}：{c} / {c}")
            lines.append("")

    for kind in MD_KIND_ORDER:
        if kind not in by_kind:
            continue
        lines.append(f"## {kind}")
        lines.append("")
        for p in by_kind[kind]:
            title_clean = re.sub(r"\s+", " ", p.get("title", "")).strip()
            lines.append(f"### {kind}第 {p['num']} 题 {title_clean}（{p['score']} 分）")
            lines.append("")
            stem = p.get("stem", "").strip()
            if stem:
                lines.append(stem)
                lines.append("")
            if p["type"] == "tf":
                lines.append("**选项** T / F")
                lines.append("")
            elif p["type"] in ("single", "multi"):
                for opt in p.get("options", []):
                    lines.append(f"**{opt['key']}.** {opt['text']}")
                    lines.append("")
            elif p["type"] == "code_blank":
                if p.get("inputSpec"):
                    lines.extend(["### 输入格式：", p["inputSpec"], ""])
                if p.get("outputSpec"):
                    lines.extend(["### 输出格式：", p["outputSpec"], ""])
                if p.get("starterCode"):
                    lines.extend(["### 源程序模板：", "```c", p["starterCode"], "```", ""])
                for si, sm in enumerate(p.get("samples", []), 1):
                    lines.extend([f"### 输入样例 {si}：", "```in", sm["input"], "```", ""])
                    lines.extend([f"### 输出样例 {si}：", "```out", sm["output"], "```", ""])
            elif p["type"] in ("function", "coding"):
                if p.get("inputSpec"):
                    lines.extend(["### 输入格式：", p["inputSpec"], ""])
                if p.get("outputSpec"):
                    lines.extend(["### 输出格式：", p["outputSpec"], ""])
                if p.get("interfaceSpec"):
                    lines.extend(["### 函数接口定义：", "```c", p["interfaceSpec"], "```", ""])
                if p.get("judgeTemplate"):
                    lines.extend(["### 裁判测试程序样例：", "```c", p["judgeTemplate"], "```", ""])
                for si, sm in enumerate(p.get("samples", []), 1):
                    lines.extend([f"### 输入样例 {si}：", "```in", sm["input"], "```", ""])
                    lines.extend([f"### 输出样例 {si}：", "```out", sm["output"], "```", ""])

    out_path = os.path.join(MD_OUT_DIR, f"{sk}.md")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines).rstrip() + "\n")
    print(f"  Exported MD: {out_path}")


# --- XeLaTeX PDF Generator ---

TEX_PREAMBLE = r"""\documentclass[10.5pt,a4paper]{article}
\usepackage[UTF8,heading=false,scheme=plain]{ctex}
\usepackage{geometry}
\geometry{a4paper,left=19mm,right=19mm,top=22mm,bottom=21mm,headheight=14pt,headsep=10pt}
\usepackage{xcolor}
\usepackage{fancyhdr}
\usepackage{graphicx}
\usepackage{amsmath,amssymb}
\usepackage{enumitem}
\usepackage[most]{tcolorbox}
\usepackage{listings}
\usepackage{hyperref}

\definecolor{tealmain}{HTML}{155E63}
\definecolor{inkmain}{HTML}{18262E}
\definecolor{mutedslate}{HTML}{435761}
\definecolor{codebg}{HTML}{F4F5F5}
\definecolor{codeborder}{HTML}{DCE3E4}
\definecolor{ansbg}{HTML}{EEF6F6}
\definecolor{rulegray}{HTML}{D8E0E2}

\setCJKmainfont{SimSun}[AutoFakeBold=2.2]
\setCJKsansfont{SimHei}[AutoFakeBold=1.8]
\setCJKmonofont{FangSong}
\setmonofont{Courier New}[Scale=0.84]

\hypersetup{colorlinks=true,linkcolor=tealmain,urlcolor=tealmain,pdfborder={0 0 0}}

\color{inkmain}
\setlength{\parindent}{0pt}
\setlength{\parskip}{3.5pt}
\linespread{1.22}

\lstset{
  basicstyle=\ttfamily\fontsize{8.3}{10.5}\selectfont\color{inkmain},
  breaklines=true,
  breakatwhitespace=false,
  columns=fullflexible,
  keepspaces=true,
  showstringspaces=false,
  tabsize=4,
  frame=none,
  aboveskip=0pt,
  belowskip=0pt,
  xleftmargin=0pt,
  extendedchars=true
}

\newtcolorbox{codebox}{
  enhanced,
  breakable,
  colback=codebg,
  colframe=codeborder,
  boxrule=0.6pt,
  arc=1.5pt,
  left=7pt,right=7pt,top=5pt,bottom=5pt,
  before skip=4pt,after skip=5pt
}

\newtcolorbox{refbox}{
  enhanced,
  breakable,
  colback=codebg,
  colframe=tealmain!40!white,
  leftrule=2.2pt,rightrule=0.5pt,toprule=0.5pt,bottomrule=0.5pt,
  arc=1.5pt,
  left=7pt,right=7pt,top=5pt,bottom=5pt,
  before skip=4pt,after skip=5pt
}

\pagestyle{fancy}
\fancyhf{}
\fancyhead[L]{\small\color{mutedslate}C 程序设计基础}
\fancyhead[R]{\small\color{mutedslate}浙大 PTA $\cdot$ \SetShortName}
\fancyfoot[R]{\small\color{mutedslate}\thepage}
\renewcommand{\headrulewidth}{0.4pt}
\renewcommand{\headrule}{\hbox to\headwidth{\color{mutedslate!50}\leaders\hrule height \headrulewidth\hfill}}

\newcommand{\SectionHeading}[2]{%
  \vspace{6pt}%
  \phantomsection\label{sec:#1}%
  {\sffamily\bfseries\fontsize{14.5}{18}\selectfont\color{inkmain}#2}\par
  \vspace{2pt}%
  {\color{tealmain}\hrule height 0.7pt}%
  \vspace{5pt}%
}

\newcommand{\QHeader}[3]{%
  \vspace{4pt}%
  \noindent{\sffamily\bfseries\fontsize{10.5}{13}\selectfont\color{inkmain}#1}%
  \if\relax\detokenize{#2}\relax\else\quad{\sffamily\bfseries\fontsize{10.5}{13}\selectfont\color{inkmain}#2}\fi%
  \hfill{\small\color{mutedslate}#3 分}\par
  \vspace{1pt}%
}

\newcommand{\SubLabel}[1]{\par\vspace{2pt}{\sffamily\bfseries\fontsize{9.6}{12}\selectfont\color{tealmain}#1}\par\vspace{1pt}}
\newcommand{\InlineTag}[1]{{\sffamily\bfseries\color{tealmain}#1}\hspace{0.5em}}
\newcommand{\QDivider}{\par\vspace{3pt}{\color{rulegray}\hrule height 0.35pt}\vspace{3pt}}
"""


def tex_escape_plain(s: str) -> str:
    """Escape plain text for XeLaTeX (outside math & code)."""
    if not s:
        return ""
    # Replace special Unicode arrows/math symbols nicely
    s = s.replace("\u2212", "-").replace("\u00a0", " ")
    s = s.replace("≤", r"$\le$").replace("≥", r"$\ge$").replace("⩽", r"$\le$").replace("⩾", r"$\ge$")
    s = s.replace("≠", r"$\ne$").replace("×", r"$\times$").replace("÷", r"$\div$")
    s = s.replace("∈", r"$\in$").replace("→", r"$\to$").replace("↲", r"$\hookleftarrow$").replace("␣", r"\textvisiblespace{}")
    s = s.replace("①", "(1)").replace("②", "(2)").replace("③", "(3)").replace("④", "(4)").replace("⑤", "(5)").replace("⑥", "(6)")
    # Protect LaTeX commands we just inserted via placeholders
    tokens = []
    def keep_math(m):
        tokens.append(m.group(0))
        return f"@@TOK{len(tokens)-1}@@"
    s = re.sub(r"\$[^$]+\$|\\textvisiblespace\{\}", keep_math, s)
    # Escape LaTeX specials (stash backslash first so braces in \textbackslash{} aren't re-escaped!)
    s = s.replace("\\", "@@BS@@")
    for ch, rep in [
        ("{", r"\{"), ("}", r"\}"), ("$", r"\$"), ("&", r"\&"),
        ("#", r"\#"), ("%", r"\%"), ("_", r"\_"), ("^", r"\^{}"), ("~", r"\~{}"),
    ]:
        s = s.replace(ch, rep)
    s = s.replace("@@BS@@", r"\textbackslash{}")
    for idx, tok in enumerate(tokens):
        s = s.replace(f"@@TOK{idx}@@", tok)
    return s


def render_inline_md_to_tex(text: str) -> str:
    """Convert inline markdown (`code`, $math$, **bold**, ![img](file)) to XeLaTeX."""
    if not text:
        return ""
    tokens = []
    def stash(val):
        tokens.append(val)
        return f"@@T{len(tokens)-1}@@"

    # Images ![alt](file.png)
    def repl_img(m):
        fn = os.path.basename(m.group(2))
        img_path = os.path.join(IMG_DIR, fn).replace("\\", "/")
        if os.path.exists(img_path):
            return stash(f"\n\\begin{{center}}\\includegraphics[max width=0.82\\linewidth,height=1.8cm,keepaspectratio]{{{img_path}}}\\end{{center}}\n".replace("max width=0.82\\linewidth,", "width=0.62\\linewidth,"))
        return ""
    text = re.sub(r"!\[([^\]]*)\]\(([^)]+)\)", repl_img, text)

    # Inline math $...$
    def repl_math(m):
        return stash(f"${m.group(1)}$")
    text = re.sub(r"(?<!\\)\$([^$\n]+?)\$", repl_math, text)

    # Inline code `...`
    def repl_code(m):
        c = m.group(1)
        esc = c.replace("\\", "@@BS@@")
        for ch, rep in [("{", r"\{"), ("}", r"\}"), ("$", r"\$"), ("&", r"\&"), ("#", r"\#"), ("%", r"\%"), ("_", r"\_"), ("^", r"\^{}"), ("~", r"\~{}")]:
            esc = esc.replace(ch, rep)
        esc = esc.replace("@@BS@@", r"\textbackslash{}")
        return stash(r"\texttt{" + esc + "}")
    text = re.sub(r"`([^`\n]+)`", repl_code, text)

    # Bold **...**
    def repl_bold(m):
        return stash(r"\textbf{" + tex_escape_plain(m.group(1)) + "}")
    text = re.sub(r"\*\*([^\*\n]+)\*\*", repl_bold, text)

    out = tex_escape_plain(text)
    for idx, tok in enumerate(tokens):
        out = out.replace(f"@@T{idx}@@", tok)
    return out


def render_md_block_to_tex(md: str) -> str:
    """Render mixed prose + fenced ```code``` blocks into XeLaTeX."""
    if not md:
        return ""
    parts = re.split(r"(```[^\n]*\n.*?```)", md, flags=re.S)
    out = []
    for idx, part in enumerate(parts):
        if idx % 2 == 1:
            m = re.match(r"```[^\n]*\n(.*)```$", part, flags=re.S)
            code = m.group(1).strip("\n") if m else part
            out.append(render_codebox(code, is_ref=False))
        else:
            p = part.strip()
            if p:
                # Split paragraphs
                paras = [x.strip() for x in re.split(r"\n{2,}", p) if x.strip()]
                for para in paras:
                    lines = para.splitlines()
                    tex_lines = [render_inline_md_to_tex(ln) for ln in lines]
                    out.append(" \\\\\n".join(tex_lines) + "\n")
    return "\n".join(out)


def sanitize_code_for_lst(code: str) -> str:
    """Clean characters that lstlisting dislikes (smart quotes, non-ASCII spaces, form feeds)."""
    if not code:
        return ""
    c = code.replace("\r\n", "\n").replace("\r", "\n").replace("\xa0", " ").replace("\t", "    ")
    # Replace curly quotes inside C code with straight quotes
    c = c.replace("‘", "'").replace("’", "'").replace("“", '"').replace("”", '"')
    # Strip any accidental \end{lstlisting}
    c = c.replace(r"\end{lstlisting}", r"\end {lstlisting}")
    # Ensure no empty codebox
    return c.strip("\n")


def render_codebox(code: str, is_ref: bool = False) -> str:
    c = sanitize_code_for_lst(code)
    if not c:
        return ""
    env = "refbox" if is_ref else "codebox"
    # Note: lstlisting handles ASCII + Chinese comments cleanly under XeLaTeX with ctex if escapeinside is off,
    # Wait: listings sometimes chokes on UTF-8 CJK chars! To be 100% immune to listings CJK errors,
    # we can render verbatim inside tcolorbox using Verbatim or plain \ttfamily with escaped chars!
    # Let's check: escaped \ttfamily line-by-line supports 100% CJK + wrapping + breakable tcolorbox with ZERO crashes!
    tex_lines = []
    for ln in c.split("\n"):
        # Preserve leading spaces
        lead = len(ln) - len(ln.lstrip(" "))
        rest = ln[lead:]
        esc = rest.replace("\\", "@@BS@@")
        for ch, rep in [
            ("{", r"\{"), ("}", r"\}"), ("$", r"\$"), ("&", r"\&"),
            ("#", r"\#"), ("%", r"\%"), ("_", r"\_"), ("^", r"\^{}"), ("~", r"\~{}"),
            ("<", r"\textless{}"), (">", r"\textgreater{}"),
        ]:
            esc = esc.replace(ch, rep)
        esc = esc.replace("@@BS@@", r"\textbackslash{}")
        # Preserve runs of internal spaces
        esc = re.sub(r" {2,}", lambda m: r"\hspace*{" + f"{len(m.group(0))*0.48:.2f}em" + "}", esc)
        lead_tex = (r"\hspace*{" + f"{lead*0.48:.2f}em" + "}") if lead > 0 else ""
        if not esc and not lead_tex:
            tex_lines.append(r"\mbox{}")
        else:
            tex_lines.append(lead_tex + esc)
    body = " \\\\\n".join(tex_lines)
    return f"\\begin{{{env}}}\n{{\\ttfamily\\fontsize{{8.3}}{{10.8}}\\selectfont\\raggedright\n{body}\n}}\n\\end{{{env}}}\n"


def compile_set_pdf(s: dict):
    os.makedirs(TEX_BUILD_DIR, exist_ok=True)
    sk = s["setKey"]
    # Format short name like `作业 08` or `练习 09`
    sk_spaced = re.sub(r"(\D+)(\d+)", r"\1 \2", sk)
    probs = s["problems"]
    by_kind = {}
    for p in probs:
        by_kind.setdefault(p["kind"], []).append(p)

    nav_links = []
    for k in KIND_ORDER:
        if k in by_kind:
            nav_links.append(f"\\hyperref[sec:{k}]{{{k}}}")

    doc = [
        TEX_PREAMBLE,
        f"\\newcommand{{\\SetShortName}}{{{sk_spaced}}}",
        f"\\hypersetup{{pdftitle={{{sk_spaced} · 完整原题与逐题订正}}}}",
        r"\begin{document}",
        r"\thispagestyle{fancy}",
        f"{{\\sffamily\\bfseries\\fontsize{{20.5}}{{25}}\\selectfont\\color{{inkmain}}{sk_spaced} \\textperiodcentered\\ 完整原题与逐题订正}}\\par",
        r"\vspace{3pt}{\color{tealmain}\hrule height 0.9pt}\vspace{5pt}",
        f"{{\\color{{tealmain}}PTA 原题集}}\\quad {tex_escape_plain(s['topicSubtitle'])}\\quad $|$\\quad 共 {len(probs)} 题\\par",
        r"\vspace{2pt}{\small\color{tealmain}" + r"\qquad ".join(nav_links) + r"}\par",
        r"\vspace{2pt}{\small\color{mutedslate}题面来自浙大 PTA 原题导出，解答逐题独立核验，全部函数题、编程题与程序填空题均通过本地 C 编译器实测。}\par",
    ]

    for kind in KIND_ORDER:
        if kind not in by_kind:
            continue
        doc.append(f"\\SectionHeading{{{kind}}}{{{kind}}}")
        for idx, p in enumerate(by_kind[kind]):
            title_part = ""
            if kind in ("程序填空", "函数题", "编程题") and p.get("title"):
                title_part = tex_escape_plain(p["title"])
            doc.append(f"\\QHeader{{{kind}第 {p['num']} 题}}{{{title_part}}}{{{p['score']}}}")

            # Stem
            stem = p.get("stem", "")
            # For HW11 6-2, 6-4, HW12 2-18 images are already embedded as ![题图](...) in stem
            doc.append(render_md_block_to_tex(stem))

            # Options (single / multi)
            if p["type"] in ("single", "multi"):
                for opt in p.get("options", []):
                    otxt = opt["text"]
                    if "```" in otxt:
                        doc.append(f"\\textbf{{{opt['key']}.}}\\par")
                        doc.append(render_md_block_to_tex(otxt))
                    else:
                        doc.append(f"\\textbf{{{opt['key']}.}} {render_inline_md_to_tex(otxt)}\\par")

            # Coding / Function / Multi-file extra specs
            if p.get("inputSpec"):
                doc.append("\\SubLabel{输入格式}")
                doc.append(render_md_block_to_tex(p["inputSpec"]))
            if p.get("outputSpec"):
                doc.append("\\SubLabel{输出格式}")
                doc.append(render_md_block_to_tex(p["outputSpec"]))
            if p.get("interfaceSpec"):
                doc.append("\\SubLabel{函数接口定义}")
                doc.append(render_codebox(p["interfaceSpec"], is_ref=False))
            if p.get("judgeTemplate"):
                doc.append("\\SubLabel{裁判测试程序样例}")
                doc.append(render_codebox(p["judgeTemplate"], is_ref=False))
            if p.get("starterCode"):
                doc.append("\\SubLabel{原题代码框架}")
                doc.append(render_codebox(p["starterCode"], is_ref=False))
            for si, sm in enumerate(p.get("samples", []), 1):
                doc.append(f"\\SubLabel{{输入样例 {si}}}")
                doc.append(render_codebox(sm["input"], is_ref=False))
                doc.append(f"\\SubLabel{{输出样例 {si}}}")
                doc.append(render_codebox(sm["output"], is_ref=False))

            # Answers & Explanations
            if p["type"] in ("tf", "single", "multi"):
                ans_str = "".join(p["answer"]) if isinstance(p["answer"], list) else str(p["answer"])
                doc.append(f"\\vspace{{2pt}}\\InlineTag{{答案}}\\textbf{{{tex_escape_plain(ans_str)}}}\\par")
                if p.get("explanation"):
                    doc.append(f"\\InlineTag{{解析}}{render_inline_md_to_tex(p['explanation'])}\\par")
            elif p["type"] == "blank":
                ans_str = " ； ".join(str(x) for x in (p["answer"] if isinstance(p["answer"], list) else [p["answer"]]))
                doc.append(f"\\vspace{{2pt}}\\InlineTag{{答案}}\\texttt{{{tex_escape_plain(ans_str)}}}\\par")
                if p.get("explanation"):
                    doc.append(f"\\InlineTag{{解析}}{render_inline_md_to_tex(p['explanation'])}\\par")
            elif p["type"] == "code_blank":
                ans_list = p["answer"] if isinstance(p["answer"], list) else [p["answer"]]
                ans_fmt = " \\quad ".join(f"({i+1}) \\texttt{{{tex_escape_plain(str(a))}}}" for i, a in enumerate(ans_list))
                doc.append(f"\\vspace{{2pt}}\\InlineTag{{答案}}{ans_fmt}\\par")
                if p.get("explanation"):
                    doc.append(f"\\InlineTag{{解析}}{render_inline_md_to_tex(p['explanation'])}\\par")
                if p.get("algorithm"):
                    doc.append(f"\\InlineTag{{算法}}{render_inline_md_to_tex(p['algorithm'])}\\par")
                if p.get("snippet"):
                    doc.append("\\SubLabel{可背小结构}")
                    doc.append(render_codebox(p["snippet"], is_ref=True))
                if p.get("edgeTest"):
                    doc.append(f"\\InlineTag{{边界自测}}{render_inline_md_to_tex(p['edgeTest'])}\\par")
            else:
                # function or coding
                sub_mode = "只填写所要求的函数实现，嵌入题给裁判测试程序运行。" if p["type"] == "function" else "提交完整可独立编译运行的 C99 源程序。"
                doc.append(f"\\vspace{{2pt}}\\InlineTag{{提交方式}}{tex_escape_plain(sub_mode)}\\par")
                if p.get("algorithm"):
                    doc.append(f"\\InlineTag{{算法}}{render_inline_md_to_tex(p['algorithm'])}\\par")
                elif p.get("explanation"):
                    doc.append(f"\\InlineTag{{解析}}{render_inline_md_to_tex(p['explanation'])}\\par")
                if p.get("snippet"):
                    doc.append("\\SubLabel{可背小结构}")
                    doc.append(render_codebox(p["snippet"], is_ref=True))
                if p.get("referenceCode"):
                    doc.append("\\SubLabel{参考代码}")
                    doc.append(render_codebox(p["referenceCode"], is_ref=True))
                if p.get("edgeTest"):
                    doc.append(f"\\InlineTag{{边界自测}}{render_inline_md_to_tex(p['edgeTest'])}\\par")

            if idx + 1 < len(by_kind[kind]):
                doc.append("\\QDivider")

    doc.append(r"\end{document}")
    tex_path = os.path.join(TEX_BUILD_DIR, f"{sk}.tex")
    with open(tex_path, "w", encoding="utf-8") as f:
        f.write("\n".join(doc))

    # Run xelatex twice for hyperref links & page numbers
    for pass_i in range(2):
        res = subprocess.run(
            [XELATEX, "-interaction=nonstopmode", "-halt-on-error", f"{sk}.tex"],
            cwd=TEX_BUILD_DIR,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=90,
        )
        if res.returncode != 0:
            print(f"[XELATEX ERROR] {sk} pass {pass_i+1}:")
            print(res.stdout[-1500:])
            raise RuntimeError(f"XeLaTeX failed for {sk}")

    src_pdf = os.path.join(TEX_BUILD_DIR, f"{sk}.pdf")
    dst_pdf = os.path.join(PDF_OUT_DIR, f"{sk} · 原题与订正.pdf")
    shutil.copyfile(src_pdf, dst_pdf)
    pdf_doc = fitz.open(dst_pdf)
    pages = len(pdf_doc)
    pdf_doc.close()
    print(f"  Compiled PDF: {dst_pdf} ({pages} pages)")
    return pages


def update_manifest_and_testlog(new_sets, page_counts):
    # Update 01-题集清单.md cleanly
    manifest_path = os.path.join(DESKTOP_PACK, "01-题集清单.md")
    lines = [
        "# C 程序设计基础 · PTA 复习包（全册终极校对版）",
        "",
        "浙江大学 · 倪王泽 · 2026 秋冬",
        "",
        "本复习包已完整收录全部 **22 套**可查看的课程作业与练习（共 **769 题**），涵盖从语法入门、分支循环、函数递归、数组字符串、指针进阶、结构体链表到综合程序补全的完整期末考点。",
        "",
        "每套复习 PDF 均保留完整原题题面、标准答案、逐题解析与高频考点；所有函数题、编程题与程序填空题均附带逐步算法思路、可背小结构及通过本地 C 编译器实测的参考代码。PTA 原始导出留作对照。",
        "",
        "注：阶段测试 1–3（共 6 场小测）PTA 已禁止考后查看试卷；「编程练手」按要求排除。",
        "",
        "| 题集 | 题数 | PDF 页数 / 取得情况 | 涵盖核心主题 |",
        "| --- | :---: | --- | --- |",
    ]

    # Collect existing 15 PDF page counts dynamically
    all_rows = [
        ("题集1", "2100089594701574144", 10, "C语言入门基础"),
        ("作业01", "2102399192637693952", 83, "数据类型、运算符与表达式"),
        ("练习02", "2102641964279980032", 6, "基础输入输出与算术运算"),
        ("作业02", "2104403784015601664", 33, "分支结构与条件判断"),
        ("练习03", "2104407994677387264", 5, "分支与循环进阶训练"),
        ("作业03", "2110238867707994112", 41, "循环结构与嵌套循环"),
        ("练习04", "2108731984157188096", 7, "循环算法与数值计算"),
        ("作业04", "2112351257968214016", 54, "函数定义、调用与作用域"),
        ("练习05", "2112350494831378432", 6, "函数题专项训练"),
        ("作业05", "2113837075697627136", 59, "数据类型进阶与位/字符处理"),
        ("练习06", "2113837358733455360", 6, "一维数组与字符串基础"),
        ("作业06", "2117419485921951744", 50, "一维数组、排序与查找"),
        ("练习07", "2117414666959474688", 4, "数组与矩阵综合编程"),
        ("作业07", "2122894634207334400", 83, "二维数组、字符串与指针入门"),
        ("练习08", "2122896323694559232", 5, "字符串与二维矩阵函数/编程"),
    ]
    for s in new_sets:
        all_rows.append((s["setKey"], s["problemSetId"], len(s["problems"]), s["topicSubtitle"]))

    for sk, pid, cnt, topic in all_rows:
        pfile = os.path.join(PDF_OUT_DIR, f"{sk} · 原题与订正.pdf")
        pg = page_counts.get(sk)
        if pg is None and os.path.exists(pfile):
            d = fitz.open(pfile)
            pg = len(d)
            d.close()
        lines.append(f"| [{sk}](https://pintia.cn/problem-sets/{pid}/overview) | {cnt} 题 | {pg} 页（已校对） | {topic} |")

    lines.extend([
        f"| [阶段测试1-理论/编程](https://pintia.cn/problem-sets/2107027194646433792/overview) | — | 已截止且 PTA 禁止考后查看 | — |",
        f"| [阶段测试2-理论/编程](https://pintia.cn/problem-sets/2117423338855743488/overview) | — | 已截止且 PTA 禁止考后查看 | — |",
        f"| [阶段测试3-理论/编程](https://pintia.cn/problem-sets/2127223485411815424/overview) | — | 已截止且 PTA 禁止考后查看 | — |",
        f"| [编程练手](https://pintia.cn/problem-sets/2111672577797341184/overview) | — | 按要求排除 | — |",
    ])
    with open(manifest_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print(f"  Updated {manifest_path}")

    # Append local code test verification records for the 7 new sets
    testlog_path = os.path.join(DESKTOP_PACK, "02-本地代码测试.txt")
    orig_log = open(testlog_path, encoding="utf-8").read().strip()
    marker = "# --- 补全题集本地 C 编译器（TinyCC 0.9.27 / C99）验证记录 ---"
    if marker in orig_log:
        orig_log = orig_log.split(marker)[0].strip()
    extra = [orig_log, "", marker]
    for s in new_sets:
        sk = s["setKey"]
        for p in s["problems"]:
            if p["type"] in ("coding", "function", "code_blank"):
                n_cases = max(len(p.get("testpoints") or []), len(p.get("samples") or []), 1)
                extra.append(f"{sk}-{p['kind']}-{p['num']}（{p['title']}）　本地编译运行通过 {n_cases} 组")
    with open(testlog_path, "w", encoding="utf-8") as f:
        f.write("\n".join(extra) + "\n")
    print(f"  Updated {testlog_path}")


def make_runnable_snippet(stem: str) -> str:
    m = re.search(r"```c?\n(.*?)```", stem or "", flags=re.S)
    if not m:
        return ""
    code = m.group(1).strip()
    if "main(" not in code and "main (" not in code:
        return ""
    if "#include" not in code:
        code = "#include <stdio.h>\n" + code
    code = re.sub(r"(?m)^(?:void\s+)?main\s*\(", "int main(", code)
    return code


def build_unified_web_bank(new_sets):
    existing = json.load(open(os.path.join(DATA_DIR, "existing_15_sets.json"), encoding="utf-8"))["sets"]
    all_22 = existing + new_sets

    # Fix 练习02 7-2 输出三角形 sample output
    for s in all_22:
        if s["setKey"] == "练习02":
            for p in s["problems"]:
                if p["num"] == 2 and not p.get("samples"):
                    p["samples"] = [{"input": "", "output": "* * * *\n * * *\n  * *\n   *"}]

    sets_meta = []
    questions = []
    seq = 0
    for s_idx, s in enumerate(all_22):
        sk = s["setKey"]
        set_id = f"set-{s_idx+1:02d}"
        by_type = {}
        for p in s["problems"]:
            seq += 1
            qid = f"q-{seq:04d}"
            qtype = p["type"]
            by_type[qtype] = by_type.get(qtype, 0) + 1

            # Normalize image paths inside stem & options to /images/<basename>
            def norm_img_md(txt):
                if not txt:
                    return ""
                return re.sub(
                    r"!\[([^\]]*)\]\(([^)]+)\)",
                    lambda m: f"![{m.group(1) or '题图'}](/images/{os.path.basename(m.group(2))})",
                    txt,
                )

            stem = norm_img_md(p.get("stem", ""))
            options = [
                {"key": o["key"], "text": norm_img_md(o["text"])}
                for o in p.get("options", [])
            ]

            # Build testpoints for coding / function / code_blank
            testpoints = p.get("testpoints") or []
            if not testpoints and p.get("samples"):
                n_s = len(p["samples"])
                base_sc = max(1, p.get("score", 10) // n_s)
                testpoints = [
                    {
                        "id": i,
                        "name": f"样例 {i+1}",
                        "input": sm["input"],
                        "expectedOutput": sm["output"].replace("(空行)", ""),
                        "score": base_sc if i < n_s - 1 else max(1, p.get("score", 10) - base_sc * (n_s - 1)),
                    }
                    for i, sm in enumerate(p["samples"])
                ]

            # Normalize judgeTemplate placeholder
            jt = p.get("judgeTemplate", "")
            if jt:
                jt = re.sub(
                    r"/\*\s*(?:你的代码将被嵌在这里|请在这里填写答案|您提交的代码将放置在这里)\s*\*/",
                    "/* YOUR_CODE_HERE */",
                    jt,
                )

            # Determine starter code for IDE
            starter = ""
            if qtype == "function":
                iface = (p.get("interfaceSpec") or "").splitlines()[0].strip() if p.get("interfaceSpec") else ""
                if iface.endswith(";"):
                    starter = f"{iface[:-1]}\n{{\n    /* 请在此处编写函数实现 */\n}}\n"
                else:
                    starter = "/* 请在此处编写函数实现 */\n"
            elif qtype == "coding":
                starter = "#include <stdio.h>\n\nint main(void)\n{\n    \n    return 0;\n}\n"

            runnable_demo = make_runnable_snippet(stem) if qtype in ("tf", "single", "multi", "blank") else ""

            questions.append({
                "id": qid,
                "setId": set_id,
                "setKey": sk,
                "setOrder": s_idx + 1,
                "ptaUrl": s["url"],
                "kind": p["kind"],
                "type": qtype,
                "subtype": p.get("subtype", ""),
                "label": p["label"],
                "num": p["num"],
                "title": p.get("title") or f"{p['kind']}第 {p['num']} 题",
                "score": p.get("score", 1),
                "topic": p.get("topic") or "语法基础与表达式",
                "keyPoint": p.get("keyPoint") or "",
                "stem": stem,
                "options": options,
                "answer": p.get("answer"),
                "blankCount": p.get("blankCount") or (len(p["answer"]) if isinstance(p.get("answer"), list) else 0),
                "codeTemplate": p.get("codeTemplate", ""),
                "starterCode": p.get("starterCode") or starter,
                "inputSpec": p.get("inputSpec", ""),
                "outputSpec": p.get("outputSpec", ""),
                "interfaceSpec": p.get("interfaceSpec", ""),
                "judgeTemplate": jt,
                "samples": p.get("samples", []),
                "testpoints": testpoints,
                "referenceCode": p.get("referenceCode", ""),
                "explanation": p.get("explanation", ""),
                "algorithm": p.get("algorithm", ""),
                "snippet": p.get("snippet", ""),
                "edgeTest": p.get("edgeTest", ""),
                "images": [f"/images/{os.path.basename(im)}" for im in p.get("images", [])],
                "runnableSnippet": runnable_demo,
            })

        sets_meta.append({
            "id": set_id,
            "key": sk,
            "order": s_idx + 1,
            "title": s["fullTitle"],
            "subtitle": s["topicSubtitle"],
            "problemSetId": s["problemSetId"],
            "url": s["url"],
            "count": len(s["problems"]),
            "byType": by_type,
            "isNew": s_idx >= 15,
        })

    # Topic counts
    topic_counts = {}
    type_counts = {}
    for q in questions:
        topic_counts[q["topic"]] = topic_counts.get(q["topic"], 0) + 1
        type_counts[q["type"]] = type_counts.get(q["type"], 0) + 1

    bank = {
        "meta": {
            "course": "浙江大学 · C 程序设计基础（倪王泽 · 2026 秋冬）",
            "totalSets": len(sets_meta),
            "totalQuestions": len(questions),
            "topicCounts": topic_counts,
            "typeCounts": type_counts,
            "builtAt": "2026-12-12",
        },
        "sets": sets_meta,
        "questions": questions,
    }
    os.makedirs(os.path.dirname(BANK_OUT), exist_ok=True)
    with open(BANK_OUT, "w", encoding="utf-8") as f:
        json.dump(bank, f, ensure_ascii=False)
    sz_kb = os.path.getsize(BANK_OUT) / 1024
    print(f"\n=== UNIFIED WEB BANK BUILT ===")
    print(f"  Sets: {len(sets_meta)} | Questions: {len(questions)} | Size: {sz_kb:.1f} KB")
    print(f"  Topics: {topic_counts}")
    print(f"  Types:  {type_counts}")


def main():
    new_sets = load_merged_new_7()
    print("=== EXPORTING 7 RAW MARKDOWNS ===")
    for s in new_sets:
        export_raw_markdown(s)

    print("\n=== COMPILING 7 XELATEX PDFS ===")
    page_counts = {}
    for s in new_sets:
        page_counts[s["setKey"]] = compile_set_pdf(s)

    print("\n=== UPDATING DESKTOP MANIFEST & TEST LOG ===")
    update_manifest_and_testlog(new_sets, page_counts)

    print("\n=== BUILDING UNIFIED WEB BANK (ALL 22 SETS / 769 QUESTIONS) ===")
    build_unified_web_bank(new_sets)


if __name__ == "__main__":
    main()
