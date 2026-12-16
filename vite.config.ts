import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The Firebase SDK (Firestore + Auth) is most of the bundle; ~275 kB gzipped is fine here.
  build: { chunkSizeWarningLimit: 1000 },
});
