import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { vxeDeps } from './vxeDepsPlugin.ts';

export default defineConfig({
  plugins: [react(), vxeDeps()],
  test: {
    include: ['src/**/*.test.ts'],
  },
});
