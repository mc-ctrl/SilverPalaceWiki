const P0 = [10000, 0, 0, 0, 0];
const P1 = [2000, 6500, 1000, 500, 0];
const P2 = [0, 2000, 6500, 1000, 500];

// Both inputs are integer basis points. Preserve binary64 operation order at half ties.
export function resonanceWeights(amp) {
  const t = amp / 10000;
  const u = t - Math.floor(t);
  const weights = P1.map((p, k) => {
    let x;
    if (t <= 1) x = (1 - t) * P0[k] + t * p;
    else if (t < 2) x = (2 - t) * p + (t - 1) * P2[k];
    else x = p - u * (p - P2[k]);
    return Math.floor(x + 0.5);
  });
  return { weights, offset: t < 2 ? 0 : Math.floor(t - 1) };
}

export function distribution(amp, rate) {
  const { weights, offset } = resonanceWeights(amp);
  const counts = new Map([[1, 0]]);
  let cumulative = 0;
  let last = -1;
  weights.forEach((weight, k) => {
    cumulative += weight;
    const end = k === 4 ? 10000 : Math.min(10000, cumulative);
    counts.set(1 + offset + k, end - last);
    last = end;
  });
  return [...counts].map(([x, n]) => ({
    x,
    c: n / 10001,
    f: (n * (rate + 1) + (x === 1 ? (10000 - rate) * 10001 : 0)) / 100020001,
  })).filter(v => v.c || v.f);
}
