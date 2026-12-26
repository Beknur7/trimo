// Қабат, фильтр, эффект және фото батырмаларын байлау; таймлайнда таңдалған қабат жолағының құралдары (#p-band).
import { t } from '../i18n.js';
import { bandSheet, copyBand, removeBand, selBand, splitBand } from './bands.js';
import { buildBgUi } from './bgui.js';
import { $, S, toast } from './core.js';
import { buildFxUi, openFx } from './fxui.js';
import { commit } from './history.js';
import { buildLookUi, openLook } from './lookui.js';
import { addPicFile, copyPic, nextShape, removePic, togglePicCut } from './pics.js';
import { addVidFile } from './vidpics.js';
import { v } from './play.js';
import { buildShadeUi } from './shade.js';
import { closeTool, openTool, refreshUi } from './tools.js';

// ---------- Қабат құралдары ----------

const sheet = (name) => () => { S.sheet = name; refreshUi(); };

export function buildLayerUi() {
  // Қабат: видеоның үстіне түсетін нәрселер (фото, градиент, фон).
  buildShadeUi();
  buildBgUi();
  $('tab-layer').addEventListener('click', () => openTool('layer'));
  $('ly-shade').addEventListener('click', sheet('shade'));
  $('ly-bg').addEventListener('click', sheet('bg'));
  for (const id of ['bg-ok', 'sd-ok', 'lk-ok', 'fx-ok']) $(id).addEventListener('click', sheet(null));
  $('pic-file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    v.pause();
    if (await addPicFile(f)) { refreshUi(); commit(); }
  });
  $('vid-file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    v.pause();
    if (await addVidFile(f)) { refreshUi(); commit(); }
  });
  $('pc-cut').addEventListener('click', async () => { const job = togglePicCut(); refreshUi(); await job; refreshUi(); commit(); });
  $('pc-shape').addEventListener('click', () => { nextShape(); commit(); });
  $('pc-copy').addEventListener('click', () => { copyPic(); refreshUi(); commit(); });
  $('pc-del').addEventListener('click', () => { removePic(); refreshUi(); commit(); });
  // Фильтр мен эффект: таңдағаның таймлайнға жолақ болып түседі (bands.js).
  buildLookUi();
  $('tab-look').addEventListener('click', () => { closeTool(); S.sheet = 'look'; openLook(); refreshUi(); });
  buildFxUi();
  $('tab-fx').addEventListener('click', () => { closeTool(); S.sheet = 'fx'; refreshUi(); });
  // Таңдалған жолақ: өз парағында өзгерту, сызық тұрған жерден бөлу, көшіру, өшіру.
  $('bd-edit').addEventListener('click', () => {
    const b = selBand();
    if (!b) return;
    v.pause();
    S.sheet = bandSheet(b);
    if (b.kind === 'look') openLook();
    if (S.sheet === 'fx') openFx(b.kind);
    refreshUi();
  });
  $('bd-split').addEventListener('click', () => { if (!splitBand()) toast(t('band.nosplit')); refreshUi(); commit(); });
  $('bd-copy').addEventListener('click', () => { if (!copyBand()) toast(t('band.noroom')); refreshUi(); commit(); });
  $('bd-del').addEventListener('click', () => { removeBand(); refreshUi(); commit(); });
}
