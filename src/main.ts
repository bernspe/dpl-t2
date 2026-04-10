import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { seedLocalStorage } from '@/mock-data.ts'

const app = createApp(App)

app.use(createPinia())
// seedLocalStorage()
app.mount('#app')
