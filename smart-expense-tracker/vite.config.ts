import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  server: { proxy: { '/api': 'http://localhost:8787' } },
  plugins: [react(), VitePWA({
    registerType: 'autoUpdate',
    includeAssets: ['favicon.svg'],
    manifest: {
      name: 'Smart Expense Tracker', short_name: 'SmartExpense',
      description: 'จัดการรายรับรายจ่ายและอ่านสลิปอัตโนมัติ',
      theme_color: '#071b2d', background_color: '#f4f7f8',
      display: 'standalone', start_url: '/',
      icons: [
        { src: '/pwa-icon.svg', sizes: 'any', type: 'image/svg+xml' },
        { src: '/pwa-icon.svg', sizes: 'any', type: 'image/svg+xml' }
      ]
    },
    workbox: { navigateFallback: '/index.html', globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'] }
  })]
})
