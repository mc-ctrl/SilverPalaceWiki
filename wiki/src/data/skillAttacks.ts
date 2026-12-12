import type { Locale } from './i18n';
import type { PageI18nCollector } from './pageI18n';
import type { CharacterSkill } from './characters';

type Labels = [title: string, attack: string, rate: string, temporary: string, permanent: string,
  stun: string, buildup: string, stagger: string, pursuit: string, charge: string, execution: string, note: string];
const labels: Record<Locale, Labels> = {
  zh: ['攻击隐藏参数', '攻击', '倍率', '临时液滴', '永久液滴', '晕眩值', '元素累积', '踉跄值', '追击系数', '重击', '处决',
    '每行是一条攻击记录，名称按倍率匹配。临时液滴为出血产量，永久液滴为绝技充能，均列单次基础值。同一命中序列会衰减，另计直接回釜。晕眩值按直伤 + 异常列出，默认相加，部分目标只取一路。'],
  en: ['Hidden attack stats', 'Attack', 'Scaling', 'Temporary drops', 'Permanent drops', 'Stun', 'Element buildup', 'Stagger', 'Pursuit factor', 'Charged attack', 'Execution',
    'One attack record per row. Names are matched by scaling. Base bleed drops and Ultimate charge decay within a hit sequence. Direct refills are separate. Stun adds direct and ailment values by default. Some targets take only one.'],
  zhtw: ['攻擊隱藏參數', '攻擊', '倍率', '臨時液滴', '永久液滴', '暈眩值', '元素累積', '踉蹌值', '追擊係數', '重擊', '處決',
    '每列為一筆攻擊紀錄，名稱依倍率配對。臨時液滴為出血產量，永久液滴為絕技充能，均列單次基礎值。同一命中序列會衰減，另計直接回釜。暈眩值預設為直傷與異常之和，部分目標只取一路。'],
  ja: ['攻撃の隠しパラメータ', '攻撃', '倍率', '一時液滴', '永久液滴', '気絶値', '元素蓄積', 'よろめき値', '追撃係数', '重撃', '処刑',
    '各行は攻撃データ1件で、名称は倍率から推定。出血による液滴と必殺技のチャージは単発の基礎値。同一ヒット系列では減衰し、直接回復は別計算。気絶値は通常、直撃と異常を合算。片方のみ有効な敵もいる。'],
  ko: ['숨겨진 공격 수치', '공격', '배율', '임시 액적', '영구 액적', '기절', '원소 축적', '비틀거림', '추격 계수', '강공격', '처형',
    '각 행은 공격 기록 하나이며 이름은 배율로 추정합니다. 출혈 액적과 궁극기 충전은 1회 기본값으로 같은 명중 시퀀스에서 감소합니다. 직접 회복은 별도입니다. 기절은 기본적으로 직격과 이상을 합산하며 일부 적은 한쪽만 적용됩니다.'],
  de: ['Verborgene Angriffswerte', 'Angriff', 'Skalierung', 'Temporäre Tropfen', 'Permanente Tropfen', 'Betäubung', 'Elementaufbau', 'Taumeln', 'Verfolgungsfaktor', 'Schwerer Angriff', 'Hinrichtung',
    'Ein Eintrag pro Zeile, Namen nach Skalierung. Die Basiswerte für Blutungstropfen und Ultimativladung sinken in derselben Trefferfolge. Direkte Auffüllung zählt separat. Betäubung addiert direkte Treffer und Zustände, manche Ziele werten nur eines.'],
  es: ['Datos ocultos de ataque', 'Ataque', 'Multiplicador', 'Gotas temporales', 'Gotas permanentes', 'Aturdimiento', 'Acumulación elemental', 'Tambaleo', 'Factor de persecución', 'Ataque cargado', 'Ejecución',
    'Un registro por fila, con nombres según el multiplicador. Las gotas de sangrado y la carga de definitiva son valores base que disminuyen en la misma secuencia. La recarga directa va aparte. El aturdimiento suma golpe directo y estado, aunque algunos objetivos solo reciben uno.'],
  fr: ['Paramètres cachés des attaques', 'Attaque', 'Multiplicateur', 'Gouttes temporaires', 'Gouttes permanentes', 'Étourdissement', 'Cumul élémentaire', 'Déséquilibre', 'Facteur de poursuite', 'Attaque chargée', 'Exécution',
    'Une entrée par ligne, noms déduits du multiplicateur. Les valeurs de base des gouttes de saignement et de la charge ultime diminuent dans une même séquence. La recharge directe est distincte. L’étourdissement cumule coup direct et altération, parfois un seul selon la cible.'],
  id: ['Statistik serangan tersembunyi', 'Serangan', 'Pengali', 'Tetes sementara', 'Tetes permanen', 'Stun', 'Akumulasi elemen', 'Goyah', 'Faktor kejar', 'Serangan berat', 'Eksekusi',
    'Satu entri per baris, nama berdasarkan pengali. Nilai dasar tetes pendarahan dan energi Ultimate berkurang dalam satu rangkaian hit. Pengisian langsung terpisah. Stun menjumlahkan hit langsung dan status, tetapi beberapa target hanya menerima satu.'],
  pt: ['Atributos ocultos de ataque', 'Ataque', 'Multiplicador', 'Gotas temporárias', 'Gotas permanentes', 'Atordoamento', 'Acúmulo elemental', 'Desequilíbrio', 'Fator de perseguição', 'Ataque carregado', 'Execução',
    'Um registro por linha, nomes pelo multiplicador. Os valores básicos de gotas de sangramento e carga da suprema diminuem na mesma sequência. A recarga direta é separada. O atordoamento soma golpe direto e condição, mas alguns alvos recebem apenas um.'],
  ru: ['Скрытые параметры атаки', 'Атака', 'Множитель', 'Временные капли', 'Постоянные капли', 'Оглушение', 'Накопление стихии', 'Пошатывание', 'Коэф. преследования', 'Тяжёлая атака', 'Казнь',
    'В строке одна запись, название подобрано по множителю. Базовые капли от кровотечения и заряд ульты убывают в одной серии попаданий. Прямое пополнение отдельно. Оглушение обычно суммирует прямой удар и эффект, иногда учитывается только одно.'],
  th: ['ค่าสถานะการโจมตีที่ซ่อนอยู่', 'การโจมตี', 'ตัวคูณ', 'หยดชั่วคราว', 'หยดถาวร', 'ค่าสตัน', 'สะสมธาตุ', 'เซ', 'ตัวคูณไล่ตาม', 'โจมตีหนัก', 'ประหาร',
    'แต่ละแถวเป็นข้อมูลการโจมตีหนึ่งรายการ จับคู่ชื่อตามตัวคูณ ค่าพื้นฐานของหยดเลือดและพลังท่าไม้ตายลดลงในชุดเดียวกัน การเติมโดยตรงคิดแยก สตันรวมการโจมตีตรงและสถานะ บางเป้าหมายรับเพียงอย่างเดียว'],
};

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
  return {
    title: bind(0),
    headings: Array.from({ length: 8 }, (_, i) => bind(i + 1)),
    note: bind(11),
    names,
  };
}
