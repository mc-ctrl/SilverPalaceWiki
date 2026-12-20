import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { summarizeItemVisibility } from './src/data/itemVisibility';
import { buildEquipmentItemGroups } from './src/data/itemGroups';
import { summarizeBlessings } from './src/data/hotelBlessings';
import { summarizeCommissions } from './src/data/commissionCatalog';

const SITE = 'https://sp.csxylic.com';
const itemsPath = fileURLToPath(new URL('../WikiOutput/items.json', import.meta.url));
const equipPath = fileURLToPath(new URL('../WikiOutput/equipment.json', import.meta.url));
const blessPath = fileURLToPath(new URL('../WikiOutput/wantedposterbless.json', import.meta.url));
const commPath = fileURLToPath(new URL('../WikiOutput/commissions.json', import.meta.url));

const rawItems = JSON.parse(readFileSync(itemsPath, 'utf-8'));
const rawEquip = JSON.parse(readFileSync(equipPath, 'utf-8'));
const { collapsedEquipmentVariantIds } = buildEquipmentItemGroups(rawItems.items ?? [], rawEquip);
const { nonPublicRoutableIds } = summarizeItemVisibility(rawItems.items ?? [], {
  collapsedVariantIds: collapsedEquipmentVariantIds,
});

const rawBless = JSON.parse(readFileSync(blessPath, 'utf-8'));
const allBlessings = (rawBless.categories ?? []).flatMap((c) => c.items ?? []);
const { archivedBlessingIds } = summarizeBlessings(allBlessings);

const rawComm = JSON.parse(readFileSync(commPath, 'utf-8'));
const { archivedIds: archivedCommissionIds } = summarizeCommissions(rawComm.tasks ?? []);

const excludedSitemapUrls = new Set([
  ...[...nonPublicRoutableIds].map((id) => `${SITE}/items/${id}/`),
  ...[...archivedBlessingIds].map((id) => `${SITE}/hotel/blessings/${id}/`),
  ...[...archivedCommissionIds].map((id) => `${SITE}/commissions/${id}/`),
]);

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
