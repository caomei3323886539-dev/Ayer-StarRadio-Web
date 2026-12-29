# 星音电台 Web · 开发与架构文档

本文档面向参与 `Ayer-StarRadio-Web` 维护与二次开发的开发者，说明项目架构、核心数据流、缓存层级、跨浏览器兼容策略与发布流程。

## 1. 技术栈与约束

- **框架**：Vue 3 (`<script setup lang="ts">`) + TypeScript + Vite 8 + Pinia + Vue Router 4（Hash 路由，适配 GitHub Pages 静态托管与离线回退）
- **测试**：Vitest 5 + `happy-dom`
- **定位**：纯 HTML5 网页端与 PWA 桌面/移动端应用（本仓库不包含原生 Android 代码）
- **曲库数据源**：读取 [Ayer-StarRadio](https://github.com/caomei3323886539-dev/Ayer-StarRadio) 仓库 `pages/radio-static-v2` 分支的 `data/tracks.json`

## 2. 目录结构

```text
├── public/
│   ├── icon.svg                  # 应用矢量图标（any / maskable）
│   ├── manifest.webmanifest      # PWA 清单（shortcuts、window-controls-overlay）
│   └── sw.js                     # Service Worker（外壳缓存与离线音频/封面保护）
├── src/
│   ├── components/               # 可复用 UI 组件（播放条、沉浸歌词、黑胶、虚拟滚动等）
│   ├── lib/
│   │   ├── backgroundAudio.ts    # Media Session 状态与锁屏进度同步、能力体检
│   │   ├── backup.ts             # JSON 备份校验、冲突分析与合并策略
│   │   ├── catalog.ts            # 曲库规范化与多 CDN 候选 URL 生成
│   │   ├── cdnHealth.ts          # 6 节点 CDN 指数退避健康追踪与延迟优选
│   │   ├── compat.ts             # 跨浏览器 UUID、剪贴板降级与内核识别
│   │   ├── coverCache.ts         # 封面独立 Cache Storage + 64 项 LRU 对象池
│   │   ├── db.ts                 # IndexedDB 统一管理（曲库快照 / 本机音乐 / 配额体检）
│   │   ├── effects.ts            # Web Audio API 4 档音效预设
│   │   ├── logger.ts             # 结构化环形日志缓冲、全局异常捕获与诊断报告导出
│   │   ├── lyrics.ts             # 双语 LRC 解析与歌词时间偏移
│   │   ├── network.ts            # 在线/离线网络监测
│   │   ├── offline.ts            # 音频离线缓存、ID3v2 解析与本机导入
│   │   ├── palette.ts            # 封面动态取色与暗部对比度保护
│   │   ├── pwa.ts                # PWA 安装提示与 SW 版本更新控制
│   │   ├── shortcuts.ts          # 全局键盘快捷键分发
│   │   ├── swCachePolicy.ts      # SW 缓存清理与同源 scope 策略（与 public/sw.js 同步）
│   │   ├── themes.ts             # 角色皮肤配置系统（星音常态 / 斯蕾缇娅）
│   │   └── virtualList.ts        # 虚拟滚动窗口纯函数计算
│   ├── stores/
│   │   ├── library.ts            # 曲库、喜爱、歌单、最近播放、搜索历史与个人统计
│   │   ├── player.ts             # 播放队列、持久化恢复、切歌竞态保护与多线路回退
│   │   └── settings.ts           # 外观模式、角色皮肤、歌词设置
│   └── views/                    # 路由页面（静态全量打包，保证离线路由 100% 可用）
└── tests/                        # Vitest 单元测试与回归测试套件
```

## 3. 四层存储与缓存架构

| 存储层 | 命名 / Key | 用途 | 清理策略 |
| --- | --- | --- | --- |
| Service Worker 外壳 | `ayer-web-shell-v6` | HTML/JS/CSS 应用壳离线启动 | 新版 SW 激活时仅清理旧 `ayer-web-shell-*` |
| 离线音频缓存 | `ayer-offline-audio-v1` (Cache Storage) | 用户主动下载的单曲/整单音频 | **受保护**，仅在缓存中心或设置页手动清理 |
| 封面图片缓存 | `ayer-cover-cache-v1` (Cache Storage) | 懒加载封面持久缓存 + 64 项内存 LRU | **受保护**，可在缓存中心一键清理 |
| IndexedDB 数据 | `ayer-catalog-cache` / `ayer-local-music` | 曲库目录快照（0ms 秒开）与导入的本机音频 | 写入前自动剥离 Vue Proxy；支持单独清理 |
| `localStorage` | `ayer-starradio-web:*` / `ayer:*` | 歌单、喜爱、播放进度、主题与搜索历史 | 支持 JSON 备份导出与冲突校验导入 |

## 4. 多线路故障恢复机制

1. 曲库与音频/封面均配置 6 条候选线路（GitHub Pages 主源、GitHub Raw、gh-proxy、jsDelivr Fastly / Gcore / 全球节点）。
2. [`cdnHealth.ts`](../src/lib/cdnHealth.ts) 为每个节点维护失败次数、指数退避冷却时间（30s → 60s → 120s → 300s）与最近成功延迟。
3. 每次请求优先选择健康且延迟更低的线路；冷却到期后自动重新纳入探测，且所有线路绝不彻底丢弃。

## 5. 跨浏览器与移动端兼容说明

- **Chrome / Edge（Chromium）**：完整支持 PWA 一键安装、`window-controls-overlay`、Media Session 锁屏进度条、Web Audio 与 Cache Storage。
- **Firefox**：已补齐 `::-moz-range-thumb` 滑块样式与 `scrollbar-width: thin`，支持 Media Session 与离线缓存。
- **Safari / iOS Safari**：
  - 全站毛玻璃均同时声明 `backdrop-filter` 与 `-webkit-backdrop-filter`。
  - 视口高度采用 `100vh` + `100dvh` 渐进回退，兼容安全区 `env(safe-area-inset-*)`。
  - `<audio>` 默认启用 `playsinline` / `webkit-playsinline`，并提供「添加到主屏幕」引导以获得更稳定的锁屏后台控制。
  - `safeUuid()` 与 `safeCopyText()` 兼容旧版 Safari 或非 HTTPS 局域网调试环境。
- **横竖屏响应式断点**：桌面/平板双栏采用 `(min-width: 768px) and (min-height: 521px)`，避免横屏手机（如 `844×390`）误触发桌面侧边栏。

## 6. 本地开发、测试与发布

```bash
npm ci          # 严格按 lockfile 安装依赖
npm run dev     # 本地开发服务器
npm test        # 运行全量 Vitest 单元测试与回归测试
npm run build   # TypeScript 类型检查 (vue-tsc -b) + Vite 生产构建
npm run preview # 本地预览 dist/
```

推送至 `main` 分支后，GitHub Actions 会自动执行 `npm ci` → `npm test` → `npm run build` → 部署至 GitHub Pages。
