import type { Locale } from './i18n';

type FixedLabels = [coefficient: string, capacity: string, tenacity: string, example: string];
export const fixedStatLabels: Record<Locale, FixedLabels> = {
  zh: ['固有破势系数', '绝技准备进度上限', '基础韧性',
    '以 10% 破势伤害为例，对未晕眩且未虚弱的目标，常规直伤和追击直伤额外造成暴击前伤害的 {value}。这部分伤害不受暴击放大。'],
  zhtw: ['固有破勢係數', '絕技準備進度上限', '基礎韌性',
    '以 10% 破勢傷害為例，對未暈眩且未虛弱的目標，常規直傷和追擊直傷額外造成暴擊前傷害的 {value}。這部分傷害不受暴擊放大。'],
  en: ['Innate Break DMG coefficient', 'Ultimate charge cap', 'Base tenacity',
    'With 10% Break DMG, direct and pursuit hits add {value} of pre-crit damage against targets that are neither stunned nor weakened. This extra damage cannot crit.'],
  ja: ['固有制圧係数', '必殺技の準備進捗上限', '基礎靭性',
    '制圧ダメージが10%の場合、気絶も弱体化もしていない敵への通常の直接攻撃と追撃に、会心前ダメージの{value}が加算されます。追加分に会心は適用されません。'],
  ko: ['고유 격파 피해 계수', '궁극기 준비 진행도 상한', '기본 강인도',
    '격파 피해가 10%일 때 기절이나 약화 상태가 아닌 적에게 일반 직격과 추격으로 치명타 적용 전 피해의 {value}를 추가로 줍니다. 추가 피해에는 치명타가 적용되지 않습니다.'],
  de: ['Angeborener Schwächungsfaktor', 'Maximale Ultimativladung', 'Basiszähigkeit',
    'Bei 10% SCH (Schwächung) verursachen direkte und Verfolgungstreffer gegen weder betäubte noch geschwächte Ziele zusätzlich {value} des Schadens vor Krit. Dieser Zusatzschaden kann nicht kritisch treffen.'],
  es: ['Coeficiente innato de ruptura', 'Carga máxima de definitiva', 'Tenacidad base',
    'Con un 10% de daño de ruptura, los golpes directos y de persecución infligen un {value} adicional del daño previo al crítico si el objetivo no está aturdido ni debilitado. El daño extra no puede ser crítico.'],
  fr: ['Coefficient inné de faiblesse', 'Charge maximale de l’ultime', 'Ténacité de base',
    'Avec 10% de DGT de faiblesse, les coups directs et de poursuite ajoutent {value} des dégâts avant critique si la cible n’est ni étourdie ni affaiblie. Ce bonus ne peut pas être critique.'],
  id: ['Koefisien Break DMG bawaan', 'Batas pengisian Ultimate', 'Ketangguhan dasar',
    'Dengan 10% Break DMG, serangan langsung dan susulan menambah {value} dari damage sebelum kritis jika target tidak terkena stun atau pelemahan. Tambahan ini tidak bisa kritis.'],
  pt: ['Coeficiente inato de Quebra', 'Carga máxima da suprema', 'Tenacidade básica',
    'Com 10% de Dano de Quebra, golpes diretos e de perseguição causam mais {value} do dano antes do crítico contra alvos que não estejam atordoados nem enfraquecidos. O dano extra não pode ser crítico.'],
  ru: ['Врождённый коэффициент натиска', 'Максимальный заряд ульты', 'Базовая стойкость',
    'При 10% урона натиска прямые удары и атаки преследования по целям без оглушения и ослабления добавляют {value} от урона до критического множителя. Эта прибавка не может быть критической.'],
  th: ['ตัวคูณทำลายจังหวะประจำตัว', 'ขีดจำกัดความพร้อมท่าไม้ตาย', 'ความทรหดพื้นฐาน',
    'เมื่อมี DMG ทำลายจังหวะ 10% การโจมตีโดยตรงและการโจมตีไล่ตามจะเพิ่มความเสียหาย {value} ของค่าก่อนคริติคอล หากเป้าหมายไม่ติดสตันหรืออ่อนแอ ความเสียหายส่วนนี้ไม่ติดคริติคอล'],
};
