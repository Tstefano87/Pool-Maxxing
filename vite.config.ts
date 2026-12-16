import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Pages load on demand (App.tsx). The main chunk is ~1.23 MB (~380 kB gzipped), mostly Firestore,
  // MUI and React. The limit sits just above it so new weight gets noticed.
  build: { chunkSizeWarningLimit: 1260 },
});
