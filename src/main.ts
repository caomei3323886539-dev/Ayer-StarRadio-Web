import { createApp } from 'vue'
import { createPinia } from 'pinia'
import './style.css'
import App from './App.vue'
import router from './router'
import { initPwa } from './lib/pwa'
import { installGlobalErrorHandlers, lastFatalError, logger } from './lib/logger'

installGlobalErrorHandlers()

const app = createApp(App)
app.config.errorHandler = (err, _instance, info) => {
  const msg = err instanceof Error ? err.message : String(err || '组件渲染异常')
  logger.error('vue', `${info}: ${msg}`, err)
  lastFatalError.value = `界面出现异常（${info}），可点击重新加载或查看诊断日志。`
}

app.use(createPinia()).use(router).mount('#app')
logger.info('app', 'Ayer StarRadio Web v1.0.0 started')
initPwa()
