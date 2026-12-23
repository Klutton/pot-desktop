<img width="160px" src="public/icon.svg" align="left"/>

# Pot Lite

> 基于已停止维护的 [pot-app/pot-desktop](https://github.com/pot-app/pot-desktop) 深度精简与重构的跨平台划词翻译 & 离线 OCR 工具  
> 聚焦 **LLM 提示词场景翻译**、**单文件内嵌离线 RapidOCR (PP-OCRv5)** 与 **多图按需视觉解析**。

![License](https://img.shields.io/github/license/Klutton/pot-desktop.svg)
![Tauri](https://img.shields.io/badge/Tauri-1.8-blue?logo=tauri)
![Rust](https://img.shields.io/badge/-Rust-orange?logo=rust&logoColor=white)
![React](https://img.shields.io/badge/-React-61DAFB?logo=react&logoColor=black)
![RapidOCR](https://img.shields.io/badge/OCR-RapidOCR%20PP--OCRv5-green)

<br/>
<hr/>

<div align="center">
<h3>中文 | <a href="./README_EN.md">English</a></h3>
</div>

## 为什么做这个精简维护版？

原版 `pot-desktop` 已长期停止维护，大量免费翻译源/语音接口已经失效，同时塞入了插件系统、云端备份、本地 HTTP 服务、20+ 语种大体积语言检测模型等沉重模块，且 Windows 系统自带 OCR 对深色聊天界面和中英混排识别错误率较高。

**Pot Lite** 针对现代日常与学术工作流做了彻底瘦身与体验重构：

- **只留真正好用的 4 个翻译源**：砍掉 17 个失效或冗余接口，保留并深度修复 **OpenAI 兼容 LLM**、**DeepL**、**Google**、**腾讯翻译君**。
- **单文件静态内嵌 RapidOCR (PP-OCRv5)**：彻底告别低精度系统 OCR，无需外挂 Python/插件/DLL，深色 QQ/微信/代码截图离线精准识别。
- **一套 LLM 配置 + 独立提示词预设**：不用为学术/日常/查词/解析梗重复建多个大模型配置，翻译窗顶栏一键切换场景提示词。
- **统一截图识字 & 多图按需识图**：截图先免费离线 OCR 并可编辑、支持连续追加多张截图；只有纯文字表达不了的梗图/表情包/公式，才按需点「识图解析」发给多模态视觉模型。
- **翻译结果支持 Markdown 渲染**：完整渲染标题、加粗、列表、表格、代码块与换行，适配 LLM 结构化单词详解与解析输出。

---

## 核心功能

### 1. 内置离线 RapidOCR (PP-OCRv5)
- 基于 `paddle-ocr-rs` + 静态链接 ONNX Runtime，将官方 **PP-OCRv5 mobile 检测/识别模型** 与 **PP-OCRv4 方向分类模型**（共 21 MB）通过 `include_bytes!` 直接打包进单一可执行文件，**零外部 `.dll` 依赖**。
- **懒加载机制**：平时纯划词翻译时不加载模型，不占额外内存；首次截图时初始化常驻，后续离线快速出字。
- 内置阅读顺序分行聚类与低置信度图标/表情包杂字过滤，深色背景与中英日混排聊天截图识别稳定。

### 2. 一体化截图识字 & 多图按需识图
- 合并原版割裂的「文字识别」与「截图翻译」两个窗口与快捷键，统一在翻译窗内完成：
  1. 按截图快捷键框选屏幕 → 离线 RapidOCR 自动提字并填入可编辑原文区（默认不自动消耗 LLM Token）。
  2. 需要拼接上下文（如长聊天记录）时，**再次按截图快捷键**或点击顶部缩略图栏的 `+` 即可连续追加多张截图。
  3. 确认文字后点击 **「翻译」** 走纯文本翻译；若包含表情包、图片梗、公式或复杂排版，点击 **「识图解析」** 将全部已附加截图直接发送给 OpenAI 兼容多模态视觉模型（如 GPT-4o / Gemini / Qwen-VL / Claude 等）解析。

### 3. 独立提示词预设（`/prompts`）
- 在偏好设置新增独立的 **「提示词预设」** 页面，所有 OpenAI 兼容 LLM 与「识图解析」共用同一套提示词，并在翻译窗顶部支持一键切换。
- 内置 4 套开箱即用的预设（均可自由编辑、新增或删除）：
  - **学术精翻**：面向论文与技术文档，用词严谨流畅
  - **日常快翻**：自然地道、简洁直白
  - **单词详解**：输出音标、词性、核心释义、搭配与双语例句（配合 Markdown 清晰排版）
  - **笑点解析**：结合聊天上下文与网络/技术梗言简意赅解释陌生知识点；默认开启 **「保持目标语言」**，即使截图是中文聊天也会严格用目标语言解释，不会被自动切译成英文

### 4. 精简后的服务矩阵

| 类别 | 内置支持 | 说明 |
| --- | --- | --- |
| **翻译源** | **OpenAI 兼容 LLM**（DeepSeek / OpenAI / SiliconFlow / OpenRouter / Ollama 等） | Rust 侧代理感知 SSE 流式输出、URL 自动拼接规范化、自动过滤 `<think>` 思考过程 |
| | **DeepL** | 支持官方 Free/Pro Auth Key 与自建 DeepLX |
| | **Google Translate** | 修复返回空字段崩溃，优化 429 限流提示 |
| | **腾讯翻译君 (TMT)** | 官方 API 稳定直连 |
| **本地 OCR** | **内置 RapidOCR (PP-OCRv5)** | 离线零依赖，直接打包进二进制本体 |
| **视觉识图** | **OpenAI 兼容 Vision LLM** | 按需调用，支持多图同时发送并复用提示词预设 |
| **语音朗读** | **浏览器原生 Web Speech API** | 离线/系统级语音合成，替代已失效的 Lingva TTS |
| **辅助功能** | **SQLite 翻译历史**、**Anki / 欧路生词本**、**本地 JSON 配置导入导出** | 保留高频实用功能，界面精简为中/英双语 |

### 5. 与原版相比移除了什么？
- 移除 17 个已失效、限流严重或体验落后的翻译源与第三方云端 OCR 接口
- 移除插件系统（`.potext`）、本地 HTTP 外部调用服务（`tiny_http`）、自动更新器、WebDAV/阿里云盘等云端备份、剪贴板监听模式
- 移除庞大的 22 语种 `lingua` 离线语种检测库（替换为轻量本地 Unicode 语种检测）、`font-kit`、`flag-icons` 及 20 个未维护的多语种界面文案

---

## 安装指南

前往 [Releases](https://github.com/Klutton/pot-desktop/releases/latest) 页面下载对应平台安装包：

### Windows (x64)
- **安装版（推荐）**：`pot_{version}_x64-setup.exe`（NSIS）或 `pot_{version}_x64_en-US.msi`（MSI）
- **单文件便携版**：`pot_{version}_x64_portable.exe`（单个可执行文件，无外部 DLL，双击即用或直接替换旧版 `pot.exe`）

### macOS
- Apple Silicon（M 系列芯片）：`pot_{version}_aarch64.dmg`
- Intel 芯片：`pot_{version}_x64.dmg`
- 若首次打开提示「无法验证开发者」或「文件已损坏」，在终端执行：
  ```bash
  sudo xattr -d com.apple.quarantine /Applications/pot.app
  ```

### Linux (x64)
- 提供 `.deb`、`.rpm` 与 `.AppImage` 包。

---

## 快速配置建议

1. **配置大模型翻译源**：打开「偏好设置 → 服务设置 → 翻译」，添加 **OpenAI 兼容** 服务，填入兼容接口地址（如 DeepSeek、OpenAI、SiliconFlow 等）、API Key 与模型名。
2. **自定义提示词**：在「偏好设置 → 提示词预设」中按需调整或新增自己的提示词；翻译窗顶栏可直接点击切换。
3. **（可选）配置识图模型**：在「偏好设置 → 服务设置 → 识图」中填入支持图像输入的多模态模型配置，仅在点击「识图解析」时消耗额度。
4. **配置快捷键**：在「偏好设置 → 热键设置」中设置常用的划词翻译、输入翻译与截图识字快捷键。

---

## 从源码编译

仓库已内置 3 个 RapidOCR ONNX 模型（位于 `src-tauri/models/`），克隆后即可直接构建：

### 环境要求
- Node.js >= 20
- pnpm >= 9
- Rust >= 1.86

### 构建步骤

```bash
git clone https://github.com/Klutton/pot-desktop.git
cd pot-desktop
pnpm install

# Linux 需额外安装 WebKit2GTK 等系统依赖（Ubuntu 22.04）：
# sudo apt-get install -y libgtk-3-dev libwebkit2gtk-4.0-dev libayatana-appindicator3-dev librsvg2-dev patchelf libxdo-dev libxcb1 libxrandr2 libdbus-1-3

# 开发模式
pnpm tauri dev

# 构建安装包与单文件可执行程序
pnpm tauri build
```

---

## 致谢与协议

- 上游项目：[pot-app/pot-desktop](https://github.com/pot-app/pot-desktop)
- 离线 OCR 模型与引擎：[RapidOCR](https://github.com/RapidAI/RapidOCR)、[PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)、[paddle-ocr-rs](https://github.com/zibo-chen/paddle-ocr-rs)
- 桌面框架：[Tauri](https://github.com/tauri-apps/tauri)
- 开源协议：[GPL-3.0](./LICENSE)
