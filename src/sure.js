// Күмәнді сөздер: авто субтитрде модель сенімсіз жазған сөз (ықтималдығы SURE-ден төмен) жолға кірмейді,
// орны бос қалады (қате сөз шыққанша, жоқ болғаны дұрыс; керегін қолмен жазасың). Субтитр құралындағы «Тек сенімді» батырмасы
// (#sb-sure) мұны өшіріп-қосады. Сөздердің бәрі S.subs.words ішінде қалады, сондықтан жасырылғаны қайта тануcыз қайтарылады.
// Баптау монтаж күйі емес: осы құрылғыда сақталады (localStorage), тарихқа кірмейді.
import { t } from '../i18n.js';
import { SURE } from '../subs.js';
import { TEMPLATES } from '../text.js';
import { $, S, toast } from './core.js';
import { commit } from './history.js';
import { setLines } from './tools.js';

// ---------- Күмәнді сөздер ----------

const KEY = 'trimo-sure';
export const unsure = (words) => (words || []).filter((w) => w.p < SURE).length;

export function buildSureUi() {
  try { S.sure = localStorage.getItem(KEY) !== '0'; } catch { /* сақтау жабық */ }
  const b = $('sb-sure');
  b.setAttribute('aria-pressed', String(S.sure));
  b.addEventListener('click', () => {
    S.sure = !S.sure;
    try { localStorage.setItem(KEY, S.sure ? '1' : '0'); } catch { /* сақтау жабық */ }
    b.setAttribute('aria-pressed', String(S.sure));
    const n = unsure(S.subs.words);
    // Қазіргі субтитрде күмәнді сөз жоқ не оның сенімділігі белгісіз (ескі жоба): баптау келесі тануда қолданылады.
    if (!n) { toast(t(S.sure ? 'su.on' : 'su.off')); return; }
    // Жолдар қолмен түзетілген болса, қайта жасамаймыз: түзеткені жоғалмасын.
    if (S.subs.edited) { toast(t('su.edited')); return; }
    const tp = TEMPLATES.find((x) => x.key === S.subs.style.tpl);
    setLines(tp ? tp.lines : undefined);
    commit();
    toast(t(S.sure ? 'su.hid' : 'su.shown', { n }));
  });
}
