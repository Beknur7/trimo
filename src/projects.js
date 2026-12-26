// Жобалар: монтаж өзі сақталып тұрады, басты беттегі «Жобалар» тізімінен қайта ашылады.
// Бәрі осы құрылғыда, браузердің IndexedDB қоймасында тұрады: видеоның өзі (көшірмесі), фотолар, телефоннан қосылған дыбыс және монтаждың күйі.
import { t } from '../i18n.js';
import { $, fmt, outDuration, S, toast } from './core.js';
import { loadCutout } from './cutout.js';
import { fillRes } from './frame.js';
import { loadSnap, onCommit, snapKey } from './history.js';
import { openSaved } from './open.js';
import { ensureFollow } from './outui.js';
import { picBlob, prepCuts, restorePic } from './pics.js';
import { v } from './play.js';
import { loadSound, restoreFileSound, userFile } from './sound.js';
import { stabWarm } from './stab.js';

let pid = null;      // ашық тұрған жобаның нөмірі
let stored = {};     // осы жобаның қоймаға жазылып қойған файлдары (кілті → true)
let timer = 0;
let saving = false, again = false;
let full = false;    // қоймада орын бітті: қайта-қайта ескертпейміз

// ---------- Қойма ----------

let dbP = null;
function db() {
  dbP = dbP || new Promise((ok, bad) => {
    const rq = window.indexedDB.open('trimo', 1);
    rq.onupgradeneeded = () => {
      rq.result.createObjectStore('projects', { keyPath: 'id' });
      rq.result.createObjectStore('blobs');
    };
    rq.onsuccess = () => ok(rq.result);
    rq.onerror = () => bad(rq.error);
  });
  return dbP;
}
// Бір қоймамен бір әрекет: fn(store) сұраныс қайтарса, соның нәтижесі беріледі.
async function run(store, mode, fn) {
  const d = await db();
  return new Promise((ok, bad) => {
    const tx = d.transaction(store, mode);
    const rq = fn(tx.objectStore(store));
    tx.oncomplete = () => ok(rq ? rq.result : undefined);
    tx.onerror = tx.onabort = () => bad(tx.error);
  });
}
// Файлды қоймаға жазады. Кей браузер (ескі Safari) файлдың өзін қабылдамайды: онда байттары жазылады.
export async function putBlob(key, blob) {
  try {
    await run('blobs', 'readwrite', (s) => s.put(blob, key));
  } catch {
    const buf = await blob.arrayBuffer();
    await run('blobs', 'readwrite', (s) => s.put({ buf, type: blob.type, name: blob.name || '' }, key));
  }
}
export async function getBlob(key) {
  const x = await run('blobs', 'readonly', (s) => s.get(key));
  return x && x.buf ? new File([x.buf], x.name || 'video', { type: x.type }) : x;
}
const range = (id) => window.IDBKeyRange.bound(id + '|', id + '|\uffff');

// ---------- Сақтау ----------

function thumb() {
  try {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = Math.round(96 * S.height / S.width) || 96;
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.6);
  } catch {
    return null;
  }
}

async function save() {
  if (!pid || !S.segs.length || !$('editor').classList.contains('is-on')) return;
  if (saving) { again = true; return; }
  saving = true;
  const id = pid;
  try {
    // Алдымен файлдар: видео, фото, телефоннан қосылған дыбыс. Әрқайсысы бір-ақ рет жазылады.
    const need = [
      ...S.srcs.map((s) => { s.pkey = s.pkey || 'v' + s.id + '-' + Date.now().toString(36); return [s.pkey, () => s.file]; }), // pkey: видеоның қоймадағы тұрақты кілті
      ...S.pics.map((p) => ['p' + p.key, () => picBlob(p.key)]),
      ...S.sound.tracks.filter((x) => userFile(x.key)).map((x) => ['a' + x.key, () => userFile(x.key)]),
    ];
    for (const [key, get] of need) {
      if (stored[key]) continue;
      const blob = await get();
      if (blob) await putBlob(id + '|' + key, blob);
      stored[key] = true;
    }
    const old = await run('projects', 'readonly', (s) => s.get(id));
    await run('projects', 'readwrite', (s) => s.put({
      id, name: S.name, at: Date.now(), dur: outDuration(), w: S.width, h: S.height, thumb: thumb() || (old && old.thumb) || null,
      snap: snapKey(), nextId: S.nextId, q: S.q, fps: S.fps, br: S.br, vids: S.srcs.map((x) => ({ id: x.id, key: x.pkey })),
    }));
  } catch (e) {
    console.warn('project save', e);
    // Орын жетпесе, жартылай жазылған жоба қалмасын.
    if (!full) toast(t('proj.full'));
    full = true;
    if (!stored.ok) await removeProject(id).catch(() => {});
  } finally {
    stored.ok = stored.ok || !full;
    saving = false;
    if (again) { again = false; saveSoon(); }
  }
}

export function saveSoon() {
  clearTimeout(timer);
  timer = setTimeout(save, 1200);
}
// Редактордан шыққанда не қосымша жасырылғанда: күтпей жазады.
export function saveNow() {
  clearTimeout(timer);
  return save();
}

// Жаңа видео ашылғанда app.js шақырады: жаңа жоба басталады.
export function startProject() {
  if (!$('editor').classList.contains('is-on')) return;
  pid = Date.now().toString(36);
  stored = {};
  try { navigator.storage?.persist?.().catch(() => {}); } catch { /* ескі браузер */ }
  saveSoon();
}

// ---------- Ашу, өшіру ----------

async function removeProject(id) {
  await run('projects', 'readwrite', (s) => s.delete(id));
  await run('blobs', 'readwrite', (s) => s.delete(range(id)));
  if (pid === id) pid = null;
}

async function openProject(rec) {
  clearTimeout(timer);
  pid = null;
  const files = [];
  for (const it of rec.vids) {
    const blob = await getBlob(rec.id + '|' + it.key);
    if (blob) files.push({ ...it, blob });
  }
  if (!files.length) { toast(t('proj.lost')); await removeProject(rec.id).catch(() => {}); return fillProjects(); }
  const d = JSON.parse(rec.snap);
  const keys = await run('blobs', 'readonly', (s) => s.getAllKeys(range(rec.id)));
  const ok = await openSaved(files, async (map) => {
    // Фото мен дыбыс күйден бұрын орнына келеді: күй оларға кілтімен сілтейді.
    for (const k of keys) {
      const name = String(k).slice(rec.id.length + 1);
      const blob = name[0] === 'v' ? null : await getBlob(k);
      if (blob && name[0] === 'p') await restorePic(name.slice(1), blob).catch(() => {});
      if (blob && name[0] === 'a') await restoreFileSound(name.slice(1), blob).catch(() => {});
    }
    for (const x of d.sound.tracks) if (!userFile(x.key)) loadSound(x.key).catch(() => {});
    S.nextId = Math.max(S.nextId, rec.nextId || 0);
    S.q = rec.q ?? null;
    S.fps = rec.fps ?? null;
    S.br = rec.br ?? null;
    loadSnap(rec.snap, map);
    S.name = rec.name;
    fillRes();
    if (S.bands.some((b) => b.kind === 'bg') || S.fx.bg) loadCutout().catch(() => {});
    prepCuts().catch(() => {});
    if (S.fx.stab) S.srcs.forEach(stabWarm);
    ensureFollow();
  });
  if (!ok) return;
  pid = rec.id;
  stored = {};
  for (const k of keys) stored[String(k).slice(rec.id.length + 1)] = true;
  files.forEach((f, i) => { if (S.srcs[i]) S.srcs[i].pkey = f.key; }); // файлдары қайта жазылмайды
  stored.ok = true;
  saveSoon();
}

// ---------- Басты беттегі тізім ----------

// Күні: 26.12 (ай атаулары кей телефонда қазақша шықпайды).
const when = (ms) => { const d = new Date(ms); return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0'); };

export async function fillProjects() {
  let list = [];
  try {
    list = await run('projects', 'readonly', (s) => s.getAll());
  } catch (e) {
    console.warn('projects', e);
  }
  list.sort((a, b) => b.at - a.at);
  $('h-proj-sec').hidden = !list.length;
  const box = $('h-projs');
  box.textContent = '';
  for (const rec of list) {
    const row = document.createElement('div');
    row.className = 'proj';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'proj-open';
    const im = document.createElement('i');
    if (rec.thumb) im.style.backgroundImage = `url(${rec.thumb})`;
    const name = document.createElement('b');
    name.textContent = rec.name || t('video');
    const info = document.createElement('small');
    info.textContent = fmt(rec.dur || 0) + ' · ' + when(rec.at);
    open.append(im, name, info);
    open.addEventListener('click', () => openProject(rec));
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'proj-del';
    del.textContent = '×';
    del.setAttribute('aria-label', t('clip.del'));
    // Бірінші басқанда сұрайды, екінші басқанда өшіреді.
    del.addEventListener('click', async () => {
      if (!del.classList.contains('is-ask')) { del.classList.add('is-ask'); del.textContent = t('proj.del'); return; }
      await removeProject(rec.id).catch(() => {});
      fillProjects();
    });
    row.append(open, del);
    box.appendChild(row);
  }
}

export function buildProjectsUi() {
  onCommit(saveSoon);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  fillProjects();
}
