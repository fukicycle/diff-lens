import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(() => {
  return {
    base: '/diff-lens/',
    plugins: [react()],
  };
});
