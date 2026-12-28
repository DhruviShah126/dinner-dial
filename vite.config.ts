import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // During `npm run dev`, forward /api to a local `wrangler dev` on port 8787.
    proxy: { '/api': 'http://localhost:8787' },
  },
});
