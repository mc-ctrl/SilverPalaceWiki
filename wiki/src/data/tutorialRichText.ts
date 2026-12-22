import type { Locale } from './i18n.ts';
import type { LocalizedText } from './shared.ts';
import { renderRichText, stripRichText } from './richText.ts';

export type TutorialInputDevice = 'keyboard' | 'gamepad' | 'touch';

export const TUTORIAL_INPUT_DEVICES: readonly TutorialInputDevice[] = [
  'keyboard',
  'gamepad',
  'touch',
];

const DEVICE_TO_UE_TOKEN: Record<TutorialInputDevice, string> = {
  keyboard: 'Keyboard',
  gamepad: 'Gamepad',
  touch: 'Touch',
};

/**
 * 教程百科全量 7 个动作占位键的 12 语上下文可读译名（来自客户端同页官译与游戏术语，绝不臆测玩家自定义键位）。
 * 特别约束：SpecialMoveAction 在教程百科仅用于钩索/滑索（2009111/2009112），严禁误标为「退出」；
 * EnterAbsorb 在教程百科仅用于液银操控（2002411）。
 */
export const TUTORIAL_ACTION_LABELS: Record<string, Record<Locale, string>> = {
  Drifting: {
    zh: '漂移',
    en: 'Drift',
    ko: '드리프트',
    zhtw: '甩尾',
    ja: 'ドリフト',
    de: 'Driften',
    es: 'Derrapar',
    fr: 'Déraper',
    id: 'Drift',
    pt: 'Derrapar',
    ru: 'Занос',
    th: 'ดริฟต์',
  },
  SpeedUp: {
    zh: '加速',
    en: 'Dash',
    ko: '가속',
    zhtw: '加速',
    ja: 'ダッシュ',
    de: 'Sprinten',
    es: 'Acelerar',
    fr: 'Sprinter',
    id: 'Dash',
    pt: 'Avançar',
    ru: 'Ускорение',
    th: 'แดช',
  },
  EnterRiding: {
    zh: '骑乘',
    en: 'Mount',
    ko: '탑승',
    zhtw: '騎乘',
    ja: '騎乗',
    de: 'Reittier',
    es: 'Montar',
    fr: 'Monture',
    id: 'Mount',
    pt: 'Montar',
    ru: 'Скакун',
    th: 'ขี่ม้า',
  },
  EnterFocus: {
    zh: '观察',
    en: 'Observe',
    ko: '관찰',
    zhtw: '觀察',
    ja: '観察',
    de: 'Mustern',
    es: 'Observar',
    fr: 'Observer',
    id: 'Amati',
    pt: 'Observar',
    ru: 'Осмотреть',
    th: 'สังเกต',
  },
  EnterAbsorb: {
    zh: '液银操控',
    en: 'Silver-Kinesis',
    ko: 'LS 조종',
    zhtw: '液銀操控',
    ja: 'シルバーリキッド制御',
    de: 'Silver-Kinese',
    es: 'Silverquinesis',
    fr: 'Argent-kinésie',
    id: 'Silver-Kinesis',
    pt: 'Pratacinesia',
    ru: 'Сильверокинез',
    th: 'ควบคุมซิลเวอร์',
  },
  CommonInteract: {
    zh: '交互',
    en: 'Interact',
    ko: '상호작용',
    zhtw: '互動',
    ja: 'インタラクト',
    de: 'Interagieren',
    es: 'Interactuar',
    fr: 'Interagir',
    id: 'Interaksi',
    pt: 'Interagir',
    ru: 'Взаимодействие',
    th: 'โต้ตอบ',
  },
  SpecialMoveAction: {
    zh: '钩索操作',
    en: 'Grapple',
    ko: '갈고리',
    zhtw: '鉤索操作',
    ja: 'フック',
    de: 'Greifhaken',
    es: 'Gancho',
    fr: 'Grappin',
    id: 'Kait Panjat',
    pt: 'Gancho',
    ru: 'Крюк',
    th: 'ตะขอสลิง',
  },
};

/** 教程百科全量 4 个固定按键图标 ID 的 12 语可读名称 */
export const TUTORIAL_FIXED_KEY_LABELS: Record<string, Record<Locale, string>> = {
  LeftMouseButton: {
    zh: '鼠标左键',
    en: 'Left Mouse Button',
    ko: '마우스 왼쪽 버튼',
    zhtw: '滑鼠左鍵',
    ja: '左クリック',
    de: 'Linke Maustaste',
    es: 'Botón izquierdo del ratón',
    fr: 'Clic gauche',
    id: 'Klik Kiri',
    pt: 'Botão esquerdo do mouse',
    ru: 'ЛКМ',
    th: 'คลิกซ้าย',
  },
  MouseWheelAxis: {
    zh: '鼠标滚轮',
    en: 'Mouse Wheel',
    ko: '마우스 휠',
    zhtw: '滑鼠滾輪',
    ja: 'マウスホイール',
    de: 'Mausrad',
    es: 'Rueda del ratón',
    fr: 'Molette de la souris',
    id: 'Roda Mouse',
    pt: 'Roda do mouse',
    ru: 'Колёсико мыши',
    th: 'ลูกกลิ้งเมาส์',
  },
  Gamepad_RightTrigger: {
    zh: '手柄右扳机',
    en: 'Right Trigger',
    ko: '오른쪽 트리거',
    zhtw: '手把右扳機',
    ja: '右トリガー',
    de: 'Rechter Trigger',
    es: 'Gatillo derecho',
    fr: 'Gâchette droite',
    id: 'Right Trigger',
    pt: 'Gatilho direito',
    ru: 'Правый триггер',
    th: 'ทริกเกอร์ขวา',
  },
  GamePad_DPad_UpDown: {
    zh: '手柄方向键上下',
    en: 'D-Pad Up/Down',
    ko: '방향 패드 상/하',
    zhtw: '手把方向鍵上下',
    ja: '方向キー上下',
    de: 'Steuerkreuz Hoch/Runter',
    es: 'Cruceta arriba/abajo',
    fr: 'Croix directionnelle Haut/Bas',
    id: 'D-Pad Atas/Bawah',
    pt: 'Direcional Cima/Baixo',
    ru: 'Крестовина вверх/вниз',
    th: 'ปุ่มทิศทางขึ้น/ลง',
  },
};

const KBD_SENTINEL_START = '\uE010';
const KBD_SENTINEL_END = '\uE011';

const INPUT_ONLY_RE = /<InputTypeOnly\s+Type="([^"]*)">([\s\S]*?)<\/InputTypeOnly>/gi;
const ACTION_INPUT_RE = /<RickTextImage_Input\s+Key="([^"]+)"\s*\/?>/gi;
const FIXED_IMG_RE = /<img\s+id="([^"]+)"\s*\/?>/gi;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveInputTypeOnly(raw: string, device: TutorialInputDevice): string {
  if (!raw || !raw.includes('InputTypeOnly')) return raw;
  const target = DEVICE_TO_UE_TOKEN[device].toLowerCase();
  return raw.replace(INPUT_ONLY_RE, (_, typesRaw: string, body: string) => {
    const types = typesRaw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    return types.includes(target) ? body : '';
  });
}

function preprocessTutorialTokens(
  raw: string,
  lang: Locale,
  device: TutorialInputDevice,
): { prepared: string; tokens: string[] } {
  if (!raw) return { prepared: '', tokens: [] };
  const tokens: string[] = [];
  const pushToken = (label: string): string => {
    const idx = tokens.length;
    tokens.push(label);
    return `${KBD_SENTINEL_START}${idx}${KBD_SENTINEL_END}`;
  };

  let prepared = raw.replace(/[\uE010\uE011]/g, '');
  prepared = resolveInputTypeOnly(prepared, device);

  prepared = prepared.replace(ACTION_INPUT_RE, (_, keyRaw: string) => {
    const key = keyRaw.trim();
    const table = TUTORIAL_ACTION_LABELS[key];
    if (!table) {
      throw new Error(`[tutorialRichText] Unknown RickTextImage_Input Key: "${key}"`);
    }
    return pushToken(table[lang] || table.en);
  });

  prepared = prepared.replace(FIXED_IMG_RE, (_, idRaw: string) => {
    const id = idRaw.trim();
    const table = TUTORIAL_FIXED_KEY_LABELS[id];
    if (!table) {
      throw new Error(`[tutorialRichText] Unknown tutorial <img id> key: "${id}"`);
    }
    return pushToken(table[lang] || table.en);
  });

  return { prepared, tokens };
}

/** 渲染教程百科步骤正文为安全 HTML（保留 Highlight / S_Increase22 / Gender / 换行，并将按键转为 <kbd class="tut-kbd">）。 */
export function renderTutorialRichText(
  raw: string,
  lang: Locale,
  device: TutorialInputDevice = 'keyboard',
): string {
  if (!raw) return '';
  const { prepared, tokens } = preprocessTutorialTokens(raw, lang, device);
  const html = renderRichText(prepared);
  if (tokens.length === 0) return html;
  return html.replace(/\uE010(\d+)\uE011/g, (_, idxStr: string) => {
    const label = tokens[Number(idxStr)] ?? '';
    return `<kbd class="tut-kbd">${escapeHtml(label)}</kbd>`;
  });
}

/** 提取教程百科步骤纯文本（供搜索索引、摘要与文本回归校验使用）。 */
export function stripTutorialRichText(
  raw: string,
  lang: Locale,
  device: TutorialInputDevice = 'keyboard',
): string {
  if (!raw) return '';
  const { prepared, tokens } = preprocessTutorialTokens(raw, lang, device);
  const plain = stripRichText(prepared);
  if (tokens.length === 0) return plain;
  return plain.replace(/\uE010(\d+)\uE011/g, (_, idxStr: string) => {
    const label = tokens[Number(idxStr)] ?? '';
    return lang === 'zh' || lang === 'zhtw' || lang === 'ja' ? `〔${label}〕` : `[${label}]`;
  });
}

export interface StepContentIds {
  keyboard: number;
  gamepad: number;
  touch: number;
}

/** 按设备取出原始本地化字符串（绝不提前走默认 Keyboard 过滤）。 */
export function rawStepContentForDevice(
  texts: Record<string, LocalizedText>,
  contentIds: StepContentIds,
  lang: Locale,
  device: TutorialInputDevice,
): string {
  const id = contentIds[device];
  const loc = texts[String(id)];
  if (!loc) return '';
  return loc[lang]?.trim() || loc.zh?.trim() || '';
}

/** 判断某一步骤在给定语言下，键鼠 / 手柄 / 触屏三端最终输出是否存在实际差异。 */
export function hasStepDeviceDiff(
  texts: Record<string, LocalizedText>,
  contentIds: StepContentIds,
  lang: Locale,
): boolean {
  const kb = renderTutorialRichText(rawStepContentForDevice(texts, contentIds, lang, 'keyboard'), lang, 'keyboard');
  const gp = renderTutorialRichText(rawStepContentForDevice(texts, contentIds, lang, 'gamepad'), lang, 'gamepad');
  const tc = renderTutorialRichText(rawStepContentForDevice(texts, contentIds, lang, 'touch'), lang, 'touch');
  return kb !== gp || kb !== tc || gp !== tc;
}
