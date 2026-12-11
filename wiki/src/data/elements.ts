import { loadWikiJson, type LocalizedText } from './shared';

export interface ElementDef {
  id: number;
  names: LocalizedText;
  icon: string | null;
  element_icon_color: string | null;
  big_icon: string | null;
  bubble_icon: string | null;
  color: string | null;
}

export const elementsData = loadWikiJson<{ elements: ElementDef[] }>('characters.json');

export const elements = elementsData.elements;

/** 通用元素图标（无对应元素的属性使用） */
export const TONGYONG_ELEMENT_ICON = '/icons/Character/CharacterElement/icon_character_element_tongyong.png';

const elementByZh = new Map(elements.map((element) => [element.names.zh.trim(), element]));
const elementById = new Map(elements.map((element) => [element.id, element]));

export function elementByZhName(zh: string): ElementDef | undefined {
  return elementByZh.get(zh.trim());
}

export function elementByIdNum(id: number): ElementDef | undefined {
  return elementById.get(id);
}

/** 元素属性类型 -> 元素中文名（来自 outsideattributedisplaytable 的元素伤害加成属性） */
const ELEMENT_ATTR_TYPES: Record<string, string> = {
  ATK_FireDamage_Add_Rate: '燃烧',
  ATK_IceDamage_Add_Rate: '凝结',
  ATK_ThunderDamage_Add_Rate: '电激',
  ATK_GravityDamage_Add_Rate: '重力',
  ATK_RadiationDamage_Add_Rate: '辐射',
  ATK_SilverDamage_Add_Rate: '纯化',
  ATK_BlackIronDamage_Add_Rate: '腐化',
};

/** 元素属性类型 -> 元素定义（把白色属性图标替换为带颜色的元素图标） */
export function elementForAttribute(type: string): ElementDef | undefined {
  const zh = ELEMENT_ATTR_TYPES[type];
  return zh ? elementByZhName(zh) : undefined;
}

/** 抗性键（元素中文名）-> 带颜色的元素图标 */
export function elementResistanceIcon(key: string): string | null {
  return elementByZhName(key)?.element_icon_color ?? null;
}

/** 抗性键（元素中文名）-> 元素颜色 */
export function elementResistanceColor(key: string): string | null {
  return elementByZhName(key)?.color ?? null;
}
