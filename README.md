# 星音电台 · Ayer StarRadio Web

全新 HTML5 网页端，Vue 3 + Vite + TypeScript + Pinia，原生 Apple Music 风格。曲库与 Android 端共用 `Ayer-StarRadio` 仓库 `pages/radio-static-v2` 分支的 `data/tracks.json`（多源自动回退）。

## 功能（v0.1.0）
- 四个标签页：主页 / 浏览 / 资料库 / 搜索，带大标题导航和毛玻璃标签栏
- 悬浮迷你播放条，以及能上滑展开的全屏「正在播放」页：封面流光背景、播放/暂停时封面缩放动画、下滑收起
- 中日双语同步歌词（提前 250ms 高亮，点击可跳转）、待播清单、随机播放和循环播放（列表/单曲）
- 播放倍速、睡眠定时（音量渐弱）、音量调节，接入系统 Media Session（锁屏和耳机控制）
- 喜爱、自定义歌单（新建/重命名/删除/移除歌曲）、最近播放、下一首播放、加入播放队列、分享
- 专辑页、按歌名/艺人/专辑/歌词全文搜索、曲库排序、新歌上架提示
- 角色皮肤（星音常态 / 斯蕾缇娅，预留扩展槽位），浅色/深色/跟随系统，可调歌词字号
- JSON 备份导入/导出（与 Android 端互通、自动去重）、PWA 离线外壳

## 开发
```bash
npm install
npm run dev     # 本地开发
npm run build   # 产物位于 dist/
```
推送到 `main` 后，GitHub Actions 会自动部署到 GitHub Pages。
