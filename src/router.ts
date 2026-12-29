import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from './views/HomeView.vue'
import BrowseView from './views/BrowseView.vue'
import LibraryView from './views/LibraryView.vue'
import SearchView from './views/SearchView.vue'
import SettingsView from './views/SettingsView.vue'
import AlbumView from './views/AlbumView.vue'
import ArtistView from './views/ArtistView.vue'
import CollectionView from './views/CollectionView.vue'
import StatsView from './views/StatsView.vue'
import CacheCenterView from './views/CacheCenterView.vue'

// 静态打包所有视图（总计 < 15KB gzip），确保首次打开后断网也能零延迟访问任意页面
const router = createRouter({
  history: createWebHashHistory(),
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/browse', name: 'browse', component: BrowseView },
    { path: '/library', name: 'library', component: LibraryView },
    { path: '/search', name: 'search', component: SearchView },
    { path: '/settings', name: 'settings', component: SettingsView },
    { path: '/stats', name: 'stats', component: StatsView },
    { path: '/cache', name: 'cache', component: CacheCenterView },
    { path: '/album/:name', name: 'album', component: AlbumView },
    { path: '/artist/:name', name: 'artist', component: ArtistView },
    { path: '/collection/:kind/:id?', name: 'collection', component: CollectionView },
  ],
})
export default router
