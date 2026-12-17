# 白银之城 Wiki（Silver Palace Release 1.0 Wiki）

基于《白银之城》Release 1.0 客户端数据整理的纯静态、全 **12 语**玩家 Wiki，部署于 Cloudflare Pages（`https://sp.csxylic.com`）。

支持语言：`简体中文 (zh)` · `English (en)` · `한국어 (ko)` · `繁體中文 (zhtw)` · `日本語 (ja)` · `Deutsch (de)` · `Español (es)` · `Français (fr)` · `Bahasa Indonesia (id)` · `Português (pt)` · `Русский (ru)` · `ภาษาไทย (th)`。

## 环境要求

- Node.js ≥ 24（`build-static-data.mjs` 与 `check-links.mjs` 使用 Node 24 原生 TS 导入）
- npm
- Python 3.12 + Pillow（仅本地运行 `Pyscripts/` 与 `npm run copy-icons` 时需要，CI 构建不依赖）

## 常用命令

```powershell
npm ci                # 安装依赖
npm run dev           # 生成 12 语静态数据 + 本地开发 http://localhost:4321
npm run check         # 生成 12 语静态数据 + astro check 类型检查
npm run build         # prebuild (WebP/字体/12语数据) + astro build + check-links.mjs
npm run preview       # 本地预览构建产物
npm run copy-icons    # 从 ../Data/UI 批量转码 WebP 并清理过期图
npm run check:links   # 校验内链、og:image、manifest JSON 与 CF Pages 规模门禁
```

## 架构摘要

- **单份 HTML + 12 语三轨架构**：每个路由仅生成 1 份简体中文 SSR HTML（全站 **6,436 页**），通过 `public/i18n/{lang}.<hash>.json`、页内 `<script id="page-i18n">` 差量包与 `public/data/*-{lang}.<hash>.json`（含 220 份委托剧情 11 语分片）实现无刷新 12 语切换。
- **自研 12 语轻量 JSON 检索**：按语言拆分为 12 份 `/search/index-{lang}.<hash>.json`，按需懒加载。
- **全量 WebP 图标**：`copy-icons.mjs` 分级转码并生成 6 类大立绘 `*-full.webp`，CI 直接消费已提交的 `public/icons/**/*.webp`。
- **Cloudflare Pages 专属配置**：`public/_redirects`（11 语旧前缀 301 重定向）+ `public/_headers`（静态资源 `immutable` 长缓存），并由 `check-links.mjs` 强制守卫 `≤ 18,000` 文件 / `≤ 20 MB` 单文件门禁。

## 数据更新流程

1. 更新 `../Data` 后，在仓库根目录运行 `python Pyscripts\run_all.py`（自动导出全部 15 个 `WikiOutput/*.json` 并跑 `test_pipeline.py`）。
2. 在 `wiki/` 目录执行 `npm run copy-icons && npm run check && npm run build`。
3. 递增 `public/version.json`，确认 `npm run preview` 验收无误后提交 `WikiOutput/` 与 `wiki/` 推送至 `main`。

当前数据版本：`1.0.0.31`（记录于 `public/version.json`）。
