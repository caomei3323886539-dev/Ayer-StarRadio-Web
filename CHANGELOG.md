# 更新日志（CHANGELOG）

本项目遵循语义化版本规范（Semantic Versioning）。

## [v1.0.0] — 正式稳定版（2026-12-29）
### 新增与增强
- **全局错误处理与诊断日志**：新增结构化环形日志系统（`src/lib/logger.ts`），捕获 Vue 组件异常、全局脚本错误与未处理 Promise 异常，提供顶部异常恢复提示条，并在缓存管理中心支持查看最近日志、一键复制/导出诊断报告 JSON。
- **跨浏览器与移动端兼容性加固**：全面补齐 Safari `-webkit-backdrop-filter`、Firefox `::-moz-range-thumb` / `scrollbar-width`、`100vh` → `100dvh` 渐进回退、iOS Safari `playsinline` 音频属性，以及 `safeUuid()` / `safeCopyText()` 降级工具与浏览器内核识别展示。
- **Lighthouse SEO / PWA / 无障碍优化**：完善 `index.html` 的 `description`、`mobile-web-app-capable`、`apple-touch-icon` 与 `<noscript>` 回退，升级 Service Worker 缓存至 `ayer-web-shell-v6`。
- **文档与正式发布**：新增开发与架构文档（`docs/DEVELOPMENT.md`）、完整版本日志（`CHANGELOG.md`）与 `v1.0.0` 全量回归测试套件。

## [v0.5.0] — PWA 与性能优化
- 完善 PWA 安装体验（升级 `manifest.webmanifest`、桌面端一键安装按钮与 iOS 添加主屏指引）及 Service Worker 顶部「立即更新」提示条。
- 本地曲库 IndexedDB 快照缓存（启动秒开）与四层存储统一管理（`src/lib/db.ts`）。
- 封面 `IntersectionObserver` 懒加载与独立 Cache Storage 缓存（`ayer-cover-cache-v1` + 64 项 LRU 对象池）。
- 长列表窗口化虚拟滚动（超过 40 首自动启用，保留拖动排序模式兼容）。
- 6 节点多线路 CDN 指数退避故障恢复与延迟优选。
- 新增缓存与数据管理中心（`/cache`）及浏览器后台播放兼容性体检（Media Session、`setPositionState`、`visibilitychange`）。

## [v0.4.0] — 曲库与个人资料库升级
- 播放队列与上次播放进度持久化恢复。
- 自定义歌单拖动排序与歌曲列表批量管理。
- 搜索历史持久化与「全部 / 歌曲 / 专辑 / 艺人 / 歌词」分类搜索。
- 专辑详情页与艺人主页完善，新增个人播放统计页面（`/stats`）。
- JSON 备份导入前校验报告与同名歌单冲突策略（合并去重 / 保留副本 / 覆盖）。

## [v0.3.0] — 沉浸式播放与角色主题
- 重新设计「现在就听」首页与角色主题横幅。
- 封面动态取色引擎驱动多层流光背景。
- 全屏沉浸式歌词舞台（快捷键 `I`），支持按单曲独立调节歌词时间偏移及「双语 / 仅原文 / 仅译文」切换。
- 结构化角色皮肤配置系统（星音常态 / 斯蕾缇娅）与全局深浅色动效优化。

## [v0.2.2] — Web 桌面端适配
- 桌面端三栏布局（左侧导航栏 + 内容区 + 右侧可开关歌词/待播面板）、平板双栏与移动端横竖屏自适应。
- 桌面端底部常驻播放器、全局键盘快捷键（`Space/K`、`←/→`、`L/Q/I`、`⌘K`、`?` 等）与 macOS 风格鼠标右键菜单。
- 无障碍跳转链接、高对比度焦点环与 `prefers-reduced-motion` 适配。

## [v0.2.1] — 播放稳定性修复
- 完整捕获音频错误与播放失败提示，自动按多线路 CDN 故障转移。
- 修复快速切歌歌词竞态错乱（`AbortController` + 序号校验）与播放队列响应式更新。
- 修正最近播放记录时机，增加全局在线/离线提示横幅与 Service Worker 安全清理边界。
- 建立 Vitest 单元测试体系。

## [v0.2.0] — 离线缓存、本机音乐与黑胶唱片视图
- 单曲与整单离线缓存、本机音乐与 `.lrc` 歌词导入（含 ID3v2 解析）。
- 歌词分享卡片（1080px 高清 PNG 绘制）、Web Audio 4 档音效预设、黑胶唱片与唱针视图、艺人主页与桌面端侧边栏。

## [v0.1.0] — 初始版本
- 基于 Vue 3 + Vite + TypeScript + Pinia 构建 Apple Music 风格星音电台 Web 播放器基础框架，接入线上曲库、中日双语歌词与角色皮肤。
