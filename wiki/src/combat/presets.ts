/**
 * Silver Palace Combat Simulator — Curated Scenarios & Presets (P5)
 *
 * Shared across Node CLI and Preact Workbench so both surfaces run the exact
 * same canonical reference scenarios and produce identical trace fingerprints.
 */

import { CLOCK_MODE, type ClockMode, type SupportedFps } from './clocks.ts';
import {
  CONTACT_POLICY,
  RNG_MODE,
  type CombatScenario,
  type LoadedCombatPack,
} from './contracts.ts';
import { CRIT_POLICY } from './damage.ts';
import { RESONANCE_OVERFLOW_POLICY } from './resonance.ts';
import { TARGET_POLICY } from './summons.ts';

export type CombatPresetCategory = 'practical' | 'mechanics';

export const COMBAT_PRESET_CATEGORIES: readonly CombatPresetCategory[] = [
  'practical',
  'mechanics',
] as const;

export interface CombatPresetMeta {
  readonly id: string;
  readonly category: CombatPresetCategory;
  readonly group: 'm1' | 'm2' | 'm3a' | 'm3b' | 'm3c' | 'm4a' | 'm4b' | 'm4c';
  readonly labelZh: string;
  readonly labelEn: string;
  readonly summaryZh: string;
  readonly summaryEn: string;
}

export const COMBAT_PRESET_LIST: readonly CombatPresetMeta[] = [
  {
    id: 'munin-na1-na2-f22',
    category: 'mechanics',
    group: 'm1',
    labelZh: '雾宁 普攻一接二（F22 取消 + 顿帧相对锚点）',
    labelEn: 'Munin NA1 -> NA2 (F22 Cancel & HitStop Relative Anchor)',
    summaryZh: '将二段拖至 F21 立即触发取消门控拒绝，切换命中/空挥可观测双时钟顿帧平移。',
    summaryEn: 'Drag NA2 to F21 to see exact cancel rejection; toggle Hit vs Whiff to inspect dual-clock HitStop drift.',
  },
  {
    id: 'munin-na1-na2-f21-reject',
    category: 'mechanics',
    group: 'm1',
    labelZh: '雾宁 普攻一接二（F21 拒绝基准）',
    labelEn: 'Munin NA1 -> NA2 (F21 Rejected Baseline)',
    summaryZh: '演示 F21 提前输入被输入门控精确拦截且不扣资源，F22 起恢复合法。',
    summaryEn: 'Demonstrates exact F21 cancel rejection with zero resource deduction before the F22 legal window.',
  },
  {
    id: 'munin-synth-1568',
    category: 'mechanics',
    group: 'm1',
    labelZh: '雾宁 1568 黄金账单（ATK 1664.3586 → 166）',
    labelEn: 'Munin 1568 Golden Bill (ATK 1664.3586 -> 166)',
    summaryZh: '手填面板覆盖 ATK=1664.3586、Lv.80、DEF=1000 核对定点截断与跳字向上取整。',
    summaryEn: 'Manual panel override ATK=1664.3586 vs Lv.80 DEF=1000 verifying int53 truncation and ceil popup.',
  },
  {
    id: 'munin-c3-510013',
    category: 'mechanics',
    group: 'm2',
    labelZh: '雾宁 3 命（510013 标记与 30035 追加）',
    labelEn: 'Munin C3 (510013 Mark & 30035 Bonus Strike)',
    summaryZh: '验证词缀 RPN 5 段链：战技挂标记，普攻先结算 30035 追加再由 30006 消耗层数。',
    summaryEn: 'Verifies RPN affix 5-branch chain: skill applies mark, basic attack triggers 30035 before 30006 consumes.',
  },
  {
    id: 'munin-strafe-10014002',
    category: 'mechanics',
    group: 'm1',
    labelZh: '雾宁 特殊扫射（连射 6 发）',
    labelEn: 'Munin Rapid Strafe (6-Shot Burst)',
    summaryZh: '演示雾宁特殊扫射在 0.06s 预瞄后以 0.15s 间隔连续射出 6 发子弹。',
    summaryEn: 'Demonstrates Munin Rapid Strafe firing 6 shots at 0.15s cadence after 0.06s pre-aim.',
  },
  {
    id: 'gratia-munin-30001',
    category: 'practical',
    group: 'm2',
    labelZh: '库拉蒂 C1 + 雾宁 双人合轴抗 30001',
    labelEn: 'Gratia C1 + Munin Coaxial Team Shield vs 30001',
    summaryZh: '库拉蒂战技 F29 合轴切雾宁，后台继续结算全队护盾 150202 完美吸收 3000101 攻击。',
    summaryEn: 'Gratia Skill switches to Munin at F29 coaxial window; off-field shield 150202 absorbs 3000101 impact.',
  },
  {
    id: 'gratia-c4-parry-30001',
    category: 'mechanics',
    group: 'm2',
    labelZh: '库拉蒂 C4 招架 3000101（+24% 终伤）',
    labelEn: 'Gratia C4 Parry 3000101 (+24% Final DMG)',
    summaryZh: '在 3000101 F66 黄光预警后用踏步化解 F101 判定，触发 10007 招架与 Buff 10207 易伤。',
    summaryEn: 'Defuses 3000101 F101 hit after F66 yellow warning, firing Parry 10007 and Buff 10207 (+24% DMG).',
  },
  {
    id: 'enemy-30001-counter',
    category: 'mechanics',
    group: 'm2',
    labelZh: '30001 帮派打手固定敌招与反击槽',
    labelEn: '30001 Bandit Bruiser Cadence & Counter Bar',
    summaryZh: '展示 30001 default (1.5s) 固定出招节拍、F66 黄光 → F101 直击（35 帧提前量）与承伤。',
    summaryEn: 'Showcases 30001 default (1.5s) attack cadence, F66 warning -> F101 hit (35f lead), and damage taken.',
  },
  {
    id: 'm3a-full-squad-4char',
    category: 'practical',
    group: 'm3a',
    labelZh: 'M3a 四人完整配装实战（雾宁 + 库拉蒂 + 劳伦 + 法索）',
    labelEn: 'M3a Full 4-Char Equipped Squad (Munin + Gratia + Lorin + Firtho)',
    summaryZh: '四人全 5 槽毕业启示 + 4 件套行装 + 附魔自动配装，展示切人合轴与完整配装属性词缀联动。',
    summaryEn: 'Full 4-character squad with 5-slot Epiphany + 4-piece Suit + Enchants, showcasing switches and gear affixes.',
  },
  {
    id: 'm3a-hugin-strafe',
    category: 'mechanics',
    group: 'm3a',
    labelZh: '海基 C3 特殊扫射（1002 6连发 1360 + 1302）',
    labelEn: 'Hugin C3 Rapid Strafe (1002 6x 1360 + Bonus 1302)',
    summaryZh: '海基专属定制器在 10024002 期间以 0.06s 预瞄 + 0.15s 间隔 6 连发 1360，并触发 3 命额外攻击。',
    summaryEn: 'Hugin customizer fires 6x 1360 at 0.15s cadence during 10024002 with C3 bonus strike.',
  },
  {
    id: 'm3a-firtho-bleed',
    category: 'mechanics',
    group: 'm3a',
    labelZh: '法索 强化战技自扣血（1003 烧血 → 全队 Buff 10514）',
    labelEn: 'Firtho Enhanced Skill Self-Bleed (1003 -> Team Buff 10514)',
    summaryZh: '法索施放 10032011 每 0.2s 自扣 5% 当前血量并累加黑板计数，驱动词缀向全队施加 Buff 10514。',
    summaryEn: 'Firtho 10032011 drains 5% current HP every 0.2s, incrementing blackboard to grant team Buff 10514.',
  },
  {
    id: 'm3a-lorin-strafe-dodge',
    category: 'mechanics',
    group: 'm3a',
    labelZh: '劳伦 方向闪避与扫射闪避（1006 GE + 拳套弹药回复）',
    labelEn: 'Lorin Directional & Strafe Dodge (1006 GE + Depot Refill)',
    summaryZh: '演示劳伦前闪触发 10063001，以及扫射闪避 10066003 应对 3000101 触发 15130101 与弹药槽回复。',
    summaryEn: 'Demonstrates Lorin directional dodge GE 10063001 and StrafeDodge 10066003 refilling Gauntlet depot vs 3000101.',
  },
  {
    id: 'm3a-gucia-depot-transfer',
    category: 'mechanics',
    group: 'm3a',
    labelZh: '古科 弹药窗口按键转化（1016 Tag 10 → 101→102）',
    labelEn: 'Gucia Depot Transfer Window (1016 Tag 10 -> 101 to 102)',
    summaryZh: '演示古科普攻充能 BasicDepot 101 后，在 Tag 10 窗口内按键将能量 1:1 转化至 RegainDepotB 102。',
    summaryEn: 'Demonstrates Gucia charging BasicDepot 101 via basics, then transferring energy into 102 on keypress in Tag 10.',
  },
  {
    id: 'm3a-kaboom-focus',
    category: 'mechanics',
    group: 'm3a',
    labelZh: '咯噔队长 蓄力与弹药消耗（1009 纯表验证）',
    labelEn: 'Captain Kaboom Focus & Depot Consume (1009 Data-Only)',
    summaryZh: '纯表数据验证：咯噔队长消耗弹药库 10091002 触发 Buff 1009007，3 次蓄力攻击触发 Buff 1009010。',
    summaryEn: 'Data-only verified: Captain Kaboom depot 10091002 consumption triggers Buff 1009007 & FocusAttack triggers 1009010.',
  },
  {
    id: 'm3b-alf-shotgun',
    category: 'mechanics',
    group: 'm3b',
    labelZh: '阿芙 双弹药库 7 弹丸霰弹（1004 隐藏 +40% 增伤）',
    labelEn: 'Alf Dual-Depot 7-Pellet Shotgun (1004 +40% Bonus DMG)',
    summaryZh: '阿芙 10042003 接 10042001 发射 7 颗霰弹弹丸，主弹药库 4001 满态激活隐藏 +40% 增伤并同步消耗备用库 4002。',
    summaryEn: 'Alf chains 10042003 into 10042001 firing 7 shotgun pellets with +40% depot damage boost and 4002/4001 ammo swap.',
  },
  {
    id: 'm3b-argos-enhanced-e',
    category: 'mechanics',
    group: 'm3b',
    labelZh: '尔阁 爆发陷阱与强化战技（1007 召唤阵 528 + 4416）',
    labelEn: 'Argos Ultimate & Enhanced E Traps (1007 Summons 528 + 4416)',
    summaryZh: '尔阁施放爆发 10073001 触发 Buff 100701 与陷阱 ArgosUltimate，衔接强化战技 10074003 生成 6 跳群体陷阱 4416。',
    summaryEn: 'Argos casts Ultimate 10073001 (Buff 100701 + ArgosUltimate trap) followed by Enhanced E 10074003 spawning 6-tick AoE trap 4416.',
  },
  {
    id: 'm3b-bentham-enforcers',
    category: 'mechanics',
    group: 'm3b',
    labelZh: '边沁 爆发 3 执法者与冰冻控制',
    labelEn: 'Bentham Ult 3 Enforcers & Freeze Control',
    summaryZh: '边沁爆发在 F6 召唤 3 名执法者对 3 目标持续输出，积满凝结异常施加 7 秒冻结控制。',
    summaryEn: 'Bentham Ult spawns 3 Enforcers at F6 attacking 3 targets, filling Frost gauge to trigger 7s Freeze control.',
  },
  {
    id: 'm3b-skink-darts',
    category: 'mechanics',
    group: 'm3b',
    labelZh: '蓝舌 飞镖齐射召唤物引擎（1010 纯表多段投射物）',
    labelEn: 'Skink Dart Barrage via Summon Engine (1010 Data-Only)',
    summaryZh: '蓝舌施放战技与长按连射，连续抛出多枚飞镖投射物进行多段打击。',
    summaryEn: 'Skink casts Skill and Hold Barrage, launching chained dart projectiles.',
  },
  {
    id: 'm3b-susan-traction',
    category: 'mechanics',
    group: 'm3b',
    labelZh: '梭闪 牵引召唤物增伤（1013）',
    labelEn: 'Susan Traction Summon Buff (1013)',
    summaryZh: '梭闪普攻召唤投射物，爆发召唤双段牵引风暴触发牵引效果并赋予 +12% 增伤状态。',
    summaryEn: 'Susan spawns projectile summons and a double-hit Traction storm, triggering traction to grant a +12% DMG buff.',
  },
  {
    id: 'm3b-rex-hounds',
    category: 'mechanics',
    group: 'm3b',
    labelZh: '雷可司 双警犬协同爆发（1503 11 段协同打击）',
    labelEn: 'Rex Dual Police Hounds Ultimate (1503 11-Hit Coordinated Burst)',
    summaryZh: '雷可司施放爆发 15033001 派出 2 只协同警犬并结算 11 段棍犬协同伤害，同步管理 4001/4002 弹药库。',
    summaryEn: 'Rex casts Ultimate 15033001 deploying 2 coordinated police hounds with 11 baton/hound strikes and 4001/4002 depots.',
  },
  {
    id: 'm3b-multitarget-aoe',
    category: 'practical',
    group: 'm3b',
    labelZh: 'M3b 三目标多槽位 AoE / 顺劈对比（梭闪 + 边沁）',
    labelEn: 'M3b 3-Target Slot AoE vs Cleave Showcase (Susan + Bentham)',
    summaryZh: '配置 3 个独立靶桩槽位（差异防御与抗性），演示单目标、2 目标顺劈与全目标群体召唤物结算。',
    summaryEn: 'Configures 3 independent target slots (distinct DEF/RES) comparing single, 2-target cleave, and full AoE summons.',
  },
  {
    id: 'm3c-mixed-resonance-r05',
    category: 'practical',
    group: 'm3c',
    labelZh: 'M3c 多人混合谐振与 R05 溢出归属（雾宁 + 海基 暗星）',
    labelEn: 'M3c Mixed Multiplayer Resonance & R05 Overflow (Munin + Hugin Gravity)',
    summaryZh: '雾宁（高攻 3200）与海基（低攻 1600）合灌重力谐振槽，演示贡献加权快照、多目标吞噬与 R05 归属开关。',
    summaryEn: 'Munin (3200 ATK) and Hugin (1600 ATK) co-fill Gravity gauge, showcasing weighted blend, cross-target devour, and R05 switch.',
  },
  {
    id: 'm3c-boss-rex-clash',
    category: 'practical',
    group: 'm3c',
    labelZh: 'M3c Boss 雷可司·督察（71001 多段连招与弹反回敬）',
    labelEn: 'M3c Boss Rex Superintendent (71001 Multi-State Clash & Parry)',
    summaryZh: '对抗深渊 Boss 71001 雷可司·督察，演示多阶段连招预警、库拉蒂 C4 招架触发弹反削韧与反击槽重置。',
    summaryEn: 'Fights Boss 71001 Rex Superintendent showcasing multi-state warnings, Gratia C4 parry clash stun, and counter reset.',
  },
  {
    id: 'm3c-boss-scorpion-poise',
    category: 'mechanics',
    group: 'm3c',
    labelZh: 'M3c 精英“蝎尾”动态韧性破绽窗（31006 招式 3100606）',
    labelEn: 'M3c Elite Scorpion Tail Dynamic Poise Window (31006 Move 3100606)',
    summaryZh: '回放 31006 蝎尾 3100606 在 F287..F295 暴露 -9979 韧性破绽窗，配合双向文本排轴精准窗口输出。',
    summaryEn: 'Replays 31006 Scorpion Tail move 3100606 opening its F287..F295 vulnerable tenacity drop (-9979).',
  },
  {
    id: 'm3c-reactor-synergy',
    category: 'practical',
    group: 'm3c',
    labelZh: 'M3c 液银反应炉催化剂插件（创伤 + 黑索金 + 雷鸣协同）',
    labelEn: 'M3c Liquid Silver Reactor Plugin (Trauma + Hexogen + Thundercall)',
    summaryZh: '启用可选液银反应炉插件，对比开启/关闭 21 种催化剂及协同羁绊（沥青铀+荧光铀/黑索金）的净收益。',
    summaryEn: 'Enables the optional Liquid Silver Reactor plugin showcasing Trauma & Hexogen catalyst synergy DPS gain.',
  },
  {
    id: 'm4a-grimm-1005',
    category: 'practical',
    group: 'm4a',
    labelZh: 'M4a 格林 C2 + 雾宁（相机电量、持续追踪与后台协作报道）',
    labelEn: 'M4a Grimm C2 + Munin (Battery, Tracking Debuff & Backstage Assist)',
    summaryZh: '格林连招 10053002→10053003 召 5 焦点挂 1005001/1005005 雷易伤，切雾宁放连携触发后台协作 1233 与 C2 雷伤加成。',
    summaryEn: 'Grimm chains Skill1->Skill2 spawning 5 Focus flyers (1005001/1005005), then triggers off-field Backstage Assist 1233 + C2 1005009 on Munin Chain.',
  },
  {
    id: 'm4a-cordelia-1011',
    category: 'practical',
    group: 'm4a',
    labelZh: 'M4a 考狄莱 C1 电锯转速分段（额外多段判定 + 锯片终结）',
    labelEn: 'M4a Cordelia C1 Chainsaw RPM Tiers (Extra Hits & Saw Finisher)',
    summaryZh: '考狄莱积攒电锯能量≥40 解锁额外多段电锯判定，C1 锁零衰减，蓄力释放电锯召唤物 912×18+913 终结。',
    summaryEn: 'Cordelia builds RPM >= 40 to unlock extra multi-hit chainsaw strikes (zero decay at C1), then launches Saw summon (912x18 + 913 finisher).',
  },
  {
    id: 'm4a-morgane-1507',
    category: 'practical',
    group: 'm4a',
    labelZh: 'M4a 摩戈 C3 激光叠苦痛、重击引爆持续伤与大招树终爆',
    labelEn: 'M4a Morgane C3 Laser Torment DoT & Ult Tree Detonation',
    summaryZh: '摩戈战技持续激光叠满 10 层苦痛，重击引爆双持续伤与全队双暴，大招树终爆触发全队伤害加深。',
    summaryEn: 'Morgane channels laser to 10 Torment stacks, detonates dual DoTs via Focus, and triggers team deepen on Ult Tree detonation.',
  },
  {
    id: 'm4a-tinsley-1509',
    category: 'practical',
    group: 'm4a',
    labelZh: 'M4a 汀思黎 C5 枪形态三连/重射与大招 0.1s 逐枚引爆钉子',
    labelEn: 'M4a Tinsley C5 Gun Mode & Sequential Nail Detonation',
    summaryZh: '汀思黎三连射与蓄力重射触发 C5 全队纯化增伤并埋入 6 枚爆裂钉，爆发以 0.1s 间隔逐枚引爆。',
    summaryEn: 'Tinsley fires Triple Shot & Hold Heavy Shot (C5 team Purify buff) planting 6 nails, then detonates all 6 via Ultimate every 0.1s.',
  },
  {
    id: 'm4b-feys-1014',
    category: 'practical',
    group: 'm4b',
    labelZh: 'M4b 菲斯 C3 持续倾泻（1039 连射 → 满小憩团队盾/HoT + 释放压力 1066）',
    labelEn: 'M4b Feys C3 Rapid Barrage (1039 -> Nap Shield/HoT + Release Pressure 1066)',
    summaryZh: '菲斯长按战技 1014400101 连射 1039 充满小憩时间（101403），触发全队攻击+8%/+10%、团队护盾 5114801、C1 持续治疗 510141 并自动衔接 1066 重砸与爆发 1067。',
    summaryEn: 'Feys holds Skill 1014400101 firing rapid 1039 shots to cap Nap Time (101403), triggering Team ATK +8%/+10%, Team Shield 5114801, C1 HoT 510141, State9 slam 1066, and Ult 1067.',
  },
  {
    id: 'm4b-redrose-1504',
    category: 'practical',
    group: 'm4b',
    labelZh: 'M4b 红蔷薇 C5 花瓣节律（6 朵蔷薇花 + 爆发 8 花火伤引爆）',
    labelEn: 'M4b Red Rose C5 Petals & Flowers (6 Flowers + Ult 8-Flower Fire Detonation)',
    summaryZh: '红蔷薇战技消耗花瓣获明快节律与全队暴击，强化战技生成 6 朵蔷薇花，爆发再布 8 花并由火攻提前引爆叠满 10 层火伤。',
    summaryEn: 'Red Rose casts Skill for Vivid Rhythm & C5 Crit Rate, Enhanced Skill spawns 6 RosyFlowers, Ult adds 8 flowers, and Fire hits detonate all 14 stacking 10 Fire DMG buffs.',
  },
  {
    id: 'm4c-ashley-1501',
    category: 'practical',
    group: 'm4c',
    labelZh: 'M4c 厄什栗 C6 淬火循环（10027/10028/20021 变身 + C1 淬火战技/C3 共燃于烬）',
    labelEn: 'M4c Ashley C6 Quenched Loop (10027/10028/20021 Transform + C1 FlareSkill / C3 Ultimate2)',
    summaryZh: '厄什栗爆发 15013001 进入淬火状态触发 10027（+12% 攻、C5 全队+15% 火伤、C6 +55% 无视防御）并生成灼烧场 624/火圈 626，接淬火战技 15014201（20021 +80% 终伤）与强化蓄力 15014102 叠层后释放共燃于烬 15013002 退出变身。',
    summaryEn: 'Ashley casts Ult 15013001 to enter Quenched Transformation (10027: +12% ATK, C5 +15% Team Fire, C6 +55% DEF Ignore; spawns 624/626), chains FlareSkill 15014201 (20021 +80% Final DMG) & EnhancedSelfSkill 15014102, then finishes with Ultimate2 15013002 (10028 exit).',
  },
  {
    id: 'm4c-cynthia-1505',
    category: 'practical',
    group: 'm4c',
    labelZh: 'M4c 馨西亚二世 C6 猫咪协奏（920/928/929 猫攻击 + 糖果瓶甜度过量 + C2 8s 月亮与 916/918 追伤）',
    labelEn: 'M4c Cynthia II C6 Cat Ensemble (920/928/929 Cat Field + Bottle Debuff + C2 8s Moon & 916/918 Procs)',
    summaryZh: '馨西亚二世投掷糖果瓶 15051101（954/955 挂 C1 甜度过量 -30% 减伤），普攻 1/2/3 段派猫咪打出 920/928/929/952，普攻 4/5 触发 C6 918 与被动 4403 916，战技 QTE 5150 挂团队增益 150506/1505501，爆发召唤 C2 8 秒月亮 959/960。',
    summaryEn: 'Cynthia II throws Bottle 15051101 (954/955 -> C1 debuff 1505201), deploys Cats 920/928/929/952 on NA1-3, triggers C6 918 (NA4) & Passive 4403 916 (NA5), lands Skill QTE 5150 (+150506/1505501), and summons C2 8s MoonFlyer 959/960.',
  },
] as const;

export function getCombatPresetsByCategory(
  category: CombatPresetCategory,
): readonly CombatPresetMeta[] {
  return COMBAT_PRESET_LIST.filter((p) => p.category === category);
}

export interface PresetPackMeta {
  readonly schemaVersion: string;
  readonly packHash: string;
}

export function buildPresetScenario(
  presetId: string,
  packOrMeta: LoadedCombatPack | PresetPackMeta,
  overrides?: {
    readonly clockMode?: ClockMode;
    readonly fps?: SupportedFps;
  },
): CombatScenario {
  const meta: PresetPackMeta =
    'manifest' in packOrMeta ? packOrMeta.manifest : packOrMeta;
  const sv = meta.schemaVersion;
  const ph = meta.packHash;
  const clockMode = overrides?.clockMode ?? CLOCK_MODE.EngineTick;
  const fps = overrides?.fps ?? 60;

  switch (presetId) {
    case 'munin-na1-na2-f21-reject':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 3200,
        roster: [
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        commands: [
          {
            id: 'na1',
            characterId: '1001',
            skillId: '10011011',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'na2',
            characterId: '1001',
            skillId: '10011021',
            anchor: { type: 'relative', afterCmdId: 'na1', localFrame: 21 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'munin-synth-1568':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 1200,
        roster: [
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
            panelOverrides: { ATK: 1664.3586 },
            disableDefaultAffixes: true,
          },
        ],
        enemy: {
          enemyId: '30001',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
        },
        commands: [
          {
            id: 'na1',
            characterId: '1001',
            skillId: '10011011',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'munin-c3-510013':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 6500,
        roster: [
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 3,
            skillLevels: { basic: 1, skill: 5, ult: 1, chain: 1 },
            panelOverrides: { ATK: 2000 },
            initialTags: [1000],
            initialReactorEnergy: 100,
          },
        ],
        enemy: {
          enemyId: '30001',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
        },
        commands: [
          {
            id: 'chain_mark',
            characterId: '1001',
            skillId: '10012012',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'strafe_detonate',
            characterId: '1001',
            skillId: '10014002',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 4050 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'munin-strafe-10014002':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 2200,
        roster: [
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 3,
            skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        commands: [
          {
            id: 'strafe',
            characterId: '1001',
            skillId: '10014002',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'gratia-munin-30001':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 3600,
        roster: [
          {
            characterId: '1502',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
            panelOverrides: { MAXHP: 20_000, ATK: 1664.3586, DEF: 1000 },
          },
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
            panelOverrides: { MAXHP: 14_000, ATK: 2000, DEF: 800 },
          },
        ],
        enemy: {
          enemyId: '30001',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
          atkOverride: 500,
        },
        enemyScript: [{ id: 'e1', skillTagId: 3000101, startWorldMs: 450 }],
        switchCommands: [{ timeMs: 500, toCharacterId: '1001' }],
        commands: [
          {
            id: 'gratia_e',
            characterId: '1502',
            skillId: '15022011',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'munin_na1',
            characterId: '1001',
            skillId: '10011011',
            anchor: { type: 'world', timeMs: 600 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'munin_na2',
            characterId: '1001',
            skillId: '10011021',
            anchor: { type: 'relative', afterCmdId: 'munin_na1', localFrame: 22 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'gratia-c4-parry-30001':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 3800,
        roster: [
          {
            characterId: '1502',
            level: 80,
            breakLevel: 6,
            constellation: 4,
            skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
            panelOverrides: { ATK: 2000, MAXHP: 20_000 },
            initialTags: [501],
          },
        ],
        enemy: {
          enemyId: '30001',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
          atkOverride: 400,
        },
        enemyScript: [{ id: 'e_parry', skillTagId: 3000101, startWorldMs: 0 }],
        commands: [
          {
            id: 'gratia_parry',
            characterId: '1502',
            skillId: '15026005',
            anchor: { type: 'world', timeMs: 1500 },
            contactPolicy: CONTACT_POLICY.Whiff,
          },
          {
            id: 'gratia_na1',
            characterId: '1502',
            skillId: '15021011',
            anchor: { type: 'world', timeMs: 2800 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'enemy-30001-counter':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 7000,
        roster: [
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          },
        ],
        enemy: {
          enemyId: '30001', elementResOverride: 0,
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          enableAutoAttacks: true,
          autoAttackMoveTagId: 3000101,
          autoAttackStartWorldMs: 0,
        },
        commands: [],
      };

    case 'm3a-full-squad-4char':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 8000,
        roster: [
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 3,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            equipment: {
              main: { equipId: 72500019, refineLevels: [5, 5, 5, 5], enchants: [{ enchantId: 2, level: 4 }, { enchantId: 4, level: 4 }] },
              subs: [1, 2, 3, 4].map((slot) => ({ slot: slot as 1 | 2 | 3 | 4, suitId: 1, level: 70, rarity: 5, refineLevel: 5 })),
            },
          },
          {
            characterId: '1502',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            equipment: {
              main: { equipId: 72500028, refineLevels: [5, 5, 5, 5], enchants: [{ enchantId: 1, level: 4 }] },
              subs: [1, 2, 3, 4].map((slot) => ({ slot: slot as 1 | 2 | 3 | 4, suitId: 15, level: 70, rarity: 5, refineLevel: 5 })),
            },
          },
          {
            characterId: '1006',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            equipment: {
              main: { equipId: 72500018, refineLevels: [5, 5, 5, 5], enchants: [{ enchantId: 2, level: 4 }] },
              subs: [1, 2, 3, 4].map((slot) => ({ slot: slot as 1 | 2 | 3 | 4, suitId: 7, level: 70, rarity: 5, refineLevel: 5 })),
            },
          },
          {
            characterId: '1003',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            equipment: {
              main: { equipId: 72500001, refineLevels: [5, 5, 5, 5], enchants: [{ enchantId: 2, level: 4 }] },
              subs: [1, 2, 3, 4].map((slot) => ({ slot: slot as 1 | 2 | 3 | 4, suitId: 6, level: 70, rarity: 5, refineLevel: 5 })),
            },
          },
        ],
        enemy: {
          enemyId: '30001', elementResOverride: 0,
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          enableAutoAttacks: true,
          autoAttackMoveTagId: 3000101,
          autoAttackStartWorldMs: 1200,
        },
        switchCommands: [
          { timeMs: 1800, toCharacterId: '1502' },
          { timeMs: 3600, toCharacterId: '1006' },
          { timeMs: 5400, toCharacterId: '1003' },
        ],
        commands: [
          { id: 'm_na1', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
          { id: 'm_na2', characterId: '1001', skillId: '10011021', anchor: { type: 'relative', afterCmdId: 'm_na1', localFrame: 22 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
          { id: 'g_e', characterId: '1502', skillId: '15022011', anchor: { type: 'world', timeMs: 1900 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
          { id: 'l_na1', characterId: '1006', skillId: '10061011', anchor: { type: 'world', timeMs: 3700 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
          { id: 'l_e', characterId: '1006', skillId: '10062002', anchor: { type: 'world', timeMs: 4400 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
          { id: 'f_bleed', characterId: '1003', skillId: '10032011', anchor: { type: 'world', timeMs: 5500 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
        ],
      };

    case 'm3a-hugin-strafe':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 2600,
        roster: [
          {
            characterId: '1002',
            level: 80,
            breakLevel: 6,
            constellation: 3,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            equipment: {
              main: { equipId: 72500019, refineLevels: [5, 5, 5, 5] },
              subs: [1, 2, 3, 4].map((slot) => ({ slot: slot as 1 | 2 | 3 | 4, suitId: 1, level: 70, rarity: 5, refineLevel: 5 })),
            },
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        commands: [
          {
            id: 'hugin_strafe',
            characterId: '1002',
            skillId: '10024002',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3a-firtho-bleed':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 3200,
        roster: [
          {
            characterId: '1003',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { MAXHP: 20_000, ATK: 2000 },
          },
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        commands: [
          {
            id: 'firtho_bleed_e',
            characterId: '1003',
            skillId: '10032011',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3a-lorin-strafe-dodge':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 3600,
        roster: [
          {
            characterId: '1006',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            initialTags: [514],
          },
        ],
        enemy: {
          enemyId: '30001', elementResOverride: 0,
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          atkOverride: 400,
        },
        enemyScript: [{ id: 'e_hit', skillTagId: 3000101, startWorldMs: 0 }],
        commands: [
          {
            id: 'lorin_na1',
            characterId: '1006',
            skillId: '10061011',
            anchor: { type: 'world', timeMs: 1400 },
            contactPolicy: CONTACT_POLICY.Whiff,
          },
          {
            id: 'lorin_strafe_dodge',
            characterId: '1006',
            skillId: '10066003',
            anchor: { type: 'relative', afterCmdId: 'lorin_na1', localFrame: 10 },
            contactPolicy: CONTACT_POLICY.Whiff,
          },
          {
            id: 'lorin_dodge_f',
            characterId: '1006',
            skillId: '10066024',
            anchor: { type: 'relative', afterCmdId: 'lorin_strafe_dodge', localFrame: 26 },
            contactPolicy: CONTACT_POLICY.Whiff,
          },
        ],
      };

    case 'm3a-gucia-depot-transfer':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 2800,
        roster: [
          {
            characterId: '1016',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            initialTags: [10, 11],
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        commands: [
          {
            id: 'guna_na1',
            characterId: '1016',
            skillId: '10161011',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'guna_rmb_transfer',
            characterId: '1016',
            skillId: '10166005',
            anchor: { type: 'relative', afterCmdId: 'guna_na1', localFrame: 30 },
            contactPolicy: CONTACT_POLICY.Whiff,
          },
        ],
      };

    case 'm3a-kaboom-focus':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 12_000,
        initialTeamResources: { Depot10091002: 3 },
        roster: [
          {
            characterId: '1009',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        commands: [
          {
            id: 'lisa_na1',
            characterId: '1009',
            skillId: '10091011',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'lisa_focus1',
            characterId: '1009',
            skillId: '10092002',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 3300 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3b-alf-shotgun':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 2400,
        roster: [
          {
            characterId: '1004',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            initialTags: [10044001],
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        commands: [
          {
            id: 'alf_pre',
            characterId: '1004',
            skillId: '10042003',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'alf_shotgun',
            characterId: '1004',
            skillId: '10042001',
            anchor: { type: 'relative', afterCmdId: 'alf_pre', localFrame: 5 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3b-argos-enhanced-e':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 12_000,
        roster: [
          {
            characterId: '1007',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            initialPermanentLiquid: 100,
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        commands: [
          {
            id: 'argos_ult',
            characterId: '1007',
            skillId: '10073001',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'argos_enh_e',
            characterId: '1007',
            skillId: '10074003',
            anchor: { type: 'world', timeMs: 4800 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3b-bentham-enforcers':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 8500,
        roster: [
          {
            characterId: '1008',
            level: 80,
            breakLevel: 6,
            constellation: 5,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            initialPermanentLiquid: 120,
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        extraTargets: [
          { targetId: 'target_2', label: 'Target 2', defenseOverride: 1000, maxHp: 1_000_000 },
          { targetId: 'target_3', label: 'Target 3', defenseOverride: 1200, maxHp: 1_000_000 },
        ],
        commands: [
          {
            id: 'bentham_ult',
            characterId: '1008',
            skillId: '10083001',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3b-skink-darts':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 4500,
        roster: [
          {
            characterId: '1010',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        commands: [
          {
            id: 'skink_dart1',
            characterId: '1010',
            skillId: '10102011',
            trigger: 'Released',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'skink_hold',
            characterId: '1010',
            skillId: '10102014',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 1200 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3b-susan-traction':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 6500,
        roster: [
          {
            characterId: '1013',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            initialPermanentLiquid: 100,
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        commands: [
          {
            id: 'susan_na1',
            characterId: '1013',
            skillId: '10131011',
            trigger: 'Released',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'susan_ult',
            characterId: '1013',
            skillId: '10134001',
            anchor: { type: 'world', timeMs: 1000 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3b-rex-hounds':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 8500,
        roster: [
          {
            characterId: '1503',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            initialPermanentLiquid: 120,
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        commands: [
          {
            id: 'rex_ult',
            characterId: '1503',
            skillId: '15033001',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3b-multitarget-aoe':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 8500,
        roster: [
          {
            characterId: '1013',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
          },
          {
            characterId: '1008',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            initialPermanentLiquid: 120,
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        extraTargets: [
          { targetId: 'target_2', label: 'Target 2', defenseOverride: 800, elementResOverride: 0, maxHp: 1_000_000 },
          { targetId: 'target_3', label: 'Target 3', defenseOverride: 1400, elementResOverride: 0.2, maxHp: 1_000_000 },
        ],
        switchCommands: [{ timeMs: 2400, toCharacterId: '1008' }],
        commands: [
          {
            id: 'susan_aoe',
            characterId: '1013',
            skillId: '10131011',
            trigger: 'Released',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
            targetPolicy: TARGET_POLICY.AoeAll,
          },
          {
            id: 'bentham_cleave',
            characterId: '1008',
            skillId: '10081011',
            anchor: { type: 'world', timeMs: 2500 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
            targetPolicy: TARGET_POLICY.CleaveN,
            cleaveCount: 2,
          },
          {
            id: 'bentham_ult_aoe',
            characterId: '1008',
            skillId: '10083001',
            anchor: { type: 'world', timeMs: 3200 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3c-mixed-resonance-r05':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 6000,
        resonanceOverflowPolicy: RESONANCE_OVERFLOW_POLICY.TriggerOwner,
        roster: [
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 3200 },
            extraRatesBp: { ATK_GravityDamage_Add_Rate: 4000, ATK_AbnElemAccumEfficiency: 1500 },
            disableDefaultAffixes: true,
          },
          {
            characterId: '1002',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 1600 },
            extraRatesBp: { ATK_GravityDamage_Add_Rate: 1000 },
            disableDefaultAffixes: true,
          },
        ],
        enemy: {
          enemyId: 'custom_dummy',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0.1,
          resonanceResOverride: 0.2,
          abnormalThreshold: 1200,
        },
        extraTargets: [
          {
            targetId: 'dummy_add',
            label: 'Add Dummy',
            defenseOverride: 1000,
            elementResOverride: 0.1,
            resonanceResOverride: 0.2,
            abnormalThreshold: 1200,
          },
        ],
        switchCommands: [{ timeMs: 1200, toCharacterId: '1002' }],
        commands: [
          {
            id: 'munin_strafe_fill',
            characterId: '1001',
            skillId: '10014002',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
            targetPolicy: TARGET_POLICY.AoeAll,
          },
          {
            id: 'hugin_strafe_cap',
            characterId: '1002',
            skillId: '10024002',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 1300 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3c-boss-rex-clash':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 6500,
        roster: [
          {
            characterId: '1502',
            level: 80,
            breakLevel: 6,
            constellation: 4,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2000, MAXHP: 20_000, DEF: 1000 },
            initialTags: [501],
          },
        ],
        enemy: {
          enemyId: '71001',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0.1,
          atkOverride: 450,
        },
        enemyScript: [{ id: 'rex_combo', skillTagId: 7100103, startWorldMs: 0 }],
        commands: [
          {
            id: 'gratia_parry_rex',
            characterId: '1502',
            skillId: '15026005',
            anchor: { type: 'world', timeMs: 700 },
            contactPolicy: CONTACT_POLICY.Whiff,
          },
          {
            id: 'gratia_punish',
            characterId: '1502',
            skillId: '15021011',
            anchor: { type: 'world', timeMs: 1900 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3c-boss-scorpion-poise':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 6000,
        roster: [
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 3,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2200 },
          },
        ],
        enemy: {
          enemyId: '31006',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0.1,
        },
        enemyScript: [{ id: 'scorp_vuln', skillTagId: 3100606, startWorldMs: 0 }],
        commands: [
          {
            id: 'munin_window_punish',
            characterId: '1001',
            skillId: '10011011',
            anchor: { type: 'world', timeMs: 4800 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'munin_window_na2',
            characterId: '1001',
            skillId: '10011021',
            anchor: { type: 'relative', afterCmdId: 'munin_window_punish', localFrame: 22 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm3c-reactor-synergy':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ExpectedValue,
        seed: 20261229,
        durationMs: 6000,
        reactor: {
          enabled: true,
          equippedByCharacter: {
            '1001': [21501037, 21501038, 21501021],
          },
        },
        roster: [
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 3,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2400, MAXHP: 16_000 },
            initialTags: [1000],
            initialReactorEnergy: 100,
          },
        ],
        enemy: {
          enemyId: 'custom_dummy',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
        },
        commands: [
          {
            id: 'munin_qte',
            characterId: '1001',
            skillId: '10012012',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'munin_na1',
            characterId: '1001',
            skillId: '10011011',
            anchor: { type: 'world', timeMs: 4000 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'munin_na2',
            characterId: '1001',
            skillId: '10011021',
            anchor: { type: 'relative', afterCmdId: 'munin_na1', localFrame: 22 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm4a-grimm-1005':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261230,
        durationMs: 11500,
        roster: [
          {
            characterId: '1005',
            level: 80,
            breakLevel: 6,
            constellation: 2,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2200 },
          },
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2200 },
            initialTags: [1000],
            initialReactorEnergy: 100,
          },
        ],
        enemy: {
          enemyId: 'custom_dummy',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
        },
        switchCommands: [{ timeMs: 6400, toCharacterId: '1001' }],
        commands: [
          {
            id: 'grimm_e1',
            characterId: '1005',
            skillId: '10053002',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'grimm_e2',
            characterId: '1005',
            skillId: '10053003',
            anchor: { type: 'world', timeMs: 2200 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'munin_chain_assist',
            characterId: '1001',
            skillId: '10012012',
            anchor: { type: 'world', timeMs: 6600 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm4a-cordelia-1011':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261230,
        durationMs: 13500,
        roster: [
          {
            characterId: '1011',
            level: 80,
            breakLevel: 6,
            constellation: 1,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2300 },
            initialTags: [101101, 10111041],
          },
        ],
        enemy: {
          enemyId: 'custom_dummy',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
        },
        commands: [
          {
            id: 'cord_charge',
            characterId: '1011',
            skillId: '10114011',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'cord_na1',
            characterId: '1011',
            skillId: '10111011',
            anchor: { type: 'world', timeMs: 3000 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'cord_focus',
            characterId: '1011',
            skillId: '10112011',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 6000 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm4a-morgane-1507':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261230,
        durationMs: 31000,
        roster: [
          {
            characterId: '1507',
            level: 80,
            breakLevel: 6,
            constellation: 3,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2400 },
            initialPermanentLiquid: 100,
          },
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2000 },
          },
        ],
        enemy: {
          enemyId: 'custom_dummy',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
        },
        commands: [
          {
            id: 'morg_laser',
            characterId: '1507',
            skillId: '15074001',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'morg_focus',
            characterId: '1507',
            skillId: '15071071',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 5800 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'morg_ult',
            characterId: '1507',
            skillId: '15073001',
            anchor: { type: 'world', timeMs: 9200 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm4a-tinsley-1509':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261230,
        durationMs: 12000,
        roster: [
          {
            characterId: '1509',
            level: 80,
            breakLevel: 6,
            constellation: 5,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2500 },
            initialTags: [1000],
            initialPermanentLiquid: 120,
            initialReactorEnergy: 100,
          },
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2000 },
          },
        ],
        enemy: {
          enemyId: 'custom_dummy',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
        },
        commands: [
          {
            id: 'tin_chain',
            characterId: '1509',
            skillId: '15097001',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'tin_triple',
            characterId: '1509',
            skillId: '15094001',
            trigger: 'Pressed',
            anchor: { type: 'world', timeMs: 3900 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'tin_step_exit',
            characterId: '1509',
            skillId: '15096021',
            anchor: { type: 'world', timeMs: 4900 },
            contactPolicy: CONTACT_POLICY.Whiff,
          },
          {
            id: 'tin_heavy',
            characterId: '1509',
            skillId: '15094001',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 5600 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'tin_ult',
            characterId: '1509',
            skillId: '15093001',
            anchor: { type: 'world', timeMs: 7400 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm4b-feys-1014':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261230,
        durationMs: 13000,
        roster: [
          {
            characterId: '1014',
            level: 80,
            breakLevel: 6,
            constellation: 3,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2200, DEF: 1800, MAXHP: 18000 },
            initialPermanentLiquid: 100,
          },
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2000, DEF: 900, MAXHP: 15000 },
          },
        ],
        enemy: {
          enemyId: 'custom_dummy',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
        },
        commands: [
          {
            id: 'feys_hold_e',
            characterId: '1014',
            skillId: '1014400101',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'feys_ult',
            characterId: '1014',
            skillId: '1014800101',
            anchor: { type: 'world', timeMs: 6300 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm4b-redrose-1504':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261230,
        durationMs: 24000,
        roster: [
          {
            characterId: '1504',
            level: 80,
            breakLevel: 6,
            constellation: 5,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2400, DEF: 900, MAXHP: 15000 },
            initialPermanentLiquid: 100,
          },
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2000, DEF: 900, MAXHP: 15000 },
          },
        ],
        enemy: {
          enemyId: 'custom_dummy',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
        },
        commands: [
          {
            id: 'rosy_e',
            characterId: '1504',
            skillId: '15042002',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'rosy_superself',
            characterId: '1504',
            skillId: '15044002',
            trigger: 'Hold',
            anchor: { type: 'world', timeMs: 6600 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'rosy_detonate_1',
            characterId: '1504',
            skillId: '15041011',
            anchor: { type: 'world', timeMs: 13900 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'rosy_ult',
            characterId: '1504',
            skillId: '15043001',
            anchor: { type: 'world', timeMs: 15000 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'rosy_detonate_2',
            characterId: '1504',
            skillId: '15041011',
            anchor: { type: 'world', timeMs: 22200 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm4c-ashley-1501':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261230,
        durationMs: 22_000,
        roster: [
          {
            characterId: '1501',
            level: 80,
            breakLevel: 6,
            constellation: 6,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2600, MAXHP: 16_000 },
            initialPermanentLiquid: 120,
          },
        ],
        enemy: {
          enemyId: 'custom_dummy',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
        },
        commands: [
          {
            id: 'ashley_ult',
            characterId: '1501',
            skillId: '15013001',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'ashley_flare_e',
            characterId: '1501',
            skillId: '15014201',
            anchor: { type: 'world', timeMs: 4300 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'ashley_enh_e',
            characterId: '1501',
            skillId: '15014102',
            anchor: { type: 'world', timeMs: 8500 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'ashley_ult2',
            characterId: '1501',
            skillId: '15013002',
            anchor: { type: 'world', timeMs: 12_000 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'm4c-cynthia-1505':
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261230,
        durationMs: 26_000,
        roster: [
          {
            characterId: '1505',
            level: 80,
            breakLevel: 6,
            constellation: 6,
            skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
            panelOverrides: { ATK: 2500, MAXHP: 16_000 },
            initialPermanentLiquid: 100,
          },
        ],
        enemy: {
          enemyId: 'custom_dummy',
          scenarioKey: 'default',
          level: 80,
          defenseOverride: 1000,
          elementResOverride: 0,
        },
        commands: [
          {
            id: 'cynthia_bottle',
            characterId: '1505',
            skillId: '15051101',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'cynthia_na1',
            characterId: '1505',
            skillId: '15051011',
            anchor: { type: 'world', timeMs: 2600 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'cynthia_na2',
            characterId: '1505',
            skillId: '15051021',
            anchor: { type: 'relative', afterCmdId: 'cynthia_na1', localFrame: 25 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'cynthia_na3',
            characterId: '1505',
            skillId: '15051031',
            anchor: { type: 'relative', afterCmdId: 'cynthia_na2', localFrame: 36 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'cynthia_na4',
            characterId: '1505',
            skillId: '15051041',
            anchor: { type: 'relative', afterCmdId: 'cynthia_na3', localFrame: 48 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'cynthia_na5',
            characterId: '1505',
            skillId: '15051051',
            anchor: { type: 'relative', afterCmdId: 'cynthia_na4', localFrame: 50 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'cynthia_ult',
            characterId: '1505',
            skillId: '15053001',
            anchor: { type: 'world', timeMs: 11_000 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };

    case 'munin-na1-na2-f22':
    default:
      return {
        schemaVersion: sv,
        packHash: ph,
        clockMode,
        fps,
        rngMode: RNG_MODE.Deterministic,
        critPolicy: CRIT_POLICY.ForcedNonCrit,
        seed: 20261229,
        durationMs: 3200,
        roster: [
          {
            characterId: '1001',
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          },
        ],
        enemy: { enemyId: '30001', elementResOverride: 0, scenarioKey: 'default', level: 80, defenseOverride: 1000 },
        commands: [
          {
            id: 'na1',
            characterId: '1001',
            skillId: '10011011',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'na2',
            characterId: '1001',
            skillId: '10011021',
            anchor: { type: 'relative', afterCmdId: 'na1', localFrame: 22 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'na3',
            characterId: '1001',
            skillId: '10011031',
            anchor: { type: 'relative', afterCmdId: 'na2', localFrame: 28 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      };
  }
}
