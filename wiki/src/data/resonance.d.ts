export interface ResonanceWeightsResult {
  offset: number;
  weights: number[];
}

export interface ResonanceDistributionRow {
  x: number;
  c: number;
  f: number;
}

export function resonanceWeights(amp: number): ResonanceWeightsResult;
export function distribution(amp: number, rate: number): ResonanceDistributionRow[];
