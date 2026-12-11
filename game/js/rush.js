// 출퇴근 정체 정도 (0~1): 시각 h(시) · 요일 dow(0=일)
export function rushCurve(h, dow) {
  const g = (c, w) => Math.exp(-((h - c) * (h - c)) / (2 * w * w));
  const wk = dow === 0 || dow === 6 ? 0.45 : 1; // 주말은 출퇴근 정체가 약해요
  return Math.min(1, wk * (g(8.1, 0.75) + 1.05 * g(18.4, 1.0)) + 0.28 * g(13, 2.6) + (dow === 6 ? 0.35 * g(15, 2.5) : 0));
}
