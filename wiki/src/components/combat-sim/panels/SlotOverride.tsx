import type { SimCustomStatOption } from '../../../data/combatSimCatalog';

type Override = { type: string; baseValue: number; refineId?: number };

export function SlotOverride({ options, value, change, label, chinese }: {
  options: readonly SimCustomStatOption[];
  value?: Override;
  change: (next?: Override) => void;
  label: string;
  chinese: boolean;
}) {
  const scale = options.find(o => o.type === value?.type)?.isFlat ? 1 : 100;
  return <div class="csim-row-gap csim-wrap">
    <select aria-label={label} value={value?.type ?? ''} style={{ maxWidth: '100%' }}
      onChange={e => change(e.currentTarget.value ? { type: e.currentTarget.value, baseValue: 0 } : undefined)}>
      <option value="">{label} —</option>
      {options.map(o => <option key={o.type} value={o.type}>{chinese ? o.labelZh : o.labelEn}</option>)}
    </select>
    {value && <label>{scale === 100 ? '%' : '±'}
      <input type="number" step="any" value={value.baseValue / scale} aria-label={label}
        onChange={e => {
          const n = e.currentTarget.valueAsNumber;
          if (Number.isFinite(n)) change({ ...value, baseValue: scale === 1 ? n : Math.round(n * scale) });
        }} />
    </label>}
  </div>;
}
