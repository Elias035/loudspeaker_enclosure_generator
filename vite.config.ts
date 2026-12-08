import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command, isPreview }) => ({
  // The built site is served from GitHub Pages under the repository's name.
  base: command === 'build' || isPreview ? '/loudspeaker_enclosure_generator/' : '/',
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts'],
  },
}));
