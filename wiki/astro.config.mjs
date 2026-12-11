import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  // 正式服独立子域 sp.csxylic.com（Cloudflare Pages 零 base 部署）。
  // 全站采用「单份 HTML + 12 语差量包」架构，避免生成 12 倍重复 HTML 触发文件数上限。
  site: 'https://sp.csxylic.com',
  output: 'static',
  build: {
    format: 'directory',
  },
  integrations: [sitemap()],
});
