import type { Track } from './lib/catalog'
import { safeCopyText } from './lib/compat'
import { useLibrary, type Playlist } from './stores/library'
import { usePlayer } from './stores/player'
import { openContextMenu, openSheet, toast, type MenuPayload, type SheetAction } from './ui'
import router from './router'

/** 根据触发方式决定展示桌面鼠标右键菜单还是移动端底部 ActionSheet */
function presentMenu(payload: MenuPayload, event?: MouseEvent) {
  if (event && event.type === 'contextmenu') {
    openContextMenu(event.clientX, event.clientY, payload)
  } else {
    openSheet(payload)
  }
}

/** 单曲右键 / 更多菜单 */
export function trackMenu(t: Track, opts: { playlistId?: string; queueIndex?: number; event?: MouseEvent } = {}) {
  const lib = useLibrary()
  const player = usePlayer()
  const isLocal = t.id.startsWith('local:')
  const cached = lib.isOffline(t.id)

  const actions: SheetAction[] = [
    { label: '下一首播放', icon: 'queue', run: () => { player.playNext(t); toast('将在下一首播放') } },
    { label: '添加到播放队列', icon: 'list', run: () => { player.addToQueue(t); toast('已添加到队列') } },
    { label: lib.isFav(t.id) ? '取消喜爱' : '喜爱', icon: 'heart', run: () => lib.toggleFav(t.id) },
    { label: '添加到歌单…', icon: 'plus', run: () => playlistPicker(t) },
  ]

  if (!isLocal) {
    if (cached) {
      actions.push({
        label: '移除离线缓存',
        icon: 'trash',
        run: async () => { await lib.removeDownload(t); toast('已移除离线缓存') },
      })
    } else {
      actions.push({
        label: '离线缓存单曲',
        icon: 'download',
        run: async () => {
          toast('开始离线缓存…')
          try {
            await lib.download(t)
            toast(`已离线缓存「${t.title}」`)
          } catch {
            toast('缓存失败，请检查网络')
          }
        },
      })
    }
  }

  actions.push(
    { label: '前往艺人', icon: 'artist', run: () => { player.expanded = false; router.push({ name: 'artist', params: { name: t.artist } }) } },
    { label: '前往专辑', icon: 'note', run: () => { player.expanded = false; router.push({ name: 'album', params: { name: t.album || t.title } }) } },
    { label: '分享歌曲', icon: 'share', run: () => share(t) },
  )

  if (opts.queueIndex != null && opts.queueIndex !== player.index) {
    actions.push({
      label: '从待播清单移除',
      icon: 'close',
      danger: true,
      run: () => { player.removeFromQueue(opts.queueIndex!); toast('已从待播清单移除') },
    })
  }
  if (opts.playlistId) {
    actions.push({ label: '从歌单中移除', icon: 'trash', danger: true, run: () => lib.removeFromPlaylist(opts.playlistId!, t.id) })
  }
  if (isLocal) {
    actions.push({ label: '从本机音乐移除', icon: 'trash', danger: true, run: async () => { await lib.removeLocal(t.id); toast('已从本机音乐移除') } })
  }
  presentMenu({ track: t, actions }, opts.event)
}

/** 侧边栏 / 列表歌单右键菜单 */
export function playlistMenu(pl: Playlist, event?: MouseEvent) {
  const lib = useLibrary()
  const player = usePlayer()
  const tracks = lib.pick(pl.trackIds)
  const actions: SheetAction[] = [
    { label: '播放歌单', icon: 'play', run: () => { if (tracks.length) player.playList(tracks, 0, { shuffle: false }); else toast('歌单为空') } },
    { label: '随机播放', icon: 'shuffle', run: () => { if (tracks.length) player.playList(tracks, 0, { shuffle: true }); else toast('歌单为空') } },
    { label: '重命名歌单', icon: 'list', run: () => { const n = prompt('歌单名称', pl.name); if (n) lib.renamePlaylist(pl.id, n) } },
    { label: '删除歌单', icon: 'trash', danger: true, run: () => { if (confirm(`删除「${pl.name}」？`)) lib.deletePlaylist(pl.id) } },
  ]
  presentMenu({ title: pl.name, subtitle: `${pl.trackIds.length} 首歌曲`, actions }, event)
}

export function playlistPicker(t: Track) {
  const lib = useLibrary()
  openSheet({
    title: '添加到歌单',
    actions: [
      { label: '新建歌单…', icon: 'plus', run: () => { const n = prompt('歌单名称'); if (n) { lib.createPlaylist(n, [t.id]); toast('已创建并添加') } } },
      ...lib.playlists.map((p) => ({ label: p.name, icon: 'list', run: () => { lib.addToPlaylist(p.id, t.id); toast(`已添加到「${p.name}」`) } })),
    ],
  })
}

async function share(t: Track) {
  const text = `${t.title} - ${t.artist} · 星音电台`
  const url = location.href.split('#')[0]
  try {
    if (navigator.share) await navigator.share({ title: t.title, text, url })
    else {
      const ok = await safeCopyText(`${text} ${url}`)
      toast(ok ? '链接已复制' : '当前浏览器不支持剪贴板复制')
    }
  } catch { /* 用户取消 */ }
}
