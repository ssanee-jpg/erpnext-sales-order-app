import { createApp } from 'vue'
import App from './App.vue'
import './src_db.js'  // Import database - CRITICAL!

console.log('main.js loaded - creating Vue app...');

const app = createApp(App)
app.mount('#app')

console.log('Vue app mounted successfully');
