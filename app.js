/* =========================================================
   喵食口袋 — IG 看到就收藏的美食口袋名單
   - 貼上 IG 連結存起來；上傳截圖 → Claude 讀出店名 / 地址 / 分類 / 品項（沒地址時可按「上網查地址」）
   - 想吃分數、想吃 Top 3、拜訪後評分 + 美食回憶照片
   - 地圖 + GPS，靠近（預設 2 公里）時跳通知
   - 四隻貓主題切換
   資料存在 localStorage；回憶照片存在 IndexedDB。
   ========================================================= */
'use strict';

/* ---------- 常數 ---------- */
const CATS = ['早午餐', '咖啡廳', '甜點', '西式', '日式', '韓式', '中式', '台式小吃', '火鍋', '燒肉', '東南亞', '素食', '酒吧', '其他'];
const THEMES = [
  { id: 'c1', name: '茶茶', meta: '#E8DCCC' },  // 米白橘虎斑
  { id: 'c2', name: '發發', meta: '#E4DCD3' },  // 賓士
  { id: 'c3', name: '招招', meta: '#E2DDD6' },  // 藍眼重點色
  { id: 'c4', name: '木木', meta: '#DDD5C5' },  // 棕虎斑
];
// 縣市篩選：依北到南排序；舊制縣名對應到現在的直轄市
const CITIES = ['台北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '台中市', '彰化縣', '南投縣', '雲林縣',
  '嘉義市', '嘉義縣', '台南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '台東縣', '澎湖縣', '金門縣', '連江縣'];
const OLD_COUNTIES = { 台北縣: '新北市', 桃園縣: '桃園市', 台中縣: '台中市', 台南縣: '台南市', 高雄縣: '高雄市' };
const CITY_OTHER = '其他地區', CITY_NONE = '未填地址';
const OLD_PLACEHOLDER_NAMES = ['奶茶橘', '賓士', '藍眼', '虎斑'];
const WANT_LABELS = ['有點好奇', '想吃看看', '蠻想吃的', '非常想吃', '現在就想去'];
const RATE_LABELS = ['普通', '還可以', '不錯', '很好吃', '念念不忘'];
const NOTIFY_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 同一家 6 小時內只提醒一次
const STORE_KEY = 'meowfood.places.v1';
const SET_KEY = 'meowfood.settings.v1';
const DEFAULT_CENTER = [25.0418, 121.5654]; // 台北

/* ---------- 小工具 ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hasLoc = p => typeof p.lat === 'number' && typeof p.lng === 'number';
const catChar = name => (name || '其').slice(0, 1);
// 店家的所有分類（可複選）；第一個是主要分類，用在縮圖插畫和地圖標記
const catsOf = p => Array.isArray(p.categories) && p.categories.length ? p.categories : [p.category || '其他'];
const fmtDate = t => t ? new Date(t).toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric' }) : '';

function distM(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/* IG 連結：接受完整網址、分享時整段文字裡的網址、或 @帳號；回傳 '' (空白) / 網址 / null (看不懂) */
function normIG(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/(?:https?:\/\/)?(?:[\w-]+\.)?(?:instagram\.com|instagr\.am)\/[^\s"'<>]*/i);
  if (m) {
    try {
      const u = new URL(/^https?:/i.test(m[0]) ? m[0] : 'https://' + m[0]);
      u.protocol = 'https:';
      for (const k of [...u.searchParams.keys()]) if (/^(igsh|igshid|utm_)/i.test(k)) u.searchParams.delete(k);
      return u.toString();
    } catch { return null; }
  }
  const h = s.replace(/^@/, '');
  if (/^[A-Za-z0-9._]{1,30}$/.test(h)) return `https://www.instagram.com/${h}/`;
  const any = s.match(/https?:\/\/[^\s"'<>]+/i); // 其他連結（例如 Threads）也收
  if (any) { try { return new URL(any[0]).toString(); } catch {} }
  return null;
}
// 顯示用：帳號顯示 @帳號，貼文顯示「IG 貼文」
function igLabel(u) {
  try {
    const x = new URL(u);
    if (!/instagram\.com|instagr\.am/.test(x.hostname)) return x.hostname.replace(/^www\./, '');
    const seg = x.pathname.split('/').filter(Boolean);
    if (!seg.length) return 'Instagram';
    if (['p', 'reel', 'reels', 'tv'].includes(seg[0])) return 'IG 貼文';
    if (seg[0] === 'stories' && seg[1]) return '@' + seg[1];
    return '@' + seg[0];
  } catch { return 'IG'; }
}
const fmtDist = m =>m < 1000 ? `${Math.round(m / 10) * 10} 公尺` : `${(m / 1000).toFixed(1)} 公里`;

/* ---------- 儲存 ---------- */
function loadJSON(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function saveJSON(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; }
  catch (e) { toast('儲存空間不足，請先匯出備份並刪除一些店家'); console.error(e); return false; }
}

let places = loadJSON(STORE_KEY, []);
// v1.2 起不再保存上傳的截圖（解析度低、只用來帶入資料），清掉舊資料省空間
const stripShots = arr => { let n = 0; for (const p of arr) if (p && 'thumb' in p) { delete p.thumb; n++; } return n; };
if (stripShots(places)) try { localStorage.setItem(STORE_KEY, JSON.stringify(places)); } catch {}
let settings = Object.assign(
  { apiKey: '', model: 'claude-opus-5-5', radiusKm: 2, theme: 'c1', catNames: THEMES.map(t => t.name) },
  loadJSON(SET_KEY, {}));
// 之前存的暫用名字換成真名
settings.catNames = THEMES.map((t, i) => {
  const n = settings.catNames?.[i];
  return !n || n === OLD_PLACEHOLDER_NAMES[i] ? t.name : n;
});
const savePlaces = () => saveJSON(STORE_KEY, places);
const saveSettings = () => saveJSON(SET_KEY, settings);
const catName = id => settings.catNames[THEMES.findIndex(t => t.id === id)] || '';
const curCatName = () => catName(settings.theme);

/* ---------- 回憶照片（IndexedDB） ---------- */
const photoDB = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open('meowfood', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction('photos', mode);
      const req = fn(t.objectStore('photos'));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    put: rec => run('readwrite', s => s.put(rec)),
    get: id => run('readonly', s => s.get(id)),
    del: id => run('readwrite', s => s.delete(id)),
  };
})();
const urlCache = new Map();
async function photoURL(id, kind = 'thumb') {
  const key = id + ':' + kind;
  if (urlCache.has(key)) return urlCache.get(key);
  try {
    const rec = await photoDB.get(id);
    if (!rec) return null;
    const u = URL.createObjectURL(rec[kind] || rec.full);
    urlCache.set(key, u); return u;
  } catch { return null; }
}
function hydratePhotos(root = document) {
  $$('img[data-pid]', root).forEach(async img => {
    const u = await photoURL(img.dataset.pid, img.dataset.kind || 'thumb');
    if (u) img.src = u;
  });
}
async function deletePhotoRecords(ids = []) {
  for (const id of ids) {
    try { await photoDB.del(id); } catch {}
    for (const k of ['thumb', 'full']) { const u = urlCache.get(id + ':' + k); if (u) { URL.revokeObjectURL(u); urlCache.delete(id + ':' + k); } }
  }
}

/* ---------- 狀態 ---------- */
let me = null;                 // 目前位置 {lat, lng, acc}
let lastRenderPos = null;
let watchId = null;
let filter = { status: 'all', cats: new Set(), city: '全部', sort: 'distance' }; // cats 空的＝全部類型（可複選）
let draft = null;              // 編輯中的資料
let openDetailId = null;
let viewing = null;            // 照片檢視 {placeId, photoId}

/* =========================================================
   主題（四隻貓）
   ========================================================= */
function applyTheme(id, { announce = false } = {}) {
  if (!THEMES.some(t => t.id === id)) id = 'c1';
  settings.theme = id;
  document.documentElement.dataset.theme = id;
  const meta = THEMES.find(t => t.id === id).meta;
  $('meta[name="theme-color"]').setAttribute('content', meta);
  renderCatSwitch();
  if (announce) toast(`今天由「${curCatName()}」陪你覓食`);
}
function renderCatSwitch() {
  $('#curCatName').textContent = curCatName();
  $('#catSwitch').innerHTML = THEMES.map((t, i) => `
    <button class="cs-btn" data-theme-btn="${t.id}" aria-pressed="${settings.theme === t.id}">
      <span class="avatar" style="--head:url('assets/cats/${t.id}-head.jpg')"></span>
      <span>${esc(settings.catNames[i] || t.name)}</span>
    </button>`).join('');
}

/* =========================================================
   地圖
   ========================================================= */
let map = null, markerLayer = null, meMarker = null, meCircle = null;
const markerById = new Map();

function initMap() {
  if (!window.L) { $('#mapStatus').textContent = '地圖載入失敗（需要網路）'; return; }
  map = L.map('map', { zoomControl: false }).setView(DEFAULT_CENTER, 13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap',
  }).addTo(map);
  markerLayer = L.layerGroup().addTo(map);
}

function renderMarkers() {
  if (!map) return;
  markerLayer.clearLayers(); markerById.clear();
  const nearIds = new Set(nearbyList().map(x => x.p.id));
  for (const p of visiblePlaces()) {
    if (!hasLoc(p)) continue;
    const icon = L.divIcon({
      className: '',
      html: `<div class="pin ${p.visited ? 'done' : ''} ${nearIds.has(p.id) ? 'near' : ''}"><div class="b"><span>${esc(catChar(p.category))}</span></div></div>`,
      iconSize: [34, 42], iconAnchor: [5, 40], popupAnchor: [12, -36],
    });
    const m = L.marker([p.lat, p.lng], { icon }).addTo(markerLayer);
    m.bindPopup(`<b>${esc(p.name)}</b><br><small>${esc(catsOf(p).join('・'))}${p.visited ? '・去過' : ''}</small><br><button class="pop-btn" data-open="${p.id}">查看</button>${p.ig ? ` <a class="pop-btn ig" href="${esc(p.ig)}" target="_blank" rel="noopener">IG</a>` : ''}`);
    markerById.set(p.id, m);
  }
}

function updateMeOnMap() {
  if (!map || !me) return;
  const ll = [me.lat, me.lng];
  const r = settings.radiusKm * 1000;
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#B98560';
  if (!meMarker) {
    meMarker = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="me-pin"></div>', iconSize: [38, 38], iconAnchor: [19, 19] }), zIndexOffset: 1000 }).addTo(map);
    meCircle = L.circle(ll, { radius: r, weight: 1.5, dashArray: '4 6' }).addTo(map);
  } else {
    meMarker.setLatLng(ll); meCircle.setLatLng(ll); meCircle.setRadius(r);
  }
  meCircle.setStyle({ color: accent, fillColor: accent, fillOpacity: .06 });
}

function fitAll() {
  if (!map) return;
  const pts = visiblePlaces().filter(hasLoc).map(p => [p.lat, p.lng]);
  if (me) pts.push([me.lat, me.lng]);
  if (pts.length === 0) return map.setView(DEFAULT_CENTER, 13);
  if (pts.length === 1) return map.setView(pts[0], 15);
  map.fitBounds(pts, { padding: [40, 40], maxZoom: 16 });
}

/* =========================================================
   搜尋地點：例如規劃旅行時，看看目的地附近有哪些口袋名單
   ========================================================= */
let area = null;               // { lat, lng, label, sub, alts }
let areaMarker = null, areaCircle = null;
const COORD_RE = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,，\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

function hitLabel(h) {
  const parts = String(h.display_name || '').split(/,\s*/).filter(Boolean);
  const label = h.name || parts[0] || '搜尋的地點';
  const sub = parts.filter(x => x !== label && !/^\d{3,6}$/.test(x)).slice(0, 3).join('・');
  return { label, sub };
}

async function searchPlaces(q) {
  const m = q.match(COORD_RE);
  if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180)
    return [{ lat: +m[1], lng: +m[2], label: `${(+m[1]).toFixed(5)}, ${(+m[2]).toFixed(5)}`, sub: '座標' }];
  const p = { address: q };
  const tw = !!twCityOf(p) && !isOverseas(p);
  // 台灣地址：只找台灣、門牌找不到就退一步找路名或行政區；其他（國外、地標）：全世界找，偏向目前地圖看的範圍
  const cands = tw ? addressCandidates(p) : [[q, false]];
  let view = '';
  if (!tw && map) { const b = map.getBounds(); view = `&viewbox=${b.getWest()},${b.getNorth()},${b.getEast()},${b.getSouth()}&bounded=0`; }
  for (let i = 0; i < cands.length; i++) {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=zh-TW${tw ? '&countrycodes=tw' : view}&q=${encodeURIComponent(cands[i][0])}`;
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(r.status === 429 ? '查詢太頻繁，稍等一下再試' : '地圖搜尋暫時連不上');
    let hits = await r.json();
    if (tw) hits = hits.filter(h => plausible(p, h));
    const out = [];
    for (const h of hits) {
      const pt = { lat: +h.lat, lng: +h.lon };
      if (out.some(o => distM(o, pt) < 150)) continue;
      out.push({ ...pt, ...hitLabel(h), approx: cands[i][1] });
    }
    if (out.length) return out;
    if (i < cands.length - 1) await sleep(1100); // Nominatim 每秒最多 1 次
  }
  return [];
}

async function runMapSearch(e) {
  e?.preventDefault();
  const inp = $('#mapQuery');
  const q = inp.value.trim();
  if (!q) return inp.focus();
  if (!map) return toast('地圖還沒載入（需要網路）');
  inp.blur();
  const btn = $('#mapGo');
  btn.disabled = true; btn.textContent = '…';
  try {
    const hits = await searchPlaces(q);
    if (!hits.length) return toast('找不到這個地方，換個寫法或加上城市名試試', 4000);
    showArea(hits[0], hits.slice(1));
  } catch (err) {
    console.warn('map search', err);
    toast(err.message || '搜尋失敗，請再試一次');
  } finally {
    btn.disabled = false; btn.textContent = '找';
  }
}

function showArea(hit, alts = []) {
  area = { ...hit, alts };
  const ll = [hit.lat, hit.lng];
  const r = settings.radiusKm * 1000;
  if (!areaMarker) {
    areaMarker = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="area-pin"><i></i></div>', iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: 900, keyboard: false }).addTo(map);
    areaCircle = L.circle(ll, { radius: r, weight: 1.5, dashArray: '2 6', interactive: false }).addTo(map);
  } else { areaMarker.setLatLng(ll); areaCircle.setLatLng(ll); areaCircle.setRadius(r); }
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#4A3F35';
  areaCircle.setStyle({ color: ink, fillColor: ink, fillOpacity: .04 });
  areaMarker.bindTooltip(esc(hit.label), { direction: 'top', offset: [0, -14] });
  map.fitBounds(areaCircle.getBounds(), { padding: [12, 12] });
  $('#mapClear').classList.remove('hidden');
  renderAreaPanel();
}

function clearArea() {
  area = null;
  areaMarker?.remove(); areaCircle?.remove(); areaMarker = areaCircle = null;
  $('#mapQuery').value = '';
  $('#mapClear').classList.add('hidden');
  renderAreaPanel();
}

function renderAreaPanel() {
  const el = $('#areaPanel');
  if (!area) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  if (areaCircle) areaCircle.setRadius(settings.radiusKm * 1000);
  const r = settings.radiusKm * 1000;
  const all = visiblePlaces().filter(hasLoc).map(p => ({ p, d: distM(area, p) })).sort((a, b) => a.d - b.d);
  const near = all.filter(x => x.d <= r);
  const filtered = visiblePlaces().length !== places.length;
  const SHOW = 8;
  const row = ({ p, d }) => `<li><button class="ap-item" data-open="${p.id}">
      <span class="ap-name">${esc(p.name)}</span>
      <span class="ap-meta">${esc(catsOf(p).join('・'))}${p.visited ? '・去過' : ''}${p.ig ? '・IG' : ''}</span>
      <span class="ap-dist">${fmtDist(d)}</span></button></li>`;
  el.innerHTML = `
    <div class="ap-head">
      <div class="ap-title"><b>「${esc(area.label)}」附近</b>
        ${area.sub ? `<span class="small muted">${esc(area.sub)}${area.approx ? '（找不到門牌，標在大概位置）' : ''}</span>` : ''}</div>
      <button class="ap-x" data-area-clear aria-label="關閉搜尋結果">×</button>
    </div>
    ${near.length
      ? `<p class="small ap-count">方圓 ${settings.radiusKm} 公里內有 <b>${near.length}</b> 家${filtered ? '（依目前的篩選）' : ''}口袋名單：</p>
         <ul class="ap-list">${near.slice(0, SHOW).map(row).join('')}</ul>
         ${near.length > SHOW ? `<p class="small muted ap-more">還有 ${near.length - SHOW} 家，地圖上都標出來了</p>` : ''}`
      : `<p class="small ap-count">方圓 ${settings.radiusKm} 公里內還沒有${filtered ? '符合篩選的' : ''}口袋名單。</p>
         ${all.length ? `<p class="small muted ap-more">最近的一家：</p><ul class="ap-list">${row(all[0])}</ul>` : ''}`}
    ${area.alts.length ? `<div class="ap-alts"><span class="small muted">不是這裡？</span>
      ${area.alts.map((a, i) => `<button class="chip" data-area-alt="${i}">${esc(a.label)}${a.sub ? `<span class="n">${esc(a.sub.split('・').slice(-1)[0])}</span>` : ''}</button>`).join('')}</div>` : ''}`;
  el.classList.remove('hidden');
}

/* =========================================================
   定位 + 靠近提醒
   ========================================================= */
function startWatch() {
  if (!('geolocation' in navigator)) { $('#mapStatus').textContent = '此裝置不支援定位'; return; }
  if (watchId != null) { if (me && map) map.setView([me.lat, me.lng], 15); return; }
  $('#mapStatus').textContent = '定位中…';
  watchId = navigator.geolocation.watchPosition(onPos, onPosErr, { enableHighAccuracy: true, maximumAge: 30000, timeout: 30000 });
}

let firstFix = true;
function onPos(pos) {
  me = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy };
  $('#btnLocate').classList.add('on');
  $('#mapStatus').textContent = `定位中・提醒範圍 ${settings.radiusKm} 公里`;
  updateMeOnMap();
  if (firstFix && map) { firstFix = false; places.some(hasLoc) ? fitAll() : map.setView([me.lat, me.lng], 15); }
  checkNearby();
  // 移動超過 50 公尺才重畫清單距離
  if (!lastRenderPos || distM(lastRenderPos, me) > 50) { lastRenderPos = me; renderAll(); }
}
function onPosErr(err) {
  const msg = { 1: '定位權限被拒絕，請到瀏覽器設定開啟', 2: '暫時找不到位置', 3: '定位逾時' }[err.code] || '定位失敗';
  $('#mapStatus').textContent = msg;
  if (err.code === 1) { navigator.geolocation.clearWatch(watchId); watchId = null; $('#btnLocate').classList.remove('on'); }
}

function nearbyList() {
  if (!me) return [];
  const r = settings.radiusKm * 1000;
  return places
    .filter(p => !p.visited && hasLoc(p))
    .map(p => ({ p, d: distM(me, p) }))
    .filter(x => x.d <= r)
    .sort((a, b) => (b.p.want || 0) - (a.p.want || 0) || a.d - b.d);
}

function checkNearby() {
  const near = nearbyList();
  renderNearbyBanner(near);
  const now = Date.now();
  let changed = false;
  for (const { p, d } of near) {
    if (p.lastNotifiedAt && now - p.lastNotifiedAt < NOTIFY_COOLDOWN_MS) continue;
    p.lastNotifiedAt = now; changed = true;
    notifyNear(p, d);
  }
  if (changed) savePlaces();
}

function renderNearbyBanner(near) {
  const el = $('#nearbyBanner');
  if (!near.length) { el.classList.add('hidden'); return; }
  const top = near[0];
  el.innerHTML = `<div class="avatar" aria-hidden="true"></div>
    <div><b>${esc(curCatName())}發現口袋名單就在附近</b>
    <span class="small">「${esc(top.p.name)}」${fmtDist(top.d)}${near.length > 1 ? `，另外還有 ${near.length - 1} 家` : ''}，可以進去吃。</span></div>
    <button class="chip-btn" data-open="${top.p.id}">看看</button>`;
  el.classList.remove('hidden');
}

async function notifyNear(p, d) {
  const title = `${curCatName()}提醒你：口袋名單就在附近`;
  const body = `現在離「${p.name}」很近（${fmtDist(d)}），可以進去吃。`;
  toast(body, 5000);
  try { navigator.vibrate && navigator.vibrate([120, 60, 120]); } catch {}
  await showSystemNotification(title, body, { id: p.id });
}

async function showSystemNotification(title, body, data = {}) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  const opts = { body, icon: `assets/cats/${settings.theme}-head.jpg`, badge: 'icons/icon-192.png', tag: 'meow-' + (data.id || 'test'), data };
  try {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg) { await reg.showNotification(title, opts); return true; }
    new Notification(title, opts); return true;
  } catch (e) { console.warn('notification failed', e); return false; }
}

/* =========================================================
   Claude：讀 IG 連結，自動填好店家資料
   ========================================================= */
// Instagram 禁止 Claude 讀它的網頁（robots.txt），不登入也看不到貼文文字，所以改成：連結只存起來、內容從截圖讀
// 截圖上沒有地址時，使用者按「上網查地址」才用網路搜尋找（回答會帶引用來源，不能和 JSON 格式限制一起用，最後輸出 JSON 再解析）
const ADDR_PROMPT = q => `幫我找這家餐廳的完整地址。

店名：${q.name}
${q.note ? `其他線索：${q.note}\n` : ''}${q.dishes.length ? `招牌品項：${q.dishes.join('、')}\n` : ''}${q.handle ? `IG 帳號：@${q.handle}\n` : ''}
規則：
- 用網路搜尋找，例如搜尋「店名 地址」「店名 Google 地圖」。
- 有分店的話要確定是同一間分店；店名裡沒寫分店、又有好幾間的，found 設成 false。
- 台灣地址用中文，例如「台北市大安區忠孝東路四段 1 號」。
- 找不到或沒把握，found 設成 false，不要猜或編造。

最後一定要輸出一段 JSON（放在最後，不要有其他文字跟在後面）：
{"found": true 或 false, "address": "完整地址", "reason": "一句話說明是在哪裡查到的"}`;

// 截圖：上傳這篇 IG 的截圖，讓 Claude 讀出店家資料（截圖只拿來讀，不會存下來）
// 連結讀不到時的備案：上傳截圖讓 Claude 看
const SHOT_SCHEMA = {
  type: 'object',
  properties: {
    is_restaurant: { type: 'boolean' },
    name: { type: 'string' },
    branch: { type: 'string' },
    address: { type: 'string' },
    category: { type: 'string', enum: CATS },
    dishes: { type: 'array', items: { type: 'string' } },
    note: { type: 'string' },
  },
  required: ['is_restaurant', 'name', 'branch', 'address', 'category', 'dishes', 'note'],
  additionalProperties: false,
};
const SHOT_PROMPT = `這是使用者在 Instagram 上看到的餐廳貼文截圖（也可能是 Threads、廣告或其他網頁），想存進美食口袋名單。請讀出：
- name：店名（不含分店名）。美食部落客介紹的貼文，要填被介紹的那家店，不是發文的帳號
- branch：分店名，沒有就留空字串
- address：完整地址，照截圖上的寫法（台灣地址用中文，例如「台北市大安區忠孝東路四段 1 號」）。截圖上沒寫就留空字串，不要猜或編造。
- category：從清單中選最接近的一個：${CATS.join('、')}
- dishes：截圖中提到或看得到的招牌品項名稱，最多 6 個，用簡短名稱
- note：一句話重點（例如營業時間、價位、要不要訂位），沒有就留空字串
如果截圖跟餐廳或食物無關，is_restaurant 設為 false，其他欄位留空。`;

// 把 Claude 回來的資料整理乾淨
function cleanExtract(j) {
  const str = v => String(v || '').trim();
  return {
    is_restaurant: j.is_restaurant !== false,
    readable: j.readable !== false,
    name: str(j.name).slice(0, 60),
    branch: str(j.branch).slice(0, 30),
    address: str(j.address).slice(0, 120),
    category: CATS.includes(j.category) ? j.category : '',
    dishes: (Array.isArray(j.dishes) ? j.dishes : []).map(str).filter(Boolean).map(x => x.slice(0, 30)),
    note: str(j.note).slice(0, 300),
  };
}

async function readScreenshot(base64, mediaType) {
  const data = await claudeRequest({
    model: settings.model || 'claude-opus-5-5',
    max_tokens: 8000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SHOT_SCHEMA } },
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64 } },
        { type: 'text', text: SHOT_PROMPT },
      ],
    }],
  });
  if (data.stop_reason === 'refusal') throw new Error('這張圖無法解析，請手動輸入');
  const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  if (!text) throw new Error('沒有收到解析結果');
  return cleanExtract(JSON.parse(text));
}

async function findAddress(q) {
  const tool = { type: 'web_search_20260209', name: 'web_search', max_uses: 3 };
  const body = {
    model: settings.model || 'claude-opus-5-5',
    max_tokens: 8000,
    output_config: { effort: 'low' },
    tools: [tool],
    messages: [{ role: 'user', content: ADDR_PROMPT(q) }],
  };
  const retry400 = t => {
    if (tool.type === 'web_search_20250305' || !/web_search|allowed_callers|tool/i.test(t)) return false;
    tool.type = 'web_search_20250305'; return true;
  };
  let data, content = [];
  for (let turn = 0; turn < 3; turn++) {
    data = await claudeRequest(body, { retry400 });
    content = [...content, ...(data.content || [])];
    if (data.stop_reason !== 'pause_turn') break;
    body.messages = [body.messages[0], { role: 'assistant', content }]; // 搜尋還沒做完，原封不動送回去繼續
  }
  if (data.stop_reason === 'refusal') throw new Error('Claude 無法處理這家');
  const j = parseLastJSON(content.filter(b => b.type === 'text').map(b => b.text).join(''));
  if (!j) throw new Error('沒有收到結果');
  const address = String(j.address || '').trim().slice(0, 120);
  return { found: !!(j.found && address), address, reason: String(j.reason || '').trim().slice(0, 120) };
}

// 呼叫 Claude Messages API（瀏覽器直接呼叫）。retry(text) 回傳 true 時，會用改過的 body 再送一次
async function claudeRequest(body, { retry400 } = {}) {
  const useFallback = body.model !== 'claude-haiku-5-5';
  const headers = {
    'content-type': 'application/json',
    'x-api-key': settings.apiKey,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  if (useFallback) { body.fallbacks = 'default'; headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; }
  const send = () => fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(body) });

  let res = await send();
  for (let i = 0; i < 3 && res.status === 400; i++) {
    const t = await res.clone().text();
    if (useFallback && 'fallbacks' in body && /fallback/i.test(t)) {
      // 若帳號不支援 fallbacks beta，拿掉再試一次
      delete body.fallbacks; delete headers['anthropic-beta'];
    } else if (!(retry400 && retry400(t))) break;
    res = await send();
  }
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { const j = await res.json(); msg = j.error?.message || msg; } catch {}
    if (res.status === 401) msg = 'API Key 不正確，請到設定檢查';
    if (res.status === 429) msg = '請求太頻繁，稍等一下再試';
    if (res.status === 529 || res.status >= 500) msg = 'Claude 暫時忙碌中，稍後再試';
    const err = new Error(msg); err.status = res.status;
    throw err;
  }
  return res.json();
}

/* ---------- 幫舊的店家上網找 IG（Claude + 網路搜尋） ----------
   網路搜尋的回答一定帶引用來源，不能和 JSON 格式限制一起用，所以請 Claude 最後輸出一段 JSON 再自己解析。 */
const IG_FIND_PROMPT = p => `幫我找這家餐廳「官方」的 Instagram 帳號。

店名：${p.name}
地址：${p.address || '（沒有地址）'}
分類：${catsOf(p).join('、')}
${p.note ? `備註：${p.note}\n` : ''}
規則：
- 用網路搜尋找，例如搜尋「店名 + instagram」或「店名 + 地區 + IG」。
- 要確定是「這一家店」的帳號：名稱、地點要對得上。有分店自己的帳號就用分店的，沒有就用品牌的。
- 不要用美食部落客、網紅、媒體、粉絲的帳號，也不要猜或編造帳號名稱。
- 找不到或沒把握，found 設成 false。

最後一定要輸出一段 JSON（放在最後，不要有其他文字跟在後面）：
{"found": true 或 false, "handle": "帳號（不含 @）", "confidence": "high" 或 "medium" 或 "low", "reason": "一句話說明怎麼確認是這家店"}`;

function parseLastJSON(text, key = 'found') {
  const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map(m => m[1]);
  const cands = [...fenced.reverse()];
  const k = text.lastIndexOf(`{"${key}"`);
  const i = k >= 0 ? k : text.lastIndexOf('{');
  if (i >= 0) cands.push(text.slice(i, text.lastIndexOf('}') + 1));
  for (const c of cands) { try { const j = JSON.parse(c.trim()); if (j && typeof j === 'object') return j; } catch {} }
  return null;
}

async function findIG(p) {
  const tool = { type: 'web_search_20260209', name: 'web_search', max_uses: 4 };
  const body = {
    model: settings.model || 'claude-opus-5-5',
    max_tokens: 8000,
    output_config: { effort: 'low' },
    tools: [tool],
    messages: [{ role: 'user', content: IG_FIND_PROMPT(p) }],
  };
  // 不支援新版網路搜尋（動態篩選）的帳號或模型：退回基本版
  const retry400 = t => {
    if (tool.type === 'web_search_20250305' || !/web_search|allowed_callers|tool/i.test(t)) return false;
    tool.type = 'web_search_20250305'; return true;
  };
  let data, searches = 0, content = [];
  for (let turn = 0; turn < 3; turn++) {
    data = await claudeRequest(body, { retry400 });
    searches += data.usage?.server_tool_use?.web_search_requests || 0;
    content = [...content, ...(data.content || [])];
    if (data.stop_reason !== 'pause_turn') break;
    body.messages = [body.messages[0], { role: 'assistant', content }]; // 搜尋還沒做完，原封不動送回去繼續
  }
  if (data.stop_reason === 'refusal') throw new Error('Claude 無法處理這家');
  const text = content.filter(b => b.type === 'text').map(b => b.text).join('');
  const j = parseLastJSON(text);
  if (!j) throw new Error('沒有收到結果');
  const handle = String(j.handle || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '');
  const ok = j.found && /^[A-Za-z0-9._]{1,30}$/.test(handle);
  return {
    found: !!ok,
    url: ok ? `https://www.instagram.com/${handle}/` : '',
    confidence: ok ? (['high', 'medium', 'low'].includes(j.confidence) ? j.confidence : 'low') : '',
    reason: String(j.reason || '').slice(0, 120),
    searches,
  };
}

/* 批次：沒有 IG 的店一家一家找，結果先存起來（中途關掉 App 也不會白花錢），使用者勾選確認後才寫進店家 */
const IGF_KEY = 'meowfood.igfind.v1';
let igf = loadJSON(IGF_KEY, {});           // { placeId: { sig, found, url, confidence, reason, pick, error } }
let igfRun = null;                          // { stop, total, done }
const igfSig = p => `${p.name}|${p.address || ''}`;
const saveIgf = () => saveJSON(IGF_KEY, igf);
const igfResult = p => { const r = igf[p.id]; return r && r.sig === igfSig(p) ? r : null; };
const igfTodo = () => places.filter(p => !p.ig && !(igfResult(p) && !igfResult(p).error));

async function runIgFind() {
  if (igfRun) return;
  if (!settings.apiKey) return toast('要先在上面填 Claude API Key 才能找', 3500);
  const todo = igfTodo();
  if (!todo.length) return renderIgFind();
  const lo = (todo.length * 0.03).toFixed(2), hi = (todo.length * 0.1).toFixed(2);
  if (!confirm(`要幫 ${todo.length} 家找 IG 嗎？\n\n大約花 US$${lo}–${hi}（用你的 API Key 計費）。\n找的時候讓 App 開著；中途關掉也沒關係，下次會從還沒找的繼續。`)) return;
  const run = igfRun = { stop: false, total: todo.length, done: 0, queue: [...todo] };
  renderIgFind();
  let fatal = null;
  const worker = async () => {
    while (!run.stop && !fatal && run.queue.length) {
      const p = run.queue.shift();
      let r;
      for (let attempt = 0; ; attempt++) {
        try { r = await findIG(p); break; }
        catch (e) {
          if (e.status === 401) { fatal = e.message; r = null; break; }
          if ((e.status === 429 || e.status >= 500) && attempt < 2) { await sleep(15000 * (attempt + 1)); continue; }
          r = { error: e.message }; break;
        }
      }
      if (!r) break;
      const cur = places.find(x => x.id === p.id);
      if (cur && !cur.ig) {
        igf[p.id] = { sig: igfSig(cur), ...r, pick: r.found && r.confidence === 'high' };
        saveIgf();
      }
      run.done++;
      renderIgFind();
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  igfRun = null;
  renderIgFind();
  if (fatal) return toast(fatal, 4000);
  const found = Object.values(igf).filter(r => r.found).length;
  if (!run.stop) toast(`IG 找完了，找到 ${found} 家，到「設定」確認後存入`, 4500);
}

function renderIgFind() {
  const intro = $('#igFindIntro'), box = $('#igFind');
  const missing = places.filter(p => !p.ig);
  const todo = igfTodo();
  const rows = places.filter(p => !p.ig && igfResult(p)).map(p => ({ p, r: igfResult(p) }));
  const sure = rows.filter(x => x.r.found && x.r.confidence === 'high');
  const maybe = rows.filter(x => x.r.found && x.r.confidence !== 'high');
  const none = rows.filter(x => !x.r.found && !x.r.error);
  const errs = rows.filter(x => x.r.error);
  intro.textContent = !missing.length ? '每一家都有 IG 連結了。'
    : `有 ${missing.length} 家還沒有 IG 連結。${curCatName()}會用 Claude 上網搜尋每家的官方 IG，找完你勾選確認再存進去。每家大約 US$0.03–0.10（網路搜尋每次 US$0.01，加上模型費用，模型選 Haiku 最省）。`;
  const btn = $('#btnIgFind');
  btn.classList.toggle('hidden', !!igfRun);
  $('#btnIgStop').classList.toggle('hidden', !igfRun);
  btn.disabled = !todo.length;
  btn.textContent = !todo.length ? (missing.length ? '都找過了' : '開始找') : rows.length ? `繼續找剩下的 ${todo.length} 家` : `開始找（${todo.length} 家）`;
  if (!rows.length && !igfRun) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  const row = ({ p, r }) => `<li>
      <label class="igf-pick"><input type="checkbox" data-igf-pick="${p.id}" ${r.pick ? 'checked' : ''} aria-label="存入 ${esc(p.name)} 的 IG"></label>
      <div class="igf-info"><b>${esc(p.name)}</b>
        <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(igLabel(r.url))} ↗</a>
        ${r.reason ? `<span class="muted small">${esc(r.reason)}</span>` : ''}</div>
    </li>`;
  const picked = rows.filter(x => x.r.found && x.r.pick).length;
  box.innerHTML = `
    ${igfRun ? `<p class="igf-progress"><span class="avatar" aria-hidden="true"></span>正在找… ${igfRun.done} / ${igfRun.total} 家${igfRun.stop ? '（找完這幾家就暫停）' : ''}</p>` : ''}
    ${sure.length ? `<h4>找到了 <span class="muted small">${sure.length} 家・很有把握，已經幫你勾好</span></h4><ul class="igf-list">${sure.map(row).join('')}</ul>` : ''}
    ${maybe.length ? `<h4>可能是 <span class="muted small">${maybe.length} 家・點連結看看，對的再勾</span></h4><ul class="igf-list">${maybe.map(row).join('')}</ul>` : ''}
    ${none.length ? `<details class="igf-none"><summary>沒找到 ${none.length} 家</summary><p class="small muted">${none.map(x => esc(x.p.name)).join('、')}</p></details>` : ''}
    ${errs.length ? `<p class="small danger">${errs.length} 家沒找成功（${esc(errs[0].r.error)}），按「繼續找」會再試一次。</p>` : ''}
    ${!igfRun && (sure.length || maybe.length) ? `<button class="primary" id="btnIgApply" ${picked ? '' : 'disabled'}>存入勾選的 ${picked} 家</button>` : ''}
    ${!igfRun ? `<button class="chip-btn igf-reset" id="btnIgReset">清除搜尋結果</button>` : ''}`;
  box.classList.remove('hidden');
}

function applyIgFind() {
  let n = 0;
  for (const p of places) {
    const r = igfResult(p);
    if (!p.ig && r?.found && r.pick) { p.ig = r.url; delete igf[p.id]; n++; }
  }
  if (!n) return;
  savePlaces(); saveIgf(); renderAll(); renderIgFind();
  toast(`已幫 ${n} 家存好 IG 連結`);
}

/* ---------- 圖片處理 ---------- */
function loadImage(fileOrBlob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fileOrBlob);
    const img = new Image();
    img.onload = () => { resolve(img); setTimeout(() => URL.revokeObjectURL(url), 1000); };
    img.onerror = () => reject(new Error('讀不到這張圖片'));
    img.src = url;
  });
}
function drawScaled(img, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
  return c;
}
const resizeBlob = (img, maxSide, q) => new Promise(r => drawScaled(img, maxSide).toBlob(r, 'image/jpeg', q));

/* ---------- 地址 → 座標（OpenStreetMap Nominatim） ---------- */
// 台灣本島＋澎湖、金門、馬祖
const inTaiwan = ({ lat, lng }) => lat > 21.7 && lat < 26.5 && lng > 118 && lng < 122.2;
const normTW = s => String(s || '').replace(/臺/g, '台').replace(/\s+/g, '');
// 地址看起來是國外（日文假名、韓文、或明寫國外地名）才放寬到其他國家；其他一律只找台灣
const OVERSEAS_RE = /[぀-ヿ가-힯]|日本|東京|大阪|京都|福岡|沖繩|北海道|[都道府]県|丁目|韓國|首爾|釜山|香港|澳門|新加坡|泰國|曼谷/;
const isOverseas = p => OVERSEAS_RE.test(p.address || '');
function twCityOf(p) { const c = cityOf(p); return CITIES.includes(c) ? c : null; }

function addressCandidates(p) {
  const out = []; // [查詢字串, 是否只是約略位置]
  const a = normTW(p.address);
  const city = twCityOf(p);
  if (a) {
    out.push([a, false]);
    const noFloor = a.replace(/(\d+|[一二三四五六七八九十]+)(樓|F|f)(之\d+)?.*$/, '').replace(/[、,，].*$/, '');
    if (noFloor !== a) out.push([noFloor, false]);
    const noNum = noFloor.replace(/\d+(之\d+)?號.*$/, '');
    if (noNum !== noFloor) out.push([noNum, true]);
    const road = a.match(/^(.*?(路|街|大道)([一二三四五六七八九十]+段)?)/);
    if (road) out.push([road[1], true]);
    const dist = a.match(/^(\d*)(.*?[市縣].*?[區鄉鎮市])/);
    if (dist) out.push([dist[2], true]);
  }
  if (p.name) out.push([city ? `${city} ${p.name}` : p.name, true]);
  const seen = new Set();
  return out.map(([q, approx]) => [q.replace(/^\d{3,6}/, ''), approx]).filter(([q]) => q && !seen.has(q) && seen.add(q));
}

// 結果要合理：台灣地址必須落在台灣，而且在同一個縣市
function plausible(p, hit) {
  const pt = { lat: +hit.lat, lng: +hit.lon };
  if (isOverseas(p)) return true;
  if (!inTaiwan(pt)) return false;
  const city = twCityOf(p);
  if (!city) return true;
  const where = normTW(hit.display_name);
  const olds = Object.entries(OLD_COUNTIES).filter(([, c]) => c === city).map(([o]) => o);
  return [city, ...olds].some(c => where.includes(c));
}

async function geocode(p) {
  const cc = isOverseas(p) ? 'tw,jp,kr,hk,mo,sg,th' : 'tw';
  for (const [q, approx] of addressCandidates(p)) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=zh-TW&countrycodes=${cc}&q=${encodeURIComponent(q)}`;
      const r = await fetch(url, { headers: { Accept: 'application/json' } });
      if (r.ok) {
        const hit = (await r.json()).find(h => plausible(p, h));
        if (hit) return { lat: +hit.lat, lng: +hit.lon, approx };
      }
    } catch (e) { console.warn('geocode', e); }
    await sleep(1100); // Nominatim 每秒最多 1 次
  }
  return null;
}

// 舊版可能把台灣的店定位到國外（例如只用店名搜尋時找到日本同名店），找出來重新定位
function needsRelocate(p) {
  return hasLoc(p) && !isOverseas(p) && !inTaiwan(p);
}

async function locatePlace(p, { silent = false } = {}) {
  if (!silent) toast(`正在找「${p.name}」的位置…`);
  const g = await geocode(p);
  const cur = places.find(x => x.id === p.id);
  if (!cur) return;
  if (g) {
    cur.lat = g.lat; cur.lng = g.lng; cur.geoSource = g.approx ? 'approx' : 'address';
    savePlaces(); renderAll();
    if (!silent) toast(`已在地圖上標出「${cur.name}」`);
    if (map && !silent) map.setView([cur.lat, cur.lng], 16);
    checkNearby();
  } else if (!silent) {
    toast(`找不到「${cur.name}」的位置，可以編輯地址寫完整一點再試`, 4500);
  }
  if (!g) { cur.geoTried = true; savePlaces(); }
  if (openDetailId === cur.id) renderDetail(cur);
}

/* =========================================================
   清單
   ========================================================= */
function allCategories() {
  const used = places.flatMap(catsOf);
  return [...new Set([...CATS, ...used])];
}

function cityOf(p) {
  const a = (p.address || '').replace(/臺/g, '台').replace(/\s+/g, '');
  if (!a) return CITY_NONE;
  let best = null, at = Infinity;
  for (const [name, city] of [...CITIES.map(c => [c, c]), ...Object.entries(OLD_COUNTIES)]) {
    const i = a.indexOf(name);
    if (i >= 0 && i < at) { at = i; best = city; }
  }
  return best || CITY_OTHER;
}
const CITY_ORDER = [...CITIES, CITY_OTHER, CITY_NONE];

function visiblePlaces() {
  return places.filter(p =>
    (filter.status === 'all' || (filter.status === 'done') === !!p.visited) &&
    (!filter.cats.size || catsOf(p).some(c => filter.cats.has(c))) &&
    (filter.city === '全部' || cityOf(p) === filter.city));
}

function sortPlaces(arr) {
  const d = p => (me && hasLoc(p)) ? distM(me, p) : Infinity;
  const by = {
    distance: (a, b) => d(a) - d(b) || (b.want || 0) - (a.want || 0),
    want: (a, b) => (b.want || 0) - (a.want || 0) || d(a) - d(b),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0) || (b.want || 0) - (a.want || 0),
    new: (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
  }[filter.sort];
  return [...arr].sort(by);
}

function renderCatFilter() {
  const used = [...new Set(places.flatMap(catsOf))];
  const el = $('#catFilter');
  el.parentElement.classList.toggle('hidden', !used.length);
  if (!used.length) { el.innerHTML = ''; return; }
  for (const c of filter.cats) if (!used.includes(c)) filter.cats.delete(c);
  const ordered = allCategories().filter(c => used.includes(c));
  el.innerHTML = ['全部', ...ordered].map(c => {
    const n = c === '全部' ? places.length : places.filter(p => catsOf(p).includes(c)).length;
    const on = c === '全部' ? !filter.cats.size : filter.cats.has(c);
    return `<button class="chip ${on ? 'active' : ''}" data-cat="${esc(c)}" aria-pressed="${on}">${esc(c)}<span class="n">${n}</span></button>`;
  }).join('');
}

function renderCityFilter() {
  const el = $('#cityFilter');
  const counts = new Map();
  for (const p of places) { const c = cityOf(p); counts.set(c, (counts.get(c) || 0) + 1); }
  el.parentElement.classList.toggle('hidden', !places.length);
  if (!places.length) { el.innerHTML = ''; return; }
  if (filter.city !== '全部' && !counts.has(filter.city)) filter.city = '全部';
  const ordered = CITY_ORDER.filter(c => counts.has(c));
  el.innerHTML = ['全部', ...ordered].map(c => {
    const n = c === '全部' ? places.length : counts.get(c);
    return `<button class="chip ${filter.city === c ? 'active' : ''}" data-city="${esc(c)}">${esc(c)}<span class="n">${n}</span></button>`;
  }).join('');
}

const miniPaws = n => `<span class="mini-paws" aria-label="${n} 分">${'<i></i>'.repeat(n)}</span>`;

function renderList() {
  const list = sortPlaces(visiblePlaces());
  const nearIds = new Set(nearbyList().map(x => x.p.id));
  $('#empty').classList.toggle('hidden', places.length > 0);
  if (places.length && !list.length) {
    $('#list').innerHTML = `<p class="muted center small">這裡還沒有店家。</p>`;
    return;
  }
  $('#list').innerHTML = list.map(p => {
    const dist = me && hasLoc(p) ? fmtDist(distM(me, p)) : (hasLoc(p) ? '' : '未定位');
    const score = p.visited
      ? (p.rating ? `<span class="tag outline">評分 ${miniPaws(p.rating)}</span>` : `<span class="tag outline">待評分</span>`)
      : (p.want ? `<span class="tag outline">想吃 ${miniPaws(p.want)}</span>` : '');
    const memId = (p.visited && p.photos?.[0]) || p.cover?.[0];
    const thumb = memId
      ? `<img class="thumb" data-pid="${memId}" alt="" style="object-position:50% ${coverY(p, memId)}%">`
      : `<div class="thumb art">${window.foodArt ? foodArt(p.category) : esc(catChar(p.category))}</div>`;
    const items = (p.items || []).filter(Boolean);
    return `<button class="card ${nearIds.has(p.id) ? 'near' : ''}" data-open="${p.id}">
      ${thumb}
      <div class="card-main">
        <div class="card-title">${esc(p.name)}</div>
        <div class="card-sub">${esc(p.address || '沒有地址')}</div>
        <div class="card-sub">${items.length ? esc(items.join('・')) : ''}</div>
        <div class="card-meta">
          ${catsOf(p).map(c => `<span class="tag">${esc(c)}</span>`).join('')}
          ${p.visited ? '<span class="tag done">去過</span>' : ''}
          ${score}
          <span class="dist">${dist}</span>
        </div>
      </div>
    </button>`;
  }).join('');
  hydratePhotos($('#list'));
}

function renderAll() {
  renderCatFilter();
  renderCityFilter();
  renderList();
  renderMarkers();
  renderNearbyBanner(nearbyList());
  renderAreaPanel();
}

/* =========================================================
   抽屜 / 覆蓋層
   ========================================================= */
function openSheet(id) {
  $$('.sheet').forEach(s => s.classList.add('hidden'));
  $('#backdrop').classList.remove('hidden');
  $('#' + id).classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}
function closeSheets() {
  $$('.sheet').forEach(s => { s.classList.add('hidden'); s.classList.remove('dragging', 'settling'); s.style.transform = ''; });
  $('#backdrop').classList.add('hidden');
  $('#backdrop').style.opacity = '';
  document.body.style.overflow = '';
  openDetailId = null;
}
/* ---------- 下滑關閉抽屜 ----------
   從頂部把手／標題往下拖一定能關；內容已捲到最上面時，從內容往下拖也能關。
   新增表單只接受從把手／標題拖，避免填到一半誤滑掉。 */
function dismissSheet(sheet) {
  sheet.classList.remove('dragging');
  sheet.classList.add('settling');
  sheet.style.transform = 'translateY(100%)';
  $('#backdrop').style.opacity = '0';
  setTimeout(() => { draft = null; closeSheets(); }, 220);
}
function enableSwipeToClose(sheet, { fromBody = true } = {}) {
  const body = $('.sheet-body', sheet);
  const backdrop = $('#backdrop');
  let x0 = 0, y0 = 0, t0 = 0, dy = 0, state = null; // null | 'maybe' | 'drag'
  sheet.addEventListener('touchstart', e => {
    state = null;
    if (e.touches.length !== 1) return;
    const inBody = body.contains(e.target);
    if (inBody && (!fromBody || body.scrollTop > 0 || e.target.closest('textarea, input[type=range]'))) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = e.timeStamp; dy = 0; state = 'maybe';
  }, { passive: true });
  sheet.addEventListener('touchmove', e => {
    if (!state) return;
    dy = e.touches[0].clientY - y0;
    if (state === 'maybe') {
      const dx = e.touches[0].clientX - x0;
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { state = null; return; } // 左右滑＝看封面照片
      if (dy > 8) { state = 'drag'; sheet.classList.add('dragging'); }
      else if (dy < -8) { state = null; return; } // 往上＝正常捲動
      else return;
    }
    if (e.cancelable) e.preventDefault();
    const d = Math.max(0, dy);
    sheet.style.transform = `translateY(${d}px)`;
    backdrop.style.opacity = String(Math.max(0.15, 1 - d / Math.max(1, sheet.offsetHeight)));
  }, { passive: false });
  const end = e => {
    if (state !== 'drag') { state = null; return; }
    state = null;
    const speed = dy / Math.max(1, e.timeStamp - t0); // px/ms
    if (dy > Math.min(140, sheet.offsetHeight * 0.25) || (dy > 40 && speed > 0.5)) return dismissSheet(sheet);
    sheet.classList.remove('dragging');
    sheet.classList.add('settling');
    sheet.style.transform = ''; backdrop.style.opacity = '';
    setTimeout(() => sheet.classList.remove('settling'), 240);
  };
  sheet.addEventListener('touchend', end);
  sheet.addEventListener('touchcancel', end);
}

const closeOverlays = () => { $$('.overlay').forEach(o => o.classList.add('hidden')); viewing = null; if (ce?.revoke) URL.revokeObjectURL(ce.revoke); ce = null; };

/* ---------- 貓掌評分元件（掌的圖案跟著主題貓） ---------- */
function mountPaws(el, value, labels, onChange) {
  const draw = v => {
    el.innerHTML = [1, 2, 3, 4, 5].map(i =>
      `<button type="button" class="paw ${i <= v ? 'on' : ''}" data-v="${i}" aria-label="${i} 分"></button>`).join('') +
      `<span class="paw-label">${v ? labels[v - 1] : '點貓掌評分'}</span>`;
  };
  draw(value || 0);
  el.onclick = e => {
    const b = e.target.closest('.paw'); if (!b) return;
    let v = +b.dataset.v;
    if (v === value) v = 0; // 再點一次同一顆＝清除
    value = v; draw(v); onChange(v);
  };
}

/* ---------- 新增 / 編輯 ---------- */
function openEdit(p = null) {
  // cover：拜訪前的照片。已存的是 {id}，剛選的是 {full, thumb, url}（按「收進口袋」才真正存）
  const cover = p ? (p.cover || []).map(id => ({ id, y: coverY(p, id) })) : [];
  draft = p
    ? { id: p.id, categories: [...catsOf(p)], want: p.want || 0, suggestions: [], cover, busy: 0, aiBusy: false }
    : { id: null, categories: [], want: 0, suggestions: [], cover, busy: 0, aiBusy: false };
  const f = $('#editForm');
  f.reset();
  $('#editTitle').textContent = p ? '編輯店家' : '新增口袋名單';
  if (p) {
    f.elements.name.value = p.name || ''; f.elements.address.value = p.address || ''; f.elements.note.value = p.note || '';
    f.elements.ig.value = p.ig || '';
    (p.items || []).forEach((it, i) => { if (f.elements['item' + i]) f.elements['item' + i].value = it || ''; });
  }
  $('#igImportUrl').value = '';
  $('#igLinkHint').textContent = '';
  $('#btnShot').disabled = false;
  $('#igImport').classList.toggle('hidden', !!p);
  $('#btnRemove').classList.toggle('hidden', !p);
  $('#aiStatus').className = 'ai-status hidden';
  $('#suggestBox').classList.add('hidden');
  renderCatPicker();
  renderPrePhotos();
  updateSaveBtn();
  checkDraftDup();
  mountPaws($('#wantPaws'), draft.want, WANT_LABELS, v => { draft.want = v; });
  openSheet('sheetEdit');
}

function updateSaveBtn() {
  const b = $('#btnSave');
  const busy = !!draft && (draft.busy > 0 || draft.aiBusy);
  b.disabled = busy;
  b.textContent = draft && draft.busy > 0 ? '照片處理中…' : (draft?.id ? '儲存' : '收進口袋');
}

/* ---------- 新增 / 編輯時就能放拜訪前的照片 ---------- */
function renderPrePhotos() {
  if (!draft) return;
  const el = $('#prePhotos');
  el.innerHTML = `
    <button type="button" class="pre-add" data-pre-add ${draft.busy ? 'disabled' : ''}>
      ${draft.busy ? '<span class="small">處理中…</span>' : '<span class="paw-img" aria-hidden="true"></span><span>加照片</span>'}
    </button>` +
    draft.cover.map((c, i) => `
    <div class="pre-ph" data-pre-edit="${i}" role="button" tabindex="0" aria-label="調整第 ${i + 1} 張照片的位置">
      ${c.id ? `<img data-pid="${c.id}" alt="" style="object-position:50% ${c.y}%">` : `<img src="${c.url}" alt="" style="object-position:50% ${c.y}%">`}
      <span class="pre-adj" aria-hidden="true">調整</span>
      ${i === 0 ? '<span class="pre-first">封面</span>' : ''}
      <button type="button" class="pre-del" data-pre-del="${i}" aria-label="移除這張照片">×</button>
    </div>`).join('');
  $('#prePhotosHint').classList.toggle('hidden', !draft.cover.length);
  hydratePhotos(el);
}

async function addPrePhotos(files) {
  const d = draft;
  if (!d || !files.length) return;
  d.busy++; renderPrePhotos(); updateSaveBtn();
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue;
    try {
      const img = await loadImage(file);
      const [full, thumb] = await Promise.all([resizeBlob(img, 1600, 0.82), resizeBlob(img, 420, 0.72)]);
      d.cover.push({ full, thumb, url: URL.createObjectURL(thumb), y: 50 });
      if (draft === d) renderPrePhotos();
    } catch (e) { console.error(e); toast('有一張照片讀不到，請換一張'); }
  }
  d.busy--;
  if (draft !== d) return; // 表單已關閉
  renderPrePhotos(); updateSaveBtn();
}

function renderCatPicker() {
  const cats = allCategories();
  for (const c of draft.categories) if (!cats.includes(c)) cats.push(c);
  $('#catPicker').innerHTML = cats.map(c =>
    `<button type="button" class="chip ${draft.categories.includes(c) ? 'active' : ''}" data-pick="${esc(c)}" aria-pressed="${draft.categories.includes(c)}">${esc(c)}${draft.categories[0] === c && draft.categories.length > 1 ? '<span class="n">主</span>' : ''}</button>`).join('');
}

function setAiStatus(kind, html) {
  const el = $('#aiStatus');
  el.className = 'ai-status ' + (kind || '');
  el.innerHTML = html;
}

// 把 Claude 從截圖讀到的資料填進表單
function applyExtract(d, r) {
  const f = $('#editForm');
  if (r.name) f.elements.name.value = r.name + (r.branch ? ' ' + r.branch : '');
  if (r.address) f.elements.address.value = r.address;
  if (r.category && !d.categories.includes(r.category)) { d.categories.push(r.category); renderCatPicker(); }
  if (r.note && !f.elements.note.value) f.elements.note.value = r.note;
  checkDraftDup();
  const sug = [...d.suggestions, ...r.dishes.filter(x => !d.suggestions.includes(x))];
  d.suggestions = sug.slice(0, 6);
  renderSuggestions();
}

const avatarHTML = still => `<div class="avatar" ${still ? 'style="animation:none"' : ''} aria-hidden="true"></div>`;
const aiBtn = (attr, label) => `<button type="button" class="chip-btn shot-btn" ${attr}>${label}</button>`;
const msgHTML = (text, btns = '') => `<div class="ai-msg"><span>${text}</span>${btns ? `<div class="ai-btns">${btns}</div>` : ''}</div>`;

// ① IG 連結：只存進「IG 連結」欄，不叫 AI、不花錢
function setIgLink(raw) {
  const inp = $('#igImportUrl'), hint = $('#igLinkHint');
  const txt = String(raw || '').trim();
  const url = normIG(txt);
  if (!url) {
    hint.textContent = txt ? '這看起來不是連結，請貼上 instagram.com 的網址' : '';
    hint.classList.toggle('bad', !!txt);
    return false;
  }
  inp.value = url;
  $('#editForm').elements.ig.value = url;
  hint.textContent = '✓ 連結存好了，接著上傳這篇的截圖';
  hint.classList.remove('bad');
  return true;
}

async function pasteIgLink() {
  const inp = $('#igImportUrl');
  if (inp.value.trim()) return setIgLink(inp.value);
  let text = '';
  try { text = (await navigator.clipboard?.readText?.()) || ''; } catch {}
  if (!text || !setIgLink(text)) { inp.focus(); if (!text) toast('在框裡長按就可以貼上', 2500); }
}

// ② 截圖：Claude 讀出店名、地址、分類、品項
async function handleShot(file) {
  const d = draft;
  if (!d || d.aiBusy || !file) return;
  if (!file.type.startsWith('image/')) return toast('請選擇圖片檔');
  if (!settings.apiKey) return setAiStatus('err', '還沒設定 Claude API Key，請先手動填寫；到右上角設定好就能從截圖自動填。');
  let img;
  try { img = await loadImage(file); } catch (e) { return toast(e.message); }
  setAiStatus('', `${avatarHTML()}<span>${esc(curCatName())}正在看截圖…</span>`);
  d.aiBusy = true; updateSaveBtn(); $('#btnShot').disabled = true;
  try {
    const dataUrl = drawScaled(img, 1568).toDataURL('image/jpeg', 0.85);
    const r = await readScreenshot(dataUrl.split(',')[1], 'image/jpeg');
    if (draft !== d) return; // 使用者已關閉
    if (!r.is_restaurant || (!r.name && !r.address)) {
      setAiStatus('err', msgHTML('這張圖上看不出是哪家店，可以換一張（有店名、地址的那一張最好），或手動填寫。', aiBtn('data-shot', '換一張截圖')));
      return;
    }
    applyExtract(d, r);
    d.lastShot = r;
    if (r.address) setAiStatus('ok', `${avatarHTML(true)}<span>填好了！請確認一下資料。</span>`);
    else setAiStatus('ok', `${avatarHTML(true)}${msgHTML(`填好了，但截圖上沒有地址。可以換一張有地址的截圖，或讓${esc(curCatName())}上網查（約 US$0.03）。`, aiBtn('data-find-addr', '上網查地址') + aiBtn('data-shot', '換一張截圖'))}`);
  } catch (e) {
    console.error(e);
    if (draft === d) setAiStatus('err', e.status === 401 ? esc(e.message) : msgHTML(`截圖解析失敗：${esc(e.message)}。可以再試一次，或手動填寫。`, aiBtn('data-shot', '再試一次')));
  } finally {
    d.aiBusy = false;
    if (draft === d) { updateSaveBtn(); $('#btnShot').disabled = false; }
  }
}

// ③ 截圖上沒有地址：按了才上網查
async function handleFindAddr() {
  const d = draft;
  if (!d || d.aiBusy) return;
  const f = $('#editForm');
  const name = f.elements.name.value.trim();
  if (!name) { f.elements.name.focus(); return toast('先填店名才能查地址'); }
  let handle = '';
  try {
    const seg = new URL(normIG(f.elements.ig.value) || 'x:').pathname.split('/').filter(Boolean);
    if (seg.length && !['p', 'reel', 'reels', 'tv', 'stories'].includes(seg[0])) handle = seg[0];
  } catch {}
  setAiStatus('', `${avatarHTML()}<span>${esc(curCatName())}正在上網查「${esc(name)}」的地址…</span>`);
  d.aiBusy = true; updateSaveBtn(); $('#btnShot').disabled = true;
  try {
    const r = await findAddress({ name, note: d.lastShot?.note || '', dishes: d.lastShot?.dishes || [], handle });
    if (draft !== d) return;
    if (!r.found) { setAiStatus('err', msgHTML(`查不到確定的地址${r.reason ? `（${esc(r.reason)}）` : ''}，可以換一張有地址的截圖，或自己填。`, aiBtn('data-shot', '換一張截圖'))); return; }
    f.elements.address.value = r.address;
    checkDraftDup();
    setAiStatus('ok', `${avatarHTML(true)}<span>查到地址了${r.reason ? `：${esc(r.reason)}` : ''}。請確認一下是不是這間。</span>`);
  } catch (e) {
    console.error(e);
    if (draft === d) setAiStatus('err', msgHTML(`查地址失敗：${esc(e.message)}。`, aiBtn('data-find-addr', '再查一次')));
  } finally {
    d.aiBusy = false;
    if (draft === d) { updateSaveBtn(); $('#btnShot').disabled = false; }
  }
}

function renderSuggestions() {
  const box = $('#suggestBox');
  if (!draft.suggestions.length) { box.classList.add('hidden'); return; }
  $('#suggestChips').innerHTML = draft.suggestions.map(s => `<button type="button" class="chip" data-sug="${esc(s)}">＋ ${esc(s)}</button>`).join('');
  box.classList.remove('hidden');
}

/* ---------- 重複偵測 ----------
   店名：忽略空白、標點、全形半形、大小寫。地址：再把「臺」當「台」、去掉郵遞區號和「台灣」、
   國字段號轉數字，只比到「號」為止（樓層不同也算同一個地址）。 */
const normName = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
function addrKey(s) {
  let a = String(s || '').normalize('NFKC').toLowerCase().replace(/臺/g, '台').replace(/[\s\p{P}\p{S}]/gu, '');
  a = a.replace(/^(台灣|taiwan)/, '').replace(/^\d{3,6}/, '').replace(/^(台灣|taiwan)/, '');
  a = a.replace(/([一二三四五六七八九])段/g, (_, c) => '一二三四五六七八九'.indexOf(c) + 1 + '段');
  const i = a.indexOf('號');
  if (i > 0) a = a.slice(0, i + 1);
  return a.length >= 6 ? a : '';
}
// 回傳 [{ p, why, strong }]，strong＝很可能是同一家（新增時會再問一次）
function findDuplicates(name, address, excludeId = null) {
  const n = normName(name), a = addrKey(address);
  if (!n && !a) return [];
  const out = [];
  for (const p of places) {
    if (p.id === excludeId) continue;
    const pn = normName(p.name), pa = addrKey(p.address);
    const sameAddr = !!a && a === pa;
    const addrConflict = !!a && !!pa && a !== pa;
    const short = Math.min(n.length, pn.length), long = Math.max(n.length, pn.length);
    const nameLike = !!n && !!pn && short >= 2 && short / long >= 0.4 && (n.includes(pn) || pn.includes(n));
    let why = '', strong = true;
    if (n && n === pn) {
      if (addrConflict) { why = '同名但地址不同，可能是別家分店'; strong = false; }
      else why = sameAddr ? '店名和地址都一樣' : '店名一樣';
    } else if (nameLike && !addrConflict) why = sameAddr ? '店名很像、地址一樣' : '店名很像';
    else if (sameAddr) why = '地址一樣';
    if (why) out.push({ p, why, strong });
  }
  return out.sort((x, y) => y.strong - x.strong);
}
function dupRowHTML({ p, why }) {
  return `<li>
    <div class="dup-info"><b>${esc(p.name)}</b>
      <span class="muted small">${esc([why, p.visited && '已去過'].filter(Boolean).join('・'))}${p.address ? `<br>${esc(p.address)}` : ''}</span></div>
    <button type="button" class="chip-btn" data-dup-open="${p.id}">看這家</button>
  </li>`;
}
function checkDraftDup() {
  const box = $('#dupWarn');
  if (!draft) { box.classList.add('hidden'); return []; }
  const f = $('#editForm');
  const dups = findDuplicates(f.elements.name.value, f.elements.address.value, draft.id);
  if (!dups.length) { box.classList.add('hidden'); box.innerHTML = ''; return dups; }
  const anyStrong = dups.some(x => x.strong);
  box.innerHTML = `<p><b>${anyStrong ? '口袋裡好像已經有這家了' : '口袋裡有同名的店'}</b></p>
    <ul class="dup-list">${dups.slice(0, 3).map(dupRowHTML).join('')}</ul>
    ${dups.length > 3 ? `<p class="muted small">還有 ${dups.length - 3} 家也很像</p>` : ''}
    <p class="muted small">如果是不同分店，照常收進口袋就好。</p>`;
  box.classList.remove('hidden');
  return dups;
}
function openDupPlace(id) {
  if (draft) for (const c of draft.cover) if (!c.id) URL.revokeObjectURL(c.url);
  draft = null;
  openDetail(id);
}

// 設定頁：把現有名單裡疑似重複的店分組列出來
function renderDupReport() {
  const el = $('#dupReport');
  const parent = new Map(places.map(p => [p.id, p.id]));
  const find = id => { while (parent.get(id) !== id) id = parent.get(id); return id; };
  const whyOf = new Map();
  for (const p of places) for (const d of findDuplicates(p.name, p.address, p.id)) {
    if (!d.strong) continue;
    parent.set(find(p.id), find(d.p.id));
    if (!whyOf.has(p.id)) whyOf.set(p.id, d.why);
  }
  const groups = new Map();
  for (const p of places) if (whyOf.has(p.id)) {
    const r = find(p.id);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(p);
  }
  const list = [...groups.values()].filter(g => g.length > 1);
  el.innerHTML = list.length
    ? `<p class="small">找到 ${list.length} 組可能重複，點「看這家」進去，把多的那家刪掉就好：</p>` +
      list.map(g => `<ul class="dup-list group">${g.map(p => dupRowHTML({ p, why: p.createdAt ? `${new Date(p.createdAt).toLocaleDateString('zh-TW')} 加入` : '' })).join('')}</ul>`).join('')
    : '<p class="small">沒有重複的店家，口袋很整齊。</p>';
  el.classList.remove('hidden');
}

async function saveEdit(e) {
  e.preventDefault();
  const d = draft;
  if (!d) return;
  if (d.busy || d.aiBusy) return toast('還在處理中，等一下再按');
  const f = $('#editForm');
  const name = f.elements.name.value.trim();
  if (!name) return toast('請填店名');
  const items = [0, 1, 2].map(i => f.elements['item' + i].value.trim());
  const address = f.elements.address.value.trim();
  const ig = normIG(f.elements.ig.value);
  if (ig === null) { f.elements.ig.focus(); return toast('IG 連結看不懂，請貼上 instagram.com 的網址或 @帳號', 4000); }
  let p = d.id && places.find(x => x.id === d.id);
  const isNew = !p;
  if (isNew) {
    const dup = findDuplicates(name, address).find(x => x.strong);
    if (dup && !confirm(`口袋裡已經有「${dup.p.name}」了（${dup.why}）。\n還是要再收一次嗎？`)) return;
  }
  const addrChanged = p && p.address !== address;
  const placeId = p ? p.id : uid();

  // 先把新選的照片存進 IndexedDB，再寫入店家資料
  $('#btnSave').disabled = true;
  const cover = []; let failed = 0;
  try { if (d.cover.some(c => !c.id)) navigator.storage?.persist?.(); } catch {}
  for (const c of d.cover) {
    if (c.id) { cover.push(c.id); continue; }
    const id = uid();
    try { await photoDB.put({ id, placeId, full: c.full, thumb: c.thumb, createdAt: Date.now() }); cover.push(id); c.savedId = id; }
    catch (err) { console.error(err); failed++; }
    URL.revokeObjectURL(c.url);
  }
  const removed = p ? (p.cover || []).filter(id => !cover.includes(id)) : [];
  if (removed.length) await deletePhotoRecords(removed);

  if (isNew) {
    p = { id: placeId, createdAt: Date.now(), visited: false, rating: 0, review: '', got: [false, false, false], photos: [] };
    places.unshift(p);
  }
  Object.assign(p, { name, address, items, note: f.elements.note.value.trim(), categories: d.categories.length ? [...d.categories] : ['其他'], want: d.want, cover });
  p.category = p.categories[0];
  if (ig) p.ig = ig; else delete p.ig;
  if (p.coverPos) for (const id of removed) delete p.coverPos[id];
  for (const c of d.cover) {
    const id = c.id || c.savedId;
    if (!id || !cover.includes(id)) continue;
    if (c.y === 50 && typeof p.coverPos?.[id] !== 'number') continue;
    p.coverPos = p.coverPos || {};
    p.coverPos[id] = c.y;
  }
  delete p.thumb;
  if (addrChanged) { delete p.lat; delete p.lng; }
  savePlaces();
  if (draft === d) { draft = null; closeSheets(); }
  renderAll();
  const added = cover.length - (d.cover.length - d.cover.filter(c => !c.id).length);
  toast(failed ? `有 ${failed} 張照片存不進去，其他都存好了`
    : isNew ? `「${name}」收進口袋了${cover.length ? `（${cover.length} 張照片）` : ''}`
    : added > 0 ? `已更新，加了 ${added} 張照片` : '已更新');
  if (!hasLoc(p) && (address || name)) locatePlace(p);
}

/* ---------- 從口袋移除 ---------- */
async function removePlace(p) {
  const allIds = [...(p.cover || []), ...(p.photos || [])];
  if (!confirm(`確定要把「${p.name}」從口袋移除嗎？${allIds.length ? `\n（${allIds.length} 張照片也會一起刪除）` : ''}\n移除後就找不回來了。`)) return;
  if (draft?.id === p.id) { draft.cover.forEach(c => c.url && URL.revokeObjectURL(c.url)); draft = null; }
  await deletePhotoRecords(allIds);
  places = places.filter(x => x.id !== p.id);
  if (igf[p.id]) { delete igf[p.id]; saveIgf(); }
  savePlaces(); closeSheets(); renderAll(); renderIgFind();
  toast(`已把「${p.name}」從口袋移除`);
}

/* ---------- 詳情 ---------- */
function openDetail(id) {
  const p = places.find(x => x.id === id); if (!p) return;
  openSheet('sheetDetail');
  openDetailId = id;
  renderDetail(p);
}

/* ---------- 封面照片（去之前先放的照片，像 FB 封面一樣全幅、可左右滑） ---------- */
function coverHTML(p) {
  const ids = p.cover || [];
  if (!ids.length) return `
    <div class="cover">
      <button class="cover-empty" data-act="addCover">
        <span class="cover-art" aria-hidden="true">${window.foodArt ? foodArt(p.category) : ''}</span>
        <span><b>放幾張想吃的照片</b><small>菜單、餐點、店門口…去之前先看著期待一下</small></span>
        <span class="cover-plus" aria-hidden="true">＋</span>
      </button>
    </div>`;
  const many = ids.length > 1;
  return `
    <div class="cover">
      <div class="cover-track" id="coverTrack">
        ${ids.map((id, i) => `<button class="cover-slide" data-cover="${i}" aria-label="看第 ${i + 1} 張照片的全貌"><img data-pid="${id}" data-kind="full" alt="" style="object-position:50% ${coverY(p, id)}%"></button>`).join('')}
      </div>
      ${many ? `
        <span class="cover-count"><b id="coverIdx">1</b> / ${ids.length}</span>
        ${ids.length <= 10 ? `<div class="cover-dots" id="coverDots">${ids.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}
        <button class="cover-nav prev" data-cover-nav="-1" aria-label="上一張">‹</button>
        <button class="cover-nav next" data-cover-nav="1" aria-label="下一張">›</button>` : ''}
      <div class="cover-tools">
        <button class="cover-pill" data-act="editCover">調整・刪除</button>
        <button class="cover-pill" data-act="addCover">＋ 照片</button>
      </div>
    </div>`;
}
// 封面照片的垂直位置（0 = 靠上、50 = 置中、100 = 靠下）
const coverY = (p, id) => { const y = p.coverPos?.[id]; return typeof y === 'number' ? y : 50; };
let coverCur = 0; // 封面目前顯示第幾張

function bindCover(body, startAt = 0) {
  const track = $('#coverTrack', body);
  coverCur = 0;
  if (!track) return;
  const n = track.children.length;
  const sync = () => {
    const i = Math.max(0, Math.min(n - 1, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
    coverCur = i;
    const idx = $('#coverIdx', body); if (idx) idx.textContent = i + 1;
    $$('#coverDots i', body).forEach((d, k) => d.classList.toggle('on', k === i));
    $$('[data-cover-nav]', body).forEach(b => { b.disabled = b.dataset.coverNav === '-1' ? i === 0 : i === n - 1; });
  };
  track.onscroll = sync;
  if (startAt) track.scrollLeft = startAt * track.clientWidth;
  sync();
}

function renderDetail(p, { coverAt = 0 } = {}) {
  const d = me && hasLoc(p) ? fmtDist(distM(me, p)) : '';
  const mapsQ = encodeURIComponent(`${p.name} ${p.address || ''}`.trim());
  const items = (p.items || []).map((t, i) => ({ t, i })).filter(x => x.t);
  p.photos = p.photos || [];
  p.cover = p.cover || [];
  const body = $('#detailBody');
  body.innerHTML = `
    ${coverHTML(p)}
    <div class="d-head">
      <h2 class="d-name" id="dName">${esc(p.name)}</h2>
      <div class="d-head-act">
        <button class="chip-btn" data-act="edit">編輯</button>
        <button class="chip-btn remove" data-act="delete">移除</button>
      </div>
    </div>
    <div class="card-meta">
      ${catsOf(p).map(c => `<span class="tag">${esc(c)}</span>`).join('')}
      ${p.visited ? '<span class="tag done">去過</span>' : '<span class="tag outline">想去</span>'}
      ${d ? `<span class="dist">距離 ${d}</span>` : ''}
    </div>
    <div class="d-addr">${esc(p.address || '沒有地址')}
      ${!hasLoc(p) ? '<br><small class="danger">還沒有地圖位置（可以編輯地址寫完整一點）</small>'
        : p.geoSource === 'approx' ? '<br><small>地圖位置是約略的（找不到門牌，用路名或店名估的）</small>' : ''}</div>
    ${p.ig
      ? `<a class="d-ig" href="${esc(p.ig)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-ig" /></svg><span>${esc(igLabel(p.ig))}</span><small>打開 IG ↗</small></a>`
      : `<button class="d-ig add" data-act="addIG"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-ig" /></svg><span>補上 IG 連結</span></button>`}
    <div class="row">
      <a class="secondary" href="https://www.google.com/maps/search/?api=1&query=${mapsQ}" target="_blank" rel="noopener">導航</a>
      ${hasLoc(p) ? `<button class="secondary" data-act="show">地圖上看</button>` : ''}
      <button class="secondary" data-act="relocate">${hasLoc(p) ? '重新定位' : '找位置'}</button>
    </div>

    <div class="d-section">
      <h4>想吃分數</h4>
      <div class="paws" id="dWant"></div>
    </div>

    <div class="d-section">
      <h4>想吃品項 Top 3 <span class="en">to order</span></h4>
      ${items.length ? `<ul class="order-list">${items.map(({ t, i }) => `
        <li class="${p.got?.[i] ? 'got' : ''}"><span class="rk">${i + 1}</span>${esc(t)}
        <input type="checkbox" data-got="${i}" ${p.got?.[i] ? 'checked' : ''} aria-label="已點"></li>`).join('')}</ul>
        <button class="primary" data-act="order" style="margin-top:10px">點餐小抄（給店員看）</button>`
        : '<p class="muted small">還沒填想吃的品項，按下方「編輯」加上吧。</p>'}
    </div>

    <div class="d-section">
      <h4>拜訪紀錄 <span class="en">memories</span></h4>
      ${p.visited ? `
        <div class="visit-box">
          <div class="small muted">${fmtDate(p.visitedAt)} 去過</div>
          <div style="margin-top:8px;font-family:var(--serif);font-weight:700">整體感覺</div>
          <div class="paws" id="dRate"></div>
          <textarea id="dReview" class="note-area" rows="3" maxlength="500" placeholder="好吃嗎？下次還想點什麼？">${esc(p.review || '')}</textarea>
          <div class="memories" id="memGrid">
            ${p.photos.map(id => `<button class="mem" data-photo="${id}"><img data-pid="${id}" alt="美食回憶"></button>`).join('')}
            <button class="add-mem" data-act="addPhoto"><span class="paw-img" aria-hidden="true"></span>加照片</button>
          </div>
          <button class="chip-btn" data-act="unvisit" style="margin-top:12px">改回「還沒去」</button>
        </div>` : `
        <button class="primary" data-act="visit">我去過了，來評分</button>`}
    </div>

    ${p.note ? `<div class="d-section"><h4>備註</h4><p style="white-space:pre-wrap;margin:0" class="small">${esc(p.note)}</p></div>` : ''}

    <div class="row" style="margin-top:24px">
      <button class="secondary" data-act="edit">編輯</button>
      <button class="secondary danger" data-act="delete">從口袋移除</button>
    </div>`;
  hydratePhotos(body);
  bindCover(body, coverAt);

  mountPaws($('#dWant'), p.want || 0, WANT_LABELS, v => { p.want = v; savePlaces(); renderAll(); });
  if (p.visited) {
    mountPaws($('#dRate'), p.rating || 0, RATE_LABELS, v => { p.rating = v; savePlaces(); renderAll(); });
    $('#dReview').oninput = e => { p.review = e.target.value; savePlaces(); };
  }

  body.onclick = async e => {
    const got = e.target.closest('[data-got]');
    if (got) {
      const i = +got.dataset.got; p.got = p.got || [false, false, false]; p.got[i] = got.checked;
      got.closest('li').classList.toggle('got', got.checked); savePlaces(); return;
    }
    const ph = e.target.closest('[data-photo]');
    if (ph) return openViewer(p, 'photos', Math.max(0, p.photos.indexOf(ph.dataset.photo)));
    const cv = e.target.closest('[data-cover]');
    if (cv) return openViewer(p, 'cover', +cv.dataset.cover);
    const nav = e.target.closest('[data-cover-nav]');
    if (nav) { const t = $('#coverTrack', body); return t?.scrollBy({ left: +nav.dataset.coverNav * t.clientWidth, behavior: 'smooth' }); }
    const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return;
    if (act === 'show') { closeSheets(); window.scrollTo({ top: 0, behavior: 'smooth' }); map?.setView([p.lat, p.lng], 17); markerById.get(p.id)?.openPopup(); }
    if (act === 'order') openOrderCard(p);
    if (act === 'relocate') { delete p.lat; delete p.lng; delete p.geoSource; savePlaces(); renderAll(); locatePlace(p); }
    if (act === 'visit') { p.visited = true; p.visitedAt = Date.now(); savePlaces(); renderAll(); renderDetail(p); toast('記得幫這家評分，也可以放幾張照片當回憶'); }
    if (act === 'unvisit') { p.visited = false; savePlaces(); renderAll(); renderDetail(p); }
    if (act === 'addPhoto') { $('#memoryInput').click(); }
    if (act === 'addCover') { $('#coverInput').click(); }
    if (act === 'editCover') openCoverEdit(p, coverCur);
    if (act === 'edit') openEdit(p);
    if (act === 'addIG') { openEdit(p); const inp = $('#editForm').elements.ig; inp.focus(); inp.scrollIntoView({ block: 'center' }); }
    if (act === 'delete') removePlace(p);
  };
}

/* ---------- 照片：封面（field = 'cover'）／美食回憶（field = 'photos'） ---------- */
async function addPhotos(files, field = 'photos') {
  const p = places.find(x => x.id === openDetailId);
  if (!p || !files.length) return;
  try { navigator.storage?.persist?.(); } catch {}
  toast(`正在存 ${files.length} 張照片…`);
  p[field] = p[field] || [];
  const firstNew = p[field].length;
  let ok = 0;
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue;
    try {
      const img = await loadImage(file);
      const [full, thumb] = await Promise.all([resizeBlob(img, 1600, 0.82), resizeBlob(img, 420, 0.72)]);
      const id = uid();
      await photoDB.put({ id, placeId: p.id, full, thumb, createdAt: Date.now() });
      p[field].push(id); ok++;
    } catch (e) { console.error(e); }
  }
  savePlaces(); renderAll();
  if (openDetailId === p.id) {
    renderDetail(p, { coverAt: field === 'cover' && ok ? firstNew : 0 });
    if (field === 'cover' && ok) $('#detailBody').scrollTop = 0;
  }
  const what = field === 'cover' ? '張想吃的照片' : '張美食回憶';
  toast(ok ? `已加入 ${ok} ${what}` : '照片存不進去，請再試一次');
}

// 全螢幕看照片：可左右滑，照片完整顯示不裁切
function openViewer(p, field, index = 0) {
  const ids = [...(p[field] || [])];
  if (!ids.length) return;
  index = Math.max(0, Math.min(ids.length - 1, index));
  viewing = { placeId: p.id, field, ids, index: -1 };
  const alt = field === 'cover' ? '想吃的照片' : '美食回憶';
  const track = $('#viewerTrack');
  track.innerHTML = ids.map(id => `<div class="viewer-slide"><img data-pid="${id}" data-kind="full" alt="${alt}"></div>`).join('');
  $('#btnAdjustPhoto').classList.toggle('hidden', field !== 'cover');
  $('#viewer').classList.remove('hidden');
  hydratePhotos(track);
  track.onscroll = syncViewer;
  track.scrollLeft = index * track.clientWidth;
  syncViewer();
}

async function syncViewer() {
  if (!viewing) return;
  const track = $('#viewerTrack');
  const n = viewing.ids.length;
  const i = Math.max(0, Math.min(n - 1, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
  if (i === viewing.index) return;
  viewing.index = i;
  $('#viewerCount').textContent = n > 1 ? `${i + 1} / ${n}` : '';
  $$('[data-viewer-nav]').forEach(b => { b.disabled = b.dataset.viewerNav === '-1' ? i === 0 : i === n - 1; b.classList.toggle('hidden', n < 2); });
  $('#viewerDate').textContent = '';
  try {
    const rec = await photoDB.get(viewing.ids[i]);
    if (viewing && viewing.index === i) $('#viewerDate').textContent = rec ? `${fmtDate(rec.createdAt)} 加入` : '';
  } catch {}
}

function stepViewer(dir) {
  const track = $('#viewerTrack');
  track.scrollBy({ left: dir * track.clientWidth, behavior: 'smooth' });
}

// 刪掉一張照片，回傳刪除後應該停在第幾張
async function removePhoto(p, field, photoId) {
  const index = Math.max(0, (p[field] || []).indexOf(photoId));
  await deletePhotoRecords([photoId]);
  p[field] = (p[field] || []).filter(id => id !== photoId);
  if (p.coverPos) delete p.coverPos[photoId];
  savePlaces(); renderAll();
  const next = Math.max(0, Math.min(index, p[field].length - 1));
  if (openDetailId === p.id) renderDetail(p, { coverAt: field === 'cover' ? next : 0 });
  toast('照片已刪除');
  return next;
}

async function deleteViewingPhoto() {
  if (!viewing) return;
  if (!confirm('刪除這張照片？')) return;
  const { placeId, field, ids, index } = viewing;
  const p = places.find(x => x.id === placeId);
  if (!p) return closeOverlays();
  const next = await removePhoto(p, field, ids[index]);
  if (p[field].length) openViewer(p, field, next); else closeOverlays();
}

/* ---------- 封面照片：上下拖曳調整位置、刪除 ---------- */
let ce = null; // { placeId, id, index, y, overflow }；表單裡的照片是 { draft: true, index, y, overflow, revoke }

// 新增／編輯表單裡的照片：點一下就能調整位置（按「收進口袋」才存）
async function openDraftCoverEdit(index = 0) {
  const d = draft;
  if (!d || !d.cover.length) return;
  index = Math.max(0, Math.min(d.cover.length - 1, index));
  const c = d.cover[index];
  let u, revoke = null;
  if (c.id) u = await photoURL(c.id, 'full');
  else u = revoke = URL.createObjectURL(c.full);
  if (!u) return toast('找不到這張照片');
  if (draft !== d) { if (revoke) URL.revokeObjectURL(revoke); return; }
  if (ce?.revoke) URL.revokeObjectURL(ce.revoke);
  ce = { draft: true, index, y: c.y, overflow: 0, revoke };
  $('#ceCount').textContent = d.cover.length > 1 ? `第 ${index + 1} / ${d.cover.length} 張` : '';
  $('#ceDelete').textContent = '移除這張';
  const img = $('#ceImg');
  img.src = u;
  $('#coverEdit').classList.remove('hidden');
  try { await img.decode(); } catch {}
  measureCoverEdit();
}

async function openCoverEdit(p, index = 0) {
  const ids = p.cover || [];
  if (!ids.length) return;
  index = Math.max(0, Math.min(ids.length - 1, index));
  const id = ids[index];
  const u = await photoURL(id, 'full');
  if (!u) return toast('找不到這張照片');
  $$('.overlay').forEach(o => o.classList.add('hidden')); viewing = null;
  ce = { placeId: p.id, id, index, y: coverY(p, id), overflow: 0 };
  $('#ceDelete').textContent = '刪除這張';
  $('#ceCount').textContent = ids.length > 1 ? `第 ${index + 1} / ${ids.length} 張` : '';
  const img = $('#ceImg');
  img.src = u;
  $('#coverEdit').classList.remove('hidden');
  try { await img.decode(); } catch {}
  measureCoverEdit();
}

// 照片用 cover 鋪滿框時，上下超出框多少像素（= 可以拖動的範圍）
function measureCoverEdit() {
  if (!ce) return;
  const img = $('#ceImg'), frame = $('#ceFrame');
  const fw = frame.clientWidth, fh = frame.clientHeight;
  const nw = img.naturalWidth || 1, nh = img.naturalHeight || 1;
  const scale = Math.max(fw / nw, fh / nh);
  ce.overflow = Math.max(0, nh * scale - fh);
  const movable = ce.overflow > 2;
  $('#ceHint').textContent = movable
    ? '用手指上下拖曳照片，框裡就是卡片上看到的樣子'
    : '這張照片的高度剛好放得下，不需要調整上下位置';
  $$('[data-ce-pos]').forEach(b => { b.disabled = !movable; });
  frame.classList.toggle('fixed', !movable);
  applyCoverEditY();
}
function applyCoverEditY() {
  if (!ce) return;
  ce.y = Math.max(0, Math.min(100, ce.y));
  $('#ceImg').style.objectPosition = `50% ${ce.y}%`;
  $$('[data-ce-pos]').forEach(b => b.classList.toggle('on', Math.abs(+b.dataset.cePos - ce.y) < 1));
}

function bindCoverEdit() {
  const frame = $('#ceFrame');
  let drag = null;
  frame.addEventListener('pointerdown', e => {
    if (!ce || ce.overflow <= 2) return;
    drag = { y0: e.clientY, start: ce.y };
    try { frame.setPointerCapture(e.pointerId); } catch {}
    frame.classList.add('dragging');
  });
  frame.addEventListener('pointermove', e => {
    if (!drag) return;
    // 手指往下拖＝照片往下移＝看到比較上面的部分
    ce.y = drag.start - (e.clientY - drag.y0) / ce.overflow * 100;
    applyCoverEditY();
  });
  const end = () => { drag = null; frame.classList.remove('dragging'); };
  frame.addEventListener('pointerup', end);
  frame.addEventListener('pointercancel', end);
  $$('[data-ce-pos]').forEach(b => b.onclick = () => { if (!ce) return; ce.y = +b.dataset.cePos; applyCoverEditY(); });
  window.addEventListener('resize', measureCoverEdit);

  $('#ceOk').onclick = () => {
    if (ce?.draft) {
      const c = draft?.cover[ce.index];
      if (c) { c.y = Math.round(ce.y * 10) / 10; renderPrePhotos(); }
      return closeOverlays();
    }
    const p = ce && places.find(x => x.id === ce.placeId);
    if (p) {
      p.coverPos = p.coverPos || {};
      p.coverPos[ce.id] = Math.round(ce.y * 10) / 10;
      savePlaces(); renderAll();
      if (openDetailId === p.id) renderDetail(p, { coverAt: ce.index });
      toast('照片位置已更新');
    }
    closeOverlays();
  };
  $('#ceDelete').onclick = async () => {
    if (ce?.draft) {
      if (!draft || !confirm('從這次要存的照片裡移除這張？')) return;
      const i = ce.index;
      const [c] = draft.cover.splice(i, 1);
      if (c && !c.id) URL.revokeObjectURL(c.url);
      renderPrePhotos();
      return draft.cover.length ? openDraftCoverEdit(Math.min(i, draft.cover.length - 1)) : closeOverlays();
    }
    const p = ce && places.find(x => x.id === ce.placeId);
    if (!p || !confirm('刪除這張照片？')) return;
    const next = await removePhoto(p, 'cover', ce.id);
    if (p.cover.length) openCoverEdit(p, next); else closeOverlays();
  };
}

function openOrderCard(p) {
  const items = (p.items || []).filter(Boolean);
  $('#orderInner').innerHTML = `
    <figure class="polaroid"><div class="body-img" style="aspect-ratio:1"></div></figure>
    <h2>${esc(p.name)}</h2>
    <ol>${items.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
    <p>麻煩您，我想點這些，謝謝。</p>`;
  $('#orderCard').classList.remove('hidden');
}

/* ---------- 設定 ---------- */
function openSettings() {
  $('#apiKey').value = settings.apiKey || '';
  $('#modelSel').value = settings.model;
  $('#radius').value = settings.radiusKm;
  $('#radiusVal').textContent = settings.radiusKm;
  $('#catNames').innerHTML = THEMES.map((t, i) => `
    <label><span class="avatar" style="--head:url('assets/cats/${t.id}-head.jpg')"></span>
    <input data-catname="${i}" maxlength="8" value="${esc(settings.catNames[i] || t.name)}" aria-label="第 ${i + 1} 隻貓的名字"></label>`).join('');
  updateNotifyState();
  renderIgFind();
  openSheet('sheetSettings');
}
function updateNotifyState() {
  const el = $('#notifyState');
  if (!('Notification' in window)) {
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    el.textContent = ios ? 'iPhone 需要先「加入主畫面」再從主畫面開啟，才能開啟系統通知（iOS 16.4 以上）。目前會用 App 內提示加震動提醒。' : '這個瀏覽器不支援系統通知，會用 App 內提示提醒。';
    return;
  }
  el.textContent = { granted: '通知已開啟', denied: '通知被封鎖，請到瀏覽器／系統設定開啟', default: '尚未開啟通知' }[Notification.permission];
}

const blobToDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });

async function exportData() {
  toast('正在打包備份…');
  const photos = {};
  for (const p of places) for (const id of [...(p.cover || []), ...(p.photos || [])]) {
    try { const rec = await photoDB.get(id); if (rec) photos[id] = { createdAt: rec.createdAt, data: await blobToDataURL(rec.full) }; } catch {}
  }
  const blob = new Blob([JSON.stringify({ app: 'meowfood', version: 2, exportedAt: new Date().toISOString(), places, photos })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `喵食口袋備份-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function importData(file) {
  try {
    const j = JSON.parse(await file.text());
    const incoming = Array.isArray(j) ? j : j.places;
    if (!Array.isArray(incoming)) throw new Error('格式不對');
    toast('匯入中…');
    for (const [id, ph] of Object.entries(j.photos || {})) {
      try {
        const full = await (await fetch(ph.data)).blob();
        const thumb = await resizeBlob(await loadImage(full), 420, 0.72);
        await photoDB.put({ id, full, thumb, createdAt: ph.createdAt || Date.now() });
      } catch (e) { console.warn('photo import', e); }
    }
    const byId = new Map(places.map(p => [p.id, p]));
    let added = 0;
    stripShots(incoming);
    for (const p of incoming) { if (p && p.id && p.name) { if (!byId.has(p.id)) added++; byId.set(p.id, p); } }
    places = [...byId.values()];
    savePlaces(); renderAll(); toast(`匯入完成，新增 ${added} 家`);
  } catch (e) { toast('匯入失敗：' + e.message); }
}

/* ---------- 吐司 ---------- */
let toastTimer;
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.classList.remove('hidden');
  t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
}

/* =========================================================
   事件綁定
   ========================================================= */
function bindEvents() {
  $('#btnAdd').onclick = () => openEdit();
  $('#btnSettings').onclick = openSettings;
  $('#btnLocate').onclick = startWatch;
  $('#btnFitAll').onclick = fitAll;
  $('#mapSearch').onsubmit = runMapSearch;
  $('#mapQuery').oninput = e => { if (!area) $('#mapClear').classList.toggle('hidden', !e.target.value); };
  $('#mapClear').onclick = () => { clearArea(); $('#mapQuery').focus(); };
  $('#areaPanel').onclick = e => {
    if (e.target.closest('[data-area-clear]')) return clearArea();
    const alt = e.target.closest('[data-area-alt]');
    if (alt && area) {
      const i = +alt.dataset.areaAlt, { alts, ...cur } = area;
      showArea(alts[i], [cur, ...alts.filter((_, k) => k !== i)]);
    }
  };
  $('#backdrop').onclick = () => { draft = null; closeSheets(); };
  enableSwipeToClose($('#sheetEdit'), { fromBody: false });
  enableSwipeToClose($('#sheetDetail'));
  enableSwipeToClose($('#sheetSettings'));
  $$('[data-close-overlay]').forEach(b => b.onclick = closeOverlays);
  $('#btnDelPhoto').onclick = deleteViewingPhoto;
  $$('[data-viewer-nav]').forEach(b => b.onclick = () => stepViewer(+b.dataset.viewerNav));
  $('#btnAdjustPhoto').onclick = () => {
    const p = viewing && places.find(x => x.id === viewing.placeId);
    if (p) openCoverEdit(p, viewing.index);
  };
  bindCoverEdit();

  // 主題切換
  $('#catSwitch').onclick = e => {
    const b = e.target.closest('[data-theme-btn]'); if (!b) return;
    applyTheme(b.dataset.themeBtn, { announce: true });
    saveSettings(); updateMeOnMap(); renderAll();
    if (openDetailId) renderDetail(places.find(x => x.id === openDetailId));
  };

  // 任何 data-open 的按鈕（卡片、地圖 popup、附近提醒）
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-open]');
    if (o && !o.closest('.sheet')) openDetail(o.dataset.open);
  });

  $('#statusSeg').onclick = e => {
    const b = e.target.closest('[data-status]'); if (!b) return;
    filter.status = b.dataset.status;
    $$('#statusSeg .seg-btn').forEach(x => x.classList.toggle('active', x === b));
    renderAll();
  };
  $('#sortSel').onchange = e => { filter.sort = e.target.value; renderList(); };
  $('#catFilter').onclick = e => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    const c = b.dataset.cat;
    if (c === '全部') filter.cats.clear();
    else if (filter.cats.has(c)) filter.cats.delete(c);
    else filter.cats.add(c);
    renderAll();
  };
  $('#cityFilter').onclick = e => {
    const b = e.target.closest('[data-city]'); if (!b) return;
    filter.city = b.dataset.city; renderAll();
  };

  // 新增表單
  $('#btnIgPaste').onclick = () => pasteIgLink();
  const linkInp = $('#igImportUrl');
  linkInp.addEventListener('paste', e => {
    const t = e.clipboardData?.getData('text');
    if (t && normIG(t)) { e.preventDefault(); setIgLink(t); }
  });
  linkInp.addEventListener('change', () => setIgLink(linkInp.value));
  linkInp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); setIgLink(linkInp.value); linkInp.blur(); } });
  $('#btnShot').onclick = () => $('#shotInput').click();
  $('#aiStatus').addEventListener('click', e => {
    if (e.target.closest('[data-shot]')) $('#shotInput').click();
    if (e.target.closest('[data-find-addr]')) handleFindAddr();
  });
  $('#shotInput').onchange = e => { handleShot(e.target.files[0]); e.target.value = ''; };
  // 電腦上：直接貼上或拖曳截圖也可以
  document.addEventListener('paste', e => {
    if ($('#sheetEdit').classList.contains('hidden') || !draft || draft.id) return;
    const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/'));
    if (f) { e.preventDefault(); handleShot(f); }
  });
  const igBox = $('#igImport');
  igBox.addEventListener('dragover', e => e.preventDefault());
  igBox.addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer.files].find(x => x.type.startsWith('image/')); if (f) handleShot(f); });
  $('#btnRemove').onclick = () => { const p = draft?.id && places.find(x => x.id === draft.id); if (p) removePlace(p); };
  $('#catPicker').onclick = e => {
    const b = e.target.closest('[data-pick]'); if (!b) return;
    const c = b.dataset.pick, i = draft.categories.indexOf(c);
    if (i >= 0) draft.categories.splice(i, 1); else draft.categories.push(c);
    renderCatPicker();
  };
  $('#btnAddCat').onclick = () => {
    const v = $('#customCat').value.trim(); if (!v) return;
    if (!draft.categories.includes(v)) draft.categories.push(v);
    $('#customCat').value = '';
    renderCatPicker();
  };
  $('#suggestChips').onclick = e => {
    const b = e.target.closest('[data-sug]'); if (!b) return;
    const f = $('#editForm');
    const slot = [0, 1, 2].find(i => !f.elements['item' + i].value.trim());
    if (slot === undefined) return toast('前三名已經填滿了');
    f.elements['item' + slot].value = b.dataset.sug; b.remove();
  };
  $('#editForm').onsubmit = saveEdit;
  $('#editForm').elements.name.addEventListener('input', checkDraftDup);
  $('#editForm').elements.address.addEventListener('input', checkDraftDup);
  $('#dupWarn').onclick = e => { const b = e.target.closest('[data-dup-open]'); if (b) openDupPlace(b.dataset.dupOpen); };
  $('#btnFindDup').onclick = renderDupReport;
  $('#dupReport').onclick = e => { const b = e.target.closest('[data-dup-open]'); if (b) openDetail(b.dataset.dupOpen); };
  $('#prePhotos').onclick = e => {
    if (!draft) return;
    if (e.target.closest('[data-pre-add]')) return $('#prePhotoInput').click();
    const del = e.target.closest('[data-pre-del]');
    if (del) {
      const [c] = draft.cover.splice(+del.dataset.preDel, 1);
      if (c && !c.id) URL.revokeObjectURL(c.url);
      renderPrePhotos();
      return;
    }
    const ed = e.target.closest('[data-pre-edit]');
    if (ed) openDraftCoverEdit(+ed.dataset.preEdit);
  };
  $('#prePhotos').onkeydown = e => {
    const ed = (e.key === 'Enter' || e.key === ' ') && e.target.closest('[data-pre-edit]');
    if (ed) { e.preventDefault(); openDraftCoverEdit(+ed.dataset.preEdit); }
  };
  $('#prePhotoInput').onchange = e => { addPrePhotos([...e.target.files]); e.target.value = ''; };
  $('#memoryInput').onchange = e => { addPhotos([...e.target.files], 'photos'); e.target.value = ''; };
  $('#coverInput').onchange = e => { addPhotos([...e.target.files], 'cover'); e.target.value = ''; };

  // 設定
  $('#radius').oninput = e => { $('#radiusVal').textContent = e.target.value; };
  $('#btnSaveSettings').onclick = () => {
    settings.apiKey = $('#apiKey').value.trim();
    settings.model = $('#modelSel').value;
    settings.radiusKm = +$('#radius').value;
    $$('[data-catname]').forEach(inp => { settings.catNames[+inp.dataset.catname] = inp.value.trim() || THEMES[+inp.dataset.catname].name; });
    saveSettings(); closeSheets();
    renderCatSwitch(); updateMeOnMap(); renderAll();
    if (me) $('#mapStatus').textContent = `定位中・提醒範圍 ${settings.radiusKm} 公里`;
    toast('設定已儲存');
  };
  $('#btnNotify').onclick = async () => {
    if (!('Notification' in window)) return updateNotifyState();
    const r = await Notification.requestPermission();
    updateNotifyState();
    if (r === 'granted') toast('通知開啟了，靠近口袋名單時會提醒你');
  };
  $('#btnTestNotify').onclick = async () => {
    const ok = await showSystemNotification(`${curCatName()}提醒你`, '現在離這家口袋名單很近，可以進去吃。');
    toast(ok ? '已送出系統通知' : '（App 內提示）現在離這家口袋名單很近，可以進去吃。');
  };
  $('#btnIgFind').onclick = () => {
    // 先把剛輸入、還沒按「儲存設定」的 API Key 和模型帶進來
    const k = $('#apiKey').value.trim();
    if (k && k !== settings.apiKey) { settings.apiKey = k; settings.model = $('#modelSel').value; saveSettings(); }
    runIgFind();
  };
  $('#btnIgStop').onclick = () => { if (igfRun) { igfRun.stop = true; igfRun.queue.length = 0; renderIgFind(); } };
  $('#igFind').onclick = e => {
    if (e.target.id === 'btnIgApply') return applyIgFind();
    if (e.target.id === 'btnIgReset') {
      if (!confirm('清除所有搜尋結果？（已經存進店家的 IG 不會被刪掉）')) return;
      igf = {}; saveIgf(); renderIgFind();
    }
  };
  $('#igFind').onchange = e => {
    const c = e.target.closest('[data-igf-pick]'); if (!c) return;
    const r = igf[c.dataset.igfPick]; if (!r) return;
    r.pick = c.checked; saveIgf(); renderIgFind();
  };
  $('#btnExport').onclick = exportData;
  $('#importFile').onchange = e => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; };

  document.addEventListener('keydown', e => {
    if (viewing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return stepViewer(e.key === 'ArrowLeft' ? -1 : 1);
    if (e.key !== 'Escape') return;
    if ($$('.overlay').some(o => !o.classList.contains('hidden'))) return closeOverlays();
    draft = null; closeSheets();
  });

  // 從通知點進來
  navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.type === 'open' && e.data.id) openDetail(e.data.id); });
}

/* =========================================================
   啟動
   ========================================================= */
async function boot() {
  applyTheme(settings.theme);
  initMap();
  bindEvents();
  renderAll();
  if (places.some(hasLoc)) fitAll();

  // 有權限（或無法得知）就直接開始定位；被拒絕則等使用者按按鈕
  let state = 'prompt';
  try { state = (await navigator.permissions.query({ name: 'geolocation' })).state; } catch {}
  if (state !== 'denied') startWatch();
  else $('#mapStatus').textContent = '定位被關閉，點右上按鈕重試';

  // 從通知 / 連結開啟某家店
  const id = new URLSearchParams(location.search).get('id');
  if (id) openDetail(id);

  // 補定位：之前沒找到座標的店家
  let fixed = 0;
  for (const p of places) if (needsRelocate(p)) { delete p.lat; delete p.lng; delete p.geoSource; delete p.geoTried; fixed++; }
  if (fixed) { savePlaces(); renderAll(); }
  const missing = places.filter(p => !hasLoc(p) && (p.address || p.name) && !p.geoTried);
  for (const p of missing) { p.geoTried = true; await locatePlace(p, { silent: true }); }
  if (missing.length) savePlaces();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(e => console.warn('SW', e));
  }
}

/* ---------- 自動更新 ----------
   iPhone 加到主畫面的 App 常常只是從背景叫回來、不會重新載入，所以：
   每次切回 App 都檢查有沒有新版；新版裝好就自動重新載入（正在看店家或填表單時，等離開 App 再載入）。 */
const APP_VERSION = 'v1.17';
let reloadPending = false;
function reloadForUpdate() {
  const busy = draft || openDetailId || $$('.overlay').some(o => !o.classList.contains('hidden'));
  if (busy) { reloadPending = true; return; }
  location.reload();
}
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller; // 第一次安裝不用重新載入
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) reloadForUpdate(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
    else if (reloadPending) location.reload();
  });
}
{
  const last = localStorage.getItem('meowfood.version');
  if (last !== APP_VERSION) {
    localStorage.setItem('meowfood.version', APP_VERSION);
    if (last) setTimeout(() => toast(`已更新到新版 ${APP_VERSION}`), 800);
  }
}

// 從背景切回來時立刻檢查一次
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && me) checkNearby();
});

boot();
