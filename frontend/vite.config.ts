import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Izinkan host production dipetakan ke localhost saat pengembangan lokal
    // (mis. Chrome dengan --host-resolver-rules) agar halaman utama amanira.id
    // dan subdomain masjid/demo dapat dicoba tanpa mengubah kode.
    allowedHosts: ['amanira.id', '.amanira.id'],
    proxy: {
      '/api': {
        target: 'http://localhost:5100',
        changeOrigin: true,
      },
    },
  },
});
