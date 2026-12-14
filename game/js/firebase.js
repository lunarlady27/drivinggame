// Firebase 연결: 아이디·비밀번호 로그인, 계정 저장(다른 기기에서 이어 하기), 멀티플레이 방
// SDK는 필요할 때만 gstatic CDN에서 불러옴 (설정이 없으면 아무것도 안 함)
import { FIREBASE_CONFIG } from './fbconfig.js';
import { S, save, saveHooks, applyRemote, isLocalFresh } from './state.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
const DOMAIN = 'hanpan.game';
const UID_KEY = 'hanpan_fb_uid';
const imp = (u) => import(/* @vite-ignore */ u);

export const FB = { status: 'off', user: null, id: '', nick: '', err: '', admin: false, onChange: new Set() };
// 관리자: 주인 계정 하나만 (이메일은 그대로 넣지 않고 해시만 비교)
// 관리자: 주인 Gmail 계정, 또는 같은 이름 아이디(lunarlady27)로 가입한 계정 — 둘 다 해시로만 비교
const ADMIN_HS = ['2f16fb95edb45488f955030476aebda554011a1ae34cec2d1fd25236e4920f95', '4988c3dda6abbe582f1efe161801e41fc2546c2762d8893482f49e55afce990c'];
async function adminCheck(u) {
  if (!u || !u.email || !(crypto && crypto.subtle)) return false;
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('rk-admin:' + u.email.toLowerCase())); const h = [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); return ADMIN_HS.includes(h); } catch (e) { return false; }
}
// 이 기기에서 관리자 (Claude 앱 안처럼 로그인 서버에 못 닿는 곳에서도 관리자로) — 해시만 저장
const DEVK = 'rk_admdev';
let devAdm = (() => { try { return ADMIN_HS.includes(localStorage.getItem(DEVK)); } catch (e) { return false; } })();
export const isAdmin = () => !!(FB.user && FB.admin) || (devAdm && !(FB.user && !FB.admin));
export const deviceAdminOn = () => devAdm;
async function hashOf(id) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('rk-admin:' + id)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
// 관리자 아이디(비밀번호 아님)를 적으면 이 기기를 관리자로 기억해요
export async function deviceAdmin(id) {
  id = String(id || '').trim().toLowerCase(); if (!id || !(crypto && crypto.subtle)) return false;
  const h = await hashOf(id.includes('@') ? id : id + '@' + DOMAIN);
  if (!ADMIN_HS.includes(h)) return false;
  try { localStorage.setItem(DEVK, h); } catch (e) { /* 무시 */ }
  devAdm = true; emit(); return true;
}
export function deviceAdminOff() { try { localStorage.removeItem(DEVK); } catch (e) { /* 무시 */ } devAdm = false; emit(); }
let A = null, AU = null, D = null, auth = null, db = null, initP = null;
const emit = () => { for (const f of FB.onChange) { try { f(FB); } catch (e) { /* 무시 */ } } };

function config() {
  try { const t = localStorage.getItem('hanpan_fbcfg'); if (t) { const c = JSON.parse(t); if (c && c.apiKey) return c; } } catch (e) { /* 무시 */ }
  return FIREBASE_CONFIG;
}
export const fbConfigured = () => { const c = config(); return !!(c && c.apiKey && c.databaseURL); };
export const fbReady = () => !!auth;

const timeout = (p, ms, msg = 'timeout') => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);

export function fbInit() {
  if (initP) return initP;
  initP = (async () => {
    if (!fbConfigured()) { FB.status = 'nocfg'; return false; }
    FB.status = 'loading'; emit();
    try {
      [A, AU, D] = await timeout(Promise.all([imp(SDK + 'firebase-app.js'), imp(SDK + 'firebase-auth.js'), imp(SDK + 'firebase-database.js')]), 15000);
      const app = A.initializeApp(config());
      auth = AU.getAuth(app); db = D.getDatabase(app);
      try { await AU.setPersistence(auth, AU.browserLocalPersistence); } catch (e) { /* 무시 */ }
      await new Promise((res) => {
        let first = true;
        AU.onAuthStateChanged(auth, (u) => { onUser(u); if (first) { first = false; res(); } });
      });
      return true;
    } catch (e) {
      console.warn('firebase', e);
      FB.status = 'error'; FB.err = '서버에 연결할 수 없어요'; auth = null; emit();
      return false;
    }
  })();
  return initP;
}

async function onUser(u) {
  FB.user = u || null;
  FB.id = u && u.email ? (u.email.endsWith('@' + DOMAIN) ? u.email.split('@')[0] : u.email.split('@')[0]) : '';
  FB.admin = await adminCheck(u);
  if (FB.admin) { try { const h = await hashOf(u.email.toLowerCase()); localStorage.setItem(DEVK, h); devAdm = true; } catch (e) { /* 무시 */ } }
  FB.nick = (u && u.displayName) || FB.id;
  FB.status = u ? 'in' : 'out';
  if (u) {
    if (FB.nick) S.mp.name = FB.nick.slice(0, 12);
    await syncDown(u.uid);
  }
  emit();
}

// ---------- 오류 문구 ----------
const ERR = {
  'auth/email-already-in-use': '이미 있는 아이디예요. 다른 아이디를 써 주세요.',
  'auth/invalid-credential': '아이디나 비밀번호가 틀렸어요.',
  'auth/wrong-password': '아이디나 비밀번호가 틀렸어요.',
  'auth/user-not-found': '아이디나 비밀번호가 틀렸어요.',
  'auth/invalid-email': '아이디는 영어 소문자·숫자·_ 로 3~16자예요.',
  'auth/weak-password': '비밀번호는 6자 이상이어야 해요.',
  'auth/too-many-requests': '너무 많이 시도했어요. 잠시 후 다시 해 주세요.',
  'auth/network-request-failed': '인터넷 연결을 확인해 주세요.',
  'auth/operation-not-allowed': 'Firebase 콘솔에서 이메일/비밀번호 로그인을 켜 주세요.',
};
const errMsg = (e) => ERR[e && e.code] || '잠시 후 다시 해 주세요. (' + ((e && (e.code || e.message)) || '오류') + ')';
const ID_RE = /^[a-z0-9_]{3,16}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// 아이디(영어) 또는 이메일 주소 둘 다 됨
const toEmail = (id) => (EMAIL_RE.test(id) ? id : `${id}@${DOMAIN}`);
const idOk = (id) => ID_RE.test(id) || EMAIL_RE.test(id);

export async function signUp(id, pw, nick) {
  id = String(id || '').trim().toLowerCase(); nick = String(nick || '').trim().slice(0, 12);
  if (!idOk(id)) throw new Error('아이디(영어 소문자·숫자·_ 3~16자)나 이메일 주소를 써 주세요.');
  if (String(pw || '').length < 6) throw new Error('비밀번호는 6자 이상이어야 해요.');
  if (!nick) throw new Error('닉네임을 써 주세요.');
  if (!(await fbInit())) throw new Error('서버에 연결할 수 없어요.');
  try {
    const c = await AU.createUserWithEmailAndPassword(auth, toEmail(id), pw);
    await AU.updateProfile(c.user, { displayName: nick });
    FB.nick = nick; S.mp.name = nick; save();
    await D.set(D.ref(db, `users/${c.user.uid}/profile`), { id: id.split('@')[0], nick, at: Date.now() });
    emit();
    return true;
  } catch (e) { throw new Error(errMsg(e)); }
}
export async function signIn(id, pw) {
  id = String(id || '').trim().toLowerCase();
  if (!idOk(id)) throw new Error('아이디(영어 소문자·숫자·_ 3~16자)나 이메일 주소를 써 주세요.');
  if (!(await fbInit())) throw new Error('서버에 연결할 수 없어요.');
  try { await AU.signInWithEmailAndPassword(auth, toEmail(id), pw); return true; } catch (e) { throw new Error(errMsg(e)); }
}
// 👤 손님으로 바로 들어가기 (아이디 · 비밀번호 없이) — Firebase 콘솔에서 '익명 로그인'이 켜져 있어야 해요
export async function signInGuest() {
  if (!(await fbInit())) throw new Error('서버에 연결할 수 없어요.');
  if (FB.user) return true;
  try { await AU.signInAnonymously(auth); return true; } catch (e) { throw new Error(e && e.code === 'auth/operation-not-allowed' ? '손님 입장이 아직 꺼져 있어요 (Firebase 콘솔 → Authentication → 익명 켜기). 지금은 로그인해서 들어와 주세요.' : errMsg(e)); }
}
export async function signOut() {
  if (!auth) return;
  await flushUp();
  await AU.signOut(auth);
}
export async function setNick(nick) {
  nick = String(nick || '').trim().slice(0, 12);
  if (!nick || !FB.user) return;
  try { await AU.updateProfile(FB.user, { displayName: nick }); await D.update(D.ref(db, `users/${FB.user.uid}/profile`), { nick }); } catch (e) { /* 무시 */ }
  FB.nick = nick; S.mp.name = nick; save(); emit();
}

// ---------- 계정 저장 ----------
const up = { timer: null, busy: false, ok: false, last: '' };
export let onRemoteApplied = null;
export const setOnRemoteApplied = (f) => { onRemoteApplied = f; };
async function syncDown(uid) {
  up.ok = false;
  let lastUid = null;
  try { lastUid = localStorage.getItem(UID_KEY); } catch (e) { /* 무시 */ }
  try {
    const snap = await timeout(D.get(D.ref(db, `users/${uid}/save`)), 12000);
    const r = snap.exists() ? snap.val() : null;
    let applied = false;
    if (r && typeof r.s === 'string') {
      const mine = lastUid === uid && !isLocalFresh() && (S.savedAt || 0) > (r.at || 0);
      if (!mine) {
        const d = JSON.parse(r.s);
        if (d && Array.isArray(d.owned)) { applyRemote(d); S.savedAt = r.at || Date.now(); up.last = r.s; applied = true; }
      }
    }
    try { localStorage.setItem(UID_KEY, uid); } catch (e) { /* 무시 */ }
    up.ok = true;
    if (FB.nick) S.mp.name = FB.nick.slice(0, 12);
    if (!applied) queueUp(300);
    if (applied && onRemoteApplied) onRemoteApplied();
  } catch (e) { console.warn('fb save', e); up.ok = true; }
}
function queueUp(ms = 4000) {
  if (!up.ok || !FB.user) return;
  clearTimeout(up.timer);
  up.timer = setTimeout(flushUp, ms);
}
export async function flushUp() {
  clearTimeout(up.timer); up.timer = null;
  if (!up.ok || !FB.user || up.busy) return;
  const s = JSON.stringify(S);
  if (s === up.last) return;
  up.busy = true;
  try { await D.set(D.ref(db, `users/${FB.user.uid}/save`), { at: S.savedAt || Date.now(), s }); up.last = s; } catch (e) { queueUp(15000); }
  up.busy = false;
}
saveHooks.push(() => queueUp());

// ---------- 멀티플레이 방 (mp.js 가 쓰는 room 모양에 맞춤) ----------
class FbRoom {
  constructor(name) {
    this.uid = FB.user.uid;
    this.base = D.ref(db, 'rooms/' + name);
    this.me = D.ref(db, `rooms/${name}/${this.uid}`);
    this.map = new Map(); this.cb = null; this.left = []; this.pend = false; this.wrote = false; this.pres = {};
    D.onDisconnect(this.me).remove();
    const add = (s) => { this.map.set(s.key, { peer: s.key, sameTab: s.key === this.uid, presence: s.val() || {}, guest: false }); this.kick(); };
    const fail = () => { if (this.err) this.err(); };
    this.unsub = [
      D.onChildAdded(this.base, add, fail),
      D.onChildChanged(this.base, add, fail),
      D.onChildRemoved(this.base, (s) => { const p = this.map.get(s.key); this.map.delete(s.key); if (p) this.left.push(p); this.kick(); }, fail),
    ];
  }
  kick() {
    if (this.pend) return;
    this.pend = true;
    queueMicrotask(() => { this.pend = false; const left = this.left; this.left = []; if (this.cb) this.cb({ peers: this.peers(), left }); });
  }
  peers() { return [...this.map.values()]; }
  onPeers(cb, err) { this.cb = cb; this.err = err; this.kick(); }
  async presence(patch) {
    Object.assign(this.pres, patch);
    const out = {};
    for (const k in this.pres) if (this.pres[k] !== undefined) out[k] = this.pres[k];
    if (!this.wrote) { this.wrote = true; await D.set(this.me, out); return; }
    const p = {};
    for (const k in patch) p[k] = patch[k] === undefined ? null : patch[k];
    await D.update(this.me, p);
  }
  async leave() {
    for (const u of this.unsub) { try { u(); } catch (e) { /* 무시 */ } }
    this.cb = null;
    try { await D.onDisconnect(this.me).cancel(); await D.remove(this.me); } catch (e) { /* 무시 */ }
  }
}
export function fbLobby() {
  if (!auth || !FB.user) return null;
  return { kind: 'fb', join: async (name) => new FbRoom(String(name).replace(/[.#$[\]/]/g, '_')) };
}
