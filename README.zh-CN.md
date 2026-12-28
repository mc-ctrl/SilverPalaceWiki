# 白银之城 Wiki (`sp.csxylic.com`)

[English](./README.md) | 简体中文

[![在线访问](https://img.shields.io/badge/Live-sp.csxylic.com-c7a262?style=flat-square)](https://sp.csxylic.com)
[![维基枢纽](https://img.shields.io/badge/Wiki%20Hub-wiki.csxylic.com-58a6ff?style=flat-square)](https://wiki.csxylic.com)
[![Astro 5](https://img.shields.io/badge/Astro-5.16-ff5d01?style=flat-square&logo=astro&logoColor=white)](https://astro.build)
[![支持语言](https://img.shields.io/badge/Languages-12-46c27b?style=flat-square)](#架构亮点)
[![代码协议: GPL-3.0](https://img.shields.io/badge/Code%20License-GPL--3.0-blue?style=flat-square)](./LICENSE)

基于 Astro 5 构建、部署于 Cloudflare Pages 的《白银之城》（*Silver Palace*）全 **12 语**纯静态玩家资料站与战斗机制百科。

- **在线站点**：https://sp.csxylic.com
- **维基枢纽**：https://wiki.csxylic.com
- **开源仓库**：https://github.com/mc-ctrl/SilverPalaceWiki

---

## 收录模块

| 模块 | 路由 | 内容范围 |
|---|---|---|
| **角色** | `/characters/` | 21 名实装角色，含 Lv.1–80 86 档突破属性（面板整数 / 计算原值切换）、养成差额规划器、技能倍率与扩展攻击隐藏参数（攻击/打击类型标签、打断力、破普通霸体、破防值、地面/空中/倒地九级打击等级、拼刀/部位破坏、攻守顿帧与 9 类来源追溯）、按需加载的**动作帧、抗打断与取消窗口**时间轴（`#char-actions`：789 项动作 / 1,343 阶段，支持 60 Hz 帧与毫秒切换、三轨水平时间条呈现攻击/召唤、动态叠加韧性、双层霸体/无敌与退出延续、受击减伤、闪避/化解窗、合轴切人窗及可接续目标动作表）、天赋互链、**本性展示**（79 张中央透明菱形原画灯箱放大、金银罗马圆章、逐阶阅读/六阶对照双视图与单阶 `#char-persona-1..6` 深链）、时装、同身份动机、**反应釜推荐催化剂**、**希尔伯特旅馆档案与协战技详解**（与常规攻击时间轴严格隔离）及**城中动向流动沙龙技能与红藤专属牌组** |
| **同谋** | `/acquaintances/` | 19 名非主角同谋总览大厅（4 枚 Hash Tab：`#roster` 名录筛选、`#gifts` 27 件礼物双向速查矩阵、`#gallery` 9 处银城漫步 + 7 条密会 + 24 组双主角回忆录 CG、`#rules` 9 项日常默契度获取规则 + 5 处事务所点位 + 5 篇官方说明）与 19 个完整同谋个人档案页（含 6 列默契等级回报、情报、特别来信、角色故事任务与可筛选语录） |
| **动机** | `/motives/` | 72 件动机（70 普通 + 2 深层动机），含 Lv.1–80 面板/原值成长曲线、养成差额规划器与逐级回收经验（深层动机封顶 6 阶 / 共感 1 阶且不可作强化/共感/分解材料）、全 12 语共感效果与副属性联动、至多 7 阶升格心谜揭示背面卡面及记述，以及同身份角色与礼盒来源反查 |
| **装备** | `/equipment/` | 64 件行装（覆盖 Lv.20–70 × 1–5★ 共 1,280 档规格，支持面板值/计算原值切换、0–5 级精炼滑块、动态分解返还与全档位对照矩阵）、29 件启示（覆盖 1–5★ 共 145 档现行规格，支持稀有度与 0–5 级研读切换、统一对照矩阵、附记条件概率双池、双向续篇定位与旅馆 5★ 来源绑定）及 16 套四件套套装（官方组合立绘、历练预览与客户端自动穿戴参考） |
| **反应釜** | `/reactor/` | 21 种现行常规配队催化剂、`1+2+4` 累加功率与危情等级扩容规则、5 套联动体系图谱、21/21 全量获取来源、角色推荐互链及交互式 **4 人队伍功率与一键装配模拟器** |
| **物品** | `/items/` | 1,323 件公开物品（93 组行装/启示镜像聚合物品页附规格星级切换器与原始 ID 表、默契回报/稳定剂/入住招待券 12 语差异副标题及结构化来源；96 条副本套装预览与 347 条旧版/内部条目按 `noindex` 归档，旧装备物品 URL 由 `404.astro` 自动跳转） |
| **敌人** | `/enemies/` | 102 名敌人档案，含 Lv.1–120 基础属性（面板整数 / 计算原值切换与实例属性变体）、类别、图鉴描述、固有战斗机制与装甲/元素抗性、历练/假想实验出没溯源，以及按需加载的**招式参数、预警时间轴与战斗场景变体**分区（`#enemy-moves`：98/102 公开敌人原型、1,054 项战斗招式 / 1,725 阶段、46 个原型 / 70 个战斗场景变体；支持「时间轴视图 ↔ 参数明细表」双视图与 60 Hz 帧/毫秒切换；完整披露攻击倍率、属性/攻击/打击标签、打断力、破普通霸体、地面/空中/倒地九级打击等级、移动/闪避受击硬直、攻守顿帧与弹反回馈；三轨水平时间条呈现黄/红/蓝预警闪光、直接/持续/一跳召唤命中与友军团队效果，以及敌方双层霸体、正负动态韧性易伤窗口、眩晕锁/眩晕上限锁、踉跄锁与正面格挡值） |
| **假想实验** | `/abyss/` | 3 期课题、24 层、44 房间（含敌方关卡属性倍率、编队/波次/随机刷怪规则与星级奖励明细） |
| **历练** | `/dungeons/` | 5 大分类、26 组共 156 关（全量客户端奖励预览，其中 120 关附历史掉落配置参考明细、36 关明确标注仅预览，隔离内部掉落箱与未收录编号），含精力/危情等级/每周共享限次、敌方关卡属性倍率与刷怪规则、六阶对比表与跨模块双向反查 |
| **希尔伯特旅馆** | `/hotel/` | **8 大攻略动线馆区**：**层级与掉落**（`/hotel/tiers/`，3 大主题层级、16 档难度参数、21 件启示 7 选 2 速查矩阵、8/12/13 步路线图与构建期 SVG 成长曲线）、**旅馆事件**（`/hotel/events/` + 40 个全 12 语分支剧本，支持非中 11 语懒加载、双主角视角切换、交互推演与战斗敌波追溯）、**21 名角色旅馆档案与 19 套官方推荐配队**、**126 张公开实装礼宾卡**（55 张遗留归档 `noindex`）、**78 枚现行主池催化剂**（39 基础 + 39 进化，含正向进化链与层级池；191 枚遗留/草稿归档 `noindex`）、**28 件公开实装纪念品**（25 现行商店 + 3 事件负面；26 件旧 CBT 归档 `noindex`）、**54 个会员特权天赋节点**（总计 2,700 印章）与 **奖励与规则**（`/hotel/rewards/`，30 级赛季战令、双档每周报酬、带世界等级上限预警的刷本场次速算器、局内经济与 5 篇官方说明），并与装备/敌人/物品/成就/雀鸟邮件与委托 5 模块双向互链 |
| **成就** | `/achievements/` | 5 大分类、21 个分组共 265 项成就 |
| **委托** | `/commissions/` | 198 条公开委托（7 大类型主线优先、7 组去重逻辑集合，重案追踪合并为序幕与第一章·焚尽灰姑娘六幕拓扑序，支持类型胶囊/联动集合/仅看含剧情筛选、详情页前后置任务链与同案阶段导航及解锁功能标签；其中 155 条公开 / 164 条全量接入完整 12 语分支剧情剧本：1,750 场景、13,230 句台词，支持雾宁/海基双主角视角实时切换；36 条测试/孤立废弃/旧悬赏/纯外壳条目按 `noindex` 归档） |
| **记忆宫殿** | `/memory-vault/` | 175 条全 12 语馆藏档案（4 大展厅）：57 篇典籍馆藏（5 类载体排版与双主角视角适配）、9 条街谈巷议（含街区底图与探听条件）、109 条城区观察志（3 大区 / 11 街区按需 12 语筛选）及命运启示门户 |
| **雀鸟邮件** | `/sparrow-mail/` | 36 封全 12 语实装书信（私人书信 25 / 事务归档 8 / 成就记录 3，含 47 条玩家回信与 40 封角色回信分支、3 封火漆密信与双主角称谓/名讳实时切换），并与同谋档案、14 条委托剧情、19 件特别来信物品、希尔伯特旅馆及城中动向闭环互链 |
| **城中动向** | `/city-affairs/` | 共 44 页（7 分区 + **37 个万能事务关卡详情页**），完整覆盖知名度 Lv.1–10 进度奖励与空闲行程规则、**内幕交换**（Shop 302 全 71 商品 + 交互式**兑换预算清单与链接分享**）、**流动沙龙**（4 处地标、15 名角色派遣技能 + **日产与房产证券消耗测算器**）、**红藤秘弈**（72 知情者含 5 版本价目切换、18 秘术、9 拉格、8 强化、9 牌型 Lv.1–20 实时滑块、20 级红藤漫游与 **23 个角色牌组关卡详情页**，含构建期 SVG 目标分曲线、484 回合明细、宿命概率与同难度跨牌组切换）、**咖啡工坊**（**8 个关卡详情页**，含逐单时间轴、理论得分公式、峰值营业 50 档速算器与 132 条可检索订单）、**皇家骑术竞技赛**（**4+2 共 6 个赛道详情页**，含交互式 SVG 赛道机关分布图、1st/2nd/3rd 官方名次奖励、4 视图图集与 AI 橡皮筋曲线）及**侦破高危人员**（权威街区、可展开敌方波次、宝箱收益与 157 条观察弹幕词库），与物品/角色/同谋/动机/雀鸟邮件/敌人/成就 7 个既有模块双向联动 |
| **机制研究专栏** | `/guides/` | 中英双语《白银之城战斗与数值机制导论》，含构建期 SSR KaTeX 公式与无损图集，附[谐振暴击计算器](https://sp.csxylic.com/guides/mechanics/resonance/) |
| **教程百科** | `/tutorials/` | 110 条游戏内教程（探索 37 / 系统 18 / 战斗 13 / 玩法 42）、233 页图文与说明（122 张保留透明圆角原配图支持灯箱放大 + 111 页纯文字演示说明）、13 个三端差异页统一「键鼠 / 手柄 / 触屏」切换器与 12 语语义 `<kbd>` 按键胶囊、Ctrl+K 差异分标题 `#step-*` 直达锚点，以及经正文核实的 34 条教程 ↔ 21 个站内资料页双向互链 |
| **更新日志** | `/changelog/` | 按公测版本里程碑（`v1.0.0.17` → `v1.0.0.41`）归档的站内双语更新日志时间线，支持按变更类型、关联模块与关键词筛选，并附 GitHub Commit 溯源与首页最近更新摘要 |

---

## 架构亮点

- **单份 HTML + 12 语零倍增静态架构**：全站每个路由仅生成 **1 份简体中文 SSR HTML**（共 4,057 页），避免因多语前缀导致文件数膨胀 12 倍。全部 **12 种游戏语言**（`zh / en / ko / zhtw / ja / de / es / fr / id / pt / ru / th`）通过三轨机制在客户端零刷新切换：
  1. 带内容哈希的全局 UI 词典（`/i18n/{lang}.<hash>.json`）；
  2. 每页仅含该页差量译文的轻量内嵌包（`<script id="page-i18n" type="application/json">`）；
  3. 按需懒加载的列表、动作、敌人招式与分桶剧情 JSON（`/data/*-{lang}.<hash>.json`、`/data/character-actions-{id}.<hash>.json` 与 `/data/enemy-moves-{id}.<hash>.json`，含 21 份脱敏角色动作时间轴分片、98 份脱敏敌人招式与预警时间轴分片、12 份角色动作与 12 份敌人招式多语词典、48 份城中动向按需多语包与 220 份委托剧情 11 语分片）。
- **无后端轻量检索**：12 份按语言独立打包的紧凑 JSON 索引（`/search/index-{lang}.<hash>.json`），支持 `Ctrl+K` / `/` 快捷键按需拉取。
- **全量 WebP 图标与字体优化**：`wiki/public/icons/` 统一提供 WebP 图标与 9 类高画质灯箱原图（`*-full.webp`，含 79 张角色本性透明菱形原画）及 122 张透明圆角教程配图，配合自托管西文/西里尔 WOFF2 与分片 CJK 衬线标题子集。
- **严格构建与部署门禁**：`wiki/scripts/check-links.mjs` 在构建期强制校验全站**大小写敏感**内链与动态图标存在性（避免 Windows 本地掩盖 Linux/CF Pages 404）、全页面 `page-i18n` 索引零越界、语义回归断言，以及 Cloudflare Pages 规模红线（总文件 `≤ 18,000`、单文件 `≤ 20 MB`）。

---

## 仓库目录结构

本开源仓库仅追踪纯静态站点源码、构建校验脚本、预转码 WebP 图标资源以及规范化的 `WikiOutput/*.json` 数据层：

```text
.
├── LICENSE                  # GPL-3.0 开源协议（仅适用于原创网站源码与构建脚本）
├── README.md                # 英文说明文档
├── README.zh-CN.md          # 简体中文说明文档
├── WikiOutput/              # 供 Astro 消费的 20 份规范化结构数据 JSON（含 index.json、character_actions/ 与 enemy_moves/）
│   ├── index.json
│   ├── characters.json
│   ├── character_actions/   # 21 名实装角色的动作时间轴与抗打断分片（含 index.json）
│   ├── enemy_moves/         # 98 名公开敌人的招式参数与预警时间轴分片（含 index.json）
│   ├── reactor.json
│   ├── memory_vault.json
│   ├── sparrow_mail.json
│   ├── city_affairs.json
│   ├── hotel.json
│   ├── commissions.json
│   ├── commissions_dialogues.json
│   ├── tutorials.json
│   └── ...
└── wiki/                    # Astro 5 静态站点工程
    ├── astro.config.mjs
    ├── package.json
    ├── README.md            # 前端子项目开发速查
    ├── public/              # 预构建 WebP 图标、场景图、字体、_headers、_redirects、version.json
    ├── scripts/             # 静态数据/搜索构建、富文本单元测试与断链/门禁校验脚本
    └── src/                 # Astro 页面、组件、TypeScript 数据层与分层样式表
```

> **说明**：原始客户端解包文件、本地提取管线脚本及内部过程文档均通过 `.gitignore` 排除，不包含在本开源仓库中。

---

## 本地开发与构建校验

### 环境要求

- **Node.js >= 24**（`wiki/scripts/*.mjs` 直接使用 Node 24 原生 TypeScript 导入）
- **npm**

### 常用命令

```bash
cd wiki
npm ci                # 安装依赖
npm run dev           # 生成 12 语静态数据并启动本地开发服务器 (http://localhost:4321)
npm run check         # 生成数据 + 运行全量单元测试 + astro check 类型检查
npm run build         # 完整生产构建 (prebuild + astro build + check-links 门禁 + 单元测试)
npm run preview       # 本地预览构建产物
npm run check:links   # 单独运行断链、翻译越界、语义回归与 CF Pages 规模门禁校验
npm run sync:changelog # 扫描本地 git 提交并按需生成更新日志草稿骨架（--write / --ignore）
```

### Cloudflare Pages 部署配置

- **Root directory（根目录）**：`wiki`
- **Build command（构建命令）**：`npm run build`
- **Build output directory（输出目录）**：`dist`
- **Node.js 版本**：`24`（环境变量设置 `NODE_VERSION=24`）

`copy-icons.mjs`、`sync-guides.mjs` 与 `build-cjk-fonts.mjs` 均内置 CI 环境探测，缺少本地原始资源目录时会自动跳过转换并直接消费已提交的 `wiki/public/` 资源。

---

## 参与贡献

欢迎通过 Issue 或 Pull Request 参与改进前端交互、样式适配、12 语界面翻译（`wiki/src/data/i18n.ts`、`wiki/src/data/characterMotiveStrings.ts`、`wiki/src/data/characterActionStrings.ts`、`wiki/src/data/enemyMoveStrings.ts`、`wiki/src/data/dungeonStrings.ts`、`wiki/src/data/hotelStrings.ts`、`wiki/src/data/commissionStrings.ts`、`wiki/src/data/cityAffairsStrings.ts`、`wiki/src/data/tutorialStrings.ts` 与 `wiki/src/data/changelogStrings.ts`）、社区敌方招式人工命名覆盖层（`wiki/src/data/editorial/enemyMovesEditorial.json`）以及机制/数据勘误。

提交 PR 前请在 `wiki/` 目录下确保以下命令全部通过：

```bash
npm run check && npm run build
```

---

## 开源协议与版权免责声明

- **网站源码协议**：本项目 `wiki/src/` 与 `wiki/scripts/` 下的原创前端源码、样式与构建校验脚本采用 **GNU General Public License v3.0 (GPL-3.0)** 协议开源，详见根目录 [LICENSE](./LICENSE)。
- **游戏衍生数据与美术资源版权**：`WikiOutput/*.json` 中的游戏结构化数据、多语言游戏文本以及 `wiki/public/icons/`、`wiki/public/art/`、`wiki/public/brand/` 等美术与图标资源**不适用** GPL-3.0 代码开源协议。上述内容及《白银之城》（*Silver Palace*）相关角色、文案、美术与商标之知识产权均归属 **©HappyElements / ©乐元素** 及相关权利方所有。
- **非商用粉丝百科声明**：本项目为非官方、非商业性质的玩家资料查询站，仅用于游戏机制研究与社区查阅。如权利方对任何游戏衍生内容存在异议，请提交 Issue 或联系维护者，我们将及时配合处理或下架。
