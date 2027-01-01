import { toXZ, DONGS } from './gwangju.js';
import { REAL, REAL_BRAND, REAL_SPEC, REAL_TRIMS, REAL_BUS, EXTRA_BRANDS, OPT_REAL, OPT_BOTH, OPT_INC } from './realcars.js';
// ===== 차량 카탈로그 =====
// 실제 브랜드/로고 대신 비슷한 느낌의 가상 차량으로 구성 (ref = 모티브가 된 실제 차급)
// 새 차량은 아래 배열에 한 줄만 추가하면 판매점·차고·교통에 자동으로 등장합니다.

export const BRANDS = [
  { id: 'hanbit', name: '현대자동차', en: 'HYUNDAI', color: '#002c5f', note: '2026년 국내 판매 가격 · 트림 선택', kind: 'car' },
  { id: 'sora', name: '기아', en: 'KIA', color: '#05141f', note: '2026년 국내 판매 가격 · 트림 선택', kind: 'car' },
  { id: 'bayern', name: 'BMW', en: 'BMW', color: '#1c69d4', note: 'BMW 코리아 2026년 가격표 기준', kind: 'car' },
  { id: 'zenith', name: '제니스', en: 'ZENITH', color: '#8a6d3b', note: '제네시스 느낌의 가상 고급 브랜드', kind: 'car' },
  { id: 'stern', name: '슈테른', en: 'STERN', color: '#5c6670', note: '벤츠 느낌의 가상 독일 브랜드', kind: 'car' },
  { id: 'volta', name: '볼타', en: 'VOLTA', color: '#c4161c', note: '테슬라 느낌의 가상 전기차 브랜드', kind: 'car' },
  { id: 'hanbitbus', name: '한빛 상용', en: 'HANBIT BUS', color: '#16a394', note: '현대 버스 느낌의 가상 상용차', kind: 'bus' },
  { id: 'kmobil', name: '케이모빌', en: 'K-MOBIL', color: '#c46a12', note: 'KGM 버스 느낌의 가상 상용차', kind: 'bus' },
  { id: 'nord', name: '노르트', en: 'NORD', color: '#444c8c', note: 'MAN 버스 느낌의 가상 독일 상용차', kind: 'bus' },
];
// 차 이름: REAL 이면 실제 회사 · 차 · 트림 이름과 가격 (글자만). 게임 가게에 올릴 땐 realcars.js 의 REAL 을 false 로 → 가상 이름
export const STORE = !REAL;
if (STORE) {
  const RN = { hanbit: ['한빛 모터스', 'HANBIT'], sora: ['소라', 'SORA'], bayern: ['벨덴', 'VELDEN'] };
  for (const b of BRANDS) { if (RN[b.id]) [b.name, b.en] = RN[b.id]; b.note = b.kind === 'bus' ? '가상 상용차 브랜드' : '가상 자동차 브랜드 · 트림 선택'; }
} else {
  for (const b of BRANDS) if (REAL_BRAND[b.id]) [b.name, b.en, b.note] = REAL_BRAND[b.id];
  BRANDS.splice(BRANDS.findIndex((b) => b.kind === 'bus'), 0, ...EXTRA_BRANDS);
}

// body: hatch sedan sedan_l coupe cuv suv suv_l mpv boxy gwagon
// len/wid/hei m, mass kg, hp, vmax km/h, acc = 0-100km/h 초, turnR = 최소회전반경 m
const C = (id, brand, name, ref, cls, body, price, len, wid, hei, mass, hp, vmax, acc, turnR, ev = false) =>
  ({ id, brand, name, ref, cls, body, price, len, wid, hei, mass, hp, vmax, acc, turnR, ev, type: 'car' });

export const CARS = [
  C('hb_adel', 'hanbit', '아델', '아반떼급', '준중형 세단', 'sedan', 22000000, 4.71, 1.825, 1.42, 1280, 147, 195, 10.2, 5.3),
  C('hb_soren', 'hanbit', '소렌', '쏘나타급', '중형 세단', 'sedan', 29000000, 4.91, 1.86, 1.445, 1500, 180, 210, 8.9, 5.5),
  C('hb_grandia', 'hanbit', '그란디아', '그랜저급', '준대형 세단', 'sedan_l', 40000000, 5.035, 1.88, 1.46, 1650, 300, 230, 6.9, 5.7),
  C('hb_ionix5', 'hanbit', '이오닉스 5', '아이오닉 5급', '전기 크로스오버', 'cuv', 52000000, 4.655, 1.89, 1.605, 2000, 325, 185, 5.2, 5.9, true),
  C('hb_ionix6', 'hanbit', '이오닉스 6', '아이오닉 6급', '전기 세단', 'coupe', 55000000, 4.855, 1.88, 1.495, 1950, 325, 185, 5.1, 5.8, true),
  C('hb_kobi', 'hanbit', '코비', '코나급', '소형 SUV', 'suv', 26000000, 4.35, 1.825, 1.58, 1400, 198, 200, 8.8, 5.3),
  C('hb_tour', 'hanbit', '투르', '투싼급', '준중형 SUV', 'suv', 30000000, 4.63, 1.865, 1.665, 1600, 230, 205, 8.5, 5.5),
  C('hb_santaro', 'hanbit', '산타로', '싼타페급', '중형 SUV', 'suv_l', 38000000, 4.83, 1.9, 1.72, 1850, 281, 210, 7.9, 5.7),
  C('hb_casper', 'hanbit', '캐스퍼', '', '경형 SUV', 'boxy', 14930000, 3.595, 1.595, 1.575, 1000, 76, 150, 14, 4.7),
  C('hb_caspere', 'hanbit', '캐스퍼 일렉트릭', '', '소형 전기 SUV', 'boxy', 27870000, 3.825, 1.61, 1.575, 1325, 115, 150, 9.5, 5.0, true),
  C('hb_ionix9', 'hanbit', '아이오닉 9', '', '대형 전기 SUV', 'suv_l', 67590000, 5.06, 1.98, 1.79, 2600, 308, 200, 6.7, 6.0, true),
  C('hb_grandia_c', 'hanbit', '그란디아 캘리그래피 (이전형)', '그랜저 GN7급', '준대형 세단', 'sedan_l', 47100000, 5.035, 1.88, 1.46, 1650, 300, 230, 6.9, 5.7),
  C('hb_staria', 'hanbit', '스타리아', '', '미니밴', 'mpv', 38760000, 5.255, 1.995, 1.99, 2250, 177, 175, 12.5, 5.9),
  C('hb_paleon', 'hanbit', '팔레온', '팰리세이드급', '대형 SUV', 'suv_l', 45000000, 5.0, 1.975, 1.75, 2050, 295, 210, 7.8, 5.8),

  C('sr_momo', 'sora', '모모', '모닝급', '경차', 'hatch', 13000000, 3.595, 1.595, 1.485, 950, 76, 155, 14, 4.7),
  C('sr_leo', 'sora', '레오', '레이급', '박스형 경차', 'boxy', 15000000, 3.595, 1.595, 1.7, 1030, 76, 150, 15, 4.7),
  C('sr_s3', 'sora', 'S3', 'K3급', '준중형 세단', 'sedan', 20000000, 4.64, 1.8, 1.44, 1250, 123, 190, 10.5, 5.3),
  C('sr_s4', 'sora', 'S4', 'K4급', '준중형 세단', 'sedan', 23000000, 4.71, 1.85, 1.42, 1300, 150, 195, 9.8, 5.3),
  C('sr_s5', 'sora', 'S5', 'K5급', '중형 세단', 'sedan', 28000000, 4.905, 1.86, 1.445, 1480, 180, 210, 8.8, 5.5),
  C('sr_s8', 'sora', 'S8', 'K8급', '준대형 세단', 'sedan_l', 39000000, 5.015, 1.875, 1.455, 1650, 300, 235, 6.9, 5.7),
  C('sr_s9', 'sora', 'S9', 'K9급', '대형 세단', 'sedan_l', 60000000, 5.12, 1.915, 1.49, 1900, 370, 240, 6.4, 5.9),
  C('sr_se3', 'sora', 'SE3', 'EV3급', '소형 전기 SUV', 'suv', 40000000, 4.3, 1.85, 1.56, 1700, 204, 170, 7.5, 5.3, true),
  C('sr_se6', 'sora', 'SE6', 'EV6급', '전기 크로스오버', 'cuv', 50000000, 4.695, 1.89, 1.55, 2000, 325, 188, 5.2, 5.8, true),
  C('sr_se9', 'sora', 'SE9', 'EV9급', '대형 전기 SUV', 'suv_l', 75000000, 5.01, 1.98, 1.755, 2500, 384, 200, 5.3, 6.0, true),
  C('sr_niro', 'sora', '니로 하이브리드', '', '소형 SUV', 'suv', 29270000, 4.42, 1.825, 1.545, 1450, 141, 185, 10.5, 5.3),
  C('sr_ev4', 'sora', 'EV4', '', '전기 세단', 'sedan', 40420000, 4.73, 1.86, 1.48, 1750, 204, 170, 7.4, 5.5, true),
  C('sr_celin', 'sora', '셀린', '셀토스급', '소형 SUV', 'suv', 24000000, 4.39, 1.8, 1.6, 1400, 198, 200, 8.9, 5.3),
  C('sr_sporta', 'sora', '스포르타', '스포티지급', '준중형 SUV', 'suv', 29000000, 4.66, 1.865, 1.66, 1600, 230, 205, 8.5, 5.5),
  C('sr_solen', 'sora', '솔렌', '쏘렌토급', '중형 SUV', 'suv_l', 37000000, 4.815, 1.9, 1.7, 1850, 281, 210, 7.9, 5.7),
  C('sr_caravan', 'sora', '카라반', '카니발급', '미니밴', 'mpv', 40000000, 5.155, 1.995, 1.775, 2100, 294, 200, 8.5, 5.9),

  C('zn_70', 'zenith', 'Z70', 'G70급', '스포츠 세단', 'sedan', 48000000, 4.685, 1.85, 1.4, 1700, 304, 250, 5.5, 5.6),
  C('zn_80', 'zenith', 'Z80', 'G80급', '준대형 세단', 'sedan_l', 62000000, 5.005, 1.925, 1.465, 1900, 304, 250, 6.0, 5.8),
  C('zn_90', 'zenith', 'Z90', 'G90급', '플래그십 세단', 'sedan_l', 95000000, 5.275, 1.93, 1.49, 2100, 380, 250, 5.5, 6.1),
  C('zn_v60', 'zenith', 'ZV60', 'GV60급', '전기 SUV', 'cuv', 70000000, 4.515, 1.89, 1.58, 2100, 490, 235, 4.0, 5.6, true),
  C('zn_v70', 'zenith', 'ZV70', 'GV70급', '중형 SUV', 'suv', 58000000, 4.715, 1.91, 1.63, 1950, 304, 240, 6.0, 5.8),
  C('zn_v80', 'zenith', 'ZV80', 'GV80급', '대형 SUV', 'suv_l', 72000000, 4.945, 1.975, 1.715, 2200, 380, 240, 6.0, 6.0),

  C('bm_1', 'bayern', 'B1', '1시리즈급', '프리미엄 해치백', 'hatch', 45000000, 4.36, 1.8, 1.45, 1450, 136, 220, 8.5, 5.4),
  C('bm_3', 'bayern', 'B3', '3시리즈급', '스포츠 세단', 'sedan', 62000000, 4.71, 1.83, 1.44, 1600, 258, 250, 5.8, 5.6),
  C('bm_5', 'bayern', 'B5', '5시리즈급', '비즈니스 세단', 'sedan_l', 75000000, 5.06, 1.9, 1.515, 1800, 258, 250, 6.3, 5.8),
  C('bm_7', 'bayern', 'B7', '7시리즈급', '플래그십 세단', 'sedan_l', 140000000, 5.39, 1.95, 1.545, 2100, 381, 250, 5.4, 6.2),
  C('bm_m3', 'bayern', 'BM3 퍼포먼스', 'M3급', '고성능 세단', 'sedan', 120000000, 4.8, 1.9, 1.43, 1700, 510, 290, 3.9, 5.8),
  C('bm_x3', 'bayern', 'BX3', 'X3급', '중형 SUV', 'suv', 75000000, 4.755, 1.92, 1.66, 1900, 258, 235, 6.5, 5.8),
  C('bm_x5', 'bayern', 'BX5', 'X5급', '대형 SUV', 'suv_l', 110000000, 4.935, 2.0, 1.765, 2200, 381, 250, 5.4, 6.1),
  C('bm_2at', 'bayern', '2시리즈 액티브 투어러', '', '컴팩트 MPV', 'hatch', 51900000, 4.39, 1.825, 1.58, 1550, 156, 220, 8.4, 5.5),
  C('bm_4', 'bayern', '4시리즈', '', '쿠페·그란쿠페', 'coupe', 69900000, 4.77, 1.85, 1.39, 1650, 184, 240, 7.5, 5.7),
  C('bm_i5', 'bayern', 'i5', '', '전기 비즈니스 세단', 'sedan_l', 84900000, 5.06, 1.9, 1.505, 2200, 340, 193, 6.0, 6.0, true),
  C('bm_8', 'bayern', '8시리즈', '', '그랜드 투어러', 'coupe', 151100000, 5.08, 1.93, 1.4, 2000, 530, 250, 3.9, 6.0),
  C('bm_x1', 'bayern', 'X1', '', '소형 SUV', 'suv', 59700000, 4.5, 1.845, 1.64, 1650, 204, 230, 7.4, 5.7),
  C('bm_ix1', 'bayern', 'iX1', '', '소형 전기 SUV', 'suv', 66900000, 4.5, 1.845, 1.62, 1950, 204, 170, 8.6, 5.7, true),
  C('bm_x2', 'bayern', 'X2', '', '쿠페형 SUV', 'cuv', 70700000, 4.555, 1.845, 1.59, 1650, 204, 233, 7.4, 5.7),
  C('bm_ix3', 'bayern', 'iX3', '', '전기 중형 SUV', 'suv', 79900000, 4.78, 1.895, 1.635, 2300, 469, 210, 4.9, 6.0, true),
  C('bm_x6', 'bayern', 'X6', '', '쿠페형 대형 SUV', 'suv_l', 129300000, 4.96, 2.0, 1.7, 2250, 381, 250, 5.5, 6.2),
  C('bm_xm', 'bayern', 'XM', '', '고성능 PHEV SUV', 'suv_l', 231400000, 5.11, 2.005, 1.755, 2700, 748, 250, 3.8, 6.3),
  C('bm_z4', 'bayern', 'Z4', '', '2인승 로드스터', 'coupe', 78100000, 4.325, 1.865, 1.3, 1500, 197, 240, 6.6, 5.4),
  C('bm_x7', 'bayern', 'X7', '', '대형 SUV', 'suv_l', 154700000, 5.18, 2.0, 1.835, 2450, 381, 250, 5.8, 6.4),
  C('bm_ix', 'bayern', 'iX', '', '전기 SUV', 'suv_l', 126800000, 4.955, 1.967, 1.695, 2400, 408, 200, 5.1, 6.2, true),
  C('bm_m240', 'bayern', 'M240i 쿠페', '', '고성능 쿠페', 'coupe', 76900000, 4.55, 1.84, 1.39, 1700, 374, 250, 4.3, 5.6),
  C('bm_i4', 'bayern', 'Bi4', 'i4급', '전기 그란쿠페', 'coupe', 70000000, 4.785, 1.85, 1.45, 2100, 340, 190, 5.7, 5.7, true),
  C('bm_i7', 'bayern', 'Bi7', 'i7급', '전기 플래그십', 'sedan_l', 190000000, 5.39, 1.95, 1.545, 2600, 544, 240, 4.7, 6.2, true),

  C('st_a', 'stern', 'SA', 'A클래스급', '컴팩트 세단', 'sedan', 45000000, 4.55, 1.8, 1.45, 1450, 163, 230, 8.0, 5.5),
  C('st_c', 'stern', 'SC', 'C클래스급', '중형 세단', 'sedan', 65000000, 4.75, 1.82, 1.44, 1650, 204, 245, 7.3, 5.6),
  C('st_e', 'stern', 'SE', 'E클래스급', '비즈니스 세단', 'sedan_l', 80000000, 4.95, 1.88, 1.47, 1850, 258, 250, 6.4, 5.8),
  C('st_s', 'stern', 'SS', 'S클래스급', '플래그십 세단', 'sedan_l', 160000000, 5.29, 1.95, 1.5, 2100, 435, 250, 4.9, 6.2),
  C('st_amg', 'stern', 'SC 퍼포먼스 63', 'AMG급', '고성능 세단', 'sedan', 140000000, 4.84, 1.9, 1.44, 2100, 680, 280, 3.4, 5.9),
  C('st_g', 'stern', 'SG', 'G클래스급', '오프로더', 'gwagon', 210000000, 4.87, 1.985, 1.975, 2500, 585, 220, 4.5, 6.3),
  C('st_glc', 'stern', 'SX4', 'GLC급', '중형 SUV', 'suv', 78000000, 4.72, 1.89, 1.64, 1950, 258, 240, 6.2, 5.8),
  C('st_gle', 'stern', 'SX6', 'GLE급', '대형 SUV', 'suv_l', 115000000, 4.93, 2.02, 1.77, 2300, 381, 250, 5.6, 6.1),
  C('st_eqe', 'stern', 'SQ-E', 'EQ 시리즈급', '전기 세단', 'sedan_l', 95000000, 4.95, 1.96, 1.51, 2400, 292, 210, 6.4, 5.8, true),
  // ---- 새로 들어온 차 (가상 이름) ----
  C('hb_terra', 'hanbit', '테라 픽업', '', '중형 픽업트럭', 'pickup', 39000000, 5.4, 1.95, 1.84, 2150, 202, 180, 9.6, 6.4),
  C('hb_terra_e', 'hanbit', '테라 픽업 E', '', '전기 픽업트럭', 'pickup', 62000000, 5.45, 1.97, 1.86, 2600, 360, 185, 5.9, 6.4, true),
  C('hb_veloce', 'hanbit', '벨로체 N', '', '고성능 해치백', 'hatch', 36000000, 4.35, 1.8, 1.45, 1420, 280, 250, 5.6, 5.4),
  C('hb_aurora', 'hanbit', '오로라 EV 쿠페', '', '전기 스포츠 쿠페', 'coupe', 69000000, 4.85, 1.9, 1.38, 2100, 600, 260, 3.5, 5.8, true),
  C('hb_mini_e', 'hanbit', '토토 E', '', '경형 전기차', 'hatch', 23000000, 3.6, 1.6, 1.58, 1150, 113, 150, 11.5, 4.8, true),
  C('sr_volt', 'sora', '볼트 9', '', '대형 전기 SUV', 'suv_l', 73000000, 5.01, 1.98, 1.76, 2580, 380, 200, 5.3, 6.0, true),
  C('sr_dash', 'sora', '대시 GT', '', '스포츠 세단', 'sedan', 52000000, 4.83, 1.87, 1.4, 1780, 370, 270, 4.9, 5.7),
  C('sr_cargo', 'sora', '카고 밴', '', '경상용 밴', 'boxy', 31000000, 5.15, 1.88, 2.0, 2000, 160, 160, 13.5, 5.9),
  C('zn_gt', 'zenith', 'Z-GT 로드스터', '', '오픈 스포츠카', 'coupe', 125000000, 4.5, 1.92, 1.28, 1650, 520, 295, 3.8, 5.6),
  C('st_van', 'stern', 'SV 투어러', '', '고급 미니밴', 'mpv', 98000000, 5.14, 1.93, 1.9, 2350, 245, 210, 8.6, 6.0),
  C('st_pick', 'stern', 'SP 픽업', '', '고급 픽업트럭', 'pickup', 88000000, 5.34, 1.92, 1.82, 2250, 258, 195, 7.4, 6.5),
  // ---- 볼타 (테슬라 느낌 · 가상 이름) — 크기 · 성능은 실제 차급 공개 제원, 가격은 2026년 7월 국내 가격 ----
  C('vt_3', 'volta', '볼타 스파크', '모델 3급', '전기 세단', 'fastback', 46990000, 4.72, 1.85, 1.441, 1760, 283, 201, 6.1, 5.8, true),
  C('vt_3p', 'volta', '볼타 스파크 퍼포먼스', '모델 3 퍼포먼스급', '고성능 전기 세단', 'fastback', 69990000, 4.72, 1.85, 1.43, 1915, 625, 262, 3.1, 5.8, true),
  C('vt_y', 'volta', '볼타 플로우', '모델 Y급', '전기 중형 SUV', 'cuvf', 49990000, 4.79, 1.92, 1.624, 1930, 299, 201, 5.9, 6.0, true),
  C('vt_yl', 'volta', '볼타 플로우 L', '모델 Y L급', '6인승 전기 SUV', 'cuvf', 72990000, 4.976, 1.92, 1.668, 2100, 456, 201, 5.0, 6.1, true),
  C('vt_edge', 'volta', '볼타 엣지트럭', '사이버트럭급', '전기 픽업트럭', 'cyber', 145000000, 5.683, 2.03, 1.791, 3000, 600, 180, 4.3, 6.6, true),
  C('vt_edgeb', 'volta', '볼타 엣지트럭 비스트', '사이버트럭 고성능급', '고성능 전기 픽업', 'cyber', 160000000, 5.683, 2.03, 1.791, 3100, 845, 209, 2.7, 6.6, true),
  C('vt_road', 'volta', '볼타 스카이로드', '로드스터급', '전기 하이퍼카 (2인승)', 'roadster', 290000000, 4.4, 2.0, 1.2, 1900, 1100, 370, 1.9, 5.6, true),
];
// 스카이로드: 뒤쪽 추진기(압축공기 분사) — 니트로가 처음부터 달려 있고 더 세게 밀어줘요
for (const c of CARS) if (c.id === 'vt_road') c.thrust = true;
if (REAL) for (const c of CARS) if (REAL_SPEC[c.id]) Object.assign(c, REAL_SPEC[c.id]);

// ===== 실제 차 이름 · 트림 · 가격 (원) =====
// 출처: 현대자동차·기아 보도자료·공식 가격표, BMW 코리아 가격표 (2026년 기준, 발표된 기준 그대로: 개소세 3.5%·친환경차 세제혜택 반영 등)
// 파워트레인 묶음: P(이름, 종류, [[트림, 가격], ...]) — 종류 gas 가솔린 · hev 하이브리드 · phev 플러그인 하이브리드 · diesel 디젤 · ev 전기
const P = (pt, kind, list) => list.map(([n, p]) => ({ n, p, pt, kind }));
const T = (name, year, groups, extra = {}) => ({ name, year, trims: groups.flat(), ...extra });
export const PT_NAME = { gas: '가솔린', hev: '하이브리드', phev: '플러그인 하이브리드', diesel: '디젤', ev: '전기', lpg: 'LPG' };
export const TRIMS = {
  // ---------- 현대 ----------
  hb_casper: T('캐스퍼', '2026년형', [P('가솔린 1.0', 'gas', [['스마트', 14930000], ['디 에센셜', 17710000], ['인스퍼레이션', 20170000]]), P('가솔린 1.0 터보', 'gas', [['디 에센셜 터보', 18660000], ['인스퍼레이션 터보', 21070000]])]),
  hb_caspere: T('캐스퍼 일렉트릭', '2026년형 (세제혜택 적용)', [P('전기', 'ev', [['프리미엄', 27870000], ['인스퍼레이션', 31370000], ['크로스', 33370000]])]),
  hb_adel: T('아반떼', '2026년형 (하이브리드는 세제혜택 반영)', [P('가솔린 1.6', 'gas', [['스마트', 20340000], ['모던', 23550000], ['인스퍼레이션', 27170000], ['N라인', 28060000]]), P('하이브리드 1.6', 'hev', [['스마트', 25230000], ['모던 라이트', 25490000], ['모던', 27890000], ['인스퍼레이션', 31150000], ['N라인', 31840000]])]),
  hb_soren: T('쏘나타 디 엣지', '2026년형 (하이브리드는 세제혜택 반영)', [P('가솔린 2.0', 'gas', [['프리미엄', 28260000], ['S', 29560000], ['익스클루시브', 32600000], ['인스퍼레이션', 35490000]]), P('가솔린 1.6 터보', 'gas', [['프리미엄', 28920000], ['S', 30220000], ['익스클루시브', 33260000], ['인스퍼레이션', 36150000], ['N라인', 36740000]]), P('하이브리드 2.0', 'hev', [['프리미엄', 32700000], ['S', 33710000], ['익스클루시브', 36740000], ['인스퍼레이션', 39790000]])]),
  hb_grandia: T('그랜저', '2026년형 (하이브리드는 세제혜택 반영)', [P('가솔린 2.5', 'gas', [['프리미엄', 37980000], ['익스클루시브', 42870000], ['아너스', 45130000], ['캘리그래피', 47100000]]), P('가솔린 3.5', 'gas', [['프리미엄', 40420000], ['익스클루시브', 45300000]]), P('하이브리드 1.6 터보', 'hev', [['프리미엄', 43540000], ['익스클루시브', 48430000], ['아너스', 50690000], ['캘리그래피', 52660000]])]),
  hb_ionix5: T('아이오닉 5', '2027년형 · 2026년 6월 9일 출시 (세제혜택 후 · 2WD)', [P('전기 스탠다드', 'ev', [['E-Value+', 47350000]]), P('전기 롱레인지', 'ev', [['E-Lite', 50640000], ['모던', 52900000], ['프리미엄', 58250000], ['N라인', 59450000], ['인스퍼레이션', 61500000]])]),
  hb_ionix6: T('더 뉴 아이오닉 6', '부분변경 (세제혜택 후 · 롱레인지 2WD 기준) · 아이오닉 6 N은 2026년 10월 가격표', [P('전기 스탠다드', 'ev', [['E-Value+', 48560000], ['익스클루시브', 50950000], ['프레스티지', 55530000]]), P('전기 롱레인지', 'ev', [['E-Lite', 50640000], ['익스클루시브', 55150000], ['익스클루시브 N라인', 57450000], ['프레스티지', 59730000], ['프레스티지 N라인', 61320000]]), P('전기 고성능 N', 'ev', [['아이오닉 6 N', 79900000]])]),
  hb_ionix9: T('아이오닉 9', '2027년형 · 2026년 3월 5일 출시 (세제혜택 후)', [P('전기 7인승', 'ev', [['익스클루시브', 67590000], ['프레스티지', 73250000], ['캘리그래피', 78110000]]), P('전기 6인승', 'ev', [['익스클루시브', 68170000], ['프레스티지', 73740000], ['캘리그래피', 79600000]])]),
  hb_kobi: T('코나', '2027년형', [P('가솔린', 'gas', [['모던', 23930000]])]),
  hb_tour: T('디 올 뉴 투싼', '5세대 · 2026년 10월 가격표 (하이브리드는 세제혜택 적용)', [P('가솔린 1.6 터보', 'gas', [['H-Pick', 31400000], ['XRT', 36800000]]), P('하이브리드 1.6 터보', 'hev', [['H-Pick', 36150000], ['XRT', 41650000]])]),
  hb_santaro: T('싼타페', '2026년형 (하이브리드 2WD는 세제혜택 반영)', [P('가솔린 2.5 터보', 'gas', [['익스클루시브', 36060000]]), P('하이브리드 2WD', 'hev', [['익스클루시브', 39640000], ['프레스티지', 42470000], ['H-Pick', 45080000], ['캘리그래피', 48070000]]), P('하이브리드 4WD', 'hev', [['익스클루시브', 42840000], ['프레스티지', 45670000], ['H-Pick', 48280000], ['캘리그래피', 51270000]])]),
  hb_paleon: T('팰리세이드', '2025년형 7인승 (실효세율 조정 가격표)', [P('가솔린 2.5 터보 2WD', 'gas', [['익스클루시브', 45100000], ['프레스티지', 50930000], ['캘리그래피', 57870000]]), P('가솔린 2.5 터보 AWD', 'gas', [['익스클루시브', 47500000], ['프레스티지', 53330000], ['캘리그래피', 60270000]]), P('하이브리드 2WD', 'hev', [['익스클루시브', 51400000], ['프레스티지', 57220000], ['캘리그래피', 64160000]])]),
  hb_staria: T('스타리아 투어러 9인승', '2025년 12월 출고가', [P('디젤 2.2', 'diesel', [['스마트', 38760000], ['모던', 39990000]])]),
  // ---------- 기아 ----------
  sr_momo: T('모닝', '2026년 10월 가격표', [P('가솔린 1.0', 'gas', [['트렌디', 14210000]])]),
  sr_leo: T('레이', '2026년형', [P('가솔린 1.0', 'gas', [['트렌디', 14900000], ['프레스티지', 17600000], ['시그니처', 19030000], ['X-라인', 20030000]])]),
  sr_celin: T('디 올 뉴 셀토스', '2026년 10월 가격 (하이브리드는 출시 시작가)', [P('가솔린 1.6 터보', 'gas', [['트렌디', 25120000], ['트렌디 4WD', 28190000], ['프레스티지', 28800000]]), P('하이브리드', 'hev', [['하이브리드 시작 트림', 28980000]])]),
  sr_niro: T('니로 하이브리드', '2026년 10월 가격표 (세제혜택 후)', [P('하이브리드 1.6', 'hev', [['트렌디', 29270000]])]),
  sr_s3: T('K3', '', [], { hidden: true }),
  sr_s4: T('K4', '', [], { hidden: true }),
  sr_s5: T('K5 하이브리드', '2026년형 (세제혜택 반영)', [P('하이브리드 2.0', 'hev', [['프레스티지', 32410000], ['베스트 셀렉션', 33490000], ['노블레스', 35730000], ['시그니처', 38680000]])]),
  sr_s8: T('K8', '2026년형 (하이브리드는 세제혜택 반영)', [P('가솔린 3.5', 'gas', [['노블레스 라이트', 39870000], ['베스트 셀렉션', 40960000], ['노블레스', 43090000], ['시그니처', 46730000], ['시그니처 블랙', 48290000]]), P('하이브리드 1.6 터보', 'hev', [['노블레스 라이트', 42060000], ['베스트 셀렉션', 43390000], ['노블레스', 45520000], ['시그니처', 49170000], ['시그니처 블랙', 50520000]])]),
  sr_s9: T('K9', '', [], { hidden: true }),
  sr_se3: T('EV3', '2026년형 (세제혜택 후)', [P('전기', 'ev', [['에어 스탠다드', 39950000], ['에어 롱레인지', 44150000]]), P('전기 고성능 GT', 'ev', [['GT', 53750000]])]),
  sr_ev4: T('EV4', '2026년형 (세제혜택 후)', [P('전기', 'ev', [['에어 스탠다드', 40420000]]), P('전기 고성능 GT', 'ev', [['GT', 55170000]])]),
  sr_se6: T('EV6', '2027년형 · 2026년 8월 3일 가격 (세제혜택 후, GT는 세제혜택 미반영)', [P('전기 스탠다드', 'ev', [['라이트', 43600000], ['에어', 48600000], ['어스', 52600000]]), P('전기 롱레인지', 'ev', [['라이트', 47600000], ['에어', 52600000], ['어스', 56600000], ['GT-Line', 57200000]]), P('전기 고성능 GT', 'ev', [['GT', 73210000]])]),
  sr_se9: T('EV9', '2026년형 (GT는 2026년 7월 가격표 · 세제혜택 후)', [P('전기', 'ev', [['라이트 스탠다드', 61970000]]), P('전기 고성능 GT', 'ev', [['GT', 84740000]])]),
  sr_sporta: T('스포티지 하이브리드', '2026년 10월 가격표 (세제혜택 후)', [P('하이브리드 1.6 터보', 'hev', [['프레스티지', 34360000], ['노블레스', 38030000], ['시그니처', 40380000], ['시그니처 X-Line', 41030000]])]),
  sr_solen: T('쏘렌토', '2026년형', [P('가솔린 2.5 터보', 'gas', [['프레스티지', 35800000]]), P('하이브리드 1.6 터보', 'hev', [['하이브리드 시작 트림', 40530000]])]),
  sr_caravan: T('카니발', '가솔린 2027년형 · 하이브리드 2026년형', [P('가솔린 3.5 9인승', 'gas', [['프레스티지', 36860000]]), P('하이브리드 9인승', 'hev', [['프레스티지', 40910000]]), P('하이브리드 하이루프 9인승', 'hev', [['노블레스', 56660000]])]),
  // ---------- 볼타 (테슬라 느낌) : 테슬라코리아 2026년 7월 1일 가격 ----------
  vt_3: T('모델 3', '2026년 7월 국내 가격', [P('전기 RWD', 'ev', [['RWD', 46990000], ['프리미엄 롱레인지 RWD', 59990000]])]),
  vt_3p: T('모델 3 퍼포먼스', '2026년 7월 국내 가격', [P('전기 AWD', 'ev', [['퍼포먼스 AWD', 69990000]])]),
  vt_y: T('모델 Y', '2026년 7월 국내 가격', [P('전기 RWD', 'ev', [['프리미엄 RWD', 49990000]]), P('전기 AWD', 'ev', [['프리미엄 롱레인지 AWD', 66990000]])]),
  vt_yl: T('모델 Y L', '2026년 7월 국내 가격 (6인승)', [P('전기 AWD', 'ev', [['모델 Y L', 72990000]])]),
  vt_edge: T('사이버트럭', '2025년 8월 국내 출시 가격', [P('전기 AWD', 'ev', [['AWD', 145000000]])]),
  vt_edgeb: T('사이버트럭 사이버비스트', '2025년 8월 국내 출시 가격', [P('전기 트라이모터', 'ev', [['사이버비스트', 160000000]])]),
  vt_road: T('로드스터 (2세대)', '2026년 10월 공개 · 2028년 생산 예정 · 가격 미발표 (예전에 알린 20만 달러 기준 게임 예상가)', [P('전기', 'ev', [['퍼포먼스', 290000000]])]),
  // ---------- BMW ----------
  bm_1: T('1시리즈', 'BMW 코리아 2026년 10월 가격표', [P('가솔린', 'gas', [['120', 49500000]])]),
  bm_2at: T('2시리즈 액티브 투어러', 'BMW 코리아 2026년 10월 가격표', [P('가솔린', 'gas', [['220i 럭셔리', 51900000], ['220i M 스포츠 디자인', 53600000]])]),
  bm_m240: T('2시리즈 쿠페 · M2', 'BMW 코리아 2026년 가격표', [P('가솔린', 'gas', [['M240i xDrive 쿠페 프로', 76900000], ['M2 쿠페', 94400000]])]),
  bm_3: T('3시리즈', 'BMW 코리아 2026년 가격표', [P('세단 가솔린', 'gas', [['320i', 59000000], ['320i M 스포츠', 64000000], ['M340i 프로', 86300000]]), P('투어링 가솔린', 'gas', [['320i 투어링', 63200000], ['320i 투어링 M 스포츠', 66000000], ['M340i xDrive 투어링 프로', 93400000]])]),
  bm_m3: T('M3', 'BMW 코리아 2026년 10월 가격표', [P('가솔린', 'gas', [['M3 컴페티션 M xDrive', 138000000]])]),
  bm_4: T('4시리즈', 'BMW 코리아 2026년 가격표', [P('가솔린', 'gas', [['420i 그란 쿠페 M 스포츠 프로', 69900000], ['420i 쿠페 M 스포츠 프로', 75000000], ['420i 컨버터블 M 스포츠 프로', 81400000], ['M440i xDrive 컨버터블 프로', 101600000], ['M4 컴페티션 M xDrive 컨버터블', 145700000]])]),
  bm_5: T('5시리즈', 'BMW 코리아 2026년 가격표', [P('가솔린', 'gas', [['520i', 69800000], ['530i xDrive', 84500000]]), P('디젤', 'diesel', [['523d', 79100000], ['523d M 스포츠', 83300000], ['523d xDrive', 82200000], ['523d xDrive M 스포츠', 86300000]]), P('플러그인 하이브리드', 'phev', [['550e xDrive M 스포츠 프로', 116700000], ['M5', 171200000]])]),
  bm_i5: T('i5', 'BMW 코리아 2026년 가격표', [P('전기', 'ev', [['i5 eDrive40', 84900000], ['i5 eDrive40 M 스포츠', 97000000]])]),
  bm_7: T('7시리즈', 'BMW 코리아 2026년 가격표', [P('가솔린', 'gas', [['740i xDrive M 스포츠 프로', 181000000]]), P('디젤', 'diesel', [['740d xDrive M 스포츠', 152100000]]), P('플러그인 하이브리드', 'phev', [['750e xDrive 디자인 퓨어 엑설런스', 202500000], ['750e xDrive M 스포츠', 205500000]])]),
  bm_8: T('8시리즈', 'BMW 코리아 2026년 가격표', [P('가솔린', 'gas', [['M850i xDrive 그란 쿠페 M 퍼포먼스', 151100000], ['M850i xDrive 쿠페 M 퍼포먼스', 152100000]])]),
  bm_x1: T('X1', 'BMW 코리아 2026년 가격표', [P('디젤', 'diesel', [['sDrive18d xLine', 59700000]]), P('가솔린', 'gas', [['xDrive20i xLine', 64400000]])]),
  bm_ix1: T('iX1', 'BMW 코리아 2026년 가격표', [P('전기', 'ev', [['eDrive20 M 스포츠', 66900000], ['xDrive30 xLine', 67900000]])]),
  bm_x2: T('X2', 'BMW 코리아 2026년 10월 가격표', [P('가솔린', 'gas', [['xDrive20i M 스포츠', 70700000]])]),
  bm_x3: T('X3', 'BMW 코리아 2026년 가격표', [P('가솔린', 'gas', [['20 xDrive', 70400000], ['20 xDrive M 스포츠', 76700000], ['30 xDrive M 스포츠 프로', 86300000], ['M50 xDrive 프로', 101500000]]), P('디젤', 'diesel', [['20d xDrive', 73000000], ['20d xDrive M 스포츠', 79200000]])]),
  bm_ix3: T('iX3', 'BMW 코리아 2026년 가격표', [P('전기', 'ev', [['50 xDrive SE', 79900000], ['50 xDrive M 스포츠', 87600000], ['50 xDrive M 스포츠 프로', 92800000]])]),
  bm_x5: T('X5', 'BMW 코리아 2026년 가격표', [P('가솔린', 'gas', [['xDrive40i xLine (7인승)', 125200000], ['xDrive40i M 스포츠', 131900000], ['M60i xDrive 프로', 160400000], ['X5 M 컴페티션', 193100000]]), P('디젤', 'diesel', [['xDrive30d xLine (7인승)', 119200000], ['xDrive30d M 스포츠', 124300000], ['xDrive40d M 스포츠 프로', 134400000]]), P('플러그인 하이브리드', 'phev', [['xDrive50e xLine', 132500000], ['xDrive50e M 스포츠 프로', 139200000]])]),
  bm_x6: T('X6', 'BMW 코리아 2026년 가격표', [P('가솔린', 'gas', [['xDrive40i M 스포츠', 135300000], ['M60i xDrive 프로', 166200000], ['X6 M 컴페티션', 199200000]]), P('디젤', 'diesel', [['xDrive30d M 스포츠', 129300000], ['xDrive40d M 스포츠 프로', 141400000]])]),
  bm_x7: T('X7', 'BMW 코리아 2026년 8월 가격표', [P('가솔린', 'gas', [['xDrive40i 디자인 퓨어 엑설런스 (7인승)', 154700000], ['xDrive40i M 스포츠 (7인승)', 157800000], ['M60i xDrive M 스포츠 프로', 188000000]]), P('디젤', 'diesel', [['xDrive40d 디자인 퓨어 엑설런스 (7인승)', 155700000], ['xDrive40d M 스포츠 (7인승)', 158800000]])]),
  bm_xm: T('XM', 'BMW 코리아 2026년 10월 가격표', [P('플러그인 하이브리드', 'phev', [['XM Label', 231400000]])]),
  bm_z4: T('Z4 로드스터', 'BMW 코리아 2026년 10월 가격표', [P('가솔린', 'gas', [['sDrive20i M 스포츠', 78100000], ['M40i', 100900000]])]),
  bm_ix: T('iX', 'BMW 코리아 2026년 가격표', [P('전기', 'ev', [['xDrive45 M 스포츠', 126800000], ['M70 xDrive', 180900000]])]),
  bm_i4: T('i4', 'BMW 코리아 2026년 10월 가격표', [P('전기', 'ev', [['eDrive40 그란 쿠페 M 스포츠', 79100000], ['M60 xDrive 그란 쿠페', 84900000], ['eDrive40 그란 쿠페 M 스포츠 프로', 85400000], ['M60 xDrive 그란 쿠페 프로', 91900000]])]),
  bm_i7: T('i7', 'BMW 코리아 2026년 가격표', [P('전기', 'ev', [['xDrive60 디자인 퓨어 엑설런스', 213500000]])]),
};
if (REAL) Object.assign(TRIMS, REAL_TRIMS);
// 옵션: 실제 선택품목 표(realcars.js)가 있는 차는 그 이름 · 가격으로, 없는 차는 게임용 옵션으로
// 실제처럼 차마다 고를 수 있는 옵션이 달라요: 값싼 차엔 없는 옵션, 전기차 전용, 브랜드 전용 옵션 등
const PREMIUM = new Set(['zenith', 'bayern', 'stern']);
const isEVc = (v) => !!(v.ev || (v.kinds || []).includes('ev'));
const sporty = (v) => ['sedan', 'sedan_l', 'coupe', 'hatch', 'cuv', 'suv', 'fastback', 'cuvf', 'roadster'].includes(v.body);
const bigCar = (v) => ['suv', 'suv_l', 'gwagon', 'pickup', 'mpv', 'sedan_l', 'cyber', 'cuvf'].includes(v.body);
export const OPTIONS = [
  { id: 'hud', name: '헤드업 디스플레이', icon: '🪟', price: 1000000, desc: '앞유리에 속도·제한속도·내비 화살표를 띄워요 (운전석 시점)', fit: (v) => v.price >= 24000000 },
  { id: 'hda2', name: '고속도로 주행 보조 2', icon: '🤖', price: 1200000, desc: '자율주행(U) 사용 가능 · 차로 변경·추월 보조' },
  { id: 'esa', name: '긴급 조향 보조', icon: '🛞', price: 800000, game: true, desc: '부딪힐 것 같으면 핸들이 스스로 꺾여 옆으로 피해요 · 옆 차에 붙으면 살짝 밀어내요', fit: (v) => v.price >= 13000000 },
  { id: 'svm', name: '서라운드 뷰 모니터', icon: '🛰️', price: 900000, desc: '카메라(C)에 위에서 내려다보는 주차 시점 추가', fit: (v) => v.price >= 20000000 },
  { id: 'roof', name: '파노라마 선루프', icon: '☀️', price: 1200000, desc: '꾸밈 옵션 · 차고 정보에 표시돼요', fit: (v) => !['coupe', 'pickup', 'boxy', 'roadster'].includes(v.body) && v.price >= 18000000 },
  { id: 'sound', name: '프리미엄 사운드', icon: '🔊', price: 700000, desc: '엔진 소리가 조금 더 크고 풍성해져요', nameBy: { zenith: '렉시콘급 프리미엄 사운드', bayern: '하이파이 서라운드 사운드', stern: '부르마스터급 3D 사운드', hanbit: '보스급 프리미엄 사운드', sora: '메리디안급 프리미엄 사운드' } },
  { id: 'bcam', name: '빌트인 캠', icon: '📹', price: 450000, desc: '운전 중 화면에 ● REC 녹화 표시', fit: (v) => v.brand === 'hanbit' || v.brand === 'sora' || v.brand === 'zenith' },
  { id: 'perf', name: '퍼포먼스 패키지', icon: '🏁', price: 3000000, desc: '출력 +8% · 브레이크 강화', fit: (v) => sporty(v) && v.price >= 22000000, nameBy: { hanbit: 'N 퍼포먼스 파츠', zenith: '스포츠 패키지', bayern: 'M 퍼포먼스 패키지', stern: 'AMG급 다이내믹 패키지', sora: 'GT 라인 패키지' } },
  { id: 'wheel19', name: '대구경 알로이 휠', icon: '🛞', price: 800000, desc: '더 큰 휠 · 코너링 조금 좋아짐' },
  { id: 'wide', name: '와이드 내비 화면', icon: '🗺️', price: 1100000, desc: '가운데 내비 화면이 가로로 길어지고 지도가 더 넓게 보여요', fit: (v) => !PREMIUM.has(v.brand) && v.id !== 'hb_grandia' && v.id !== 'hb_adel' },
  { id: 'ambient', name: '앰비언트 무드 램프', icon: '🌈', price: 400000, desc: '대시보드에 은은한 실내 조명 (내비 화면 색과 맞춰져요)', fit: (v) => v.price >= 20000000 },
  { id: 'vent', name: '1열 통풍·열선 시트', icon: '💺', price: 600000, desc: '택시 손님이 덜 불편해해요 (불편 감점 30% 줄어듦)' },
  { id: 'park', name: '원격 스마트 주차 보조', icon: '🅿️', price: 1300000, desc: '주차 미션 성공 보상 +20%', fit: (v) => v.price >= 38000000 },
  { id: 'v2l', name: '실내 V2L', icon: '🔌', price: 300000, desc: '차에서 전기를 꺼내 쓰는 콘센트 (전기차 전용)', fit: (v) => isEVc(v) },
  // ---- 실제 선택품목 표에만 있는 것 ----
  { id: 'connect', name: '스마트 커넥트', icon: '📲', price: 700000, desc: '디지털 키 · 무선 충전 같은 편의 장치 묶음', real: true },
  { id: 'style', name: '스타일', icon: '✨', price: 900000, desc: '더 멋진 램프 · 휠 · 외장 꾸밈 묶음', real: true },
  { id: 'rse', name: '후석 엔터테인먼트', icon: '📺', price: 2700000, desc: '뒷좌석 화면 — 택시 손님이 심심하지 않아요', real: true },
  // ---- 차종 · 브랜드 전용 ----
  { id: 'awd', name: '사륜구동 (AWD)', icon: '🏔️', price: 2500000, desc: '빗길·눈길에서 덜 미끄러져요 (접지력 +5%)', fit: (v) => bigCar(v) || PREMIUM.has(v.brand), nameBy: { hanbit: 'HTRAC 사륜구동', zenith: 'AWD 전자식 사륜구동', bayern: '인텔리전트 사륜구동', stern: '상시 사륜구동' } },
  { id: 'tow', name: '트레일러 견인 패키지', icon: '🪝', price: 900000, desc: '견인 고리 · 꾸밈 옵션', fit: (v) => ['suv_l', 'pickup', 'gwagon', 'suv', 'cyber'].includes(v.body) },
  { id: 'seat3', name: '3열 시트 (7인승)', icon: '👨‍👩‍👧‍👦', price: 1100000, desc: '꾸밈 옵션 · 차고 정보에 표시돼요', fit: (v) => ['suv_l', 'mpv'].includes(v.body) },
  { id: 'ergo', name: '에르고 모션 시트 (마사지)', icon: '💆', price: 1500000, desc: '택시 손님 불편 감점이 더 줄어요', fit: (v) => v.brand === 'zenith' || (v.brand === 'stern' && v.price >= 80000000) },
  { id: 'laser', name: '레이저 · 매트릭스 헤드램프', icon: '💡', price: 1800000, desc: '밤에 전조등이 더 멀리 비춰요', fit: (v) => PREMIUM.has(v.brand) && v.price >= 60000000 },
  { id: 'rearsh', name: '뒷좌석 컴포트 패키지', icon: '🛋️', price: 2200000, desc: '뒷좌석 전동·열선 · 꾸밈 옵션', fit: (v) => v.body === 'sedan_l' || v.body === 'suv_l' },
  { id: 'rearwheel', name: '후륜 조향', icon: '↪️', price: 1600000, desc: '회전 반경이 작아져요 (회전 반경 -8%)', fit: (v) => PREMIUM.has(v.brand) && v.price >= 70000000 },
];
const realOpt = (o, v) => (REAL && v && OPT_REAL[v.id] ? OPT_REAL[v.id][o.id] : null);
export const optFits = (o, v) => !!v && v.type !== 'bus' && (REAL && OPT_REAL[v.id] ? o.id === 'esa' || !!OPT_REAL[v.id][o.id] : !o.real && (!o.fit || o.fit(v)));
// 한 품목에 두 기능이 든 것 (HUD + 빌트인 캠 2 → 빌트인 캠도 됨)
export const optAlso = (id, v) => { const b = REAL && v && OPT_BOTH[v.id]; return b && b[1] === id ? b[0] : null; };
// 프리미엄 브랜드는 같은 옵션도 더 비싸요
export const optPrice = (o, v, ti) => { const r = realOpt(o, v); if (r) return ((r[2] && v.trims && v.trims[ti || 0] && /7인승/.test(v.trims[ti || 0].pt) ? r[2] : r[1]) * 10000); return optPrice0(o, v); };
const optPrice0 = (o, v) => Math.round((o.price * (v && PREMIUM.has(v.brand) ? 1.6 : 1)) / 10000) * 10000;
export const optName = (o, v) => (realOpt(o, v) || [])[0] || (v && o.nameBy && o.nameBy[v.brand]) || o.name;

// ===== 시트 (가죽) · 실내 색 =====
export const SEATS = [
  { id: 'cloth', name: '직물 시트', price: 0, desc: '튼튼한 천 소재' },
  { id: 'leatherette', name: '인조 가죽', price: 500000, desc: '닦기 쉬운 인조 가죽' },
  { id: 'leather', name: '천연 가죽', price: 1500000, desc: '부드러운 소가죽' },
  { id: 'nappa', name: '나파 가죽', price: 2800000, desc: '더 부드럽고 고급스러운 나파 가죽' },
  { id: 'quilt', name: '퀼팅 나파 가죽', price: 4200000, desc: '다이아몬드 무늬로 누빈 나파 가죽' },
];
export const SEAT_BY_ID = Object.fromEntries(SEATS.map((x) => [x.id, x]));
export const SEAT_COLORS = [
  { id: 'black', name: '블랙', c: '#1e1e20' }, { id: 'gray', name: '그레이', c: '#7d8085' }, { id: 'beige', name: '베이지', c: '#cdb894' },
  { id: 'brown', name: '브라운', c: '#6b4a35' }, { id: 'white', name: '화이트', c: '#e9e5dd' }, { id: 'red', name: '레드', c: '#7f2f26' }, { id: 'navy', name: '네이비', c: '#27324a' },
];
// 차값 · 브랜드에 따라 고를 수 있는 시트가 달라요 (경차에 퀼팅 나파는 없어요)
export function seatChoices(v, price) {
  if (!v || v.type === 'bus') return [];
  const pr = price || v.price, prem = PREMIUM.has(v.brand);
  if (prem || pr >= 60000000) return ['leather', 'nappa', 'quilt'];
  if (pr >= 35000000) return ['leatherette', 'leather', 'nappa'];
  if (pr >= 24000000) return ['cloth', 'leatherette', 'leather'];
  return ['cloth', 'leatherette'];
}
export function seatColors(seatId) {
  if (seatId === 'cloth') return ['black', 'gray'];
  if (seatId === 'leatherette') return ['black', 'gray', 'beige'];
  if (seatId === 'leather') return ['black', 'gray', 'beige', 'brown'];
  return SEAT_COLORS.map((x) => x.id);
}
export const seatPrice = (v, seatId, price) => { const s = SEAT_BY_ID[seatId]; if (!s) return 0; const base = SEAT_BY_ID[seatChoices(v, price)[0]]; return Math.round(((s.price - (base ? base.price : 0)) * (PREMIUM.has(v.brand) ? 1.5 : 1)) / 10000) * 10000; };

// ===== 엔진(파워트레인)마다 다른 힘 =====
// 같은 차라도 1.6 / 2.5 / 3.5 터보처럼 엔진이 다르면 마력 · 가속이 달라요 (게임용 추정)
export function ptPerf(v, ti) {
  const t = v && v.trims && v.trims[ti || 0];
  if (!t) return { mult: 1, hp: v ? v.hp : 0, acc: v ? v.acc : 0 };
  // 배기량이 적혀 있으면 배기량으로 마력을 어림 (자연흡기 1L ≈ 80마력 · 터보 ×1.3 · 하이브리드 ×1.3)
  if (t.hp) { const mult = Math.max(0.5, Math.min(1.9, t.hp / v.hp)); return { mult, hp: t.hp, acc: Math.round((v.acc / Math.pow(mult, 0.7)) * 10) / 10 }; } // 실제 제원 마력
  const m = /(\d\.\d)/.exec(t.pt), nm = t.n0 || t.n;
  let hp;
  if (m && t.kind !== 'ev') {
    hp = parseFloat(m[1]) * 80 * (/터보/.test(t.pt) ? 1.3 : 1);
    if (t.kind === 'hev') hp *= 1.3; else if (t.kind === 'phev') hp *= 1.45; else if (t.kind === 'diesel') hp *= 0.9; else if (t.kind === 'lpg') hp *= 0.85;
  } else {
    hp = v.hp;
    if (/컴페티션|M60|M70|^M\d|AMG|N$|GT$/.test(nm) && v.trims.length > 1) hp *= 1.4; else if (/M50|M40|N라인|GT 라인/.test(nm)) hp *= 1.12;
    if (t.kind === 'diesel') hp *= 0.95; else if (t.kind === 'phev') hp *= 1.15;
  }
  if (/N라인/.test(nm) && m) hp *= 1.05;
  const mult = Math.max(0.5, Math.min(1.9, hp / v.hp));
  return { mult, hp: Math.round(hp), acc: Math.round((v.acc / Math.pow(mult, 0.7)) * 10) / 10 };
}
export const OPT_BY_ID = Object.fromEntries(OPTIONS.map((o) => [o.id, o]));
// 트림이 높을수록 기본 포함 옵션이 늘어나요 (게임용 단순화)
export function trimStd(v, ti) {
  const t = v.trims?.[ti]; if (!t) return [];
  const grp = v.trims.filter((x) => x.pt === t.pt), gi = grp.indexOf(t);
  const n = grp.length, r = n > 1 ? gi / (n - 1) : 0, std = [];
  if (r >= 0.5) std.push('svm', 'hda2');
  if (r >= 0.99 && n > 1) std.push('hud', 'wheel19', 'esa');
  if (/프로|캘리그래피|시그니처|인스퍼레이션/.test(t.n0 || t.n)) std.push('hud', 'hda2', 'svm');
  if (/N라인|M 스포츠|컴페티션|M50|M60|M340|M240|^GT$|아이오닉 6 N/.test(t.n0 || t.n)) std.push('perf');
  if (/인스퍼레이션|캘리그래피|프레스티지|시그니처|프로/.test(t.n0 || t.n)) std.push('ambient', 'vent');
  if (/인스퍼레이션|캘리그래피/.test(t.n0 || t.n)) std.push('park');
  if (t.kind === 'ev' && r >= 0.5) std.push('v2l');
  const tb = REAL && OPT_REAL[v.id], inc = REAL ? (OPT_INC[v.id] || []).filter(([re]) => re.test(t.n)).flatMap(([, l]) => l) : [];
  if (!tb) return [...new Set([...std, ...inc])];
  // 실제 선택품목 표가 있는 차: 표에 있는 것은 따로 돈을 내고 고르는 품목 · 표에 없는 안전 장비는 기본
  if (!tb.hda2) std.push('hda2');
  if (!tb.svm && v.price >= 25000000) std.push('svm');
  if (/7인승|9인승/.test(t.pt)) std.push('seat3');
  return [...new Set([...std.filter((id) => !tb[id] && (id !== 'hud' || r >= 0.99)), ...inc])];
}
const TRIM_GEN = ['베이직', '스탠다드', '프리미엄', '익스클루시브', '시그니처', '플래티넘', '얼티밋', '블랙 에디션', '스페셜'];
const STORE_NAMES = { hb_casper: '카스토', hb_caspere: '카스토 E', hb_ionix5: '루미온 5', hb_ionix6: '루미온 6', hb_ionix9: '루미온 9', hb_staria: '스텔라 밴', sr_niro: '니코 하이브리드', sr_ev4: 'SE4',
  bm_2at: 'B2 투어러', bm_4: 'B4 쿠페', bm_i5: 'Bi5', bm_8: 'B8 GT', bm_x1: 'BX1', bm_ix1: 'BiX1', bm_x2: 'BX2', bm_ix3: 'BiX3', bm_x6: 'BX6',
  bm_xm: 'BXR', bm_z4: 'BZ 로드스터', bm_x7: 'BX7', bm_ix: 'BiX', bm_m240: 'B2 퍼포먼스 쿠페' };
// 트림 표가 없는 차도 트림 · 옵션을 고를 수 있게 (기본 3단계 자동 생성)
for (const c of CARS) {
  if (TRIMS[c.id]) continue;
  const k = c.ev ? 'ev' : 'gas', r = (x) => Math.round(c.price * x / 10000) * 10000;
  TRIMS[c.id] = T(c.name, '', [P(c.ev ? '전기' : '가솔린', k, [['베이직', c.price], ['프리미엄', r(1.1)], ['시그니처', r(1.22)]])]);
}
for (const c of CARS) {
  if (STORE) { c.ref = ''; if (STORE_NAMES[c.id]) c.name = STORE_NAMES[c.id]; }
  const t = TRIMS[c.id]; if (!t) continue;
  if (STORE) { c.name = STORE_NAMES[c.id] || c.name; c.ref = ''; } else { c.name = t.name; c.ref = t.year || ''; }
  c.hidden = !!t.hidden;
  if (t.trims.length) {
    if (STORE) { const cnt = {}; for (const x of t.trims) { const k = x.pt; const i = cnt[k] = (cnt[k] || 0) + 1; x.n0 = x.n; x.n = TRIM_GEN[Math.min(i - 1, TRIM_GEN.length - 1)]; } }
    c.trims = t.trims; c.price = Math.min(...t.trims.map((x) => x.p));
    const kinds = [...new Set(t.trims.map((x) => x.kind))];
    c.kinds = kinds;
    if (kinds.includes('hev') || kinds.includes('phev')) c.hasHybrid = true;
  }
}
// 트림의 파워트레인 종류 (하이브리드면 연비가 좋아지고 저속에서 전기모터로 조용히 달려요)
export const trimKind = (spec, ti) => spec?.trims?.[ti || 0]?.kind || (spec?.ev ? 'ev' : 'gas');

// style: hb(사진 같은 둥근 앞모습) km nd country
const B = (id, brand, name, ref, cls, style, low, ev, cng, price, len, wid, hei, wb, mass, hp, vmax, acc, turnR, livery, extra = {}) =>
  ({ id, brand, name, ref, cls, style, low, ev, cng, price, len, wid, hei, wb, mass, hp, vmax, acc, turnR, livery, type: 'bus', ...extra });

export const BUSES = [
  B('hb_ecity_low', 'hanbitbus', 'E-시티 저상 (전기)', '일렉시티 저상급', '저상 전기 시내버스', 'hb', true, true, false, 450000000, 10.99, 2.49, 3.32, 5.85, 12500, 322, 85, 17, 10.2, 'teal'),
  B('hb_ecity_high', 'hanbitbus', 'E-시티 고상 (전기)', '일렉시티 고상급', '고상 전기 시내버스', 'hb', false, true, false, 420000000, 10.99, 2.49, 3.42, 5.85, 12300, 322, 85, 17, 10.2, 'green'),
  B('hb_super_low', 'hanbitbus', '슈퍼시티 저상 (CNG)', '뉴 슈퍼 에어로시티 저상급', '저상 CNG 시내버스', 'hb', true, false, true, 300000000, 10.99, 2.49, 3.24, 5.85, 11800, 290, 90, 20, 10.3, 'blue'),
  B('hb_super_high', 'hanbitbus', '슈퍼시티 고상 (CNG)', '뉴 슈퍼 에어로시티 고상급', '고상 CNG 시내버스', 'hb', false, false, true, 230000000, 10.99, 2.49, 3.36, 5.85, 11200, 290, 90, 19, 10.3, 'red', { manual: 5, name2: '수동 5단' }),
  B('hb_country', 'hanbitbus', '컨트리 (중형)', '카운티급', '중형 마을버스', 'country', false, false, false, 90000000, 7.1, 2.035, 2.75, 4.08, 5800, 170, 110, 14, 7.0, 'purple'),
  B('km_low', 'kmobil', '스마트시티 저상', 'KGM 저상버스급', '저상 시내버스', 'km', true, false, true, 330000000, 11.0, 2.49, 3.25, 5.9, 11900, 300, 90, 19, 10.4, 'green'),
  B('km_high', 'kmobil', '스마트시티 고상', 'KGM 고상버스급', '고상 시내버스', 'km', false, false, false, 250000000, 11.0, 2.49, 3.38, 5.9, 11400, 300, 95, 18, 10.4, 'yellow'),
  B('nd_low', 'nord', '시티라인 저상', 'MAN 저상버스급', '저상 수입 시내버스', 'nd', true, false, false, 400000000, 12.0, 2.55, 3.1, 5.88, 12600, 330, 85, 18, 10.6, 'sky'),
  B('nd_high', 'nord', '시티라인 고상', 'MAN 고상버스급', '고상 광역버스', 'nd', false, false, false, 350000000, 12.0, 2.55, 3.45, 6.0, 12800, 360, 100, 17, 10.8, 'red'),
  // ---- 새 버스 ----
  B('hb_h2_low', 'hanbitbus', 'H-시티 저상 (수소)', '수소전기 저상버스급', '저상 수소전기 시내버스', 'hb', true, true, false, 620000000, 11.0, 2.49, 3.42, 5.85, 13300, 241, 85, 18, 10.2, 'blue', { h2: true }),
  B('hb_double', 'hanbitbus', '스카이 더블 (2층 전기)', '2층 전기버스급', '2층 저상 광역버스', 'dd', true, true, false, 900000000, 12.99, 2.49, 3.99, 7.3, 18500, 469, 90, 22, 12.0, 'red', { dd: true }),
  B('hb_coach', 'hanbitbus', '에어로 코치 (공항 리무진)', '고속·공항버스급', '공항 리무진 · 고속버스', 'coach', false, false, false, 310000000, 12.5, 2.49, 3.55, 6.15, 13500, 425, 110, 16, 11.0, 'sky', { coach: true }),
  B('km_coach', 'kmobil', '로드스타 (시외 우등)', '시외·우등버스급', '시외 우등버스', 'coach', false, false, false, 280000000, 12.0, 2.49, 3.5, 6.1, 13000, 410, 110, 17, 10.9, 'orange', { coach: true }),
  B('km_ev_low', 'kmobil', '스마트시티 E 저상 (전기)', 'KGM 전기 저상버스급', '저상 전기 시내버스', 'km', true, true, false, 430000000, 11.0, 2.49, 3.3, 5.9, 12400, 335, 85, 17, 10.4, 'green'),
  B('nd_ev_low', 'nord', '시티라인 E 저상 (전기)', '수입 전기 저상버스급', '저상 수입 전기버스', 'nd', true, true, false, 520000000, 12.0, 2.55, 3.3, 5.88, 13000, 360, 85, 17, 10.6, 'teal'),
  B('hb_artic', 'hanbitbus', '메가시티 굴절 (전기 · 18m)', '굴절 전기버스급', '굴절 저상 BRT 버스 · 전장 18m', 'hb', true, true, false, 1100000000, 12.0, 2.55, 3.35, 5.85, 19000, 469, 80, 24, 11.5, 'blue', { artic: true, lenR: 6.2 }),
  B('hb_country_e', 'hanbitbus', '컨트리 E (중형 전기)', '중형 전기버스급', '중형 전기 마을버스', 'country', false, true, false, 160000000, 7.7, 2.07, 2.8, 4.3, 6300, 180, 90, 15, 7.3, 'yellow'),
];
for (const b of BUSES) { b.ref = ''; if (REAL && REAL_BUS[b.id]) b.name = REAL_BUS[b.id]; }

// 🚚 길에만 다니는 차 (전시장에는 없음): 1톤 트럭
export const TRUCKS = [
  { id: 'tk_one', brand: 'hanbit', name: '1톤 트럭', ref: '', cls: '소형 화물', body: 'truck1', price: 0, len: 5.1, wid: 1.74, hei: 1.97, mass: 1900, hp: 135, vmax: 140, acc: 15, turnR: 5.4, ev: false, type: 'car', trafficOnly: true, hidden: true },
];
export const ALL = [...CARS, ...BUSES];
export const BY_ID = Object.fromEntries([...ALL, ...TRUCKS].map((v) => [v.id, v]));
BY_ID.hb_ionix3 = BY_ID.hb_adel; // 잠깐 있던 차 (사진 6번은 디 올 뉴 아반떼) → 산 사람은 아델로

// ===== 🏭 내 자동차 회사 (내가 설계한 차) =====
// 차 모양마다 기본 크기 · 무게 · 값(만원). 크기 · 힘 · 전기 여부 · 값은 설계할 때 정해요.
export const CUSTOM_BODIES = {
  hatch: { ko: '해치백', cls: '소형 해치백', len: 3.95, wid: 1.72, hei: 1.5, mass: 1050, turnR: 4.9, base: 1500 },
  boxy: { ko: '박스카', cls: '박스카', len: 3.6, wid: 1.6, hei: 1.72, mass: 1000, turnR: 4.6, base: 1500 },
  sedan: { ko: '세단', cls: '중형 세단', len: 4.8, wid: 1.85, hei: 1.45, mass: 1450, turnR: 5.4, base: 2600 },
  sedan_l: { ko: '큰 세단', cls: '대형 세단', len: 5.15, wid: 1.93, hei: 1.49, mass: 1900, turnR: 5.9, base: 5200 },
  coupe: { ko: '스포츠 쿠페', cls: '스포츠 쿠페', len: 4.55, wid: 1.87, hei: 1.33, mass: 1500, turnR: 5.5, base: 4200 },
  roadster: { ko: '오픈카', cls: '로드스터', len: 4.3, wid: 1.85, hei: 1.28, mass: 1400, turnR: 5.3, base: 4800 },
  suv: { ko: 'SUV', cls: '중형 SUV', len: 4.65, wid: 1.88, hei: 1.68, mass: 1700, turnR: 5.6, base: 3100 },
  suv_l: { ko: '큰 SUV', cls: '대형 SUV', len: 5.0, wid: 1.98, hei: 1.76, mass: 2100, turnR: 5.9, base: 4600 },
  mpv: { ko: '미니밴', cls: '미니밴', len: 5.15, wid: 1.99, hei: 1.78, mass: 2100, turnR: 5.9, base: 3600 },
  pickup: { ko: '픽업트럭', cls: '픽업트럭', len: 5.3, wid: 1.95, hei: 1.85, mass: 2150, turnR: 6.2, base: 3900 },
  // 🚌 버스 (bus: 본뜰 차체 — 길이 · 모양 · 문은 그 버스를 따르고, 연료 · 힘 · 실내 · 값은 내가 정해요)
  bus_city: { ko: '🚌 시내버스 (저상)', cls: '저상 시내버스', bus: 'hb_super_low', busE: 'hb_ecity_low', base: 26000, hp: 290 },
  bus_high: { ko: '🚌 시내버스 (고상)', cls: '고상 시내버스', bus: 'hb_super_high', busE: 'hb_ecity_high', base: 21000, hp: 290 },
  bus_mid: { ko: '🚐 마을버스 (중형)', cls: '중형 마을버스', bus: 'hb_country', busE: 'hb_country_e', base: 8500, hp: 170 },
  bus_coach: { ko: '🚍 고속버스', cls: '고속 · 시외버스', bus: 'hb_coach', busE: 'hb_coach', base: 28000, hp: 425 },
  bus_dd: { ko: '🚌 2층 버스', cls: '2층 광역버스', bus: 'hb_double', busE: 'hb_double', base: 70000, hp: 469, evOnly: true },
};
// 🛠 설계 선택지 (이름, 값(만원) …) — 고른 것에 따라 성능 · 알맞은 값 · 인기가 달라져요
export const CC = {
  fuel: [['gas', '⛽ 가솔린', 0], ['diesel', '🛢 디젤', 250], ['lpg', '🔵 LPG', -100], ['hev', '🔋 하이브리드', 450], ['phev', '🔌 플러그인 하이브리드', 900], ['ev', '⚡ 전기', 1200], ['fcev', '💧 수소 연료전지', 1800], ['cng', '🟢 CNG 천연가스 (버스)', 0]],
  eng: [['i3', '직렬 3기통', -200, 60, 160, -40], ['i4', '직렬 4기통', 0, 90, 330, 0], ['i5', '직렬 5기통', 300, 180, 420, 30], ['i6', '직렬 6기통', 900, 250, 560, 60], ['v6', 'V6', 700, 220, 520, 55], ['v8', 'V8', 2200, 350, 800, 110], ['v10', 'V10', 5000, 500, 900, 150], ['v12', 'V12', 8000, 550, 1050, 190], ['h4', '수평대향 4기통', 400, 150, 380, 10], ['h6', '수평대향 6기통', 1800, 300, 600, 70], ['rot', '로터리', 900, 180, 420, -30], ['w16', 'W16', 25000, 800, 1500, 260]],
  motor: [['m1r', '싱글 모터 (뒷바퀴)', 0, 150, 420, 0], ['m1f', '싱글 모터 (앞바퀴)', -150, 120, 300, -10], ['m2', '듀얼 모터 (사륜)', 900, 250, 700, 60], ['m3', '트라이 모터', 2500, 500, 1000, 110], ['m4', '쿼드 모터 (바퀴마다 하나)', 5000, 700, 1500, 160]],
  aspir: [['na', '자연흡기', 0, 1], ['turbo', '터보', 250, 1.25], ['tt', '트윈터보', 700, 1.45], ['sc', '슈퍼차저', 600, 1.35], ['etc', '전동 터보', 1100, 1.5]],
  trans: [['m5', '수동 5단', -150, 0.3], ['m6', '수동 6단', -80, 0.15], ['at6', '자동 6단', 0, 0.1], ['at8', '자동 8단', 200, 0], ['at10', '자동 10단', 400, -0.1], ['dct7', '듀얼클러치 7단', 350, -0.25], ['dct8', '듀얼클러치 8단', 550, -0.32], ['cvt', '무단 변속기 (CVT)', -50, 0.35], ['red', '1단 감속기 (전기차)', 0, 0]],
  drive: [['ff', '앞바퀴굴림', 0, 0.1], ['fr', '뒷바퀴굴림', 150, 0], ['awd', '상시 사륜구동', 450, -0.35], ['4wd', '파트타임 4WD (오프로드)', 380, -0.1]],
  batt: [['b50', '50kWh', 0, 50], ['b64', '64kWh', 400, 64], ['b77', '77kWh', 800, 77], ['b84', '84kWh', 1100, 84], ['b100', '100kWh', 1800, 100], ['b120', '120kWh', 2800, 120]],
  clu: [['analog', '🕰 클래식 아날로그 바늘', 0, 'analog', '#ff7a2a'], ['alcd', '🕰 아날로그 + 가운데 화면', 80, 'analog', '#36d1c4'], ['d7', '📱 7인치 디지털', 60, 'slim', '#36d1ff'], ['d10', '📱 10.25인치 디지털', 120, 'digital', '#36d1ff'], ['d12', '📱 12.3인치 디지털', 180, 'digital', '#4aa3ff'], ['pano', '🖥 파노라마 일체형', 300, 'digital', '#7a5cff'], ['curve', '🌈 커브드 OLED', 450, 'digital', '#2ee0b8'], ['round', '⭕ 원형 OLED', 380, 'digital', '#ff5ad0'], ['sport', '🏁 레이싱 계기판', 260, 'digital', '#ff4a3a'], ['retro', '👾 레트로 픽셀', 150, 'digital', '#ffb84a'], ['hud', '🔭 HUD + 미니 계기판', 420, 'slim', '#8fe07a'], ['gold', '✨ 골드 럭셔리', 600, 'analog', '#e0b25a']],
  screen: [['s0', '없음 (라디오만)', -80], ['s8', '8인치', 0], ['s10', '10.25인치', 90], ['s12', '12.3인치', 160], ['s14', '14.6인치', 240], ['s17', '17인치 세로형', 330], ['sdual', '듀얼 와이드 (2개)', 420], ['sfull', '대시보드 꽉 찬 필러 화면', 700]],
  wheel: [['w15', '15인치', -60], ['w16', '16인치', 0], ['w17', '17인치', 60], ['w18', '18인치', 120], ['w19', '19인치', 200], ['w20', '20인치', 300], ['w21', '21인치', 420], ['w22', '22인치', 560]],
  tire: [['comfort', '컴포트', 0, 0], ['eco', '연비형 (에코)', 0, 0.15], ['sport', '스포츠 (고성능)', 120, -0.15], ['semi', '세미 슬릭 (서킷용)', 300, -0.3], ['offroad', '오프로드 (AT)', 150, 0.3], ['snow', '윈터 (스노우)', 90, 0.2]],
  susp: [['std', '기본', 0], ['sport', '스포츠 (단단함)', 200], ['air', '에어 서스펜션', 600], ['adapt', '어댑티브 (전자식)', 450], ['lift', '오프로드 리프트업', 350], ['low', '로우 다운', 250]],
  brake: [['std', '기본 디스크', 0], ['big', '대형 디스크 · 4피스톤', 250], ['brembo', '6피스톤 고성능', 600], ['ccb', '카본 세라믹', 1500]],
  seat: [['cloth', '천 시트', 0], ['leather', '인조 가죽', 100], ['nappa', '나파 가죽', 400], ['alcan', '알칸타라 스웨이드', 350], ['bucket', '레이싱 버킷 시트', 500], ['lounge', '라운지 리클라이너 (2열)', 700]],
  inner: [['black', '블랙', 0], ['gray', '그레이', 0], ['beige', '베이지', 50], ['brown', '브라운', 50], ['red', '레드', 80], ['white', '화이트', 80], ['navy', '네이비', 60], ['twotone', '투톤', 120]],
  exhaust: [['quiet', '조용하게', 0], ['std', '보통', 0], ['sport', '스포츠 배기음', 150], ['race', '레이싱 (아주 큼)', 350], ['fake', '가상 엔진 소리 (스피커)', 80]],
  airbag: [['a6', '에어백 6개', 0], ['a8', '에어백 8개', 60], ['a10', '에어백 10개', 120], ['a12', '에어백 12개 (센터 에어백까지)', 200]],
  adas: [['l0', '없음', -100], ['l1', '기본 (긴급 제동)', 0], ['l2', '반자율 (차로 유지 · 스마트 크루즈)', 250], ['l2p', '고속도로 자율 (차로 바꾸기까지)', 600], ['l3', '레벨3 자율주행', 1500]],
  warranty: [['y3', '보증 3년', 0], ['y5', '보증 5년', 80], ['y7', '보증 7년', 200], ['y10', '보증 10년', 400]],
  opts: [['sun', '🌤 선루프', 80], ['pano', '🌌 파노라마 선루프', 150], ['vent', '🧊 통풍 시트', 60], ['heat', '🔥 열선 시트 · 핸들', 50], ['mass', '💆 마사지 시트', 180], ['av', '🛰 어라운드 뷰', 90], ['park', '🅿️ 자동 주차', 120], ['audio', '🎵 프리미엄 오디오', 150], ['charge', '📱 무선 충전', 20], ['dkey', '🔑 디지털 키', 40], ['trunk', '🧳 전동 트렁크', 50], ['amb', '💡 앰비언트 라이트 64색', 40], ['fridge', '🧃 냉장고', 90], ['cam', '📷 빌트인 블랙박스', 50], ['night', '🌙 야간 투시', 250], ['arnav', '🧭 증강현실 내비', 120], ['hud', '🔭 헤드업 디스플레이', 120], ['rear', '📺 뒷좌석 화면', 200], ['v2l', '🔌 차에서 전기 쓰기 (V2L)', 60], ['tow', '🪝 견인 고리', 40], ['roof', '🏕 루프 텐트', 220], ['star', '✨ 별빛 천장', 400], ['door', '🚪 자동 문', 300], ['solar', '☀️ 태양광 지붕', 180]],
};
export const CC_KEYS = ['fuel', 'eng', 'motor', 'aspir', 'trans', 'drive', 'batt', 'clu', 'screen', 'wheel', 'tire', 'susp', 'brake', 'seat', 'inner', 'exhaust', 'airbag', 'adas', 'warranty'];
export const CC_DEF = { eng: 'i4', motor: 'm1r', aspir: 'turbo', trans: 'at8', drive: 'ff', batt: 'b77', clu: 'd12', screen: 's12', wheel: 'w18', tire: 'comfort', susp: 'std', brake: 'std', seat: 'leather', inner: 'black', exhaust: 'std', airbag: 'a8', adas: 'l2', warranty: 'y5' };
export const ccGet = (k, id) => (CC[k] || []).find((x) => x[0] === id) || (CC[k] || [])[0];
export const ccIsE = (m) => { const f = m.fuel || (m.ev ? 'ev' : 'gas'); return f === 'ev' || f === 'fcev'; };
// 힘(마력)이 될 수 있는 범위: 엔진 × 과급 또는 모터
export function ccHpRange(m) {
  { const b = CUSTOM_BODIES[m.body]; if (b && b.bus) return [Math.round(b.hp * 0.7 / 10) * 10, Math.round(b.hp * 1.5 / 10) * 10]; } // 버스: 본뜬 차체 힘의 0.7~1.5배
  if (ccIsE(m)) { const mo = ccGet('motor', m.motor || CC_DEF.motor); return [mo[3], mo[4]]; }
  const e = ccGet('eng', m.eng || CC_DEF.eng), as = ccGet('aspir', m.aspir || (m.eng ? 'na' : CC_DEF.aspir)), hy = { hev: 1.12, phev: 1.25 }[m.fuel] || 1;
  return [Math.round(e[3] * 0.8), Math.round(e[4] * as[3] * hy / 10) * 10];
}
// 설계한 차의 성능 · 알맞은 값 · 인기 (예전에 만든 차는 고른 게 없으면 기본값으로)
export function customCarSpec(m) {
  if ((CUSTOM_BODIES[m.body] || {}).bus) return customBusSpec(m);
  const b = CUSTOM_BODIES[m.body] || CUSTOM_BODIES.sedan, k = 0.92 + 0.16 * (m.size ?? 0.5), fuel = m.fuel || (m.ev ? 'ev' : 'gas'), isE = fuel === 'ev' || fuel === 'fcev';
  const o = (key) => ccGet(key, m[key] || (key === 'aspir' && !m.fuel ? 'na' : CC_DEF[key]));
  const [lo, hi] = ccHpRange(m), hp = Math.max(40, Math.min(1500, Math.max(lo, Math.min(hi, +m.hp || 150))));
  const fm = { ev: 1.2, fcev: 1.15, phev: 1.12, hev: 1.06, diesel: 1.04 }[fuel] || 1;
  let mass = b.mass * k * k * fm + (isE ? o('motor')[5] + (o('batt')[3] - 64) * 4.5 : o('eng')[5]) + ({ air: 40, lift: 60 }[o('susp')[0]] || 0) + ({ ccb: -20, brembo: 15 }[o('brake')[0]] || 0) + ({ lounge: 50, nappa: 15, bucket: -20 }[o('seat')[0]] || 0) + (m.opts || []).length * 6;
  mass = Math.round(mass);
  const tr = isE ? 0 : o('trans')[3], dr = o('drive')[3], ti = o('tire')[3];
  const acc = +Math.max(1.9, Math.min(22, (mass / hp) * 0.82 + ({ ev: 0.6, fcev: 0.9, hev: 1.2, phev: 1.0 }[fuel] ?? 1.6) + tr + dr + ti)).toFixed(1);
  const tall = b.hei > 1.6 ? 0.9 : b.hei < 1.36 ? 1.08 : 1;
  let vmax = Math.round(Math.min(isE ? 300 : 420, (95 + Math.pow(hp, 0.6) * 4.6) * tall) / 5) * 5;
  if (o('tire')[0] === 'offroad' || o('tire')[0] === 'snow') vmax = Math.min(vmax, 190); if (o('susp')[0] === 'lift') vmax = Math.min(vmax, 200);
  const fuelP = { ev: 1.25, fcev: 1.3, phev: 1.15, hev: 1.08, diesel: 1.03, lpg: 0.96 }[fuel] || 1;
  const parts = [isE ? o('motor')[2] + o('batt')[2] : o('eng')[2] + o('aspir')[2] + o('trans')[2], ccGet('fuel', fuel)[2], o('drive')[2], o('clu')[2], o('screen')[2], o('wheel')[2], o('tire')[2], o('susp')[2], o('brake')[2], o('seat')[2], o('inner')[2], o('exhaust')[2], o('airbag')[2], o('adas')[2], o('warranty')[2], ...(m.opts || []).map((id) => (ccGet('opts', id) || [0, 0, 0])[2])];
  const fair = Math.max(800, Math.round(b.base * k * (0.55 + hp / 260) * fuelP + parts.reduce((s, x) => s + (x || 0), 0))) * 10000;
  const appeal = +(1 + (m.opts || []).length * 0.025 + ({ a10: 0.04, a12: 0.07 }[o('airbag')[0]] || 0) + ({ l0: -0.1, l2: 0.06, l2p: 0.1, l3: 0.16 }[o('adas')[0]] || 0) + ({ y5: 0.04, y7: 0.09, y10: 0.15 }[o('warranty')[0]] || 0) + ({ hev: 0.08, phev: 0.06, ev: 0.05 }[fuel] || 0)).toFixed(2);
  const range = isE ? Math.round(o('batt')[3] * 6.4 * (1700 / Math.max(1100, mass)) * (fuel === 'fcev' ? 1.25 : 1) / 5) * 5 : null;
  const eco = isE ? null : +Math.max(4, Math.min(28, 22 - hp / 40 - mass / 900 + ({ hev: 6, phev: 7, diesel: 3, lpg: -2 }[fuel] || 0) + (o('tire')[0] === 'eco' ? 1 : 0))).toFixed(1);
  const engDesc = isE ? `${o('motor')[1]} · ${fuel === 'fcev' ? '수소탱크' : o('batt')[1]}` : `${o('eng')[1]} ${o('aspir')[1]} · ${o('trans')[1]}`;
  return { b, len: +(b.len * k).toFixed(2), wid: +(b.wid * (0.96 + 0.08 * (m.size ?? 0.5))).toFixed(2), hei: +(b.hei * (0.97 + 0.06 * (m.size ?? 0.5))).toFixed(2), mass, hp, acc, vmax, fair, appeal, range, eco, isE, fuel, engDesc, lo, hi, clu: o('clu') };
}
// 🚌 내가 설계한 버스: 본뜬 차체에 연료 · 힘 · 실내 · 안전 · 옵션을 얹어요
const busFuel = (m) => { const b = CUSTOM_BODIES[m.body], f = m.fuel || 'diesel'; return b.evOnly && f !== 'fcev' ? 'ev' : ['diesel', 'cng', 'ev', 'fcev'].includes(f) ? f : 'diesel'; };
function customBusSpec(m) {
  const b = CUSTOM_BODIES[m.body], fuel = busFuel(m), isE = fuel === 'ev' || fuel === 'fcev', base = BUSES.find((x) => x.id === (isE ? b.busE : b.bus)) || BUSES[0];
  const o = (key) => ccGet(key, m[key] || CC_DEF[key]), [lo, hi] = ccHpRange(m), hp = Math.max(lo, Math.min(hi, +m.hp || b.hp));
  const mass = Math.round(base.mass * (isE && !base.ev ? 1.06 : 1) + (m.opts || []).length * 15 + ({ lounge: 250, nappa: 80 }[o('seat')[0]] || 0));
  const acc = +Math.max(9, Math.min(30, base.acc * Math.pow(base.hp / hp, 0.8) * (isE ? 0.9 : 1))).toFixed(1), vmax = Math.round(Math.min(120, base.vmax * (0.9 + 0.1 * hp / base.hp)) / 5) * 5;
  const parts = [o('seat')[2] * 6, o('inner')[2], o('airbag')[2], o('adas')[2] * 1.5, o('warranty')[2] * 3, o('screen')[2], ...(m.opts || []).map((id) => (ccGet('opts', id) || [0, 0, 0])[2] * 2)];
  const fair = Math.round(b.base * ({ ev: 1.45, fcev: 2.1, cng: 1.12 }[fuel] || 1) * (0.7 + 0.3 * hp / b.hp) + parts.reduce((s, x) => s + (x || 0), 0)) * 10000;
  const appeal = +(1 + (m.opts || []).length * 0.02 + ({ l2: 0.06, l2p: 0.1, l3: 0.14, l0: -0.1 }[o('adas')[0]] || 0) + ({ y5: 0.04, y7: 0.09, y10: 0.15 }[o('warranty')[0]] || 0) + ({ ev: 0.12, fcev: 0.1, cng: 0.04 }[fuel] || 0) + (base.low ? 0.06 : 0)).toFixed(2);
  const engDesc = fuel === 'ev' ? '전기 모터 · 배터리' : fuel === 'fcev' ? '수소 연료전지 · 전기 모터' : fuel === 'cng' ? 'CNG 직렬 6기통 · 자동 6단' : '디젤 직렬 6기통 · 자동 6단';
  return { b: { ...b, turnR: base.turnR }, base, isBus: true, len: base.len, wid: base.wid, hei: base.hei, mass, hp, acc, vmax, fair, appeal, range: isE ? (fuel === 'fcev' ? 550 : 420) : null, eco: isE ? null : fuel === 'cng' ? 2.2 : 3.4, isE, fuel, engDesc, lo, hi, clu: ccGet('clu', 'd12') };
}
export function customSpecOf(m) {
  if ((CUSTOM_BODIES[m.body] || {}).bus) {
    const q = customBusSpec(m), B0 = q.base, rgb = (h) => [1, 3, 5].map((i) => parseInt(String(h || '#2a63d4').slice(i, i + 2), 16)), c0 = rgb(m.color);
    let liv = 'blue', bd = 1e9; for (const L of LIVERIES) { const c = rgb(L.top), d = (c[0] - c0[0]) ** 2 + (c[1] - c0[1]) ** 2 + (c[2] - c0[2]) ** 2; if (d < bd) { bd = d; liv = L.id; } } // 대표 색과 가장 가까운 도색
    return { ...B0, id: m.id, brand: 'myco', name: m.name, ref: '', cls: q.b.cls, ev: q.isE, cng: q.fuel === 'cng', h2: q.fuel === 'fcev' || undefined, price: m.price, mass: q.mass, hp: q.hp, vmax: q.vmax, acc: q.acc, livery: liv, type: 'bus', custom: true, engDesc: q.engDesc, region: undefined, hidden: false };
  }
  const q = customCarSpec(m), r = (x) => Math.round(m.price * x / 10000) * 10000, kind = q.isE ? 'ev' : 'gas';
  const c = { id: m.id, brand: 'myco', name: m.name, ref: '', cls: q.b.cls, body: m.body in CUSTOM_BODIES ? m.body : 'sedan', price: m.price, len: q.len, wid: q.wid, hei: q.hei, mass: q.mass, hp: q.hp, vmax: q.vmax, acc: q.acc, turnR: q.b.turnR, ev: q.isE, type: 'car', custom: true, cluDefault: q.clu[3], cluAcc: q.clu[4], engDesc: q.engDesc, paint: m.color || '#e0483c' };
  c.trims = P(ccGet('fuel', q.fuel)[1].replace(/^\S+\s/, ''), kind, [['베이직', m.price], ['프리미엄', r(1.1)], ['시그니처', r(1.22)]]); c.kinds = [kind];
  if (!q.isE) c.snd = { eng: m.eng || CC_DEF.eng, aspir: m.aspir || (m.eng ? 'na' : CC_DEF.aspir), exhaust: m.exhaust || 'std', fuel: q.fuel }; // 엔진 소리: 고른 엔진 · 과급 · 배기음대로
  return c;
}
// 내 회사와 차를 목록에 넣기 (상점 · 차 고르기 · 길 위 차에 같이 나옴). 저장을 불러올 때 · 차를 만들 때마다 다시 부름
export function setCustomBrand(co) {
  for (const L of [CARS, BUSES, ALL]) for (let i = L.length - 1; i >= 0; i--) if (L[i].custom) { delete BY_ID[L[i].id]; L.splice(i, 1); }
  const bi = BRANDS.findIndex((b) => b.id === 'myco'); if (bi >= 0) BRANDS.splice(bi, 1);
  if (!co || !co.name) return;
  BRANDS.unshift({ id: 'myco', name: co.name, en: String(co.letter || co.name[0] || 'M').toUpperCase(), color: co.color || '#e0483c', note: '내가 세운 자동차 회사', kind: 'car', custom: true });
  for (const m of co.models || []) {
    const c = customSpecOf(m);
    (c.type === 'bus' ? BUSES : CARS).push(c); ALL.push(c); BY_ID[c.id] = c; // 내가 만든 버스는 버스 목록(버스회사 · 차고)에도 나와요
  }
}

export const PAINTS = [
  { name: '스노우 화이트', hex: '#eeeeec' }, { name: '팬텀 블랙', hex: '#121315' },
  { name: '실버', hex: '#b5bac0' }, { name: '그라파이트', hex: '#555b63' },
  { name: '딥 블루', hex: '#1c3a72' }, { name: '레드', hex: '#b01d24' },
  { name: '틸 그린', hex: '#25867c' }, { name: '옐로', hex: '#e3bd2f' },
  { name: '오렌지', hex: '#df6619' }, { name: '스카이', hex: '#79b2de' },
  { name: '버건디', hex: '#5a1922' }, { name: '올리브', hex: '#5b653e' },
];
export const TRAFFIC_PAINTS = ['#eeeeec', '#eeeeec', '#eeeeec', '#121315', '#121315', '#b5bac0', '#b5bac0', '#555b63', '#1c3a72', '#5a1922', '#79b2de', '#b01d24'];

export const WHEELS = [
  { id: 'std', name: '기본 5스포크', price: 0 },
  { id: 'sport', name: '스포츠 10스포크', price: 1500000 },
  { id: 'aero', name: '에어로 디스크', price: 1200000 },
  { id: 'black', name: '블랙 멀티스포크', price: 2000000 },
];

export const LIVERIES = [
  { id: 'teal', name: '민트 친환경 (사진 스타일)', top: '#22bfb0', mid: '#ffffff', low: '#22bfb0', text: '#0e7a70' },
  { id: 'blue', name: '간선버스 (파랑)', top: '#2a63d4', mid: '#ffffff', low: '#2a63d4', text: '#1b3f8a' },
  { id: 'allblue', name: '파랑 통도색 (전시장 사진 스타일)', top: '#1f4fd1', mid: '#2457d8', low: '#1a43b5', text: '#ffffff' },
  { id: 'green', name: '지선버스 (초록)', top: '#4bb048', mid: '#ffffff', low: '#4bb048', text: '#2b7a29' },
  { id: 'red', name: '급행버스 (빨강)', top: '#d8383a', mid: '#ffffff', low: '#d8383a', text: '#962022' },
  { id: 'yellow', name: '마을버스 (노랑)', top: '#f0bd1f', mid: '#ffffff', low: '#f0bd1f', text: '#946f00' },
  { id: 'sky', name: '공항버스 (하늘)', top: '#58b4e8', mid: '#ffffff', low: '#1f5d9e', text: '#1f5d9e' },
  { id: 'purple', name: '좌석·광역버스 (보라)', top: '#8a5cc6', mid: '#ffffff', low: '#8a5cc6', text: '#5b3591' },
  { id: 'school', name: '어린이 통학버스 (노랑)', top: '#f5c400', mid: '#f5c400', low: '#f5c400', text: '#1d1d1d' },
  // 광주 시내버스 실제 도색 (사진 기준): 흰 차체 · 앞머리와 지붕 가스통 덮개는 노선색 · 뒤쪽 아래 사선 띠 두 줄 (gj: 옆 · 지붕 · 뒷면을 따로 그려요)
  { id: 'gj_express', name: '광주 급행 (빨강)', main: '#d3232b', s1: '#f5b800', s2: '#ee6a12', rear: '#d3232b', top: '#d3232b', mid: '#d3232b', low: '#d3232b', text: '#9c1a1f', gj: true },
  { id: 'gj_trunk', name: '광주 간선 (노랑)', main: '#f5ad0b', s1: '#f7c21a', s2: '#ee6a12', top: '#f5ad0b', mid: '#f5ad0b', low: '#f5ad0b', text: '#8a4a00', gj: true },
  { id: 'gj_branch', name: '광주 지선 (연두)', main: '#5fae2e', s1: '#f5c51c', s2: '#3f8f22', top: '#5fae2e', mid: '#5fae2e', low: '#5fae2e', text: '#2f5f10', gj: true },
  { id: 'gj_village', name: '광주 마을 (초록)', main: '#239a4b', s1: '#f5c51c', s2: '#1b7a3a', top: '#239a4b', mid: '#239a4b', low: '#239a4b', text: '#14683a', gj: true },
  { id: 'orange', name: '시외버스 (주황)', top: '#ee7d22', mid: '#fffaf2', low: '#555555', text: '#a54c08' },
];
export const LIVERY_BY_ID = Object.fromEntries(LIVERIES.map((l) => [l.id, l]));

// ===== 버스 유형 (게임 속 광주 버스 체계: 급행 · 간선 · 지선 · 마을 · 좌석) =====
// models: 이 유형 노선에 투입되는 차종 / stopEvery: 정류장 간격(급행은 건너뜀)
export const BUS_TYPES = {
  express: { ko: '급행', color: '#d8383a', livery: 'red', models: ['hb_super_high', 'km_high', 'hb_ecity_high', 'hb_double'], fare: 1500, stopEvery: 2, interval: 15, desc: '주요 거점만 서는 빠른 노선 · 고상버스' },
  trunk: { ko: '간선', color: '#2a63d4', livery: 'blue', models: ['hb_super_low', 'hb_ecity_low', 'nd_low', 'km_low', 'hb_h2_low', 'nd_ev_low'], fare: 1250, stopEvery: 1, interval: 10, desc: '생활권과 도심을 잇는 큰 길 노선 · 대형 저상버스' },
  branch: { ko: '지선', color: '#4bb048', livery: 'green', models: ['hb_super_low', 'hb_ecity_low', 'km_low', 'km_ev_low'], fare: 1250, stopEvery: 1, interval: 12, desc: '동네 안쪽까지 들어가는 노선 · 저상버스' },
  village: { ko: '마을', color: '#e0a800', livery: 'yellow', models: ['hb_country', 'hb_country_e'], fare: 1000, stopEvery: 1, interval: 15, desc: '아파트·골목을 도는 짧은 순환 · 중형버스' },
  seat: { ko: '직행', color: '#8a5cc6', livery: 'purple', models: ['nd_high', 'hb_super_high', 'hb_double', 'hb_coach', 'km_coach'], fare: 2000, stopEvery: 2, interval: 20, desc: '출발지에서 도착지까지 중간에 서지 않고 바로 · 고속도로 경유' },
};
// 광주 실제 노선 색 (지도 · 행선판 글자)
export const GJ_TYPE = { express: { livery: 'gj_express', color: '#d8262c' }, trunk: { livery: 'gj_trunk', color: '#f0a500' }, branch: { livery: 'gj_branch', color: '#5fae2e' }, village: { livery: 'gj_village', color: '#239a4b' } };
export const ROUTE_COLORS = { express: '#d8383a', trunk: '#2a63d4', branch: '#4bb048', village: '#e0a800', seat: '#8a5cc6', blue: '#2a63d4', green: '#4bb048', yellow: '#e0a800', red: '#d8383a', purple: '#8a5cc6' };

// ===== 버스 회사 (가상의 회사 — 관리자 모드에서 새로 만들 수도 있어요) =====
// 광주 시내버스 실제 운수사 10곳 (회사 이름은 실제, 색·차고지 위치는 게임용)
export const COMPANY_INFO = [
  { id: 'dc', name: '대창운수', color: '#2a63d4', depot: '광천동 차고지', founded: 1976 },
  { id: 'rj', name: '라정버스', color: '#22bfb0', depot: '각화동 차고지', founded: 1981 },
  { id: 'sa', name: '삼아교통', color: '#d8383a', depot: '동림동 차고지', founded: 1979 },
  { id: 'hd', name: '현대교통', color: '#1f7a8c', depot: '지산동 차고지', founded: 1985 },
  { id: 'sy', name: '세영운수', color: '#ee7d22', depot: '송정동 차고지', founded: 1983 },
  { id: 'er', name: '을로운수', color: '#8a5cc6', depot: '유촌동 차고지', founded: 1980 },
  { id: 'ci', name: '천일버스', color: '#4bb048', depot: '진월동 차고지', founded: 1990 },
  { id: 'dh', name: '동화운수', color: '#e0a800', depot: '쌍촌동 차고지', founded: 1984 },
  { id: 'dw', name: '대원버스', color: '#c2185b', depot: '일곡동 차고지', founded: 1988 },
  { id: 'dj', name: '대진운수', color: '#555b63', depot: '효덕동 차고지', founded: 1987 },
];
// 실제 운수사 이름 대신 가상 이름 (색 · 차고지는 그대로)
{ // 운수사는 늘 가상 이름
  const FAKE = { dc: '빛누리운수', rj: '하늘빛버스', sa: '청솔교통', hd: '솔바람교통', sy: '새벽별운수', er: '늘푸른운수', ci: '온누리버스', dh: '다솜운수', dw: '미르버스', dj: '한울운수' };
  for (const c of COMPANY_INFO) if (FAKE[c.id]) c.name = FAKE[c.id];
}
// 다른 도시 노선을 맡는 게임 운수사 (실제 회사 아님)
export const REGION_COMPANIES = [
  { id: 's_hg', name: '한강운수 (서울 · 게임 회사)', color: '#3b6fd8', depot: '송파 차고지', founded: 1992, region: 'seoul' },
  { id: 's_sk', name: '수서교통 (서울 · 게임 회사)', color: '#0f9d58', depot: '강남 수서 차고지', founded: 1996, region: 'seoul' },
  { id: 's_ns', name: '남산운수 (서울 · 게임 회사)', color: '#c2185b', depot: '용산 차고지', founded: 1988, region: 'seoul' },
  { id: 's_ar', name: '아리수버스 (서울 · 게임 회사)', color: '#1e88e5', depot: '구로 차고지', founded: 1999, region: 'seoul' },
  { id: 's_ss', name: '서울숲교통 (서울 · 게임 회사)', color: '#7cb342', depot: '성동 차고지', founded: 2003, region: 'seoul' },
  { id: 'd_hb', name: '한밭교통 (대전 · 게임 회사)', color: '#1f9e8f', depot: '대덕 차고지', founded: 1994, region: 'daejeon' },
  { id: 'b_db', name: '동백교통 (부산 · 게임 회사)', color: '#1e6fd9', depot: '사상 차고지', founded: 1989, region: 'busan' },
  { id: 'g_dg', name: '달구벌교통 (대구 · 게임 회사)', color: '#d93f5c', depot: '성서 차고지', founded: 1991, region: 'daegu' },
  { id: 'i_ic', name: '미추홀교통 (인천 · 게임 회사)', color: '#0a8fb5', depot: '남동 차고지', founded: 1993, region: 'incheon' },
  { id: 'j_jj', name: '탐라교통 (제주 · 게임 회사)', color: '#f28c18', depot: '노형 차고지', founded: 1995, region: 'jeju' },
];
// 예전 (가상) 회사 id → 실제 회사 id
export const OLD_CO = { bg: 'dc', md: 'rj', ys: 'sa', gn: 'hd', sj: 'sy', cd: 'er', ss: 'ci', sm: 'dh' };
export const COMPANIES = COMPANY_INFO.map((c) => c.name);

// ===== 버스 노선 — 실제 광주 지도의 기준점(교차로·장소)을 순서대로 지나는 순환 노선 =====
// via: gwangju.js 의 기준점 이름 (고가 위는 '이름@hi'). 마지막 기준점에서 첫 기준점으로 다시 이어져요.
const RT = (type, id, name, dest, co, via) => ({ type, id, name, dest, company: co, via, livery: BUS_TYPES[type].livery, express: BUS_TYPES[type].stopEvery > 1 });
export const ROUTES = [
  RT('trunk', '01', '간선 01', '광천터미널 ↔ 금남로 ↔ 남광주 ↔ 백운광장', 'dc', ['광천사거리', '유동', '금남로4가', '5·18광장', '남광주', '백운광장', '월산', '돌고개', '농성']),
  RT('trunk', '02', '간선 02', '광주역 ↔ 대인시장 ↔ 조선대 ↔ 산수동', 'rj', ['광주역', '대인시장', '장동로터리', '조선대', '산수오거리', '서방사거리']),
  RT('trunk', '03', '간선 03', '광주송정역 ↔ 상무지구 ↔ 시청 ↔ 농성', 'sa', ['송정역', '김대중센터', '상무', '시청사거리', '광천사거리', '농성', '쌍촌', '상무']),
  RT('trunk', '04', '간선 04', '효덕 ↔ 진월 ↔ 백운광장 ↔ 광주역 ↔ 조선대', 'hd', ['효덕', '진월', '주월', '백운광장', '유동', '광주역', '전대정문', '서방사거리', '산수오거리', '조선대', '남광주', '봉선']),
  RT('trunk', '05', '간선 05', '일곡 ↔ 중외공원 ↔ 운암 ↔ 광천터미널 ↔ 광주역', 'sy', ['일곡', '본촌', '중외공원', '운암', '광천사거리', '임동', '광주역', '오치', '삼각']),
  RT('trunk', '06', '간선 06', '동광주 ↔ 말바우시장 ↔ 서방 ↔ 문화전당', 'er', ['각화', '말바우', '서방사거리', '계림오거리', '장동로터리', '5·18광장', '금남로4가', '대인시장', '광주역', '서방사거리']),
  RT('trunk', '07', '간선 07', '풍암 ↔ 월드컵경기장 ↔ 화정 ↔ 양동시장', 'ci', ['풍암', '월드컵', '화정', '농성', '돌고개', '양동시장', '금남로5가', '유동', '임동', '광천사거리', '화정']),
  RT('trunk', '08', '간선 08', '수완 ↔ 신창 ↔ 동림 ↔ 전남대 ↔ 광주역', 'dh', ['수완', '신창', '산동교', '동림', '운암', '전대정문', '광주역', '임동', '유촌', '광신대교', '신가']),
  RT('trunk', '09', '간선 09', '첨단 ↔ 양산 ↔ 동림 ↔ 운암 ↔ 시청', 'dw', ['첨단', '첨단2', '양산', '동림', '운암', '광천사거리', '시청사거리', '유촌']),
  RT('trunk', '10', '간선 10', '진월 ↔ 백운광장 ↔ 남광주 ↔ 학동 ↔ 녹동', 'dj', ['진월', '백운광장', '남광주', '학동', '소태', '녹동']),
  RT('trunk', '11', '간선 11', '봉선 ↔ 남광주 ↔ 문화전당 ↔ 계림 ↔ 지산', 'dc', ['봉선', '방림', '남광주', '5·18광장', '금남로4가', '대인시장', '계림오거리', '산수오거리', '지산']),
  RT('trunk', '12', '간선 12', '하남 ↔ 수완 ↔ 운남 ↔ 시청 ↔ 광주송정역', 'rj', ['하남', '수완', '운남', '무진운남', '어등대교', '시청사거리', '상무', '김대중센터', '송정역', '신흥', '월곡']),
  RT('express', '급행01', '급행 01', '첨단 ↔ 운암 ↔ 금남로 ↔ 남광주 ↔ 진월', 'sa', ['첨단2', '동림', '운암', '광천사거리', '유동', '금남로4가', '5·18광장', '남광주', '백운광장', '진월', '주월', '월산', '농성']),
  RT('express', '급행02', '급행 02', '수완·운남 ↔ 시청 ↔ 농성 ↔ 남구', 'hd', ['수완', '운남', '무진운남', '시청사거리', '광천사거리', '농성', '월산', '백운광장', '봉선', '남광주', '5·18광장', '금남로5가', '돌고개']),
  RT('express', '급행03', '급행 03', '광주송정역 ↔ 상무 ↔ 금남로 ↔ 광주역', 'sy', ['송정역', '상무', '농성', '양동시장', '금남로5가', '금남로4가', '5·18광장', '장동로터리', '대인시장', '광주역', '임동', '광천사거리', '농성']),
  RT('express', '급행04', '급행 04', '일곡 ↔ 전남대 ↔ 조선대 ↔ 금남로', 'er', ['일곡', '오치', '전대정문', '서방사거리', '산수오거리', '조선대', '남광주', '5·18광장', '금남로4가', '유동', '광주역', '오치']),
  RT('express', '급행05', '급행 05', '풍암 ↔ 월드컵경기장 ↔ 상무지구 ↔ 시청', 'ci', ['풍암', '월드컵', '화정', '쌍촌', '상무', '시청', '광천사거리', '농성', '화정']),
  RT('branch', '151', '지선 151', '남광주 ↔ 학동 ↔ 소태 ↔ 녹동', 'dh', ['남광주', '학동', '소태', '녹동']),
  RT('branch', '160', '지선 160', '말바우시장 ↔ 각화 ↔ 동광주 ↔ 두암', 'dw', ['말바우', '각화', '동광주', '두암', '서방사거리']),
  RT('branch', '222', '지선 222', '광천동 ↔ 유촌 ↔ 동림 ↔ 운암', 'dj', ['광천사거리', '유촌', '동림', '운암']),
  RT('branch', '270', '지선 270', '진월 ↔ 효덕 ↔ 송암 ↔ 대촌', 'dc', ['진월', '효덕', '송암', '대촌']),
  RT('branch', '순환518', '도심순환 518', '5·18민주광장 ↔ 금남로 ↔ 대인시장 도심 순환', 'rj', ['5·18광장', '금남로4가', '대인시장', '장동로터리']),
  RT('branch', '419', '지선 419', '광주역 ↔ 전남대 ↔ 운암 ↔ 임동', 'sa', ['광주역', '전대정문', '운암', '임동']),
  RT('branch', '530', '지선 530', '학동 ↔ 증심사 (무등산)', 'hd', ['남광주', '학동', '증심사']),
  RT('branch', '720', '지선 720', '각화 ↔ 광주호 ↔ 충효동', 'sy', ['말바우', '각화', '충효']),
  RT('village', '마을01', '마을 01', '봉선 · 방림 · 백운광장 순환', 'er', ['봉선', '방림', '백운광장', '주월']),
  RT('village', '마을02', '마을 02', '신가 · 수완 · 신창 순환', 'ci', ['신가', '수완', '신창']),
  RT('village', '마을03', '마을 03', '월산 · 돌고개 · 양동시장 순환', 'dh', ['월산', '돌고개', '양동시장', '금남로5가', '유동']),
  RT('village', '마을05', '마을 05', '계림 · 서방 · 두암 · 산수 순환', 'dw', ['계림오거리', '서방사거리', '두암', '지산', '산수오거리']),
  RT('seat', '1002', '좌석 02', '금남로 ↔ 산수 ↔ 말바우 ↔ 광주호 (충효동)', 'dj', ['5·18광장', '장동로터리', '산수오거리', '서방사거리', '말바우', '각화', '충효']),
  RT('seat', '1001', '좌석 1001', '광주역 ↔ 호남고속도로 ↔ 첨단지구', 'dc', ['유동', '광주역', '문흥', '문흥JC@hi', '광산IC@hi', '비아', '첨단']),
];

// 동네 이름 / 구 (실제 동 위치 중 가장 가까운 곳)
let DW = null;
// 서울 (양재 ~ 잠실) 동네
const SEOUL_DONGS = [
  ['잠실동', '서울 송파구', 37.5080, 127.0830], ['잠실동', '서울 송파구', 37.5133, 127.1001], ['신천동', '서울 송파구', 37.5185, 127.1035], ['송파동', '서울 송파구', 37.5050, 127.1120],
  ['석촌동', '서울 송파구', 37.5030, 127.1030], ['방이동', '서울 송파구', 37.5130, 127.1180], ['오륜동', '서울 송파구', 37.5160, 127.1300], ['가락동', '서울 송파구', 37.4960, 127.1180],
  ['문정동', '서울 송파구', 37.4860, 127.1220], ['삼전동', '서울 송파구', 37.5035, 127.0890], ['풍납동', '서울 송파구', 37.5300, 127.1150],
  ['삼성동', '서울 강남구', 37.5110, 127.0560], ['대치동', '서울 강남구', 37.4990, 127.0610], ['역삼동', '서울 강남구', 37.5000, 127.0370], ['도곡동', '서울 강남구', 37.4880, 127.0450],
  ['개포동', '서울 강남구', 37.4810, 127.0600], ['일원동', '서울 강남구', 37.4880, 127.0820], ['수서동', '서울 강남구', 37.4870, 127.1000], ['청담동', '서울 강남구', 37.5220, 127.0480],
  ['양재동', '서울 서초구', 37.4740, 127.0400], ['서초동', '서울 서초구', 37.4920, 127.0280],
  ['반포동', '서울 서초구', 37.5040, 127.0050], ['잠원동', '서울 서초구', 37.5130, 127.0110], ['방배동', '서울 서초구', 37.4810, 126.9950],
  ['신사동', '서울 강남구', 37.5200, 127.0230], ['압구정동', '서울 강남구', 37.5300, 127.0300], ['논현동', '서울 강남구', 37.5110, 127.0300],
  ['자양동', '서울 광진구', 37.5350, 127.0820], ['구의동', '서울 광진구', 37.5420, 127.0880], ['광장동', '서울 광진구', 37.5460, 127.1030], ['화양동', '서울 광진구', 37.5460, 127.0710], ['중곡동', '서울 광진구', 37.5600, 127.0800],
  ['성수동', '서울 성동구', 37.5440, 127.0560], ['왕십리동', '서울 성동구', 37.5610, 127.0340], ['금호동', '서울 성동구', 37.5480, 127.0220], ['옥수동', '서울 성동구', 37.5420, 127.0150], ['행당동', '서울 성동구', 37.5580, 127.0320],
  ['한남동', '서울 용산구', 37.5340, 127.0010], ['이태원동', '서울 용산구', 37.5345, 126.9940], ['용산동', '서울 용산구', 37.5320, 126.9800], ['한강로동', '서울 용산구', 37.5290, 126.9650], ['이촌동', '서울 용산구', 37.5210, 126.9720],
  ['명동', '서울 중구', 37.5630, 126.9850], ['을지로동', '서울 중구', 37.5660, 126.9920], ['회현동', '서울 중구', 37.5580, 126.9790], ['신당동', '서울 중구', 37.5650, 127.0150], ['필동', '서울 중구', 37.5600, 126.9960],
  ['종로동', '서울 종로구', 37.5710, 126.9920], ['사직동', '서울 종로구', 37.5760, 126.9710], ['혜화동', '서울 종로구', 37.5860, 127.0010], ['이화동', '서울 종로구', 37.5770, 127.0050], ['청운효자동', '서울 종로구', 37.5840, 126.9690],
  ['여의동', '서울 영등포구', 37.5250, 126.9250], ['영등포동', '서울 영등포구', 37.5160, 126.9080], ['당산동', '서울 영등포구', 37.5330, 126.9000], ['문래동', '서울 영등포구', 37.5180, 126.8950], ['신길동', '서울 영등포구', 37.5060, 126.9140], ['대림동', '서울 영등포구', 37.4930, 126.8990],
  ['서교동', '서울 마포구', 37.5550, 126.9200], ['합정동', '서울 마포구', 37.5490, 126.9120], ['망원동', '서울 마포구', 37.5560, 126.9020], ['상수동', '서울 마포구', 37.5480, 126.9230], ['공덕동', '서울 마포구', 37.5440, 126.9530], ['아현동', '서울 마포구', 37.5530, 126.9570], ['도화동', '서울 마포구', 37.5400, 126.9480], ['연남동', '서울 마포구', 37.5620, 126.9230],
  ['신촌동', '서울 서대문구', 37.5600, 126.9400], ['대신동', '서울 서대문구', 37.5650, 126.9450], ['충현동', '서울 서대문구', 37.5610, 126.9570], ['천연동', '서울 서대문구', 37.5700, 126.9570],
  ['노량진동', '서울 동작구', 37.5130, 126.9420], ['흑석동', '서울 동작구', 37.5080, 126.9620], ['상도동', '서울 동작구', 37.5000, 126.9500], ['대방동', '서울 동작구', 37.5050, 126.9270], ['사당동', '서울 동작구', 37.4840, 126.9800],
  ['신림동', '서울 관악구', 37.4840, 126.9290], ['봉천동', '서울 관악구', 37.4820, 126.9530], ['신대방동', '서울 동작구', 37.4880, 126.9130], ['구로동', '서울 구로구', 37.4860, 126.8960],
  ['효창동', '서울 용산구', 37.5450, 126.9620], ['원효로동', '서울 용산구', 37.5370, 126.9600],
  // 대전
  ['둔산동', '대전 서구', 36.3510, 127.3850], ['탄방동', '대전 서구', 36.3440, 127.3950], ['월평동', '대전 서구', 36.3590, 127.3720], ['갈마동', '대전 서구', 36.3520, 127.3730], ['만년동', '대전 서구', 36.3660, 127.3830],
  ['용문동', '대전 서구', 36.3380, 127.3920], ['괴정동', '대전 서구', 36.3330, 127.3830],
  ['은행동', '대전 중구', 36.3290, 127.4280], ['대흥동', '대전 중구', 36.3260, 127.4220], ['선화동', '대전 중구', 36.3300, 127.4190], ['문화동', '대전 중구', 36.3170, 127.4060], ['태평동', '대전 중구', 36.3270, 127.4000],
  ['정동', '대전 동구', 36.3320, 127.4330], ['중동', '대전 동구', 36.3300, 127.4370], ['용전동', '대전 동구', 36.3550, 127.4330], ['홍도동', '대전 동구', 36.3470, 127.4430], ['가양동', '대전 동구', 36.3460, 127.4500], ['판암동', '대전 동구', 36.3200, 127.4620],
  ['오정동', '대전 대덕구', 36.3570, 127.4180], ['송촌동', '대전 대덕구', 36.3620, 127.4440],
  ['도룡동', '대전 유성구', 36.3740, 127.3900], ['궁동', '대전 유성구', 36.3600, 127.3500], ['봉명동', '대전 유성구', 36.3550, 127.3440], ['어은동', '대전 유성구', 36.3660, 127.3570], ['구암동', '대전 유성구', 36.3570, 127.3300],
];
const dongList = () => DW || (DW = [...DONGS, ...SEOUL_DONGS].map(([d, g, lat, lon]) => ({ d, g, ...toXZ(lat, lon) })));
function nearestDong(x, z) {
  let best = null, bd = 1e18;
  for (const q of dongList()) { const dd = (q.x - x) ** 2 + (q.z - z) ** 2; if (dd < bd) { bd = dd; best = q; } }
  return best;
}
const far = (x, z) => { const q = nearestDong(x, z); return (q.x - x) ** 2 + (q.z - z) ** 2 > 6000 ** 2; };
export const guAt = (x, z) => (far(x, z) ? '고속도로' : nearestDong(x, z).g);
export const dongAt = (x, z) => (far(x, z) ? '' : nearestDong(x, z).d);
export const DONG = [DONGS.filter((d) => d[1] === '동구').map((d) => d[0]), DONGS.filter((d) => d[1] === '서구').map((d) => d[0]), DONGS.filter((d) => d[1] === '남구').map((d) => d[0]), DONGS.filter((d) => d[1] === '북구').map((d) => d[0]), DONGS.filter((d) => d[1] === '광산구').map((d) => d[0])];
export const POIS = [];
export const STOP_SUFFIX = ['', '입구', '사거리', '행정복지센터', '우체국', '시장', '초등학교', '아파트', '삼거리', '공원'];
export const ROAD_NAMES = { v: {}, h: {} };

// ===== 광주광역시 5개 구 (맵 선택) =====
export const DISTRICTS = [
  { id: 'dong', ko: '동구', en: 'DONG-GU', desc: '금남로 · 충장로 · 국립아시아문화전당 · 조선대 · 무등산', spawns: ['city', 'downtown', 'mountain'] },
  { id: 'seo', ko: '서구', en: 'SEO-GU', desc: '광주광역시청 · 상무지구 · 광천 종합버스터미널 · 주차 연습장', spawns: ['cityhall', 'terminal', 'parking', 'ugparking'] },
  { id: 'nam', ko: '남구', en: 'NAM-GU', desc: '백운광장 · 봉선동 · 양림동 · 효천지구 · 제2순환도로', spawns: ['apartment', 'hyocheon', 'hyocheon2', 'xway'] },
  { id: 'xhwy', ko: '고속도로', en: 'EXPRESSWAY', desc: '호남 · 논산천안 · 경부고속도로 — 광주요금소에서 서울 양재까지 약 270km, 천안분기점에서 대전까지 약 56km, 창평IC에서 순천 · 진주 · 창원을 지나 부산 사상까지 약 230km, 담양에서 남원 · 거창을 지나 대구 성서까지 약 176km, 신갈분기점에서 인천까지 약 38km', spawns: ['hw_ic_jc', 'hw_ic_ansan', 'hw_ic_end', 'hw_dg_gj', 'hw_dg_namwon', 'hw_dg_geochang', 'hw_dg_end', 'hw_gj', 'hw_jeongeup', 'hw_nonsan', 'hw_cheonan', 'hw_seoultg', 'hw_seoul', 'hw_dj_jc', 'hw_dj_cheongju', 'hw_dj_end', 'hw_bs_gj', 'hw_bs_suncheon', 'hw_bs_jinju', 'hw_bs_changwon', 'hw_bs_end'] },
  { id: 'seoul', ko: '서울', en: 'SEOUL', desc: '잠실 · 강남 · 수서역(SRT) · 용산역 · 서울역 · 광화문 · 명동 · 성수 · 여의도 · 홍대 · 신도림 · 사당 — 실제 서울 지도 (경부고속도로로 광주와 이어짐, 처음 갈 때 지도를 받아요)', spawns: ['sl_jamsil', 'sl_lake', 'sl_sports', 'sl_coex', 'sl_gangnam', 'sl_yangjae', 'sl_gwanghwamun', 'sl_seoulst', 'sl_seongsu', 'sl_konkuk', 'sl_banpo', 'sl_hannam', 'sl_yeouido', 'sl_hongdae', 'sl_sinchon', 'sl_yeongdeungpo', 'sl_mapo', 'sl_suseo', 'sl_yongsan', 'sl_sindorim', 'sl_sadang'] },
  { id: 'daejeon', ko: '대전', en: 'DAEJEON', desc: '대전역 · 둔산(시청) · 엑스포과학공원 · 유성온천 — 실제 대전 지도 (경부고속도로 천안분기점에서 갈라져 이어짐)', spawns: ['dj_station', 'dj_dunsan', 'dj_expo', 'dj_yuseong', 'dj_ic'] },
  { id: 'busan', ko: '부산', en: 'BUSAN', desc: '부산역 · 서면 · 남포동 · 광안리 · 해운대 · 센텀시티 · 사상 — 실제 부산 지도 (호남 · 남해고속도로로 광주와 이어짐, 처음 갈 때 지도를 받아요)', spawns: ['bs_station', 'bs_seomyeon', 'bs_nampo', 'bs_gwangan', 'bs_haeundae', 'bs_centum', 'bs_sasang'] },
  { id: 'daegu', ko: '대구', en: 'DAEGU', desc: '동성로 · 반월당 · 대구역 · 동대구역 · 범어 · 두류공원 · 성서 — 실제 대구 지도 (광주대구고속도로로 광주와 이어짐, 처음 갈 때 지도를 받아요)', spawns: ['dg_dongseong', 'dg_station', 'dg_dongdaegu', 'dg_beomeo', 'dg_duryu', 'dg_seongseo'] },
  { id: 'incheon', ko: '인천', en: 'INCHEON', desc: '인천시청 · 부평 · 주안 · 차이나타운 · 문학경기장 · 송도 — 실제 인천 지도 (영동고속도로로 경부고속도로와 이어짐, 처음 갈 때 지도를 받아요)', spawns: ['ic_cityhall', 'ic_bupyeong', 'ic_juan', 'ic_chinatown', 'ic_songdo', 'ic_munhak', 'ic_east'] },
  { id: 'jeju', ko: '제주', en: 'JEJU', desc: '제주공항 · 신제주 · 제주시청 · 동문시장 · 탑동 바닷가 — 실제 제주 지도 (육지와 도로로 이어지지 않아요. 공항에서 비행기로도 와요)', spawns: ['jj_airport', 'jj_city', 'jj_tapdong', 'jj_nohyeong'] },
  { id: 'ulsan', ko: '울산', en: 'ULSAN', desc: "태화강역 · 울산시청 · 삼산동 · 삼산 백화점 · 태화강 국가정원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['us_station', 'us_city'] },
  { id: 'changwon', ko: '창원', en: 'CHANGWON', desc: "창원중앙역 · 창원시청 · 상남동 · 용지호수공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['cw_station', 'cw_city'] },
  { id: 'jeonju', ko: '전주', en: 'JEONJU', desc: "전주역 · 전주 한옥마을 · 전북특별자치도청 · 전주 객사 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['jj2_station', 'jj2_hanok'] },
  { id: 'cheongju', ko: '청주', en: 'CHEONGJU', desc: "청주고속버스터미널 · 청주시청 · 성안길 · 충북대학교 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['cj_terminal', 'cj_city'] },
  { id: 'suwon', ko: '수원', en: 'SUWON', desc: "수원역 · 수원 화성행궁 · 팔달문 · 수원시청 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['sw_station', 'sw_hwaseong'] },
  { id: 'pohang', ko: '포항', en: 'POHANG', desc: "포항역 · 영일대해수욕장 · 죽도시장 · 포항시청 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['ph_station', 'ph_beach'] },
  { id: 'gangneung', ko: '강릉', en: 'GANGNEUNG', desc: "강릉역 · 경포해변 · 안목 커피거리 · 강릉시청 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gn_station', 'gn_gyeongpo'] },
  { id: 'chuncheon', ko: '춘천', en: 'CHUNCHEON', desc: "춘천역 · 명동 닭갈비골목 · 춘천시청 · 남춘천역 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['cc_station', 'cc_city'] },
  { id: 'mokpo', ko: '목포', en: 'MOKPO', desc: "목포역 · 유달산 · 평화광장 · 목포 근대역사관 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['mp_station', 'mp_peace'] },
  { id: 'yeosu', ko: '여수', en: 'YEOSU', desc: "여수엑스포역 · 오동도 · 이순신광장 · 여수 낭만포차 거리 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['ys_station', 'ys_city'] },
  { id: 'suncheon', ko: '순천', en: 'SUNCHEON', desc: "순천역 · 순천만국가정원 · 순천시청 · 순천 웃장 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['sc_station', 'sc_garden'] },
  { id: 'gyeongju', ko: '경주', en: 'GYEONGJU', desc: "경주고속버스터미널 · 대릉원 · 첨성대 · 동궁과 월지 · 황리단길 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gj2_terminal', 'gj2_daereung'] },
  { id: 'sejong', ko: '세종', en: 'SEJONG', desc: "세종터미널 · 정부세종청사 · 세종시청 · 세종호수공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['sj_terminal', 'sj_lake'] },
  { id: 'cheonan', ko: '천안', en: 'CHEONAN', desc: "천안아산역 · 천안역 · 신부동 · 천안터미널 · 천안시청 — 실제 지도 (기차로 와요, 처음 갈 때 지도를 받아요)", spawns: ['ca_station', 'ca_city'] },
  { id: 'wonju', ko: '원주', en: 'WONJU', desc: "원주종합버스터미널 · 원주시청 · 원주 중앙시장 · 원주 혁신도시 쪽 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['wj_terminal', 'wj_city'] },
  { id: 'andong', ko: '안동', en: 'ANDONG', desc: "안동터미널 · 안동 구시장 찜닭골목 · 월영교 · 안동역 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['ad_terminal', 'ad_city'] },
  { id: 'gunsan', ko: '군산', en: 'GUNSAN', desc: "군산고속버스터미널 · 군산 근대역사거리 · 초원사진관 · 은파호수공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gs_terminal', 'gs_old'] },
  { id: 'jinju', ko: '진주', en: 'JINJU', desc: "진주역 · 진주성 · 진주 중앙시장 · 남강 · 진주교 — 실제 지도 (기차로 와요, 처음 갈 때 지도를 받아요)", spawns: ['jn_station', 'jn_castle'] },
  { id: 'gumi', ko: '구미', en: 'GUMI', desc: "구미역 · 구미시청 · 구미 중앙시장 · 금리단길 · 원평동 — 실제 지도 (기차로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gm_station', 'gm_city'] },
  { id: 'pyeongtaek', ko: '평택', en: 'PYEONGTAEK', desc: "평택역 · 평택시청 · 평택 통복시장 · 평택역 광장 — 실제 지도 (기차로 와요, 처음 갈 때 지도를 받아요)", spawns: ['pt_station', 'pt_city'] },
  { id: 'sokcho', ko: '속초', en: 'SOKCHO', desc: "속초고속버스터미널 · 속초해수욕장 · 속초 관광수산시장 · 영금정 · 청초호 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['sc2_terminal', 'sc2_market'] },
  { id: 'seogwipo', ko: '서귀포', en: 'SEOGWIPO', desc: "서귀포버스터미널 · 서귀포 매일올레시장 · 천지연폭포 · 정방폭포 · 이중섭거리 — 실제 지도 (제주 시내버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['sg_terminal', 'sg_falls'] },
  { id: 'naju', ko: '나주', en: 'NAJU', desc: "나주역 · 나주시청 · 금성관 · 빛가람 호수공원 · 한국전력 본사 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['nj_station', 'nj_bitgaram'] },
  { id: 'damyang', ko: '담양', en: 'DAMYANG', desc: "죽녹원 · 메타세쿼이아 가로수길 · 담양군청 · 관방제림 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['dy_town', 'dy_bamboo'] },
  { id: 'hwasun', ko: '화순', en: 'HWASUN', desc: "화순군청 · 화순역 · 화순전남대병원 · 화순고인돌전통시장 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['hs_town', 'hs_station'] },
  { id: 'jangseong', ko: '장성', en: 'JANGSEONG', desc: "장성역 · 장성군청 · 장성공용버스터미널 · 황룡강 생태공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['js_station', 'js_town'] },
  { id: 'gwangyang', ko: '광양', en: 'GWANGYANG', desc: "광양시청 · 중마버스터미널 · 광양항 여객터미널 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gy_city', 'gy_term'] },
  { id: 'muan', ko: '무안 남악', en: 'MUAN NAMAK', desc: "전라남도청 · 남악중앙공원 · 남악호수공원 · 전라남도교육청 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['ma_office', 'ma_park'] },
  { id: 'jeongeup', ko: '정읍', en: 'JEONGEUP', desc: "정읍역 · 정읍시청 · 정읍시외버스터미널 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['je_station', 'je_city'] },
  { id: 'iksan', ko: '익산', en: 'IKSAN', desc: "익산역 · 익산시청 · 원광대학교 · 익산 중앙시장 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['ik_station', 'ik_city'] },
  { id: 'namwon', ko: '남원', en: 'NAMWON', desc: "광한루원 · 남원시청 · 남원역 · 춘향테마파크 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['nw_tower', 'nw_station'] },
  { id: 'seongnam', ko: '성남 분당·판교', en: 'SEONGNAM', desc: "판교역 · 서현역 · 성남시청 · 모란시장 · 분당중앙공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['sn_pangyo', 'sn_seohyeon'] },
  { id: 'goyang', ko: '고양 일산', en: 'GOYANG', desc: "일산호수공원 · 정발산역 · 킨텍스 · 고양시청 일산동구청 · 라페스타 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gy2_lake', 'gy2_kintex'] },
  { id: 'yongin', ko: '용인', en: 'YONGIN', desc: "용인시청 · 용인공용버스터미널 · 용인중앙시장 · 명지대학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yi_city', 'yi_term'] },
  { id: 'ansan', ko: '안산', en: 'ANSAN', desc: "안산시청 · 중앙역 · 고잔역 · 안산문화광장 · 한양대 에리카 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['as_city', 'as_jungang'] },
  { id: 'uijeongbu', ko: '의정부', en: 'UIJEONGBU', desc: "의정부역 · 의정부시청 · 의정부제일시장 · 부대찌개거리 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['uj_station', 'uj_city'] },
  { id: 'dongtan', ko: '화성 동탄', en: 'DONGTAN', desc: "동탄역 · 동탄센트럴파크 · 메타폴리스 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['dt_station', 'dt_central'] },
  { id: 'chungju', ko: '충주', en: 'CHUNGJU', desc: "충주역 · 충주시청 · 충주공용버스터미널 · 탄금대 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['cj2_term', 'cj2_station'] },
  { id: 'asan', ko: '아산', en: 'ASAN', desc: "온양온천역 · 아산시청 · 온양온천시장 · 아산시외버스터미널 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['as2_station', 'as2_city'] },
  { id: 'seosan', ko: '서산', en: 'SEOSAN', desc: "서산시청 · 서산공용버스터미널 · 서산동부전통시장 · 서산중앙호수공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['ss_city', 'ss_term'] },
  { id: 'gongju', ko: '공주', en: 'GONGJU', desc: "공산성 · 공주시청 · 무령왕릉 · 국립공주박물관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gj2_fort', 'gj2_city'] },
  { id: 'gimcheon', ko: '김천', en: 'GIMCHEON', desc: "김천역 · 김천시청 · 김천공용버스터미널 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gc_station', 'gc_city'] },
  { id: 'geoje', ko: '거제', en: 'GEOJE', desc: "거제시청 · 고현버스터미널 · 거제포로수용소유적공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gj3_term', 'gj3_city'] },
  { id: 'tongyeong', ko: '통영', en: 'TONGYEONG', desc: "강구안 · 통영시청 · 동피랑 벽화마을 · 통영중앙시장 · 통영대교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['ty_port', 'ty_city'] },
  { id: 'yangsan', ko: '양산', en: 'YANGSAN', desc: "양산시청 · 양산역 · 양산부산대병원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['ys2_city', 'ys2_station'] },
  { id: 'donghae', ko: '동해', en: 'DONGHAE', desc: "동해역 · 동해시청 · 묵호항 · 묵호역 · 천곡황금박쥐동굴 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['dh_city', 'dh_station'] },
  { id: 'gokseong', ko: '곡성', en: 'GOKSEONG', desc: "곡성군청 · 곡성역 · 기차마을 전통시장 · 곡성사랑병원 · 곡성체육공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gokseong_a', 'gokseong_b'] },
  { id: 'gurye', ko: '구례', en: 'GURYE', desc: "구례군청 · 구례버스터미널 · 구례병원 · 구례 둔치 공원 · 구례북초등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gurye_a', 'gurye_b'] },
  { id: 'goheung', ko: '고흥', en: 'GOHEUNG', desc: "고흥군청 · 윤호21병원 · 존심당 역사문화공원 · 고흥종합문화회관 · 고흥동초등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['goheung_a', 'goheung_b'] },
  { id: 'boseong', ko: '보성', en: 'BOSEONG', desc: "보성군청 · 보성역 · 보성공용터미널 · 보성아산병원 · 보성 생태공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['boseong_a', 'boseong_b'] },
  { id: 'jangheung', ko: '장흥', en: 'JANGHEUNG', desc: "장흥군청 · 전남장흥역 · 장흥시외버스터미널 · 전통순두부장흥시장 · 장흥문화예술회관 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['jangheung_a', 'jangheung_b'] },
  { id: 'gangjin', ko: '강진', en: 'GANGJIN', desc: "강진군청 · 강진역 · 강진천변생태호수공원 · 강진종합운동장 · 강진중앙초등학교 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gangjin_a', 'gangjin_b'] },
  { id: 'haenam', ko: '해남', en: 'HAENAM', desc: "해남군청 · 해남종합버스터미널 · 해남읍 5일 시장 · 해남종합병원 · 서림공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['haenam_a', 'haenam_b'] },
  { id: 'yeongam', ko: '영암', en: 'YEONGAM', desc: "영암군청 · 영암터미널 · 김병원 · 영암종합운동장 · 영암중학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yeongam_a', 'yeongam_b'] },
  { id: 'muaneup', ko: '무안읍', en: 'MUAN-EUP', desc: "무안군청 · 무안터미널 · 무안종합병원 · 불무공원 · 무안공공도서관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['muaneup_a', 'muaneup_b'] },
  { id: 'hampyeong', ko: '함평', en: 'HAMPYEONG', desc: "함평군청 · 함평 터미널 · 화양근린공원 · 함평공설운동장 · 함평중학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['hampyeong_a', 'hampyeong_b'] },
  { id: 'yeonggwang', ko: '영광', en: 'YEONGGWANG', desc: "영광군청 · 영광터미널시장 · 영광종합병원 · 우산근린공원 · 영광공공도서관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yeonggwang_a', 'yeonggwang_b'] },
  { id: 'wando', ko: '완도', en: 'WANDO', desc: "완도군청 · 완도공용버스터미널 · 완도대성병원 · 해조류 해변공원 · 완도종합운동장 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['wando_a', 'wando_b'] },
  { id: 'jindo', ko: '진도', en: 'JINDO', desc: "진도군청 · 진도공용터미널 · 아리랑공원 · 진도향토문화회관 · 진도실업고등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['jindo_a', 'jindo_b'] },
  { id: 'wanju', ko: '완주', en: 'WANJU', desc: "완주군청 · 신월희망공원 · 용봉초등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['wanju_a', 'wanju_b'] },
  { id: 'gimje', ko: '김제', en: 'GIMJE', desc: "김제역 · 김제 터미널 · 활어도매시장 · 김제요양병원 · 성산공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gimje_a', 'gimje_b'] },
  { id: 'buan', ko: '부안', en: 'BUAN', desc: "부안군청 · 터미널약국 · 새만금 꽃시장 · 부안드림병원 · 매창공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['buan_a', 'buan_b'] },
  { id: 'gochang', ko: '고창', en: 'GOCHANG', desc: "고창군청 · 임시터미널 · 고창전통시장 · 유정요양병원 · 월곡공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gochang_a', 'gochang_b'] },
  { id: 'imsil', ko: '임실', en: 'IMSIL', desc: "임실군청 · 임실역 · 임실시외버스터미널 · 임실코아루아파트작은도서관 · 임실고등학교 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['imsil_a', 'imsil_b'] },
  { id: 'sunchang', ko: '순창', en: 'SUNCHANG', desc: "순창군청 · 순창터미널 · 순창요양병원 · 일품공원 · 순창군공설운동장 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['sunchang_a', 'sunchang_b'] },
  { id: 'jinan', ko: '진안', en: 'JINAN', desc: "진안군청 · 동부병원 · 미로공원 · 한국방송통신대학교 · 진안제일고등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['jinan_a', 'jinan_b'] },
  { id: 'muju', ko: '무주', en: 'MUJU', desc: "무주군청 · 반딧불시장 · 무주어린이공원 · 등나무 운동장 · 무주초등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['muju_a', 'muju_b'] },
  { id: 'jangsu', ko: '장수', en: 'JANGSU', desc: "장수군청 · 의암공원 · 장수중학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['jangsu_a', 'jangsu_b'] },
  { id: 'sacheon', ko: '사천', en: 'SACHEON', desc: "사천시청 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['sacheon_a', 'sacheon_b'] },
  { id: 'miryang', ko: '밀양', en: 'MIRYANG', desc: "밀양시청 · 밀양시외버스터미널 · 밀양전통시장 · 제일병원 · 밀양아리랑대공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['miryang_a', 'miryang_b'] },
  { id: 'geochang', ko: '거창', en: 'GEOCHANG', desc: "거창군청 · 시외버스터미널 · 거창전통시장 · 서경병원 · 송림공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['geochang_a', 'geochang_b'] },
  { id: 'hamyang', ko: '함양', en: 'HAMYANG', desc: "함양군청 · 함양군내버스터미널 · 함양중앙시장 · 상림공원 · 함양문화예술회관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['hamyang_a', 'hamyang_b'] },
  { id: 'sancheong', ko: '산청', en: 'SANCHEONG', desc: "산청군청 · 산청시외버스터미널 · 산청군민근린 공원 · 산청공설운동장 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['sancheong_a', 'sancheong_b'] },
  { id: 'hadong', ko: '하동', en: 'HADONG', desc: "하동군청 · 하동역 · 하동병원 · 하동공원 · 하동도서관 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['hadong_a', 'hadong_b'] },
  { id: 'namhae', ko: '남해', en: 'NAMHAE', desc: "남해군청 · 남해시외버스터미널 · 허방의료재단남해병원 · 봉황산 나래숲 공원 · 남해도서관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['namhae_a', 'namhae_b'] },
  { id: 'goseonggn', ko: '경남 고성', en: 'GOSEONG (GN)', desc: "고성군청 · GS칼텍스 터미널 주유소 · 고성가축시장 · 고성남산공원 · 고성박물관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['goseonggn_a', 'goseonggn_b'] },
  { id: 'haman', ko: '함안', en: 'HAMAN', desc: "함안군청 · 함주공원 · 함안박물관 · 함안가야초등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['haman_a', 'haman_b'] },
  { id: 'changnyeong', ko: '창녕', en: 'CHANGNYEONG', desc: "창녕군청 · 창녕시장 · 부산병원 · 술정석탑 공원 · 창녕도서관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['changnyeong_a', 'changnyeong_b'] },
  { id: 'hapcheon', ko: '합천', en: 'HAPCHEON', desc: "합천군청 · 합천고려병원 · 합천호국공원 · 합천군문화예술회관 · 남정초등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['hapcheon_a', 'hapcheon_b'] },
  { id: 'uiryeong', ko: '의령', en: 'UIRYEONG', desc: "의령군청 · 의령시외버스터미널 · 주수의과병원 · 의령국민체육센터 공원 · 의령도서관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['uiryeong_a', 'uiryeong_b'] },
  { id: 'yeongju', ko: '영주', en: 'YEONGJU', desc: "영주시청 · 영주역 · 영주종합터미널 · 중앙시장 · 인애가장수한방병원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yeongju_a', 'yeongju_b'] },
  { id: 'yeongcheon', ko: '영천', en: 'YEONGCHEON', desc: "영천시청 · 영천역 · 터미널회집 · 옷병원 · 중앙공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yeongcheon_a', 'yeongcheon_b'] },
  { id: 'sangju', ko: '상주', en: 'SANGJU', desc: "상주시청 · 상주역 · 상주터미널 · 상주 성모병원 · 왕산공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['sangju_a', 'sangju_b'] },
  { id: 'mungyeong', ko: '문경', en: 'MUNGYEONG', desc: "문경시청 · 점촌역 · 점촌시외버스터미널 · 여중2공원 · 한국방송통신대학교 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['mungyeong_a', 'mungyeong_b'] },
  { id: 'gyeongsan', ko: '경산', en: 'GYEONGSAN', desc: "경산시청 · 경산역 · 경산시장 · 서요양병원 · 남매근린공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gyeongsan_a', 'gyeongsan_b'] },
  { id: 'chilgok', ko: '칠곡 왜관', en: 'CHILGOK', desc: "칠곡군청 · 열쇠병원 · 호국공원 · 칠곡군립도서관 · 순심중고등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['chilgok_a', 'chilgok_b'] },
  { id: 'uiseong', ko: '의성', en: 'UISEONG', desc: "의성군청 · 의성전통시장 · 열쇠병원 · 의성종합운동장 · 의성여자중학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['uiseong_a', 'uiseong_b'] },
  { id: 'cheongsong', ko: '청송', en: 'CHEONGSONG', desc: "청송군청 · 청송터미널 · 약수공원 · 청송군민운동장 · 청송중고등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['cheongsong_a', 'cheongsong_b'] },
  { id: 'yeongyang', ko: '영양', en: 'YEONGYANG', desc: "영양군청 · 영양시장 · 영양공설운동장 · 영양중고등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yeongyang_a', 'yeongyang_b'] },
  { id: 'yeongdeok', ko: '영덕', en: 'YEONGDEOK', desc: "영덕군청 · 영덕역 · 영덕시외버스터미널 · 영덕시장 · 영덕효요양병원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yeongdeok_a', 'yeongdeok_b'] },
  { id: 'uljin', ko: '울진', en: 'ULJIN', desc: "울진군청 · 울진역 · 연호공원 · 울진공공도서관 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['uljin_a', 'uljin_b'] },
  { id: 'bonghwa', ko: '봉화', en: 'BONGHWA', desc: "봉화군청 · 봉화역 · 봉화구시장 · 봉화공설운동장 · 한국펫고등학교 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['bonghwa_a', 'bonghwa_b'] },
  { id: 'yecheon', ko: '예천', en: 'YECHEON', desc: "예천군청 · 예천역 · 예천시내버스터미널 · 남본시장 · 예천권병원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yecheon_a', 'yecheon_b'] },
  { id: 'seongju', ko: '성주', en: 'SEONGJU', desc: "성주군청 · 성주전통시장 · 근린공원 · 별동네작은도서관 · 성주중학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['seongju_a', 'seongju_b'] },
  { id: 'goryeong', ko: '고령', en: 'GORYEONG', desc: "고령군청 · 정수의과병원 · 고령군 생활체육공원 · 대가야박물관 · 고령고등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['goryeong_a', 'goryeong_b'] },
  { id: 'cheongdo', ko: '청도', en: 'CHEONGDO', desc: "청도군청 · 청도역 · 하나병원 · 송북리 공원 · 청도공설운동장 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['cheongdo_a', 'cheongdo_b'] },
  { id: 'gunwi', ko: '군위', en: 'GUNWI', desc: "군위군청 · 군위버스터미널앞 · 군위 생활체육공원 · 군위중고등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gunwi_a', 'gunwi_b'] },
  { id: 'jecheon', ko: '제천', en: 'JECHEON', desc: "제천시청 · 제천역 · 제천시외버스터미널 · 서부시장 · 제천노인병원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['jecheon_a', 'jecheon_b'] },
  { id: 'eumseong', ko: '음성', en: 'EUMSEONG', desc: "음성군청 · 음성역 · 음성버스터미널 · 어린이 교통공원 · 음성종합운동장 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['eumseong_a', 'eumseong_b'] },
  { id: 'jincheon', ko: '진천', en: 'JINCHEON', desc: "진천군청 · 진천종합터미널 · 읍내2리/진천종합시장 · 화랑공원 · 진천중학교 체육관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['jincheon_a', 'jincheon_b'] },
  { id: 'goesan', ko: '괴산', en: 'GOESAN', desc: "괴산군청 · 괴산시외버스터미널 · 알콜병원 · 괴산보훈공원 · 괴산청결고추박물관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['goesan_a', 'goesan_b'] },
  { id: 'jeungpyeong', ko: '증평', en: 'JEUNGPYEONG', desc: "증평군청 · 증평역 · 증평병원 · 한물공원 · 증평교육도서관 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['jeungpyeong_a', 'jeungpyeong_b'] },
  { id: 'boeun', ko: '보은', en: 'BOEUN', desc: "보은군청 · 보은버스공용터미널 · 삼산공원 · 보은중학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['boeun_a', 'boeun_b'] },
  { id: 'okcheon', ko: '옥천', en: 'OKCHEON', desc: "옥천군청 · 옥천역 · 옥천시외버스터미널 · 도매시장 · 옥천성모병원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['okcheon_a', 'okcheon_b'] },
  { id: 'yeongdong', ko: '영동', en: 'YEONGDONG', desc: "영동군청 · 조윤의료재단 영동병원 · 용두산 공원 · 영신중학교 운동장 · 영동미래고등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yeongdong_a', 'yeongdong_b'] },
  { id: 'danyang', ko: '단양', en: 'DANYANG', desc: "단양군청 · 단양역 · 단양시외버스공용터미널 · 단양생태체육공원 · 단양도서관 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['danyang_a', 'danyang_b'] },
  { id: 'nonsan', ko: '논산', en: 'NONSAN', desc: "논산시청 · 논산역 · 논산 시외버스터미널 · 화지시장 · 백제종합병원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['nonsan_a', 'nonsan_b'] },
  { id: 'boryeong', ko: '보령', en: 'BORYEONG', desc: "보령시청 · 대천역 · 벼룩시장 · 보령요양병원 · 코아루어린이공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['boryeong_a', 'boryeong_b'] },
  { id: 'dangjin', ko: '당진', en: 'DANGJIN', desc: "당진시청 · 구터미널 · 채송공원 · 당진도서관 · 대덕초등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['dangjin_a', 'dangjin_b'] },
  { id: 'hongseong', ko: '홍성', en: 'HONGSEONG', desc: "홍성군청 · 홍성역 · 홍성종합터미널 · 홍성보령예산 벼룩시장 · 홍성한국병원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['hongseong_a', 'hongseong_b'] },
  { id: 'yesan', ko: '예산', en: 'YESAN', desc: "예산군청 · 예산역 · 터미널사거리 · 예산상설시장 · 무한천체육공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yesan_a', 'yesan_b'] },
  { id: 'taean', ko: '태안', en: 'TAEAN', desc: "태안군청 · 태안공영버스터미널 · 태안동부전통시장 · 햇살마을 공원 · 태안도서관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['taean_a', 'taean_b'] },
  { id: 'seocheon', ko: '서천', en: 'SEOCHEON', desc: "서천군청 · 서천역 · 서천군 시외버스 터미널 · 서천특화시장 · 서해병원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['seocheon_a', 'seocheon_b'] },
  { id: 'buyeo', ko: '부여', en: 'BUYEO', desc: "부여군청 · 부여시외버스터미널 · 건양대학교 부여병원 · 서동공원 · 정림사지박물관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['buyeo_a', 'buyeo_b'] },
  { id: 'cheongyang', ko: '청양', en: 'CHEONGYANG', desc: "청양군청 · 청양터미널갤러리 · 청양특화시장 · 우산공원 · 청양문화예술회관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['cheongyang_a', 'cheongyang_b'] },
  { id: 'geumsan', ko: '금산', en: 'GEUMSAN', desc: "금산군청 · 금산터미널 · 금산시장 · 새금산병원 · 당골공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['geumsan_a', 'geumsan_b'] },
  { id: 'gyeryong', ko: '계룡', en: 'GYERYONG', desc: "계룡시청 · 계룡역 · 엄사근린공원 · 엄사초등학교 운동장 · 금암초등학교 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gyeryong_a', 'gyeryong_b'] },
  { id: 'samcheok', ko: '삼척', en: 'SAMCHEOK', desc: "삼척시청 · 삼척역 · 삼척고속버스터미널 · 삼척병원 · 삼척음악공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['samcheok_a', 'samcheok_b'] },
  { id: 'taebaek', ko: '태백', en: 'TAEBAEK', desc: "태백시청 · 태백역 · 과일도매시장 · 신태백병원 · 문화예술회관공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['taebaek_a', 'taebaek_b'] },
  { id: 'hongcheon', ko: '홍천', en: 'HONGCHEON', desc: "홍천군청 · 홍천터미널 · 책시장 · 홍천아산병원 · 샘터골공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['hongcheon_a', 'hongcheon_b'] },
  { id: 'hoengseong', ko: '횡성', en: 'HOENGSEONG', desc: "횡성군청 · 횡성역 · 횡성 시외버스 터미널 · 대성병원 · 횡성문화체육공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['hoengseong_a', 'hoengseong_b'] },
  { id: 'yeongwol', ko: '영월', en: 'YEONGWOL', desc: "영월군청 · 영월역 · 동강둔치공원 · 영월문화예술회관 · 영월중고등학교 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yeongwol_a', 'yeongwol_b'] },
  { id: 'pyeongchang', ko: '평창', en: 'PYEONGCHANG', desc: "평창군청 · 평창버스터미널 · 알콜전문병원 · 평창바위공원 · 평창종합운동장 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['pyeongchang_a', 'pyeongchang_b'] },
  { id: 'jeongseon', ko: '정선', en: 'JEONGSEON', desc: "정선군청 · 정선역 · 정선공영버스터미널 · 아라리 공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['jeongseon_a', 'jeongseon_b'] },
  { id: 'cheorwon', ko: '철원', en: 'CHEORWON', desc: "철원군청 · 신철원터미널 · 길병원 · 군탄공원 · 철원종합운동장 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['cheorwon_a', 'cheorwon_b'] },
  { id: 'hwacheon', ko: '화천', en: 'HWACHEON', desc: "화천군청 · 물레방아공원 · 화천박물관 · 용암초등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['hwacheon_a', 'hwacheon_b'] },
  { id: 'yanggu', ko: '양구', en: 'YANGGU', desc: "양구군청 · 양구중앙시장 · 박수근공원 · 양구종합운동장 · 양구고등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yanggu_a', 'yanggu_b'] },
  { id: 'inje', ko: '인제', en: 'INJE', desc: "인제군청 · 인제시외버스터미널 · 인제산촌민속박물관 · 인제중학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['inje_a', 'inje_b'] },
  { id: 'goseonggw', ko: '강원 고성', en: 'GOSEONG (GW)', desc: "고성군청 · 간성터미널 · 고성종합운동장 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['goseonggw_a', 'goseonggw_b'] },
  { id: 'yangyang', ko: '양양', en: 'YANGYANG', desc: "양양군청 · 양양종합여객터미널 · 양양공설운동장 · 양양여자고등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yangyang_a', 'yangyang_b'] },
  { id: 'bucheon', ko: '부천', en: 'BUCHEON', desc: "부천시청역 · 부천종합운동장역 · 신흥시장 · 여강재활병원 · 계남공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['bucheon_a', 'bucheon_b'] },
  { id: 'anyang', ko: '안양', en: 'ANYANG', desc: "안양시청 · 안양역 · 양재화물터미널 · 농수산물시장 · 평촌중앙병원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['anyang_a', 'anyang_b'] },
  { id: 'gwangmyeong', ko: '광명', en: 'GWANGMYEONG', desc: "광명시청 · 광명시장 · 광명성애병원 · 현충근린공원 · 개봉도서관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gwangmyeong_a', 'gwangmyeong_b'] },
  { id: 'siheung', ko: '시흥', en: 'SIHEUNG', desc: "시흥시청 · 시흥능곡역 · 문구시장 · 소공원 · 능곡도서관 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['siheung_a', 'siheung_b'] },
  { id: 'gunpo', ko: '군포', en: 'GUNPO', desc: "천경콘테이너터미널 · 사랑요양병원 · 샛터말 어린이공원 · 한세대학교 · 오금초등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gunpo_a', 'gunpo_b'] },
  { id: 'hanam', ko: '하남', en: 'HANAM', desc: "하남시청 · 한진 하남 터미널 · 신장전통재래시장 · 유나이티드병원 · 한마음공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['hanam_a', 'hanam_b'] },
  { id: 'guri', ko: '구리', en: 'GURI', desc: "구리시청 · 양원역 · 구리남양주가평양평벼룩시장 · 동부제일병원 · 망우역사문화공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['guri_a', 'guri_b'] },
  { id: 'namyangju', ko: '남양주', en: 'NAMYANGJU', desc: "남양주시청 · 금곡역 · 부동산시장 · 알콜병원 · 평내2호공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['namyangju_a', 'namyangju_b'] },
  { id: 'paju', ko: '파주', en: 'PAJU', desc: "파주시청 · 금촌역 · 봉일천시장 · 경기도립의료원 파주병원 · 학령산산림공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['paju_a', 'paju_b'] },
  { id: 'gimpocity', ko: '김포 시내', en: 'GIMPO CITY', desc: "김포시청 · 걸포북변역 · 구터미널 · 족발 야시장 · 수병원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gimpocity_a', 'gimpocity_b'] },
  { id: 'yangju', ko: '양주', en: 'YANGJU', desc: "양주시청 · 양주탈박물관 · 유양초등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yangju_a', 'yangju_b'] },
  { id: 'dongducheon', ko: '동두천', en: 'DONGDUCHEON', desc: "동두천시청 · 구)버스터미널 · 큰시장 · 늘푸른요양병원 · 어울림 공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['dongducheon_a', 'dongducheon_b'] },
  { id: 'pocheon', ko: '포천', en: 'POCHEON', desc: "포천시청 · 포천공영버스터미널 · 경기도의료원 포천병원 · 포천운동장 수변공원 · 중앙도서관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['pocheon_a', 'pocheon_b'] },
  { id: 'gapyeong', ko: '가평', en: 'GAPYEONG', desc: "가평역 · 가평터미널 · 벼룩시장 · 가평생활체육공원 · 가평중학교운동장 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gapyeong_a', 'gapyeong_b'] },
  { id: 'yangpyeong', ko: '양평', en: 'YANGPYEONG', desc: "양평군청 · 오빈역 · 양평터미널부대찌개 · 양평물맑은시장 · 양평병원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yangpyeong_a', 'yangpyeong_b'] },
  { id: 'yeoju', ko: '여주', en: 'YEOJU', desc: "여주역 · 여주종합터미널 · 제일시장 · 세종여주병원 · 여주근린공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yeoju_a', 'yeoju_b'] },
  { id: 'icheon', ko: '이천', en: 'ICHEON', desc: "이천시청 · 이천역 · 이천터미널 · 이천광주여주벼룩시장 · 바른병원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['icheon_a', 'icheon_b'] },
  { id: 'gwangjugg', ko: '경기 광주', en: 'GWANGJU (GG)', desc: "광주시청 · 광주종합터미널 · 어시장 · 더플러스병원 · 송정지구7호소공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gwangjugg_a', 'gwangjugg_b'] },
  { id: 'anseong', ko: '안성', en: 'ANSEONG', desc: "안성시청 · 안성종합버스터미널 · 안성벼룩시장 · 한마음메딕스요양병원 · 돌우물공원 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['anseong_a', 'anseong_b'] },
  { id: 'osan', ko: '오산', en: 'OSAN', desc: "오산시청 · 오산역 · 오산오색시장 · 오산한국병원 · 근린공원 — 실제 지도 (기차 · 고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['osan_a', 'osan_b'] },
  { id: 'yeoncheon', ko: '연천', en: 'YEONCHEON', desc: "연천군청 · 연천공영버스터미널 · 연천공설운동장 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['yeoncheon_a', 'yeoncheon_b'] },
  { id: 'ganghwa', ko: '강화', en: 'GANGHWA', desc: "강화군청 · 강화터미널 · 강화병원 · 강화산성서문공원 · 강화도서관 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['ganghwa_a', 'ganghwa_b'] },
  { id: 'gijang', ko: '부산 기장', en: 'GIJANG', desc: "기장군청 · 기장시장 · 평거요양병원 · 동해공원 · 기장고등학교 — 실제 지도 (고속버스로 와요, 처음 갈 때 지도를 받아요)", spawns: ['gijang_a', 'gijang_b'] },
  { id: 'buk', ko: '북구', en: 'BUK-GU', desc: '광주역 · 전남대 · 영산강 · 광주호', spawns: ['gjstation', 'bridge', 'coast'] },
  { id: 'gwangsan', ko: '광산구', en: 'GWANGSAN-GU', desc: '광주송정역 · 광주공항 · 첨단 · 하남산단 · 호남고속도로', spawns: ['station', 'airport', 'chumdan', 'industrial', 'highway', 'country'] },
];

export const GAME_VERSION = 1;

// 🛠️ 처음부터 설계한 버스: 기본 틀(차종) 위에 차체 · 동력을 덮어써서 새 사양을 만들어요 (같은 설계는 다시 계산하지 않음)
const BODY_CACHE = new Map();
export const BODY_STYLES = [['hb', '둥근 앞 (시내버스)'], ['nd', '검은 띠 앞 (수입형)'], ['km', '각진 앞'], ['country', '마을버스 (작은 문 하나)']];
export const BODY_POWER = [['diesel', '디젤', '부릉부릉 엔진 소리'], ['cng', 'CNG', '조용한 가스 엔진'], ['ev', '전기', '윙~ 조용하고 힘이 좋아요'], ['h2', '수소', '전기 + 수소 탱크']];
export const BODY_FLOOR = [['low', '저상 (계단 없음)'], ['high', '일반 (계단 2~3개)'], ['coach', '고속형 (높은 바닥 · 앞문만)']];
export function designSpec(base, body) {
  if (!base || !body) return base;
  const key = base.id + JSON.stringify(body); let sp = BODY_CACHE.get(key); if (sp) return sp;
  const len = Math.max(6.5, Math.min(13, +body.len || base.len)), country = body.style === 'country';
  const pw = body.power || (base.ev ? (base.h2 ? 'h2' : 'ev') : base.cng ? 'cng' : 'diesel');
  const fl = body.floor || (base.low ? 'low' : 'high');
  const wid = Math.max(2.0, Math.min(2.55, +body.wid || (country ? 2.06 : base.wid)));
  const hei = body.dd ? 4.0 : Math.max(2.6, Math.min(3.6, +body.hei || base.hei));
  const wb = Math.max(3.6, Math.min(len - (country ? 2.6 : 4.6), len * (country ? 0.58 : 0.535)));
  const mass = Math.round(1100 * len * (body.dd ? 1.35 : 1) * (pw === 'ev' || pw === 'h2' ? 1.12 : 1));
  const hp = pw === 'ev' ? 330 : pw === 'h2' ? 245 : len < 9 ? 180 : pw === 'cng' ? 290 : 310;
  sp = { ...base, id: base.id + '~' + (BODY_CACHE.size + 1), name: body.name || base.name, style: body.style || base.style, len, wid, hei, wb, mass, hp,
    low: fl === 'low', coach: fl === 'coach', dd: !!body.dd, ev: pw === 'ev' || pw === 'h2', h2: pw === 'h2', cng: pw === 'cng',
    vmax: fl === 'coach' ? 110 : len < 9 ? 100 : 90, turnR: Math.max(6.5, len * 0.92), custom: true, cls: '내가 설계한 버스' };
  BODY_CACHE.set(key, sp); return sp;
}
export function designPrice(body) { if (!body) return 0; const pw = body.power || 'diesel'; return Math.round((60000000 + (+body.len || 11) * 18000000 + (pw === 'ev' ? 150000000 : pw === 'h2' ? 300000000 : pw === 'cng' ? 30000000 : 0) + (body.dd ? 200000000 : 0)) / 1e6) * 1e6; }
