<img width="160px" src="public/icon.svg" align="left"/>

# Pot Lite

> A slimmed, actively maintained fork of [pot-app/pot-desktop](https://github.com/pot-app/pot-desktop)  
> Focused on **OpenAI-compatible LLM translation with Prompt Presets**, **statically embedded offline RapidOCR (PP-OCRv5)**, and **on-demand multi-screenshot Vision analysis**.

![License](https://img.shields.io/github/license/Klutton/pot-desktop.svg)
![Tauri](https://img.shields.io/badge/Tauri-1.8-blue?logo=tauri)
![Rust](https://img.shields.io/badge/-Rust-orange?logo=rust&logoColor=white)
![React](https://img.shields.io/badge/-React-61DAFB?logo=react&logoColor=black)
![RapidOCR](https://img.shields.io/badge/OCR-RapidOCR%20PP--OCRv5-green)

<br/>
<hr/>

<div align="center">
<h3><a href="./README.md">中文</a> | English</h3>
</div>

## Overview

Since upstream `pot-desktop` is no longer maintained and many bundled free translation/TTS endpoints have broken, **Pot Lite** strips out legacy bloat (17 dead/redundant translation providers, plugin runtime, local HTTP server, cloud backup, auto-updater, clipboard monitor, and heavy 22-language detection models) and rebuilds the core workflow around modern LLM + local OCR usage:

- **Statically Embedded Offline RapidOCR (PP-OCRv5)**: Bundles official PP-OCRv5 mobile detection/recognition + PP-OCRv4 angle classification ONNX models (21 MB total) and statically linked ONNX Runtime (`paddle-ocr-rs` + `ort`) directly into a single self-contained binary with **zero external DLLs**. Lazy-loaded on first screenshot with reading-order line clustering and low-confidence icon/sticker noise filtering.
- **Unified Screenshot OCR & On-Demand Vision Workflow**: Merges separate Recognize and Screenshot Translate windows into one popup. Screenshots extract editable text offline first (without auto-burning LLM tokens), support appending multiple screenshots seamlessly, and provide an on-demand **Vision Analyze** card that sends all attached screenshots to a multimodal OpenAI-compatible Vision LLM when plain text is not enough (memes, stickers, formulas, complex layouts).
- **Dedicated Prompt Presets (`/prompts`)**: Configure one OpenAI-compatible LLM service and switch prompt presets directly from the translate popup header (shared with Vision analysis). Built-in presets include Academic Translation, Casual Translation, Word Breakdown, and Joke/Context Explainer (`keepTargetLanguage` enabled so explanations always respond in your target language).
- **Full Markdown Rendering**: Renders GFM Markdown (`react-markdown` + `remark-gfm` + `remark-breaks`) for structured LLM translations, tables, lists, and code blocks.
- **4 Reliable Translation Engines**:
  - **OpenAI-compatible LLM** (DeepSeek, OpenAI, SiliconFlow, OpenRouter, Ollama, etc.) with proxy-aware Rust SSE streaming, URL normalization, and `<think>` stripping
  - **DeepL** (official Free/Pro Auth Key or DeepLX)
  - **Google Translate** (null-safe parser + clean 429 rate-limit messages)
  - **Tencent TMT**
- **Kept Essentials**: Native Web Speech API TTS (replacing dead Lingva), SQLite translation history, Anki / Eudic vocabulary export, local JSON config import/export, and Chinese/English UI.

---

## Installation

Download prebuilt packages from [Releases](https://github.com/Klutton/pot-desktop/releases/latest):

- **Windows (x64)**: NSIS installer (`pot_*_x64-setup.exe`), MSI (`pot_*_x64_en-US.msi`), or standalone zero-DLL portable binary (`pot_*_x64_portable.exe`)
- **macOS**: `pot_*_aarch64.dmg` (Apple Silicon) or `pot_*_x64.dmg` (Intel). If Gatekeeper blocks first launch, run:
  ```bash
  sudo xattr -d com.apple.quarantine /Applications/pot.app
  ```
- **Linux (x64)**: `.deb`, `.rpm`, and `.AppImage`

---

## Building from Source

Prerequisites: **Node.js >= 20**, **pnpm >= 9**, **Rust >= 1.86**. The 3 RapidOCR ONNX models are already committed under `src-tauri/models/`.

```bash
git clone https://github.com/Klutton/pot-desktop.git
cd pot-desktop
pnpm install

# Ubuntu 22.04 Linux dependencies:
# sudo apt-get install -y libgtk-3-dev libwebkit2gtk-4.0-dev libayatana-appindicator3-dev librsvg2-dev patchelf libxdo-dev libxcb1 libxrandr2 libdbus-1-3

pnpm tauri dev    # development
pnpm tauri build  # production installers & binary
```

---

## Credits & License

- Upstream: [pot-app/pot-desktop](https://github.com/pot-app/pot-desktop)
- Offline OCR: [RapidOCR](https://github.com/RapidAI/RapidOCR), [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), [paddle-ocr-rs](https://github.com/zibo-chen/paddle-ocr-rs)
- Framework: [Tauri](https://github.com/tauri-apps/tauri)
- License: [GPL-3.0](./LICENSE)
