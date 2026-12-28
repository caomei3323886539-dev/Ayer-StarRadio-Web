import { createRouter, createWebHashHistory } from 'vue-router'

const router = createRouter({
  history: createWebHashHistory(),
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
  routes: [
    { path: '/', name: 'home', component: () => import('./views/HomeView.vue') },
    { path: '/browse', name: 'browse', component: () => import('./views/BrowseView.vue') },
    { path: '/library', name: 'library', component: () => import('./views/LibraryView.vue') },
    { path: '/search', name: 'search', component: () => import('./views/SearchView.vue') },
    { path: '/settings', name: 'settings', component: () => import('./views/SettingsView.vue') },
    { path: '/album/:name', name: 'album', component: () => import('./views/AlbumView.vue') },
    { path: '/collection/:kind/:id?', name: 'collection', component: () => import('./views/CollectionView.vue') },
  ],
})
export default router
