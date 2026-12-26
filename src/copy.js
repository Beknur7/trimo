// Көшіру: таңдалған мәтіннің не бөліктің көшірмесін жасайды.
import { S } from './core.js';
import { insertCopy } from './clips.js';
import { resegment } from './editor.js';
import { pieceAt, showPiece } from './pieces.js';
import { seek, v } from './play.js';
import { clamp, refreshUi, selText } from './tools.js';

// Мәтіннің көшірмесі түрімен бірге (қаріп, түс, өлшем) сәл төменірек қойылады, уақыты сол күйі қалады.
export function copyText() {
  const it = selText();
  if (!it) return;
  v.pause();
  const item = { ...it, id: S.nextId++, y: clamp(it.y + (it.y > 0.78 ? -0.1 : 0.1), 0.08, 0.92) };
  if (it.keys) item.keys = it.keys.map((k) => ({ ...k, y: k.y + item.y - it.y })); // кілттері бірге көшеді
  S.texts.push(item);
  S.sel = item.id;
  S.sheet = null;
  refreshUi();
}

// Бөліктің көшірмесі өзінен кейін бірден қойылады, одан кейінгінің бәрі оңға жылжиды.
export function copyPiece() {
  const p = S.piece;
  if (!p) return;
  v.pause();
  const at = insertCopy(p.start, p.end);
  resegment();
  seek(at + 0.01);
  showPiece(pieceAt(at + 0.01));
}
