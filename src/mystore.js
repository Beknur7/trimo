// Қолданушының өз қаріптері мен пресеттері: осы құрылғының IndexedDB қоймасында ('trimo-my') жатады, сыртқа жіберілмейді.
// Қоймалар: 'fonts' { id, name, data: ArrayBuffer }, 'looks' { id, name, p, lut? }. Жобалар қоймасына (projects.js) тимейді.
import { t } from '../i18n.js';

// ---------- Қойма ----------

let dbP = null;
function db() {
  dbP = dbP || new Promise((ok, bad) => {
    const rq = window.indexedDB.open('trimo-my', 1);
    rq.onupgradeneeded = () => {
      rq.result.createObjectStore('fonts', { keyPath: 'id' });
      rq.result.createObjectStore('looks', { keyPath: 'id' });
    };
    rq.onsuccess = () => ok(rq.result);
    rq.onerror = () => bad(rq.error);
  });
  return dbP;
}
async function run(store, mode, fn) {
  const d = await db();
  return new Promise((ok, bad) => {
    const tx = d.transaction(store, mode);
    const rq = fn(tx.objectStore(store));
    tx.oncomplete = () => ok(rq ? rq.result : undefined);
    tx.onerror = tx.onabort = () => bad(tx.error);
  });
}
export const myAll = (store) => run(store, 'readonly', (s) => s.getAll()).catch(() => []);
export const myPut = (store, val) => run(store, 'readwrite', (s) => s.put(val));
export const myDel = (store, id) => run(store, 'readwrite', (s) => s.delete(id));
export const myId = () => 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// Файл атынан көрсетілетін атау: кеңейтімсіз, сызықшасыз, қысқа.
export const myName = (file) => (file.name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim().slice(0, 22) || '?';

// ---------- Өшіруді екі рет басу ----------
// Бірінші басқанда батырма «Шынымен өшіру?» деп сұрайды, үш секунд ішінде қайта басса ғана өшіреді.
export function askTwice(btn, fn) {
  let timer = 0;
  const calm = () => { clearTimeout(timer); timer = 0; btn.classList.remove('is-ask'); btn.textContent = t('my.del'); };
  btn.addEventListener('click', () => {
    if (timer) { calm(); fn(); return; }
    btn.classList.add('is-ask');
    btn.textContent = t('my.sure');
    timer = setTimeout(calm, 3000);
  });
}
