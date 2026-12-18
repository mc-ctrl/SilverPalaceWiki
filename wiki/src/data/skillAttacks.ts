import type { Locale } from './i18n';
import type { PageI18nCollector } from './pageI18n';
import type { CharacterSkill, SkillAttack } from './characters';
import type { LocalizedText } from './shared';

type Labels = [title: string, attack: string, rate: string, temporary: string, permanent: string,
  stun: string, buildup: string, stagger: string, pursuit: string, charge: string, execution: string, note: string,
  anomalyTitle: string, anomalyNote: string];
const labels: Record<Locale, Labels> = {
  zh: ['攻击隐藏参数', '攻击', '倍率', '临时液滴', '永久液滴', '晕眩值', '元素累积', '踉跄值', '追击系数', '重击', '处决',
    '每行是一条攻击记录，名称按倍率匹配。临时液滴为出血产量，永久液滴为绝技充能，均列单次基础值。同一命中序列会衰减，另计直接回釜。晕眩值按直伤 + 异常列出，默认相加，部分目标只取一路。',
    '源表数值异常，待核实',
    '标有“—”的条目表示客户端源表数值异常（待核实），已做兜底隐藏。'],
  en: ['Hidden attack stats', 'Attack', 'Scaling', 'Temporary drops', 'Permanent drops', 'Stun', 'Element buildup', 'Stagger', 'Pursuit factor', 'Charged attack', 'Execution',
    'One attack record per row. Names are matched by scaling. Base bleed drops and Ultimate charge decay within a hit sequence. Direct refills are separate. Stun adds direct and ailment values by default. Some targets take only one.',
    'Anomalous source value (pending verification)',
    'Entries marked “—” indicate anomalous client source data (pending verification) and are withheld.'],
  zhtw: ['攻擊隱藏參數', '攻擊', '倍率', '臨時液滴', '永久液滴', '暈眩值', '元素累積', '踉蹌值', '追擊係數', '重擊', '處決',
    '每列為一筆攻擊紀錄，名稱依倍率配對。臨時液滴為出血產量，永久液滴為絕技充能，均列單次基礎值。同一命中序列會衰減，另計直接回釜。暈眩值預設為直傷與異常之和，部分目標只取一路。',
    '源表數值異常，待核實',
    '標有「—」的條目表示用戶端源表數值異常（待核實），已做兜底隱藏。'],
  ja: ['攻撃の隠しパラメータ', '攻撃', '倍率', '一時液滴', '永久液滴', '気絶値', '元素蓄積', 'よろめき値', '追撃係数', '重撃', '処刑',
    '各行は攻撃データ1件で、名称は倍率から推定。出血による液滴と必殺技のチャージは単発の基礎値。同一ヒット系列では減衰し、直接回復は別計算。気絶値は通常、直撃と異常を合算。片方のみ有効な敵もいる。',
    '元データ値異常（確認待ち）',
    '「—」表記の項目はクライアント元データの数値異常（確認待ち）のため非表示としています。'],
  ko: ['숨겨진 공격 수치', '공격', '배율', '임시 액적', '영구 액적', '기절', '원소 축적', '비틀거림', '추격 계수', '강공격', '처형',
    '각 행은 공격 기록 하나이며 이름은 배율로 추정합니다. 출혈 액적과 궁극기 충전은 1회 기본값으로 같은 명중 시퀀스에서 감소합니다. 직접 회복은 별도입니다. 기절은 기본적으로 직격과 이상을 합산하며 일부 적은 한쪽만 적용됩니다.',
    '원본 수치 이상 (확인 필요)',
    '“—” 표시는 클라이언트 원본 수치 이상(확인 필요)으로 숨김 처리된 항목입니다.'],
  de: ['Verborgene Angriffswerte', 'Angriff', 'Skalierung', 'Temporäre Tropfen', 'Permanente Tropfen', 'Betäubung', 'Elementaufbau', 'Taumeln', 'Verfolgungsfaktor', 'Schwerer Angriff', 'Hinrichtung',
    'Ein Eintrag pro Zeile, Namen nach Skalierung. Die Basiswerte für Blutungstropfen und Ultimativladung sinken in derselben Trefferfolge. Direkte Auffüllung zählt separat. Betäubung addiert direkte Treffer und Zustände, manche Ziele werten nur eines.',
    'Fehlerhafter Quellwert (Prüfung ausstehend)',
    'Mit „—“ markierte Einträge weisen fehlerhafte Quelldaten auf (Prüfung ausstehend) und werden ausgeblendet.'],
  es: ['Datos ocultos de ataque', 'Ataque', 'Multiplicador', 'Gotas temporales', 'Gotas permanentes', 'Aturdimiento', 'Acumulación elemental', 'Tambaleo', 'Factor de persecución', 'Ataque cargado', 'Ejecución',
    'Un registro por fila, con nombres según el multiplicador. Las gotas de sangrado y la carga de definitiva son valores base que disminuyen en la misma secuencia. La recarga directa va aparte. El aturdimiento suma golpe directo y estado, aunque algunos objetivos solo reciben uno.',
    'Valor de origen anómalo (pendiente de verificación)',
    'Las entradas marcadas con «—» indican valores anómalos en los datos fuente (pendientes de verificación) y se ocultan.'],
  fr: ['Paramètres cachés des attaques', 'Attaque', 'Multiplicateur', 'Gouttes temporaires', 'Gouttes permanentes', 'Étourdissement', 'Cumul élémentaire', 'Déséquilibre', 'Facteur de poursuite', 'Attaque chargée', 'Exécution',
    'Une entrée par ligne, noms déduits du multiplicateur. Les valeurs de base des gouttes de saignement et de la charge ultime diminuent dans une même séquence. La recharge directe est distincte. L’étourdissement cumule coup direct et altération, parfois un seul selon la cible.',
    'Valeur source anormale (vérification en attente)',
    'Les entrées marquées « — » indiquent des valeurs sources anormales (vérification en attente) et sont masquées.'],
  id: ['Statistik serangan tersembunyi', 'Serangan', 'Pengali', 'Tetes sementara', 'Tetes permanen', 'Stun', 'Akumulasi elemen', 'Goyah', 'Faktor kejar', 'Serangan berat', 'Eksekusi',
    'Satu entri per baris, nama berdasarkan pengali. Nilai dasar tetes pendarahan dan energi Ultimate berkurang dalam satu rangkaian hit. Pengisian langsung terpisah. Stun menjumlahkan hit langsung dan status, tetapi beberapa target hanya menerima satu.',
    'Nilai sumber tidak valid (menunggu verifikasi)',
    'Entri bertanda “—” menandakan nilai data sumber tidak valid (menunggu verifikasi) dan disembunyikan.'],
  pt: ['Atributos ocultos de ataque', 'Ataque', 'Multiplicador', 'Gotas temporárias', 'Gotas permanentes', 'Atordoamento', 'Acúmulo elemental', 'Desequilíbrio', 'Fator de perseguição', 'Ataque carregado', 'Execução',
    'Um registro por linha, nomes pelo multiplicador. Os valores básicos de gotas de sangramento e carga da suprema diminuem na mesma sequência. A recarga direta é separada. O atordoamento soma golpe direto e condição, mas alguns alvos recebem apenas um.',
    'Valor de origem anômalo (aguardando verificação)',
    'Entradas marcadas com “—” indicam valores anômalos nos dados de origem (aguardando verificação) e foram ocultadas.'],
  ru: ['Скрытые параметры атаки', 'Атака', 'Множитель', 'Временные капли', 'Постоянные капли', 'Оглушение', 'Накопление стихии', 'Пошатывание', 'Коэф. преследования', 'Тяжёлая атака', 'Казнь',
    'В строке одна запись, название подобрано по множителю. Базовые капли от кровотечения и заряд ульты убывают в одной серии попаданий. Прямое пополнение отдельно. Оглушение обычно суммирует прямой удар и эффект, иногда учитывается только одно.',
    'Аномальное значение в исходных данных (требует проверки)',
    'Прочерк «—» означает аномальные значения в исходных данных клиента (требуют проверки); они скрыты.'],
  th: ['ค่าสถานะการโจมตีที่ซ่อนอยู่', 'การโจมตี', 'ตัวคูณ', 'หยดชั่วคราว', 'หยดถาวร', 'ค่าสตัน', 'สะสมธาตุ', 'เซ', 'ตัวคูณไล่ตาม', 'โจมตีหนัก', 'ประหาร',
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

// Register before Base serializes the page dictionary.
export function attackLabels(skill: CharacterSkill, p: PageI18nCollector) {
  const bind = (i: number) => p.tf(l => labels[l][i]);
  const names = skill.attacks.map(a => {
    const detail = skill.details.find(d => d.id === a.detail_id);
    if (detail) return p.t(detail.name);
    if (a.kind === 'Execution') return bind(10);
    if (a.kind === 'ChargeAttack') return bind(9);
    return p.t(skill.type_names);
  });
  const hasAnomaly = skill.attacks.some(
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
    headings: Array.from({ length: 8 }, (_, i) => bind(i + 1)),
    note: bind(11),
    names,
    anomalyNote: hasAnomaly ? bind(13) : null,
    anomalyTitleAttrs: hasAnomaly ? p.bindAttrs({ title: l => labels[l][12] }) : {},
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
    if (a.kind === 'Execution') return bind(10);
    if (a.kind === 'ChargeAttack') return bind(9);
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
    headings: Array.from({ length: 8 }, (_, i) => bind(i + 1)),
    note: bind(11),
    names,
    anomalyNote: hasAnomaly ? bind(13) : null,
    anomalyTitleAttrs: hasAnomaly ? p.bindAttrs({ title: l => labels[l][12] }) : {},
  };
}
