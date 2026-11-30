import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-three': ['three'],
          'vendor-ol': ['ol'],
          'vendor-spatial': ['@turf/turf', '@supabase/supabase-js'],
        },
      },
    },
  },
});
