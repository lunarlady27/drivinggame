// 기차역 · 공항 이동: 역/공항 앞에서 E → 표 사기 → 이동 장면 → 도착 도시에서 내려서 걷기
// 노선 · 시간 · 요금은 실제와 비슷하게 맞춘 게임용 값이에요.
import * as THREE from 'three';
import { GEO, mx, Merger } from './util.js';

const X = (lon) => -(lon - 126.885) * 91060, Z = (lat) => (lat - 35.155) * 110950;
export const HUBS = [
  { id: 'gj_songjeong', name: '광주송정역', city: '광주', kind: 'rail', reg: null, lat: 35.13784, lon: 126.79023, srt: true, ktx: true },
  { id: 'gj_airport', name: '광주공항', city: '광주', kind: 'air', reg: null, lat: 35.12639, lon: 126.80889, apron: [0.0016, 0.0012] },
  { id: 'se_suseo', name: '수서역', city: '서울', kind: 'rail', reg: 'seoul', lat: 37.4855, lon: 127.1040, srt: true },
  { id: 'se_yongsan', name: '용산역', city: '서울', kind: 'rail', reg: 'seoul', lat: 37.5299, lon: 126.9648, ktx: true },
  { id: 'se_seoul', name: '서울역', city: '서울', kind: 'rail', reg: 'seoul', lat: 37.5547, lon: 126.9707, ktx: true, arex: true },
  { id: 'dj_daejeon', name: '대전역', city: '대전', kind: 'rail', reg: 'daejeon', lat: 36.3326, lon: 127.4342, srt: true, ktx: true },
  { id: 'dg_dongdaegu', name: '동대구역', city: '대구', kind: 'rail', reg: 'daegu', lat: 35.8794, lon: 128.6286, srt: true, ktx: true },
  { id: 'bs_busan', name: '부산역', city: '부산', kind: 'rail', reg: 'busan', lat: 35.1151, lon: 129.0422, srt: true, ktx: true },
  { id: 'gp_gimpo', name: '김포공항', city: '서울 강서', kind: 'air', reg: 'gimpo', lat: 37.5622, lon: 126.8011, arex: true, apron: [0.0035, 0.002] },
  { id: 'gh_gimhae', name: '김해공항', city: '부산 강서', kind: 'air', reg: 'gimhae', lat: 35.1730, lon: 128.9475, apron: [0.0025, -0.002] },
  { id: 'jj_jeju', name: '제주공항', city: '제주', kind: 'air', reg: 'jeju', lat: 33.5070, lon: 126.4930, apron: [0.0028, -0.003] },
  { id: 'ulsan_hub', name: '태화강역', city: '울산', kind: 'rail', reg: 'ulsan', lat: 35.539, lon: 129.353, ktx: true, xbus: false },
  { id: 'changwon_hub', name: '창원중앙역', city: '창원', kind: 'rail', reg: 'changwon', lat: 35.243, lon: 128.696, ktx: true, xbus: false },
  { id: 'jeonju_hub', name: '전주역', city: '전주', kind: 'rail', reg: 'jeonju', lat: 35.85, lon: 127.161, ktx: true, xbus: false },
  { id: 'cheongju_hub', name: '청주고속버스터미널', city: '청주', kind: 'xbus', reg: 'cheongju', lat: 36.626, lon: 127.432, xbus: true },
  { id: 'suwon_hub', name: '수원역', city: '수원', kind: 'rail', reg: 'suwon', lat: 37.2659, lon: 127.0001, ktx: true, xbus: false },
  { id: 'pohang_hub', name: '포항역', city: '포항', kind: 'rail', reg: 'pohang', lat: 36.0716, lon: 129.342, ktx: true, xbus: false },
  { id: 'gangneung_hub', name: '강릉역', city: '강릉', kind: 'rail', reg: 'gangneung', lat: 37.764, lon: 128.899, ktx: true, xbus: false },
  { id: 'chuncheon_hub', name: '춘천역', city: '춘천', kind: 'rail', reg: 'chuncheon', lat: 37.8847, lon: 127.717, itx: true, xbus: false },
  { id: 'mokpo_hub', name: '목포역', city: '목포', kind: 'rail', reg: 'mokpo', lat: 34.791, lon: 126.387, ktx: true, xbus: false },
  { id: 'yeosu_hub', name: '여수엑스포역', city: '여수', kind: 'rail', reg: 'yeosu', lat: 34.753, lon: 127.748, ktx: true, xbus: false },
  { id: 'suncheon_hub', name: '순천역', city: '순천', kind: 'rail', reg: 'suncheon', lat: 34.946, lon: 127.503, ktx: true, xbus: false },
  { id: 'gyeongju_hub', name: '경주고속버스터미널', city: '경주', kind: 'xbus', reg: 'gyeongju', lat: 35.8385, lon: 129.2045, xbus: true },
  { id: 'gj_xbus', name: '광주 종합버스터미널 (광천)', city: '광주', kind: 'xbus', reg: null, lat: 35.1600, lon: 126.8790, xbus: false },
  { id: 'se_xbus', name: '서울고속버스터미널', city: '서울', kind: 'xbus', reg: 'seoul', lat: 37.5045, lon: 127.0050, xbus: false },
  { id: 'dj_xbus', name: '대전복합터미널', city: '대전', kind: 'xbus', reg: 'daejeon', lat: 36.3505, lon: 127.4375, xbus: false },
  { id: 'bs_xbus', name: '부산서부시외버스터미널 (사상)', city: '부산', kind: 'xbus', reg: 'busan', lat: 35.1645, lon: 128.9810, xbus: false },
  { id: 'ic_xbus', name: '인천종합터미널', city: '인천', kind: 'xbus', reg: 'incheon', lat: 37.4420, lon: 126.7010, xbus: false },
  { id: 'dg_xbus', name: '동대구 복합환승센터 (버스)', city: '대구', kind: 'xbus', reg: 'daegu', lat: 35.8775, lon: 128.6270, xbus: false },
  { id: 'sejong_hub', name: '세종터미널', city: '세종', kind: 'xbus', reg: 'sejong', lat: 36.487, lon: 127.258 },
  { id: 'cheonan_hub', name: '천안아산역', city: '천안', kind: 'rail', reg: 'cheonan', lat: 36.7945, lon: 127.1046, ktx: true },
  { id: 'wonju_hub', name: '원주종합버스터미널', city: '원주', kind: 'xbus', reg: 'wonju', lat: 37.3445, lon: 127.9295 },
  { id: 'andong_hub', name: '안동터미널', city: '안동', kind: 'xbus', reg: 'andong', lat: 36.565, lon: 128.7015 },
  { id: 'gunsan_hub', name: '군산고속버스터미널', city: '군산', kind: 'xbus', reg: 'gunsan', lat: 35.967, lon: 126.737 },
  { id: 'jinju_hub', name: '진주역', city: '진주', kind: 'rail', reg: 'jinju', lat: 35.152, lon: 128.119, ktx: true },
  { id: 'gumi_hub', name: '구미역', city: '구미', kind: 'rail', reg: 'gumi', lat: 36.129, lon: 128.331, ktx: true },
  { id: 'pyeongtaek_hub', name: '평택역', city: '평택', kind: 'rail', reg: 'pyeongtaek', lat: 36.991, lon: 127.085 },
  { id: 'sokcho_hub', name: '속초고속버스터미널', city: '속초', kind: 'xbus', reg: 'sokcho', lat: 38.19, lon: 128.601 },
  { id: 'naju_hub', name: '나주역', city: '나주', kind: 'rail', reg: 'naju', lat: 35.01435, lon: 126.71664, ktx: true, xbus: false },
  { id: 'damyang_hub', name: '담양공용버스터미널', city: '담양', kind: 'xbus', reg: 'damyang', lat: 35.3152, lon: 126.98396, xbus: true },
  { id: 'hwasun_hub', name: '화순시외버스터미널', city: '화순', kind: 'xbus', reg: 'hwasun', lat: 35.05578, lon: 126.98316, xbus: true },
  { id: 'jangseong_hub', name: '장성역', city: '장성', kind: 'rail', reg: 'jangseong', lat: 35.2995, lon: 126.7865, xbus: false },
  { id: 'gwangyang_hub', name: '중마버스터미널', city: '광양', kind: 'xbus', reg: 'gwangyang', lat: 34.93593, lon: 127.69906, xbus: true },
  { id: 'muan_hub', name: '전남도청 (남악)', city: '무안 남악', kind: 'xbus', reg: 'muan', lat: 34.8161, lon: 126.4629, xbus: true },
  { id: 'jeongeup_hub', name: '정읍역', city: '정읍', kind: 'rail', reg: 'jeongeup', lat: 35.5757, lon: 126.8437, ktx: true, xbus: false },
  { id: 'iksan_hub', name: '익산역', city: '익산', kind: 'rail', reg: 'iksan', lat: 35.94198, lon: 126.94806, ktx: true, xbus: false },
  { id: 'namwon_hub', name: '남원역', city: '남원', kind: 'rail', reg: 'namwon', lat: 35.4113, lon: 127.3615, ktx: true, xbus: false },
  { id: 'seongnam_hub', name: '성남종합버스터미널 (야탑)', city: '성남 분당·판교', kind: 'xbus', reg: 'seongnam', lat: 37.41167, lon: 127.12853, xbus: true },
  { id: 'goyang_hub', name: '고양종합터미널 (백석)', city: '고양 일산', kind: 'xbus', reg: 'goyang', lat: 37.64302, lon: 126.78997, xbus: true },
  { id: 'yongin_hub', name: '용인공용버스터미널', city: '용인', kind: 'xbus', reg: 'yongin', lat: 37.23369, lon: 127.20919, xbus: true },
  { id: 'ansan_hub', name: '안산종합버스터미널', city: '안산', kind: 'xbus', reg: 'ansan', lat: 37.31643, lon: 126.84687, xbus: true },
  { id: 'uijeongbu_hub', name: '의정부시외버스터미널', city: '의정부', kind: 'xbus', reg: 'uijeongbu', lat: 37.73113, lon: 127.05619, xbus: true },
  { id: 'dongtan_hub', name: '동탄역', city: '화성 동탄', kind: 'rail', reg: 'dongtan', lat: 37.19965, lon: 127.09605, ktx: true, xbus: false },
  { id: 'chungju_hub', name: '충주공용버스터미널', city: '충주', kind: 'xbus', reg: 'chungju', lat: 36.98062, lon: 127.91514, xbus: true },
  { id: 'asan_hub', name: '온양온천역', city: '아산', kind: 'rail', reg: 'asan', lat: 36.78154, lon: 127.00274, xbus: false },
  { id: 'seosan_hub', name: '서산공용버스터미널', city: '서산', kind: 'xbus', reg: 'seosan', lat: 36.78155, lon: 126.45849, xbus: true },
  { id: 'gongju_hub', name: '공주종합버스터미널', city: '공주', kind: 'xbus', reg: 'gongju', lat: 36.4687, lon: 127.13446, xbus: true },
  { id: 'gimcheon_hub', name: '김천역', city: '김천', kind: 'rail', reg: 'gimcheon', lat: 36.1245, lon: 128.1135, xbus: false },
  { id: 'geoje_hub', name: '고현버스터미널', city: '거제', kind: 'xbus', reg: 'geoje', lat: 34.89015, lon: 128.62474, xbus: true },
  { id: 'tongyeong_hub', name: '통영 강구안 (시외버스)', city: '통영', kind: 'xbus', reg: 'tongyeong', lat: 34.8425, lon: 128.4235, xbus: true },
  { id: 'yangsan_hub', name: '양산시외버스터미널', city: '양산', kind: 'xbus', reg: 'yangsan', lat: 35.33666, lon: 129.02715, xbus: true },
  { id: 'donghae_hub', name: '동해역', city: '동해', kind: 'rail', reg: 'donghae', lat: 37.49705, lon: 129.12297, ktx: true, xbus: false },
  { id: 'gokseong_hub', name: '곡성역', city: '곡성', kind: 'rail', reg: 'gokseong', lat: 35.28345, lon: 127.30446, ktx: true, xbus: false },
  { id: 'gurye_hub', name: '구례버스터미널', city: '구례', kind: 'xbus', reg: 'gurye', lat: 35.20668, lon: 127.46863, xbus: true },
  { id: 'goheung_hub', name: '고흥 시외버스 타는 곳', city: '고흥', kind: 'xbus', reg: 'goheung', lat: 34.6043, lon: 127.27567, xbus: true },
  { id: 'boseong_hub', name: '보성역', city: '보성', kind: 'rail', reg: 'boseong', lat: 34.76677, lon: 127.08214, xbus: false },
  { id: 'jangheung_hub', name: '전남장흥역', city: '장흥', kind: 'rail', reg: 'jangheung', lat: 34.66909, lon: 126.91106, xbus: false },
  { id: 'gangjin_hub', name: '강진역', city: '강진', kind: 'rail', reg: 'gangjin', lat: 34.62839, lon: 126.77229, xbus: false },
  { id: 'haenam_hub', name: '해남종합버스터미널', city: '해남', kind: 'xbus', reg: 'haenam', lat: 34.57063, lon: 126.60797, xbus: true },
  { id: 'yeongam_hub', name: '영암터미널', city: '영암', kind: 'xbus', reg: 'yeongam', lat: 34.79732, lon: 126.703, xbus: true },
  { id: 'muaneup_hub', name: '무안터미널', city: '무안읍', kind: 'xbus', reg: 'muaneup', lat: 34.98717, lon: 126.47762, xbus: true },
  { id: 'hampyeong_hub', name: '함평 터미널', city: '함평', kind: 'xbus', reg: 'hampyeong', lat: 35.06216, lon: 126.52345, xbus: true },
  { id: 'yeonggwang_hub', name: '영광터미널시장', city: '영광', kind: 'xbus', reg: 'yeonggwang', lat: 35.27493, lon: 126.50278, xbus: true },
  { id: 'wando_hub', name: '완도공용버스터미널', city: '완도', kind: 'xbus', reg: 'wando', lat: 34.31851, lon: 126.745, xbus: true },
  { id: 'jindo_hub', name: '진도공용터미널', city: '진도', kind: 'xbus', reg: 'jindo', lat: 34.47868, lon: 126.26291, xbus: true },
  { id: 'wanju_hub', name: '완주 시외버스 타는 곳', city: '완주', kind: 'xbus', reg: 'wanju', lat: 35.90456, lon: 127.16153, xbus: true },
  { id: 'gimje_hub', name: '김제역', city: '김제', kind: 'rail', reg: 'gimje', lat: 35.79316, lon: 126.90422, ktx: true, xbus: false },
  { id: 'buan_hub', name: '터미널약국', city: '부안', kind: 'xbus', reg: 'buan', lat: 35.72693, lon: 126.73608, xbus: true },
  { id: 'gochang_hub', name: '임시터미널', city: '고창', kind: 'xbus', reg: 'gochang', lat: 35.43809, lon: 126.69418, xbus: true },
  { id: 'imsil_hub', name: '임실역', city: '임실', kind: 'rail', reg: 'imsil', lat: 35.63319, lon: 127.2902, xbus: false },
  { id: 'sunchang_hub', name: '순창터미널', city: '순창', kind: 'xbus', reg: 'sunchang', lat: 35.37677, lon: 127.14123, xbus: true },
  { id: 'jinan_hub', name: '진안 시외버스 타는 곳', city: '진안', kind: 'xbus', reg: 'jinan', lat: 35.79166, lon: 127.42481, xbus: true },
  { id: 'muju_hub', name: '무주 시외버스 타는 곳', city: '무주', kind: 'xbus', reg: 'muju', lat: 36.00684, lon: 127.66077, xbus: true },
  { id: 'jangsu_hub', name: '장수 시외버스 타는 곳', city: '장수', kind: 'xbus', reg: 'jangsu', lat: 35.64726, lon: 127.52106, xbus: true },
  { id: 'sacheon_hub', name: '사천 시외버스 타는 곳', city: '사천', kind: 'xbus', reg: 'sacheon', lat: 35.00363, lon: 128.06453, xbus: true },
  { id: 'miryang_hub', name: '밀양시외버스터미널', city: '밀양', kind: 'xbus', reg: 'miryang', lat: 35.49872, lon: 128.7437, xbus: true },
  { id: 'geochang_hub', name: '시외버스터미널', city: '거창', kind: 'xbus', reg: 'geochang', lat: 35.68645, lon: 127.92256, xbus: true },
  { id: 'hamyang_hub', name: '함양군내버스터미널', city: '함양', kind: 'xbus', reg: 'hamyang', lat: 35.52142, lon: 127.73178, xbus: true },
  { id: 'sancheong_hub', name: '산청시외버스터미널', city: '산청', kind: 'xbus', reg: 'sancheong', lat: 35.41626, lon: 127.87879, xbus: true },
  { id: 'hadong_hub', name: '하동역', city: '하동', kind: 'rail', reg: 'hadong', lat: 35.06388, lon: 127.76161, xbus: false },
  { id: 'namhae_hub', name: '남해시외버스터미널', city: '남해', kind: 'xbus', reg: 'namhae', lat: 34.84159, lon: 127.89855, xbus: true },
  { id: 'goseonggn_hub', name: 'GS칼텍스 터미널 주유소', city: '경남 고성', kind: 'xbus', reg: 'goseonggn', lat: 34.9818, lon: 128.32785, xbus: true },
  { id: 'haman_hub', name: '함안 시외버스 타는 곳', city: '함안', kind: 'xbus', reg: 'haman', lat: 35.27248, lon: 128.40651, xbus: true },
  { id: 'changnyeong_hub', name: '창녕 시외버스 타는 곳', city: '창녕', kind: 'xbus', reg: 'changnyeong', lat: 35.54463, lon: 128.49218, xbus: true },
  { id: 'hapcheon_hub', name: '합천 시외버스 타는 곳', city: '합천', kind: 'xbus', reg: 'hapcheon', lat: 35.56667, lon: 128.16582, xbus: true },
  { id: 'uiryeong_hub', name: '의령시외버스터미널', city: '의령', kind: 'xbus', reg: 'uiryeong', lat: 35.32032, lon: 128.25254, xbus: true },
  { id: 'yeongju_hub', name: '영주역', city: '영주', kind: 'rail', reg: 'yeongju', lat: 36.81094, lon: 128.62558, ktx: true, xbus: false },
  { id: 'yeongcheon_hub', name: '영천역', city: '영천', kind: 'rail', reg: 'yeongcheon', lat: 35.95905, lon: 128.93889, xbus: false },
  { id: 'sangju_hub', name: '상주역', city: '상주', kind: 'rail', reg: 'sangju', lat: 36.41068, lon: 128.16456, xbus: false },
  { id: 'mungyeong_hub', name: '점촌역', city: '문경', kind: 'rail', reg: 'mungyeong', lat: 36.59622, lon: 128.20416, xbus: false },
  { id: 'gyeongsan_hub', name: '경산역', city: '경산', kind: 'rail', reg: 'gyeongsan', lat: 35.81931, lon: 128.72755, ktx: true, xbus: false },
  { id: 'chilgok_hub', name: '칠곡 왜관 시외버스 타는 곳', city: '칠곡 왜관', kind: 'xbus', reg: 'chilgok', lat: 35.99555, lon: 128.40158, xbus: true },
  { id: 'uiseong_hub', name: '의성 시외버스 타는 곳', city: '의성', kind: 'xbus', reg: 'uiseong', lat: 36.35271, lon: 128.6972, xbus: true },
  { id: 'cheongsong_hub', name: '청송터미널', city: '청송', kind: 'xbus', reg: 'cheongsong', lat: 36.4375, lon: 129.05098, xbus: true },
  { id: 'yeongyang_hub', name: '영양 시외버스 타는 곳', city: '영양', kind: 'xbus', reg: 'yeongyang', lat: 36.66674, lon: 129.11243, xbus: true },
  { id: 'yeongdeok_hub', name: '영덕역', city: '영덕', kind: 'rail', reg: 'yeongdeok', lat: 36.41025, lon: 129.37833, xbus: false },
  { id: 'uljin_hub', name: '울진역', city: '울진', kind: 'rail', reg: 'uljin', lat: 36.98174, lon: 129.39548, xbus: false },
  { id: 'bonghwa_hub', name: '봉화역', city: '봉화', kind: 'rail', reg: 'bonghwa', lat: 36.89149, lon: 128.72544, xbus: false },
  { id: 'yecheon_hub', name: '예천역', city: '예천', kind: 'rail', reg: 'yecheon', lat: 36.64731, lon: 128.44369, xbus: false },
  { id: 'seongju_hub', name: '성주 시외버스 타는 곳', city: '성주', kind: 'xbus', reg: 'seongju', lat: 35.91922, lon: 128.28307, xbus: true },
  { id: 'goryeong_hub', name: '고령 시외버스 타는 곳', city: '고령', kind: 'xbus', reg: 'goryeong', lat: 35.72609, lon: 128.26291, xbus: true },
  { id: 'cheongdo_hub', name: '청도역', city: '청도', kind: 'rail', reg: 'cheongdo', lat: 35.63986, lon: 128.74617, xbus: false },
  { id: 'gunwi_hub', name: '군위버스터미널앞', city: '군위', kind: 'xbus', reg: 'gunwi', lat: 36.23056, lon: 128.56935, xbus: true },
  { id: 'jecheon_hub', name: '제천역', city: '제천', kind: 'rail', reg: 'jecheon', lat: 37.12707, lon: 128.20596, ktx: true, xbus: false },
  { id: 'eumseong_hub', name: '음성역', city: '음성', kind: 'rail', reg: 'eumseong', lat: 36.92571, lon: 127.70395, xbus: false },
  { id: 'jincheon_hub', name: '진천종합터미널', city: '진천', kind: 'xbus', reg: 'jincheon', lat: 36.85974, lon: 127.43878, xbus: true },
  { id: 'goesan_hub', name: '괴산시외버스터미널', city: '괴산', kind: 'xbus', reg: 'goesan', lat: 36.80852, lon: 127.7946, xbus: true },
  { id: 'jeungpyeong_hub', name: '증평역', city: '증평', kind: 'rail', reg: 'jeungpyeong', lat: 36.77805, lon: 127.58397, xbus: false },
  { id: 'boeun_hub', name: '보은버스공용터미널', city: '보은', kind: 'xbus', reg: 'boeun', lat: 36.48327, lon: 127.72178, xbus: true },
  { id: 'okcheon_hub', name: '옥천역', city: '옥천', kind: 'rail', reg: 'okcheon', lat: 36.29775, lon: 127.56535, xbus: false },
  { id: 'yeongdong_hub', name: '영동 시외버스 타는 곳', city: '영동', kind: 'xbus', reg: 'yeongdong', lat: 36.17502, lon: 127.78333, xbus: true },
  { id: 'danyang_hub', name: '단양역', city: '단양', kind: 'rail', reg: 'danyang', lat: 36.9731, lon: 128.34404, xbus: false },
  { id: 'nonsan_hub', name: '논산역', city: '논산', kind: 'rail', reg: 'nonsan', lat: 36.20691, lon: 127.09285, ktx: true, xbus: false },
  { id: 'boryeong_hub', name: '대천역', city: '보령', kind: 'rail', reg: 'boryeong', lat: 36.34173, lon: 126.58645, xbus: false },
  { id: 'dangjin_hub', name: '구터미널', city: '당진', kind: 'xbus', reg: 'dangjin', lat: 36.89398, lon: 126.63082, xbus: true },
  { id: 'hongseong_hub', name: '홍성역', city: '홍성', kind: 'rail', reg: 'hongseong', lat: 36.59934, lon: 126.68121, xbus: false },
  { id: 'yesan_hub', name: '예산역', city: '예산', kind: 'rail', reg: 'yesan', lat: 36.68712, lon: 126.82847, xbus: false },
  { id: 'taean_hub', name: '태안공영버스터미널', city: '태안', kind: 'xbus', reg: 'taean', lat: 36.74762, lon: 126.30292, xbus: true },
  { id: 'seocheon_hub', name: '서천역', city: '서천', kind: 'rail', reg: 'seocheon', lat: 36.08219, lon: 126.70847, xbus: false },
  { id: 'buyeo_hub', name: '부여시외버스터미널', city: '부여', kind: 'xbus', reg: 'buyeo', lat: 36.28026, lon: 126.91011, xbus: true },
  { id: 'cheongyang_hub', name: '청양터미널갤러리', city: '청양', kind: 'xbus', reg: 'cheongyang', lat: 36.4523, lon: 126.80336, xbus: true },
  { id: 'geumsan_hub', name: '금산터미널', city: '금산', kind: 'xbus', reg: 'geumsan', lat: 36.10535, lon: 127.49079, xbus: true },
  { id: 'gyeryong_hub', name: '계룡역', city: '계룡', kind: 'rail', reg: 'gyeryong', lat: 36.27241, lon: 127.26653, ktx: true, xbus: false },
  { id: 'samcheok_hub', name: '삼척역', city: '삼척', kind: 'rail', reg: 'samcheok', lat: 37.42983, lon: 129.17878, xbus: false },
  { id: 'taebaek_hub', name: '태백역', city: '태백', kind: 'rail', reg: 'taebaek', lat: 37.17591, lon: 128.984, xbus: false },
  { id: 'hongcheon_hub', name: '홍천터미널', city: '홍천', kind: 'xbus', reg: 'hongcheon', lat: 37.68892, lon: 127.87988, xbus: true },
  { id: 'hoengseong_hub', name: '횡성역', city: '횡성', kind: 'rail', reg: 'hoengseong', lat: 37.48281, lon: 128.01049, xbus: false },
  { id: 'yeongwol_hub', name: '영월역', city: '영월', kind: 'rail', reg: 'yeongwol', lat: 37.18208, lon: 128.48093, xbus: false },
  { id: 'pyeongchang_hub', name: '평창버스터미널', city: '평창', kind: 'xbus', reg: 'pyeongchang', lat: 37.36652, lon: 128.39344, xbus: true },
  { id: 'jeongseon_hub', name: '정선역', city: '정선', kind: 'rail', reg: 'jeongseon', lat: 37.38795, lon: 128.67263, xbus: false },
  { id: 'cheorwon_hub', name: '신철원터미널', city: '철원', kind: 'xbus', reg: 'cheorwon', lat: 38.14542, lon: 127.30812, xbus: true },
  { id: 'hwacheon_hub', name: '화천 시외버스 타는 곳', city: '화천', kind: 'xbus', reg: 'hwacheon', lat: 38.10622, lon: 127.70823, xbus: true },
  { id: 'yanggu_hub', name: '양구 시외버스 타는 곳', city: '양구', kind: 'xbus', reg: 'yanggu', lat: 38.10998, lon: 127.98995, xbus: true },
  { id: 'inje_hub', name: '인제시외버스터미널', city: '인제', kind: 'xbus', reg: 'inje', lat: 38.0659, lon: 128.17496, xbus: true },
  { id: 'goseonggw_hub', name: '간성터미널', city: '강원 고성', kind: 'xbus', reg: 'goseonggw', lat: 38.37918, lon: 128.47251, xbus: true },
  { id: 'yangyang_hub', name: '양양종합여객터미널', city: '양양', kind: 'xbus', reg: 'yangyang', lat: 38.08504, lon: 128.63006, xbus: true },
  { id: 'bucheon_hub', name: '부천 시외버스 타는 곳 (부천종합운동장역 앞)', city: '부천', kind: 'xbus', reg: 'bucheon', lat: 37.50584, lon: 126.79746, xbus: true },
  { id: 'anyang_hub', name: '안양역', city: '안양', kind: 'rail', reg: 'anyang', lat: 37.40163, lon: 126.92288, xbus: false },
  { id: 'gwangmyeong_hub', name: '광명 시외버스 타는 곳', city: '광명', kind: 'xbus', reg: 'gwangmyeong', lat: 37.47856, lon: 126.86464, xbus: true },
  { id: 'siheung_hub', name: '시흥 시외버스 타는 곳 (시흥능곡역 앞)', city: '시흥', kind: 'xbus', reg: 'siheung', lat: 37.37008, lon: 126.80875, xbus: true },
  { id: 'gunpo_hub', name: '천경콘테이너터미널', city: '군포', kind: 'xbus', reg: 'gunpo', lat: 37.33611, lon: 126.95398, xbus: true },
  { id: 'hanam_hub', name: '한진 하남 터미널', city: '하남', kind: 'xbus', reg: 'hanam', lat: 37.54852, lon: 127.20291, xbus: true },
  { id: 'guri_hub', name: '구리 시외버스 타는 곳 (양원역 앞)', city: '구리', kind: 'xbus', reg: 'guri', lat: 37.60658, lon: 127.10793, xbus: true },
  { id: 'namyangju_hub', name: '남양주 시외버스 타는 곳 (금곡역 앞)', city: '남양주', kind: 'xbus', reg: 'namyangju', lat: 37.63729, lon: 127.20744, xbus: true },
  { id: 'paju_hub', name: '파주 시외버스 타는 곳 (금촌역 앞)', city: '파주', kind: 'xbus', reg: 'paju', lat: 37.76623, lon: 126.77458, xbus: true },
  { id: 'gimpocity_hub', name: '김포 시내 시외버스 타는 곳 (걸포북변역 앞)', city: '김포 시내', kind: 'xbus', reg: 'gimpocity', lat: 37.63172, lon: 126.70564, xbus: true },
  { id: 'yangju_hub', name: '양주 시외버스 타는 곳', city: '양주', kind: 'xbus', reg: 'yangju', lat: 37.78533, lon: 127.0458, xbus: true },
  { id: 'dongducheon_hub', name: '구)버스터미널', city: '동두천', kind: 'xbus', reg: 'dongducheon', lat: 37.90535, lon: 127.05407, xbus: true },
  { id: 'pocheon_hub', name: '포천공영버스터미널', city: '포천', kind: 'xbus', reg: 'pocheon', lat: 37.89733, lon: 127.20412, xbus: true },
  { id: 'gapyeong_hub', name: '가평역', city: '가평', kind: 'rail', reg: 'gapyeong', lat: 37.81452, lon: 127.51076, xbus: false },
  { id: 'yangpyeong_hub', name: '오빈역', city: '양평', kind: 'rail', reg: 'yangpyeong', lat: 37.50616, lon: 127.47389, xbus: false },
  { id: 'yeoju_hub', name: '여주 시외버스 타는 곳 (여주역 앞)', city: '여주', kind: 'xbus', reg: 'yeoju', lat: 37.28288, lon: 127.6286, xbus: true },
  { id: 'icheon_hub', name: '이천 시외버스 타는 곳 (이천역 앞)', city: '이천', kind: 'xbus', reg: 'icheon', lat: 37.26424, lon: 127.44222, xbus: true },
  { id: 'gwangjugg_hub', name: '광주종합터미널', city: '경기 광주', kind: 'xbus', reg: 'gwangjugg', lat: 37.40981, lon: 127.26138, xbus: true },
  { id: 'anseong_hub', name: '안성종합버스터미널', city: '안성', kind: 'xbus', reg: 'anseong', lat: 37.01233, lon: 127.29166, xbus: true },
  { id: 'osan_hub', name: '오산역', city: '오산', kind: 'rail', reg: 'osan', lat: 37.14556, lon: 127.06675, xbus: false },
  { id: 'yeoncheon_hub', name: '연천공영버스터미널', city: '연천', kind: 'xbus', reg: 'yeoncheon', lat: 38.10153, lon: 127.07851, xbus: true },
  { id: 'ganghwa_hub', name: '강화터미널', city: '강화', kind: 'xbus', reg: 'ganghwa', lat: 37.74001, lon: 126.48983, xbus: true },
  { id: 'gijang_hub', name: '부산 기장 시외버스 타는 곳', city: '부산 기장', kind: 'xbus', reg: 'gijang', lat: 35.24484, lon: 129.22075, xbus: true },
  { id: 'seogwipo_hub', name: '서귀포버스터미널', city: '서귀포', kind: 'xbus', reg: 'seogwipo', lat: 33.249, lon: 126.562, isl: 'jeju' },
  { id: 'jj_xbus', name: '제주버스터미널', city: '제주', kind: 'xbus', reg: 'jeju', lat: 33.4995, lon: 126.5150, isl: 'jeju' },
].map((h) => ({ ...h, x: X(h.lon), z: Z(h.lat) }));
const HB = Object.fromEntries(HUBS.map((h) => [h.id, h]));
const km = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) / 1000;

// 이 역/공항에서 갈 수 있는 곳
export function tripsFrom(h) {
  const out = [];
  const rail = (svc, b, speed, perKm, extra = 0) => {
    const d = km(h, b) * 1.25; const min = Math.round(d / speed * 60 + 8 + extra);
    out.push({ svc, to: b, min, fare: Math.round((d * perKm + 2600) / 100) * 100, kind: 'rail' });
  };
  if (h.kind === 'rail') {
    // KTX · SRT 노선(같은 노선 안에서만 바로 감) · 그 밖은 무궁화 · ITX (300km 안)
    const LINES = [
      ['gj_songjeong', 'mokpo_hub', 'se_yongsan', 'se_suseo', 'naju_hub', 'jeongeup_hub', 'iksan_hub', 'dongtan_hub'],
      ['se_yongsan', 'se_suseo', 'jeonju_hub', 'suncheon_hub', 'yeosu_hub', 'iksan_hub', 'namwon_hub', 'dongtan_hub'],
      ['se_seoul', 'se_suseo', 'cheonan_hub', 'dj_daejeon', 'gumi_hub', 'dg_dongdaegu', 'bs_busan', 'ulsan_hub', 'pohang_hub', 'dongtan_hub'],
      ['se_seoul', 'se_suseo', 'dg_dongdaegu', 'changwon_hub', 'jinju_hub'],
      ['se_seoul', 'gangneung_hub'],
      ['se_seoul', 'donghae_hub'],
    ];
    const SRT = new Set(['se_suseo', 'gj_songjeong', 'mokpo_hub', 'dj_daejeon', 'dg_dongdaegu', 'bs_busan', 'jeonju_hub', 'suncheon_hub', 'yeosu_hub', 'pohang_hub', 'changwon_hub', 'ulsan_hub', 'cheonan_hub', 'jinju_hub', 'naju_hub', 'jeongeup_hub', 'iksan_hub', 'namwon_hub', 'dongtan_hub']);
    for (const b of HUBS) {
      if (b === h || b.kind !== 'rail' || (h.reg === 'seoul' && b.reg === 'seoul')) continue;
      const same = LINES.some((L) => L.includes(h.id) && L.includes(b.id));
      let any = false;
      if (same && SRT.has(h.id) && SRT.has(b.id) && (h.id === 'se_suseo' || b.id === 'se_suseo' || h.reg !== 'seoul' && b.reg !== 'seoul')) { rail('SRT', b, 200, 108); any = true; }
      if (same && h.id !== 'se_suseo' && b.id !== 'se_suseo' && h.id !== 'dongtan_hub' && b.id !== 'dongtan_hub') { /* 동탄역은 SRT만 서요 */ rail('KTX', b, 195, 112, 4); any = true; }
      if (!any && km(h, b) < 300) { if (h.itx || b.itx) rail('ITX-청춘', b, 95, 70, 5); else rail('무궁화호', b, 78, 58, 10); }
    }
  }
  if (h.kind === 'xbus') {
    for (const b of HUBS) { if (b === h || b.kind !== 'xbus' || (b.isl || '') !== (h.isl || '')) continue; const d = km(h, b) * 1.18; out.push({ svc: h.isl ? '제주 급행버스' : '고속버스', to: b, min: Math.round(d / 82 * 60 + 15), fare: h.isl ? 4500 : Math.round((d * 92 + 3000) / 100) * 100, kind: 'xbus' }); }
  }
  if (h.arex) { const b = h.id === 'se_seoul' ? HB.gp_gimpo : HB.se_seoul; out.push({ svc: '공항철도', to: b, min: 22, fare: 1450, kind: 'metro' }); }
  if (h.kind === 'air') {
    const AIR = { gj_airport: ['gp_gimpo', 'jj_jeju'], gp_gimpo: ['gj_airport', 'jj_jeju', 'gh_gimhae'], gh_gimhae: ['gp_gimpo', 'jj_jeju'], jj_jeju: ['gp_gimpo', 'gj_airport', 'gh_gimhae'] };
    for (const id of AIR[h.id] || []) { const b = HB[id], d = km(h, b); out.push({ svc: '항공', to: b, min: Math.round(d / 520 * 60 + 25), fare: Math.round((d * 260 + 30000) / 1000) * 1000, kind: 'air' }); }
  }
  // 같은 목적지에 SRT · KTX 둘 다 있으면 둘 다 보여 줌 (시간 순)
  return out.sort((a, b) => a.min - b.min);
}
export function hubNear(x, z, r = 110) {
  let best = null, bd = r;
  for (const h of HUBS) { const d = Math.min(Math.hypot(h.x - x, h.z - z), h.curb ? Math.hypot(h.curb.x - x, h.curb.z - z) : 1e9); if (d < bd) { bd = d; best = h; } }
  return best;
}

// ===== 공항 꾸미기: 서 있는 여객기 · 관제탑 =====
function airliner(M, x, z, rot, livery) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const body = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.35, metalness: 0.2 });
  const tail = new THREE.MeshStandardMaterial({ color: livery, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1b2633, roughness: 0.2 });
  const eng = new THREE.MeshStandardMaterial({ color: 0xc9ced4, roughness: 0.3, metalness: 0.5 });
  let q = P(0, 0); M.add(GEO.cyl, body, mx(q[0], 3.4, q[1], Math.PI / 2, rot, 0, 1.9, 36, 1.9));
  q = P(0, 18.5); M.add(GEO.cyl, body, mx(q[0], 3.3, q[1], Math.PI / 2, rot, 0, 1.6, 2.5, 1.5));
  q = P(0, 19.6); M.add(GEO.box, glass, mx(q[0], 3.9, q[1], 0.3, rot, 0, 1.6, 0.5, 0.6));
  q = P(0, -19); M.add(GEO.cyl, body, mx(q[0], 3.8, q[1], Math.PI / 2, rot, 0, 1.2, 4, 1.0));
  q = P(0, -19.5); M.add(GEO.box, tail, mx(q[0], 7.6, q[1], -0.35, rot, 0, 0.3, 6.5, 4.2));
  for (const sd of [1, -1]) {
    q = P(sd * 9, -1); M.add(GEO.box, body, mx(q[0], 2.9, q[1], 0, rot + sd * 0.35, 0, 17, 0.35, 4.4));
    q = P(sd * 5.5, 1.5); M.add(GEO.cyl, eng, mx(q[0], 1.8, q[1], Math.PI / 2, rot, 0, 1.05, 3.6, 1.05));
    q = P(sd * 3.5, -19.5); M.add(GEO.box, body, mx(q[0], 4.0, q[1], 0, rot + sd * 0.3, 0, 6, 0.25, 2.2));
  }
  for (const [lx, lz] of [[0, 14], [2.6, -1], [-2.6, -1]]) { q = P(lx, lz); M.add(GEO.cyl8, eng, mx(q[0], 0.85, q[1], 0, 0, 0, 0.25, 1.7, 0.25)); }
  // 창문 줄
  for (const sd of [1, -1]) { q = P(sd * 1.88, 0); M.add(GEO.box, glass, mx(q[0], 3.85, q[1], 0, rot, 0, 0.04, 0.32, 30)); }
}
export function decorateAirport(scene, h) {
  if (!h.apron || h._decor) return; h._decor = true;
  const M = new Merger();
  const ax = h.x + X(h.lon + h.apron[1]) - X(h.lon), az = h.z + Z(h.lat + h.apron[0]) - Z(h.lat);
  const rot = Math.atan2(ax - h.x, az - h.z);
  const cols = [0x1f5fe0, 0xd9261c, 0x14a06b, 0xf2a20c];
  for (let i = 0; i < 3; i++) {
    const off = (i - 1) * 60, px = ax + Math.cos(rot) * off, pz = az - Math.sin(rot) * off;
    airliner(M, px, pz, rot + Math.PI, cols[(i + h.id.length) % cols.length]);
  }
  // 관제탑
  const tx = ax + Math.cos(rot) * 160, tz = az - Math.sin(rot) * 160;
  const conc = new THREE.MeshStandardMaterial({ color: 0xd8d9d6, roughness: 0.8 }), gl = new THREE.MeshStandardMaterial({ color: 0x2b4a63, roughness: 0.15, metalness: 0.4 });
  M.add(GEO.cyl, conc, mx(tx, 18, tz, 0, 0, 0, 2.2, 36, 2.2));
  M.add(GEO.cyl, gl, mx(tx, 38, tz, 0, 0, 0, 4.2, 4, 4.2));
  M.add(GEO.cyl, conc, mx(tx, 40.5, tz, 0, 0, 0, 4.6, 1, 4.6));
  M.build(scene);
}

// ===== 이동 장면 (기차 · 비행기) =====
export function playTrip(trip, from, onMid) {
  return new Promise((resolve) => {
    const el = document.createElement('div'); el.id = 'tripScene';
    el.innerHTML = `<canvas></canvas><div class="tp-info"><b>${trip.svc} · ${from.name} → ${trip.to.name}</b><span>${Math.floor(trip.min / 60) ? Math.floor(trip.min / 60) + '시간 ' : ''}${trip.min % 60}분 · ${trip.fare.toLocaleString()}원</span><i><em></em></i><small>도착지 지도를 준비하는 중...</small></div><button class="tp-skip">건너뛰기 ▶▶</button>`;
    document.body.appendChild(el);
    const cv = el.querySelector('canvas'), g = cv.getContext('2d'), bar = el.querySelector('em'), note = el.querySelector('small');
    const dpr = Math.min(2, devicePixelRatio || 1); let W = 0, H = 0;
    const rs = () => { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; };
    rs(); addEventListener('resize', rs);
    const air = trip.kind === 'air', DUR = 9, t0 = performance.now(); let ready = false, skip = false, done = false;
    Promise.resolve(onMid && onMid()).then(() => { ready = true; note.textContent = '도착 준비 완료'; }).catch(() => { ready = true; });
    el.querySelector('.tp-skip').onclick = () => { skip = true; };
    const hills = Array.from({ length: 40 }, (_, i) => ({ x: i / 40, h: 0.08 + Math.random() * 0.12 }));
    const clouds = Array.from({ length: 14 }, () => ({ x: Math.random(), y: Math.random() * 0.5, s: 0.5 + Math.random() }));
    const color = trip.svc === 'SRT' ? '#6b2c91' : trip.svc === 'KTX' ? '#1d4fa3' : trip.svc === '공항철도' ? '#0b8fd6' : trip.svc === '무궁화호' ? '#d9261c' : trip.svc === 'ITX-청춘' ? '#2a9d5c' : '#1f5fe0';
    function frame(now) {
      if (done) return;
      const T = (now - t0) / 1000, k = Math.min(1, T / DUR);
      bar.style.width = (k * 100) + '%';
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const hr = Math.sin(k * Math.PI);
      const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, air ? '#3d8fe0' : '#6fb3ec'); sky.addColorStop(1, air ? '#cfe8ff' : '#e8f4ff'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
      if (air) {
        const alt = Math.min(1, Math.min(k / 0.25, (1 - k) / 0.25));
        clouds.forEach((c) => { c.x -= 0.004 * c.s; if (c.x < -0.2) c.x += 1.4; const cy = H * (0.2 + c.y + alt * 0.25); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(c.x * W, cy, 90 * c.s, 26 * c.s, 0, 0, 7); g.fill(); });
        const gy = H * (0.72 + alt * 0.4); g.fillStyle = '#5c8a3a'; g.fillRect(0, gy, W, H); g.fillStyle = '#3f6b28'; hills.forEach((h0) => { h0.x -= 0.002 * (1 - alt * 0.8); if (h0.x < -0.05) h0.x += 1.05; g.beginPath(); g.arc(h0.x * W, gy, h0.h * H, Math.PI, 0); g.fill(); });
        // 비행기 (옆모습)
        const px = W * 0.5, py = H * (0.62 - alt * 0.2) + Math.sin(T * 2) * 3, pitch = k < 0.2 ? -0.12 : k > 0.82 ? 0.08 : 0;
        g.save(); g.translate(px, py); g.rotate(pitch); g.fillStyle = '#f4f6f8'; g.beginPath(); g.ellipse(0, 0, 170, 22, 0, 0, 7); g.fill();
        g.fillStyle = color; g.beginPath(); g.moveTo(-150, -8); g.lineTo(-185, -70); g.lineTo(-140, -70); g.lineTo(-100, -10); g.fill();
        g.fillStyle = '#c9ced4'; g.beginPath(); g.moveTo(-20, 6); g.lineTo(-70, 40); g.lineTo(-40, 40); g.lineTo(30, 8); g.fill(); g.fillRect(-35, 18, 46, 16);
        g.fillStyle = '#1b2633'; for (let i = -110; i < 120; i += 16) g.fillRect(i, -7, 8, 7); g.beginPath(); g.ellipse(150, -4, 14, 7, 0, 0, 7); g.fill();
        g.fillStyle = color; g.fillRect(-160, 6, 300, 5); g.restore();
      } else {
        // 산 · 들 · 전신주가 지나가는 창밖 + 고속열차
        g.fillStyle = '#8fb6a0'; g.beginPath(); g.moveTo(0, H * 0.55); for (let i = 0; i <= 20; i++) g.lineTo(i / 20 * W, H * (0.45 + 0.05 * Math.sin(i * 1.7 + T * 0.2))); g.lineTo(W, H); g.lineTo(0, H); g.fill();
        g.fillStyle = '#6a9a4a'; g.fillRect(0, H * 0.6, W, H * 0.4);
        g.fillStyle = '#4f7a35'; hills.forEach((h0) => { h0.x -= 0.006; if (h0.x < -0.05) h0.x += 1.05; g.beginPath(); g.arc(h0.x * W, H * 0.62, h0.h * H * 0.6, Math.PI, 0); g.fill(); });
        const off = (T * 900) % 240; g.fillStyle = '#5a5a5a'; if (trip.kind !== 'xbus') for (let x = -off; x < W; x += 240) { g.fillRect(x, H * 0.38, 6, H * 0.3); g.fillRect(x - 20, H * 0.4, 46, 4); }
        g.strokeStyle = '#333'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, H * 0.405); g.lineTo(W, H * 0.405); g.stroke();
        g.fillStyle = '#7a6e62'; g.fillRect(0, H * 0.8, W, H * 0.03); g.fillStyle = '#444'; for (let x = -((T * 1400) % 30); x < W; x += 30) g.fillRect(x, H * 0.83, 18, 6);
        if (trip.kind === 'xbus') {
          g.fillStyle = '#3a3d42'; g.fillRect(0, H * 0.78, W, H * 0.12); g.fillStyle = '#fff'; for (let x = -((T * 1400) % 80); x < W; x += 80) g.fillRect(x, H * 0.84, 40, 4);
          const by = H * 0.6 + Math.sin(T * 18) * 1, bx = W * 0.25, bw = W * 0.5, bh = H * 0.2;
          g.fillStyle = '#f4f6f8'; g.beginPath(); g.moveTo(bx, by + bh); g.lineTo(bx, by + 10); g.quadraticCurveTo(bx, by, bx + 14, by); g.lineTo(bx + bw - 30, by); g.quadraticCurveTo(bx + bw, by + 4, bx + bw, by + 40); g.lineTo(bx + bw, by + bh); g.fill();
          g.fillStyle = '#0f6b4a'; g.fillRect(bx, by + bh * 0.62, bw, bh * 0.12);
          g.fillStyle = '#1b2633'; g.fillRect(bx + 10, by + bh * 0.16, bw - 30, bh * 0.32);
          g.fillStyle = '#222'; for (const wx of [bx + bw * 0.18, bx + bw * 0.8]) { g.beginPath(); g.arc(wx, by + bh, 18, 0, 7); g.fill(); g.fillStyle = '#aaa'; g.beginPath(); g.arc(wx, by + bh, 8, 0, 7); g.fill(); g.fillStyle = '#222'; }
          g.fillStyle = '#fff'; g.font = '800 18px sans-serif'; g.fillText('고속버스', bx + 20, by + bh * 0.88);
        } else {
        // 열차 (앞쪽이 오른쪽)
        const ty = H * 0.66, bob = Math.sin(T * 30) * 0.8, len = W * 1.4, x0 = W * 0.88 - len;
        g.fillStyle = '#f2f4f6'; g.beginPath(); g.moveTo(x0, ty + bob); g.lineTo(W * 0.78, ty + bob); g.quadraticCurveTo(W * 0.92, ty + bob + 6, W * 0.95, ty + 70 + bob); g.lineTo(x0, ty + 70 + bob); g.fill();
        g.fillStyle = color; g.fillRect(x0, ty + 46 + bob, W * 0.94 - x0, 10);
        g.fillStyle = '#1b2633'; for (let x = W * 0.75; x > x0; x -= 46) g.fillRect(x - 30, ty + 16 + bob, 28, 18); g.beginPath(); g.moveTo(W * 0.82, ty + 12 + bob); g.lineTo(W * 0.9, ty + 22 + bob); g.lineTo(W * 0.82, ty + 28 + bob); g.fill();
        g.fillStyle = '#222'; for (let x = W * 0.86; x > x0; x -= 140) { g.beginPath(); g.arc(x, ty + 74 + bob, 9, 0, 7); g.arc(x - 40, ty + 74 + bob, 9, 0, 7); g.fill(); }
        }
      }
      void hr;
      if ((k >= 1 || skip) && ready) {
        done = true; el.classList.add('out'); removeEventListener('resize', rs);
        setTimeout(() => { el.remove(); }, 500); resolve(); return;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

// 역 · 공항 위 큰 안내판 (멀리서도 보이게)
export function hubSign(scene, h) {
  if (h._sign) return; h._sign = true;
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const g = c.getContext('2d');
  g.fillStyle = h.kind === 'air' ? '#0b5fa5' : h.kind === 'xbus' ? '#0f6b4a' : '#1d2a6b'; g.beginPath(); g.roundRect ? g.roundRect(4, 4, 504, 152, 26) : g.rect(4, 4, 504, 152); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.stroke();
  g.fillStyle = '#fff'; g.font = '900 62px sans-serif'; g.textAlign = 'center'; g.font = (h.name.length > 9 ? '900 40px' : '900 62px') + ' sans-serif'; g.fillText((h.kind === 'air' ? '✈ ' : h.kind === 'xbus' ? '🚌 ' : '🚄 ') + h.name, 256, 84);
  g.font = '700 30px sans-serif'; g.fillStyle = '#ffd23a';
  g.fillText(h.kind === 'air' ? '항공권 · 비행기 타기 (E)' : h.kind === 'xbus' ? '고속버스 타기 (E)' : ([h.srt ? 'SRT' : '', h.ktx ? 'KTX' : '', h.arex ? '공항철도' : ''].filter(Boolean).join(' · ') || '열차') + ' 타기 (E)', 256, 132);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, fog: false }));
  sp.scale.set(26, 8.1, 1); sp.position.set(h.x, 30, h.z); scene.add(sp);
  const pole = new THREE.Mesh(GEO.cyl8, new THREE.MeshStandardMaterial({ color: 0x777b80 })); pole.scale.set(0.4, 26, 0.4); pole.position.set(h.x, 13, h.z); scene.add(pole);
}
