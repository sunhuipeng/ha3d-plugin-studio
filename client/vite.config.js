import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5175,
    /* 枚举与服务端共用仓库根的 shared/plugin-types.json，dev 下允许 Vite 读到 client/ 之外 */
    fs: { allow: ['..'] },
    proxy: {
      // 开发时 API 转发到本地 studio 服务（node server.js）
      '/api': 'http://localhost:8098',
    },
  },
  build: { outDir: 'dist', emptyOutDir: true },
});
