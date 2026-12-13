# C·Master — 浙大 C 程序设计基础期末刷题工坊

> 浙江大学 2026 秋冬《C 程序设计基础》（倪王泽）全册 22 套 PTA 原题 · 769 道校对真题 · FSRS 艾宾浩斯智能复习 · 云端三引擎冗余 GCC C99 在线判题 IDE · 全真期末模拟考场

[![Live Demo](https://img.shields.io/badge/Live-Permanent%20Domain-0E6B6B?style=flat-square)](https://galaxy-hub567.github.io/zju-c-master/)
[![Questions](https://img.shields.io/badge/PTA%20Bank-22%20Sets%20%7C%20769%20Problems-D96B27?style=flat-square)](#核心特性)
[![Compiler](https://img.shields.io/badge/Online%20Judge-GCC%20C99%20Triple--Engine-0E8A5C?style=flat-square)](#核心特性)

**永久在线访问地址**：👉 [https://galaxy-hub567.github.io/zju-c-master/](https://galaxy-hub567.github.io/zju-c-master/)

---

## 核心特性

1. **全册 22 套 PTA 真题 100% 校对覆盖（769 题）**
   - 完整收录 `题集 1`、`作业 01–12`、`练习 02–10` 全部可查看题集（含 290 单选、272 判断、15 多选、28 填空、68 程序填空/多文件补全、35 函数题、61 编程题）。
   - 每道题均附带逐题精解；全部函数题、编程题与程序填空题均配逐步算法思路、**考场可背小结构**与经本地 C 编译器实测通过的参考代码。
2. **双引擎刷题工作台（极速键盘刷题 + 可拖拽分栏 C99 IDE）**
   - **客观题极速模式**：支持 `A–E` / `T` `F` / `1–5` 键盘盲刷、`J`/`K` 切题、`S` 收藏、`⌘/Ctrl+K` 全局毫秒级检索；**内置「云端 GCC 一键实测题面代码」**，遇到棘手的指针/数组输出推断题可直接运行验证真实输出。
   - **在线 C99 判题 IDE（CodeMirror 6）**：左右可拖拽分栏，支持函数题自动拼装 PTA 裁判框架 `main()`、程序填空实时预览与填充编译、多测试点 PTA 标准判题状态（`AC / PA / WA / PE / CE / TLE / SF / FPE / NZEC`）与期望/实际输出逐字符对比。
   - **云端三引擎冗余判题**：Netlify Serverless Function 后端内置 `Judge0 CE (GCC 9.2) → Compiler Explorer / Godbolt (GCC 14.2) → Wandbox (GCC HEAD)` 三重容灾回退链，确保长期稳定在线。
3. **FSRS-4.5 艾宾浩斯遗忘曲线调度与错题本**
   - 基于难度-稳定性-可提取性（DSR）算法计算每道题的精确复习临界点，自动生成「今日到期复习队列」与按错误频次排序的高危错题本；支持每题个人笔记与跨设备 JSON 导出/导入备份。
4. **全真期末模拟考场**
   - 内置「全真期末综合卷」「客观题极速摸底卷」「指针/结构体/错题定向卷」三种组卷模式，带倒计时、PTA 风格答题卡、待查标记、交卷自动分章节诊断与错题一键同步。
5. **考前 30 分钟速记手册 & 可背小结构库**
   - 汇总运算符优先级与结合性、指针螺旋法则、字符串/标准库避坑、结构体对齐与单链表四连模板、递归与宏定义陷阱，以及全册所有编程题核心代码片段检索库。
6. **护眼双主题视觉系统**
   - 默认「Warm Paper 暖纸护眼浅色」+「Obsidian Focus 深夜聚焦暗色」一键切换，内置 KaTeX 数学公式渲染与柔和 Web Audio 答题反馈音。

---

## 技术栈架构

- **Frontend**: React 19 + TypeScript 5.8 + Vite 6 + Tailwind CSS v4
- **IDE & Math**: CodeMirror 6 (`@codemirror/lang-cpp`, `one-dark` + custom paper theme) + KaTeX + Lucide Icons
- **Serverless Online Judge**: Netlify Functions (`netlify/functions/judge.mjs`) with triple-provider C99 compilation (`Judge0 CE` / `Godbolt GCC 14.2` / `Wandbox`)
- **Review Pack Pipeline**: Python + PyMuPDF + TinyCC (`tcc`) + XeLaTeX (`ctex` / `tcolorbox`)

---

## 本地开发与运行

```bash
npm install

# 终端 1：启动本地云端判题代理 API (127.0.0.1:8788)
node scripts/dev-api.mjs

# 终端 2：启动 Vite 开发服务器 (http://127.0.0.1:5173)
npm run dev

# 生产构建
npm run build
```

---

## 快捷键速查

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl / ⌘ + K` | 打开全局搜题 / 知识点 / 题集命令面板 |
| `T` / `F` 或 `1` / `2` | 判断题极速作答 |
| `A–E` 或 `1–5` | 单选题 / 多选题选择选项 |
| `Enter` | 提交答案 / 进入下一题 |
| `J` / `→`、`K` / `←` | 切换下一题 / 上一题 |
| `1` / `2` / `3` / `4`（核对后） | FSRS 记忆打分（重来 / 困难 / 掌握 / 秒杀）并切题 |
| `S` | 收藏 / 取消收藏当前题目 |
| `[` | 展开 / 折叠左侧题号导航栏 |
| `Ctrl / ⌘ + Enter` | 在代码编辑器中立即运行自定义输入测试 |
