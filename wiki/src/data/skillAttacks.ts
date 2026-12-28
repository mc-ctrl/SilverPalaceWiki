import type { Locale } from './i18n';
import type { PageI18nCollector } from './pageI18n';
import type { Character, CharacterSkill, SkillAttack } from './characters';
import { textOf, type LocalizedText } from './shared';
import { CHARACTER_ACTION_STRINGS } from './characterActionStrings';
import {
  formatActionTitle,
  type ActionDirectoryEntry,
} from './characterActions';

type Labels = [title: string, attack: string, rate: string, temporary: string, permanent: string,
  stun: string, buildup: string, stagger: string, pursuit: string, counterattack: string, charge: string, execution: string, note: string,
  anomalyTitle: string, anomalyNote: string];
const labels: Record<Locale, Labels> = {
  zh: ['攻击隐藏参数', '攻击', '倍率', '反应釜能量', '绝技准备进度', '晕眩值', '谐振值', '踉跄值', '追击系数', '反击值基础增量', '重击', '处决',
    '每行是一条攻击记录，名称按倍率匹配。反应釜能量仅计出血产出，直接回釜另计。反应釜能量和绝技准备进度均列单次命中的基础值，同一命中序列内会衰减。晕眩值按直伤 + 异常列出，默认相加，部分目标只取一路。',
    '源表数值异常，待核实',
    '标有“—”的条目表示客户端源表数值异常（待核实），已做兜底隐藏。'],
  en: ['Hidden attack stats', 'Attack', 'Scaling', 'Reactor energy', 'Ultimate charge', 'Stun', 'Resonance', 'Stagger', 'Pursuit factor', 'Base counterattack gain', 'Charged attack', 'Execution',
    'One attack record per row. Names are matched by scaling. Base bleed drops and Ultimate charge decay within a hit sequence. Direct refills are separate. Stun adds direct and ailment values by default. Some targets take only one.',
    'Anomalous source value (pending verification)',
    'Entries marked “—” indicate anomalous client source data (pending verification) and are withheld.'],
  zhtw: ['攻擊隱藏參數', '攻擊', '倍率', '反應釜能量', '絕技準備進度', '暈眩值', '諧振值', '踉蹌值', '追擊係數', '反擊值基礎增量', '重擊', '處決',
    '每列為一筆攻擊紀錄，名稱依倍率配對。反應釜能量僅計出血產出，直接回釜另計。反應釜能量和絕技準備進度均列單次命中的基礎值，同一命中序列內會衰減。暈眩值預設為直傷與異常之和，部分目標只取一路。',
    '源表數值異常，待核實',
    '標有「—」的條目表示用戶端源表數值異常（待核實），已做兜底隱藏。'],
  ja: ['攻撃の隠しパラメータ', '攻撃', '倍率', 'リアクターエネルギー', '必殺技の準備進捗', '気絶値', '共振値', 'よろめき値', '追撃係数', '反撃値の基礎増加量', '重撃', '処刑',
    '各行は攻撃データ1件で、名称は倍率から推定。出血による液滴と必殺技のチャージは単発の基礎値。同一ヒット系列では減衰し、直接回復は別計算。気絶値は通常、直撃と異常を合算。片方のみ有効な敵もいる。',
    '元データ値異常（確認待ち）',
    '「—」表記の項目はクライアント元データの数値異常（確認待ち）のため非表示としています。'],
  ko: ['숨겨진 공격 수치', '공격', '배율', '반응기 에너지', '궁극기 준비 진행도', '기절', '공명 수치', '비틀거림', '추격 계수', '반격 수치 기본 증가량', '강공격', '처형',
    '각 행은 공격 기록 하나이며 이름은 배율로 추정합니다. 출혈 액적과 궁극기 충전은 1회 기본값으로 같은 명중 시퀀스에서 감소합니다. 직접 회복은 별도입니다. 기절은 기본적으로 직격과 이상을 합산하며 일부 적은 한쪽만 적용됩니다.',
    '원본 수치 이상 (확인 필요)',
    '“—” 표시는 클라이언트 원본 수치 이상(확인 필요)으로 숨김 처리된 항목입니다.'],
  de: ['Verborgene Angriffswerte', 'Angriff', 'Skalierung', 'Reaktorenergie', 'Ultimativladung', 'Betäubung', 'Resonanz', 'Taumeln', 'Verfolgungsfaktor', 'Basiszuwachs des Konterwerts', 'Schwerer Angriff', 'Hinrichtung',
    'Ein Eintrag pro Zeile, Namen nach Skalierung. Die Basiswerte für Blutungstropfen und Ultimativladung sinken in derselben Trefferfolge. Direkte Auffüllung zählt separat. Betäubung addiert direkte Treffer und Zustände, manche Ziele werten nur eines.',
    'Fehlerhafter Quellwert (Prüfung ausstehend)',
    'Mit „—“ markierte Einträge weisen fehlerhafte Quelldaten auf (Prüfung ausstehend) und werden ausgeblendet.'],
  es: ['Datos ocultos de ataque', 'Ataque', 'Multiplicador', 'Energía del reactor', 'Carga de definitiva', 'Aturdimiento', 'Resonancia', 'Tambaleo', 'Factor de persecución', 'Aumento base de contraataque', 'Ataque cargado', 'Ejecución',
    'Un registro por fila, con nombres según el multiplicador. Las gotas de sangrado y la carga de definitiva son valores base que disminuyen en la misma secuencia. La recarga directa va aparte. El aturdimiento suma golpe directo y estado, aunque algunos objetivos solo reciben uno.',
    'Valor de origen anómalo (pendiente de verificación)',
    'Las entradas marcadas con «—» indican valores anómalos en los datos fuente (pendientes de verificación) y se ocultan.'],
  fr: ['Paramètres cachés des attaques', 'Attaque', 'Multiplicateur', 'Énergie du réacteur', 'Charge de l’ultime', 'Étourdissement', 'Résonance', 'Déséquilibre', 'Facteur de poursuite', 'Gain de base de contre-attaque', 'Attaque chargée', 'Exécution',
    'Une entrée par ligne, noms déduits du multiplicateur. Les valeurs de base des gouttes de saignement et de la charge ultime diminuent dans une même séquence. La recharge directe est distincte. L’étourdissement cumule coup direct et altération, parfois un seul selon la cible.',
    'Valeur source anormale (vérification en attente)',
    'Les entrées marquées « — » indiquent des valeurs sources anormales (vérification en attente) et sont masquées.'],
  id: ['Statistik serangan tersembunyi', 'Serangan', 'Pengali', 'Energi reaktor', 'Pengisian Ultimate', 'Stun', 'Resonansi', 'Goyah', 'Faktor kejar', 'Tambahan dasar serangan balik', 'Serangan berat', 'Eksekusi',
    'Satu entri per baris, nama berdasarkan pengali. Nilai dasar tetes pendarahan dan energi Ultimate berkurang dalam satu rangkaian hit. Pengisian langsung terpisah. Stun menjumlahkan hit langsung dan status, tetapi beberapa target hanya menerima satu.',
    'Nilai sumber tidak valid (menunggu verifikasi)',
    'Entri bertanda “—” menandakan nilai data sumber tidak valid (menunggu verifikasi) dan disembunyikan.'],
  pt: ['Atributos ocultos de ataque', 'Ataque', 'Multiplicador', 'Energia do reator', 'Carga da suprema', 'Atordoamento', 'Ressonância', 'Desequilíbrio', 'Fator de perseguição', 'Ganho base de contra-ataque', 'Ataque carregado', 'Execução',
    'Um registro por linha, nomes pelo multiplicador. Os valores básicos de gotas de sangramento e carga da suprema diminuem na mesma sequência. A recarga direta é separada. O atordoamento soma golpe direto e condição, mas alguns alvos recebem apenas um.',
    'Valor de origem anômalo (aguardando verificação)',
    'Entradas marcadas com “—” indicam valores anômalos nos dados de origem (aguardando verificação) e foram ocultadas.'],
  ru: ['Скрытые параметры атаки', 'Атака', 'Множитель', 'Энергия реактора', 'Заряд ульты', 'Оглушение', 'Резонанс', 'Пошатывание', 'Коэф. преследования', 'Базовый прирост контратаки', 'Тяжёлая атака', 'Казнь',
    'В строке одна запись, название подобрано по множителю. Базовые капли от кровотечения и заряд ульты убывают в одной серии попаданий. Прямое пополнение отдельно. Оглушение обычно суммирует прямой удар и эффект, иногда учитывается только одно.',
    'Аномальное значение в исходных данных (требует проверки)',
    'Прочерк «—» означает аномальные значения в исходных данных клиента (требуют проверки); они скрыты.'],
  th: ['ค่าสถานะการโจมตีที่ซ่อนอยู่', 'การโจมตี', 'ตัวคูณ', 'พลังงานเตาปฏิกรณ์', 'ความพร้อมท่าไม้ตาย', 'ค่าสตัน', 'ค่าเรโซแนนซ์', 'เซ', 'ตัวคูณไล่ตาม', 'ค่าตอบโต้พื้นฐานที่เพิ่มขึ้น', 'โจมตีหนัก', 'ประหาร',
    'แต่ละแถวเป็นข้อมูลการโจมตีหนึ่งรายการ จับคู่ชื่อตามตัวคูณ ค่าพื้นฐานของหยดเลือดและพลังท่าไม้ตายลดลงในชุดเดียวกัน การเติมโดยตรงคิดแยก สตันรวมการโจมตีตรงและสถานะ บางเป้าหมายรับเพียงอย่างเดียว',
    'ค่าจากข้อมูลต้นทางผิดปกติ (รอการตรวจสอบ)',
    'รายการที่แสดง “—” หมายถึงค่าจากข้อมูลต้นทางผิดปกติ (รอการตรวจสอบ) จึงซ่อนไว้'],
};

export const MAX_ATTACK_RATE_PERCENT = 100_000;
export const MAX_ATTACK_BUILDUP = 1_000_000;

export function isValidAttackRate(val: number | null | undefined): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= MAX_ATTACK_RATE_PERCENT;
}

export function isValidAttackBuildup(val: number | null | undefined): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= MAX_ATTACK_BUILDUP;
}

export function formatAttackRate(val: number | null | undefined): string {
  return isValidAttackRate(val) ? `${val}%` : '—';
}

export function formatAttackBuildup(val: number | null | undefined): string {
  return isValidAttackBuildup(val) ? String(val) : '—';
}

const timing: Record<Locale, [weak: string, valid: string, unset: string, weakNote: string, validNote: string]> = {
  zh: ['虚弱延长量 (ms)', '有效攻击时间 (s)', '未配置',
    '虚弱延长量（当前版本未确认启用）为配置值。若机制启用，命中虚弱目标会回补晕眩值，实际延长量受晕眩槽剩余空间和本次虚弱的累计延长上限限制。',
    '有效攻击时间按命中累计，与招式的命中判定时长不同。战斗调节值 = 主控角色累计有效攻击时间 ÷ 有效战斗时间。部分怪物会根据该值对应的调节等级选择技能，或决定连招是否派生后续招式。'],
  zhtw: ['虛弱延長量 (ms)', '有效攻擊時間 (s)', '未設定',
    '虛弱延長量（目前版本未確認啟用）為設定值。若機制啟用，命中虛弱目標會回補暈眩值，實際延長量受暈眩槽剩餘空間和本次虛弱的累計延長上限限制。',
    '有效攻擊時間依命中累計，與招式的命中判定時長不同。戰鬥調節值 = 主控角色累計有效攻擊時間 ÷ 有效戰鬥時間。部分怪物會依該值對應的調節等級選擇技能，或決定連招是否派生後續招式。'],
  en: ['Weakness extension (ms)', 'Valid attack time (s)', 'Unset',
    'Weakness extension is a configured value. Activation in this version is unconfirmed. If enabled, hits restore stun up to the available gauge space and the extension cap for that phase.',
    'Valid attack time accrues per hit and differs from the hit window. Combat regulation value = total valid attack time of the controlled character ÷ valid battle time. Some monsters use the resulting level to choose skills and determine whether a combo continues.'],
  ja: ['弱体延長量 (ms)', '有効攻撃時間 (s)', '未設定',
    '弱体延長量は設定値で、現バージョンでの有効化は未確認です。有効な場合、弱体中の命中で気絶値が回復します。ゲージの空きと弱体ごとの延長上限が適用されます。',
    '有効攻撃時間は命中ごとに加算され、攻撃判定の持続時間とは異なります。戦闘調整値 = 操作キャラの累計有効攻撃時間 ÷ 有効戦闘時間。一部の敵は対応する調整レベルに応じてスキルを選択し、連続攻撃の派生を決めます。'],
  ko: ['약화 연장량 (ms)', '유효 공격 시간 (s)', '미설정',
    '약화 연장량은 설정값이며 현 버전에서의 활성화 여부는 확인되지 않았습니다. 활성화 시 약화 중 명중하면 게이지 여유분과 약화 1회당 연장 한도 내에서 기절 수치가 회복됩니다.',
    '유효 공격 시간은 명중할 때마다 누적되며 타격 판정 시간과 다릅니다. 전투 조절값 = 조작 캐릭터의 누적 유효 공격 시간 ÷ 유효 전투 시간. 일부 몬스터는 해당 등급에 따라 스킬과 연속 공격의 후속 동작을 결정합니다.'],
  de: ['Verlängerung der Schwäche (ms)', 'Gültige Angriffszeit (s)', 'Nicht festgelegt',
    'Ob die Verlängerung der Schwäche in dieser Version aktiv ist, ist unbestätigt. Wenn aktiv, füllen Treffer die Betäubungsleiste bis zum freien Platz und zum Phasenlimit auf.',
    'Die gültige Angriffszeit wird pro Treffer addiert und unterscheidet sich vom Trefferfenster. Regulierungswert = gesamte gültige Angriffszeit der gesteuerten Figur ÷ gültige Kampfzeit. Die entsprechende Stufe beeinflusst bei einigen Monstern die Fertigkeitswahl und den Verlauf von Kombos.'],
  es: ['Extensión de debilidad (ms)', 'Tiempo de ataque válido (s)', 'Sin definir',
    'No se ha confirmado si la extensión de debilidad está activa en esta versión. Si lo está, los golpes restauran aturdimiento según el espacio libre y el límite de la fase.',
    'El tiempo de ataque válido se suma por impacto y difiere de la ventana de impacto. Valor de regulación = tiempo de ataque válido acumulado del personaje controlado ÷ tiempo de combate válido. El nivel resultante influye en las habilidades y la continuación de los combos de algunos monstruos.'],
  fr: ['Prolongation de faiblesse (ms)', 'Temps d’attaque valide (s)', 'Non défini',
    'L’activation de la prolongation de faiblesse reste à confirmer dans cette version. Si elle est active, les coups restaurent la jauge d’étourdissement dans les limites de la jauge et de la phase.',
    'Le temps d’attaque valide se cumule à chaque coup et diffère de la fenêtre de frappe. Valeur de régulation = temps d’attaque valide cumulé du personnage contrôlé ÷ temps de combat valide. Le niveau obtenu influence le choix des compétences et les enchaînements de certains monstres.'],
  id: ['Perpanjangan kelemahan (ms)', 'Waktu serangan valid (s)', 'Belum diatur',
    'Belum dipastikan apakah perpanjangan kelemahan aktif di versi ini. Jika aktif, serangan saat target lemah memulihkan stun sesuai ruang bilah dan batas fase.',
    'Waktu serangan valid dijumlahkan per hit dan berbeda dari durasi hitbox. Nilai pengaturan = total waktu serangan valid karakter yang dikendalikan ÷ waktu pertempuran valid. Level yang dihasilkan memengaruhi pilihan skill dan kelanjutan kombo beberapa monster.'],
  pt: ['Extensão de fraqueza (ms)', 'Tempo de ataque válido (s)', 'Não definido',
    'Ainda não foi confirmado se a extensão de fraqueza está ativa nesta versão. Se estiver, os acertos recuperam atordoamento dentro dos limites da barra e da fase.',
    'O tempo de ataque válido se acumula por acerto e difere da janela de acerto. Valor de ajuste = tempo de ataque válido acumulado do personagem controlado ÷ tempo de combate válido. O nível resultante influencia a escolha de habilidades e a continuação dos combos de alguns monstros.'],
  ru: ['Продление слабости (мс)', 'Время атаки для статистики (с)', 'Не задано',
    'Не подтверждено, активно ли продление слабости в этой версии. Если оно включено, попадания восполняют оглушение в пределах шкалы и лимита фазы.',
    'Время атаки для статистики суммируется при попаданиях и отличается от окна попадания. Показатель регулировки = суммарное время таких атак управляемого персонажа ÷ зачтённое время боя. Полученный уровень влияет на выбор навыков и продолжение серий атак у некоторых монстров.'],
  th: ['ระยะเวลาเพิ่มสถานะอ่อนแอ (ms)', 'เวลาโจมตีที่นับผล (s)', 'ไม่ได้กำหนด',
    'ยังไม่ยืนยันว่าการยืดเวลาสถานะอ่อนแอเปิดใช้ในเวอร์ชันนี้หรือไม่ หากเปิดใช้ การโจมตีจะเติมเกจสตันตามพื้นที่ว่างและขีดจำกัดของช่วงนั้น',
    'เวลาโจมตีที่นับผลจะสะสมเมื่อโจมตีโดนและต่างจากระยะเวลาตรวจจับการโจมตี ค่าปรับการต่อสู้ = เวลาโจมตีที่นับผลสะสมของตัวละครที่ควบคุม ÷ เวลาต่อสู้ที่นับผล ระดับที่ได้มีผลต่อการเลือกสกิลและการต่อคอมโบของมอนสเตอร์บางตัว'],
};

function attackTableLabels(p: PageI18nCollector) {
  return {
    headings: [
      ...Array.from({ length: 9 }, (_, i) => p.tf(l => labels[l][i + 1])),
      p.tf(l => timing[l][0]),
      p.tf(l => timing[l][1]),
    ],
    unset: p.tf(l => timing[l][2]),
    notes: [p.tf(l => labels[l][12]), p.tf(l => timing[l][3]), p.tf(l => timing[l][4])],
  };
}

// Register before Base serializes the page dictionary.
export function attackLabels(
  skill: CharacterSkill,
  p: PageI18nCollector,
  character?: Character,
) {
  const bind = (i: number) => p.tf(l => labels[l][i]);
  const names = skill.attacks.map(a => {
    const detail = skill.details.find(d => d.id === a.detail_id);
    if (detail) return p.t(detail.name);
    if (a.kind === 'Execution') return bind(11);
    if (a.kind === 'ChargeAttack') return bind(10);
    return p.t(skill.type_names);
  });
  const atkNameLookup = new Map<number, (lang: Locale) => string>();
  const skillsPool = character ? character.skills : [skill];
  for (const sk of skillsPool) {
    for (const a of sk.attacks) {
      const detail = sk.details.find(d => d.id === a.detail_id);
      atkNameLookup.set(a.id, (l) => {
        if (detail) return textOf(detail.name, l);
        if (a.kind === 'Execution') return labels[l][11];
        if (a.kind === 'ChargeAttack') return labels[l][10];
        return textOf(sk.type_names, l);
      });
    }
  }
  const hasAnomaly = skill.attacks.some(
    a =>
      a.rates_anomalous ||
      a.buildup_anomalous ||
      a.rates.length === 0 ||
      a.buildup.length === 0 ||
      a.rates.some(v => !isValidAttackRate(v)) ||
      a.buildup.some(v => !isValidAttackBuildup(v)),
  );
  const base = attackTableLabels(p);
  const cas = (fn: (pack: (typeof CHARACTER_ACTION_STRINGS)['zh']) => string) =>
    p.tf((l) => fn(CHARACTER_ACTION_STRINGS[l]));

  return {
    title: bind(0),
    headings: [
      base.headings[0],
      cas((s) => s.colTags),
      cas((s) => s.colPoiseBreak),
      ...base.headings.slice(1),
    ],
    unset: base.unset,
    notes: [...base.notes, cas((s) => s.attackTagsNote)],
    names,
    anomalyNote: hasAnomaly ? bind(14) : null,
    anomalyTitleAttrs: hasAnomaly ? p.bindAttrs({ title: l => labels[l][13] }) : {},
    ext: {
      expand: cas((s) => s.expandDetailsLabel),
      expandTitleAttrs: p.bindAttrs({ title: (l) => CHARACTER_ACTION_STRINGS[l].expandDetailsLabel }),
      collapse: cas((s) => s.collapseDetailsLabel),
      yes: cas((s) => s.yesLabel),
      no: cas((s) => s.noLabel),
      shortBreakForce: cas((s) => s.shortBreakForce),
      shortBreakBlock: cas((s) => s.shortBreakBlock),
      secCombatTags: cas((s) => s.detailSectionCombatTags),
      secPoise: cas((s) => s.detailSectionPoise),
      secSources: cas((s) => s.detailSectionSources),
      jumpToAction: cas((s) => s.detailJumpToAction),
      melee: cas((s) => s.attackTypeMelee),
      range: cas((s) => s.attackTypeRange),
      strike: cas((s) => s.strikeStrike),
      slash: cas((s) => s.strikeSlash),
      pierce: cas((s) => s.strikePierce),
      calNormal: cas((s) => s.calNormal),
      calPursue: cas((s) => s.calPursue),
      breakSaShort: cas((s) => s.breakSuperArmorShort),
      breakSaFull: cas((s) => s.breakSuperArmorFull),
      lblBreakForce: cas((s) => s.labelBreakForce),
      lblBreakBlock: cas((s) => s.labelBreakBlock),
      lblBodyPartForce: cas((s) => s.labelBodyPartForce),
      lblClashBreakForce: cas((s) => s.labelClashBreakForce),
      clashWindowLabel: cas((s) => s.clashWindowLabel),
      clashOverrideOneSide: cas((s) => s.clashOverrideOneSide),
      lblHitPriorityTriple: cas((s) => s.labelHitPriorityTriple),
      lblHitstop: cas((s) => s.labelHitstop),
      lblDamageCalType: cas((s) => s.labelDamageCalType),
      lblBloodType: cas((s) => s.labelBloodType),
      lblDamageSubType: cas((s) => s.labelDamageSubType),
      subTypeStandard: cas((s) => s.subTypeStandard),
      subTypeSpecial: cas((s) => s.subTypeSpecial),
      lblChargeFlag: cas((s) => s.labelChargeFlag),
      lblCanBeDefuse: cas((s) => s.labelCanBeDefuse),
      lblEnableClash: cas((s) => s.labelEnableClash),
      lblTriggerStagger: cas((s) => s.labelTriggerStagger),
      breakForceNote: cas((s) => s.breakForceNote),
      implicitStartBadge: cas((s) => s.implicitStartBadge),
      implicitStartTitleAttrs: p.bindAttrs({ title: (l) => CHARACTER_ACTION_STRINGS[l].implicitStartTitle }),
      sourceUnresolvedNote: cas((s) => s.sourceUnresolvedNote),
      loading: cas((s) => s.loadingLabel),
      hitType: (ht: string) => cas((s) => s.hitTypes[ht] ?? ht),
      bloodType: (bt: string) => cas((s) => s.bloodTypes[bt] ?? bt),
      sourceKind: (sk: string) => cas((s) => s.sourceKinds[sk] ?? sk),
      sourceKindHint: (sk: string) => cas((s) => s.sourceKindHints[sk] ?? ''),
      phaseLabel: (phase: number) =>
        p.tf((l) => CHARACTER_ACTION_STRINGS[l].phaseLabelFmt.replace('{n}', String(phase))),
      actionTitle: (entry: ActionDirectoryEntry) =>
        p.tf((l) => {
          const s = CHARACTER_ACTION_STRINGS[l];
          const atkNames = entry.linked_attacks
            .map((did) => atkNameLookup.get(did)?.(l) || '')
            .filter(Boolean);
          const typeLbl = s.skillTypes[entry.skill_type] ?? entry.skill_type;
          const body = formatActionTitle(
            entry.title,
            atkNames,
            s.skillTypes,
            s.actionQualifiers,
            s.seqFmt,
          );
          return body === typeLbl ? typeLbl : `${typeLbl} · ${body}`;
        }),
    },
  };
}

export interface HilbertAttackLike extends SkillAttack {
  detail_name?: LocalizedText | null;
  growth_type_names?: LocalizedText | null;
}

export function hilbertAttackLabels(
  attacks: HilbertAttackLike[],
  fallbackLabel: (lang: Locale) => string,
  p: PageI18nCollector,
) {
  const bind = (i: number) => p.tf(l => labels[l][i]);
  const names = attacks.map(a => {
    if (a.detail_name) return p.t(a.detail_name);
    if (a.kind === 'Execution') return bind(11);
    if (a.kind === 'ChargeAttack') return bind(10);
    if (a.growth_type_names) return p.t(a.growth_type_names);
    return p.tf(fallbackLabel);
  });
  const hasAnomaly = attacks.some(
    a =>
      a.rates_anomalous ||
      a.buildup_anomalous ||
      a.rates.length === 0 ||
      a.buildup.length === 0 ||
      a.rates.some(v => !isValidAttackRate(v)) ||
      a.buildup.some(v => !isValidAttackBuildup(v)),
  );
  return {
    title: bind(0),
    ...attackTableLabels(p),
    names,
    anomalyNote: hasAnomaly ? bind(14) : null,
    anomalyTitleAttrs: hasAnomaly ? p.bindAttrs({ title: l => labels[l][13] }) : {},
  };
}
