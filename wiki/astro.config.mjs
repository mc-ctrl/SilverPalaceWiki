import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { summarizeItemVisibility } from './src/data/itemVisibility';

const SITE = 'https://sp.csxylic.com';
const itemsPath = fileURLToPath(new URL('../WikiOutput/items.json', import.meta.url));
const rawItems = JSON.parse(readFileSync(itemsPath, 'utf-8'));
const { nonPublicRoutableIds } = summarizeItemVisibility(rawItems.items ?? []);
const excludedSitemapUrls = new Set(
  [...nonPublicRoutableIds].map((id) => `${SITE}/items/${id}/`),
);

// https://astro.build/config
export default defineConfig({
  // 正式服独立子域 sp.csxylic.com（Cloudflare Pages 零 base 部署）。
  // 全站采用「单份 HTML + 12 语差量包」架构，避免生成 12 倍重复 HTML 触发文件数上限。
  site: SITE,
  output: 'static',
  build: {
    format: 'directory',
  },
  integrations: [
    sitemap({
      filter: (page) => !excludedSitemapUrls.has(page),
    }),
  ],
});
