import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [react()],
  // Örnek okul bir üst klasördeki dosyadan okunur.
  server: { fs: { allow: ['..'] } },
  worker: { format: 'es' },
});
