import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Firebase (Firestore + Auth) and MUI are most of the bundle; ~370 kB gzipped is fine here.
  build: { chunkSizeWarningLimit: 1300 },
});
