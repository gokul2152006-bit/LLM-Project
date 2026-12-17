import {defineConfig, loadEnv} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig(({mode}) => {
  const backendPort = loadEnv(mode, '../backend', 'PORT').PORT || '5002';
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5174,
      strictPort: true,
      proxy: {
        '/api': `http://127.0.0.1:${backendPort}`,
        '/reports': `http://127.0.0.1:${backendPort}`,
        '/price-alerts': `http://127.0.0.1:${backendPort}`,
      },
    },
  };
});
