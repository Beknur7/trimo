// Қосымшаның жазулары үш тілде: қазақша, орысша, ағылшынша.
// Беттегі элементке data-i18n="кілт" қойылса, мәтіні осы жерден алынады.
// data-i18n-aria — aria-label үшін, data-i18n-ph — placeholder үшін.

// Орысша сан есім: 1 пауза, 2 паузы, 5 пауз.
const ru = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many}`;
};
const en = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const D = {
  kk: {
    'title': 'Trimo: паузаны өзі кесетін монтаж',
    'lang': 'Тіл',
    'home.new': 'Жаңа видео',
    'home.sub': 'Паузаны өзі кеседі, субтитрді өзі жазады',
    'home.install': 'Қосымша етіп орнату',
    'home.foot': 'Видео телефоннан шықпайды. Бәрі осы құрылғыда өңделеді.',
    'busy': 'Дауысты тыңдап жатырмын',
    'video': 'видео',
    'sec': 'сек',
    'mb': 'МБ',

    'err.novideo': 'Бұл файлдан видео табылмады. Басқа файл таңдап көр.',
    'err.noaudio': 'Бұл видеода дыбыс жоқ, сондықтан паузаны таба алмаймын.',
    'err.audiofmt': 'Бұл видеоның дыбыс форматын осы браузер аша алмады.',
    'err.open': 'Видеоны аша алмадым. Басқа файлмен көр.',

    'back': 'Жабу',
    'save': 'Сақтау',
    'play': 'Ойнату',
    'pause': 'Тоқтату',
    'stage': 'Видео. Бассаң, ойнайды не тоқтайды. Мәтінді саусақпен жылжытасың.',
    'timeline': 'Таймлайн. Саусақпен жылжытсаң, ортадағы сызық астындағы кадр көрінеді. Сызылған жер кесіледі, бассаң қайтады.',
    'tools': 'Құралдар',
    'tools.back': 'Құралдарға қайту',
    undo: 'Артқа қайтару',
    redo: 'Қайта жасау',
    'restore': 'Қайтару',
    'cut': 'Кесу',
    'split': 'Бөлу',
    'text': 'Мәтін',
    'subs': 'Субтитр',

    'stat.pause': (v) => `${v.n} пауза`,
    'stat.retake': (v) => `${v.n} қайталау`,
    'stat.manual': (v) => `${v.n} бөлік`,
    'stat.none': 'Ештеңе кесілмейді',
    'stat.flat': 'Анық пауза жоқ сияқты',
    'stat.nopause': 'Пауза табылмады',
    'retakes': 'Қайталау',
    'soft': 'Жұмсақ',
    'hard': 'Қатаң',

    'clip.del': 'Өшіру',
    'clip.left': 'Солға',
    'clip.right': 'Оңға',
    'clip.add': 'Видео қосу',
    'tl.text': 'Мәтін қосу',

    'tx.add': 'Қосу',
    'tx.auto': 'Авто субтитр',
    'tx.write': 'Жазу',
    'tx.style': 'Түрі',
    'tx.del': 'Жою',
    'tx.delall': 'Бәрін жою',
    'tx.new': 'Мәтін',

    'sb.go': 'Бастау',
    'sb.hint': 'Сөзді өзі танып жазады, әзірге тек қазақша. Алғаш рет 95 МБ жүктеледі, кейін осы телефонда сақталады.',
    'sb.prep': 'Дайындалып жатыр',
    'sb.net': (v) => `Модель жүктеліп жатыр · ${v.mb} / ${v.of} МБ`,
    'sb.open': 'Модель ашылып жатыр',
    'sb.run': 'Сөзді танып жатырмын',
    'sb.stop': 'Тоқтату',
    'sb.why': 'Модель сақталмапты. Safari-дің жеке (Private) режимінде сақталмайды.',
    'sb.err.load': 'Тану жүктелмеді. Интернетті тексеріп, қайта көр.',
    'sb.err.device': 'Бұл құрылғыда тану іске қосылмады.',
    'sb.err.nospeech': 'Бұл видеодан сөз табылмады.',
    'sb.err.browser': 'Бұл браузер сөзді тани алмайды. Chrome не Safari-дің соңғы нұсқасымен көр.',
    'sb.err.empty': 'Сөз танылмады. Дауыс анық естіле ме, тексер.',
    'cores': 'ядро',

    'st.label': 'Мәтіннің түрі',
    'st.tpl': 'Шаблон',
    'st.font': 'Қаріп',
    'st.color': 'Түс',
    'st.size': 'Өлшем',
    'st.look': 'Түрі',
    'st.small': 'Кіші',
    'st.big': 'Үлкен',
    'st.hint': 'Видеодағы мәтіннің бұрышындағы нүктені тартсаң да өзгереді.',
    'done': 'Дайын',
    'wr.ph': 'Мәтінді жаз',
    'wr.prev': 'Алдыңғы жол',
    'wr.next': 'Келесі жол',

    'tpl.top': 'Топ', 'tpl.juan': 'Жуан', 'tpl.sary': 'Сары', 'tpl.takta': 'Тақта', 'tpl.jasyl': 'Жасыл', 'tpl.kino': 'Кино', 'tpl.qol': 'Қолжазба',
    'style.shadow': 'Көлеңке', 'style.outline': 'Жиек', 'style.box': 'Тақта',
    'color.0': 'Ақ', 'color.1': 'Қара', 'color.2': 'Сары', 'color.3': 'Қызыл', 'color.4': 'Жасыл', 'color.5': 'Көк', 'color.6': 'Қызғылт',

    'ex.back': 'Редакторға қайту',
    'ex.sum.cut': (v) => `${v.a} видео ${v.b} болады.`,
    'ex.sum.same': (v) => `Видео ${v.a}, ештеңе кесілмейді.`,
    'ex.quality': 'Сапа',
    'ex.orig': 'Түпнұсқа',
    'ex.go': 'Видеоны жасау',
    'ex.running': 'Жасап жатырмын',
    'ex.keep': 'Бітпейінше бұл бетті жаппа, басқа қосымшаға өтпе.',
    'ex.stop': 'Тоқтату',
    'ex.done': 'Дайын.',
    'ex.dl': 'Жүктеп алу',
    'ex.share': 'Бөлісу',
    'ex.info': (v) => `${v.dur} · ${v.size} · ${v.secs} секундта жасалды.`,
    'ex.nosound': ' Назар аудар: бұл браузер дыбысты жаза алмады, видео дыбыссыз шықты.',
    'ex.opus': ' Дыбыс Opus форматында, iPhone галереясында ойнамауы мүмкін.',
    'ex.err.browser': 'Бұл браузер видеоны сақтай алмайды. Chrome не Safari-дің соңғы нұсқасымен ашып көр.',
    'ex.err.format': 'Бұл видеоның форматын осы браузер өңдей алмайды. Басқа браузермен не басқа видеомен көр.',
    'ex.err.allcut': 'Бәрі кесіліп кетті. Редакторға қайтып, кемінде бір бөлікті қалдыр.',
    'ex.err.fail': 'Видеоны жасау кезінде қате шықты. Сапаны төмендетіп, қайта көр.',
    'ex.err.size': 'Бұл құрылғы осы өлшемдегі видеоны жаза алмады. Сапаны төмендетіп көр.',
    'stopped': 'Тоқтатылды',

    'how.h': 'Басты экранға қосу',
    'how.copy': 'Сілтемені көшіру',
    'how.copied': 'Көшірілді',
    'how.ok': 'Түсінікті',
    'how.ios': [
      'Бұл бетті Safari-де аш. Telegram не Instagram ішінде тұрсаң, «⋯» не компас белгісін басып, «Safari-де ашу» (Открыть в Safari) таңда.',
      'Экранның төменгі жағындағы «Бөлісу» (Поделиться) белгісін бас: шаршыдан жоғары шыққан жебе.',
      'Тізімді төмен айналдырып, «Басты экранға қосу» (На экран «Домой») таңда.',
      'Жоғарғы оң жақтағы «Қосу» (Добавить) бас.',
    ],
    'how.ios.note': 'iPhone-да бұл тек Safari арқылы жасалады. Мұны Apple шектеген.',
    'how.android': [
      'Бұл бетті Chrome-да аш. Telegram не Instagram ішінде тұрсаң, «⋮» басып, «Chrome-да ашу» таңда.',
      'Жоғарғы оң жақтағы «⋮» үш нүктені бас.',
      '«Басты экранға қосу» не «Қолданбаны орнату» (Добавить на гл. экран / Установить приложение) таңда.',
      '«Орнату» бас.',
    ],
    'how.android.note': 'Иконка басты экранда не қолданбалар тізімінде пайда болады.',
    'how.pc': [
      'Телефонда осы сілтемені аш: iPhone-да Safari, Android-та Chrome.',
      'iPhone: «Бөлісу» белгісі → «Басты экранға қосу».',
      'Android: «⋮» үш нүкте → «Қолданбаны орнату».',
    ],
    'how.pc.note': 'Компьютерде Chrome мекенжай жолағының оң жағындағы орнату белгісін басуға болады.',
  },

  ru: {
    'title': 'Trimo: монтаж, который сам вырезает паузы',
    'lang': 'Язык',
    'home.new': 'Новое видео',
    'home.sub': 'Сам вырежет паузы и напишет субтитры',
    'home.install': 'Установить как приложение',
    'home.foot': 'Видео не покидает телефон. Всё обрабатывается на этом устройстве.',
    'busy': 'Слушаю звук',
    'video': 'видео',
    'sec': 'с',
    'mb': 'МБ',

    'err.novideo': 'В этом файле нет видео. Выбери другой файл.',
    'err.noaudio': 'В этом видео нет звука, поэтому паузы найти не получится.',
    'err.audiofmt': 'Этот браузер не смог открыть звук в видео.',
    'err.open': 'Не получилось открыть видео. Попробуй другой файл.',

    'back': 'Закрыть',
    'save': 'Сохранить',
    'play': 'Играть',
    'pause': 'Пауза',
    'stage': 'Видео. Нажми, чтобы включить или остановить. Текст можно двигать пальцем.',
    'timeline': 'Таймлайн. Двигай пальцем: под линией в центре виден кадр. Заштрихованное вырезается, нажми, чтобы вернуть.',
    'tools': 'Инструменты',
    'tools.back': 'К инструментам',
    undo: 'Отменить',
    redo: 'Повторить',
    'restore': 'Вернуть',
    'cut': 'Вырезать',
    'split': 'Разделить',
    'text': 'Текст',
    'subs': 'Субтитры',

    'stat.pause': (v) => ru(v.n, 'пауза', 'паузы', 'пауз'),
    'stat.retake': (v) => ru(v.n, 'повтор', 'повтора', 'повторов'),
    'stat.manual': (v) => ru(v.n, 'кусок', 'куска', 'кусков'),
    'stat.none': 'Ничего не вырезается',
    'stat.flat': 'Похоже, явных пауз нет',
    'stat.nopause': 'Паузы не найдены',
    'retakes': 'Повторы',
    'soft': 'Мягко',
    'hard': 'Жёстко',

    'clip.del': 'Удалить',
    'clip.left': 'Влево',
    'clip.right': 'Вправо',
    'clip.add': 'Добавить видео',
    'tl.text': 'Добавить текст',

    'tx.add': 'Добавить',
    'tx.auto': 'Авто субтитры',
    'tx.write': 'Текст',
    'tx.style': 'Стиль',
    'tx.del': 'Удалить',
    'tx.delall': 'Удалить все',
    'tx.new': 'Текст',

    'sb.go': 'Начать',
    'sb.hint': 'Сам распознаёт речь, пока только казахскую. В первый раз скачает 95 МБ, потом хранит на телефоне.',
    'sb.prep': 'Готовлюсь',
    'sb.net': (v) => `Скачиваю модель · ${v.mb} / ${v.of} МБ`,
    'sb.open': 'Открываю модель',
    'sb.run': 'Распознаю речь',
    'sb.stop': 'Стоп',
    'sb.why': 'Модель не сохранилась. В частном (Private) режиме Safari она не хранится.',
    'sb.err.load': 'Распознавание не загрузилось. Проверь интернет и попробуй ещё раз.',
    'sb.err.device': 'На этом устройстве распознавание не запустилось.',
    'sb.err.nospeech': 'В этом видео не нашлось речи.',
    'sb.err.browser': 'Этот браузер не умеет распознавать речь. Попробуй свежий Chrome или Safari.',
    'sb.err.empty': 'Речь не распозналась. Проверь, хорошо ли слышен голос.',
    'cores': 'ядер',

    'st.label': 'Вид текста',
    'st.tpl': 'Шаблон',
    'st.font': 'Шрифт',
    'st.color': 'Цвет',
    'st.size': 'Размер',
    'st.look': 'Вид',
    'st.small': 'Мелко',
    'st.big': 'Крупно',
    'st.hint': 'Размер меняется и точкой в углу текста на видео.',
    'done': 'Готово',
    'wr.ph': 'Напиши текст',
    'wr.prev': 'Предыдущая строка',
    'wr.next': 'Следующая строка',

    'tpl.top': 'Топ', 'tpl.juan': 'Жирный', 'tpl.sary': 'Жёлтый', 'tpl.takta': 'Плашка', 'tpl.jasyl': 'Зелёный', 'tpl.kino': 'Кино', 'tpl.qol': 'От руки',
    'style.shadow': 'Тень', 'style.outline': 'Обводка', 'style.box': 'Плашка',
    'color.0': 'Белый', 'color.1': 'Чёрный', 'color.2': 'Жёлтый', 'color.3': 'Красный', 'color.4': 'Зелёный', 'color.5': 'Синий', 'color.6': 'Розовый',

    'ex.back': 'В редактор',
    'ex.sum.cut': (v) => `Из ${v.a} получится ${v.b}.`,
    'ex.sum.same': (v) => `Видео ${v.a}, ничего не вырезается.`,
    'ex.quality': 'Качество',
    'ex.orig': 'Оригинал',
    'ex.go': 'Собрать видео',
    'ex.running': 'Собираю видео',
    'ex.keep': 'Пока идёт сборка, не закрывай страницу и не уходи в другое приложение.',
    'ex.stop': 'Остановить',
    'ex.done': 'Готово.',
    'ex.dl': 'Скачать',
    'ex.share': 'Поделиться',
    'ex.info': (v) => `${v.dur} · ${v.size} · собрано за ${v.secs} с.`,
    'ex.nosound': ' Внимание: этот браузер не смог записать звук, видео вышло без звука.',
    'ex.opus': ' Звук в формате Opus, в галерее iPhone может не играть.',
    'ex.err.browser': 'Этот браузер не умеет сохранять видео. Открой в свежем Chrome или Safari.',
    'ex.err.format': 'Этот браузер не может обработать формат видео. Попробуй другой браузер или другое видео.',
    'ex.err.allcut': 'Вырезано всё. Вернись в редактор и оставь хотя бы один кусок.',
    'ex.err.fail': 'При сборке видео случилась ошибка. Понизь качество и попробуй ещё раз.',
    'ex.err.size': 'Устройство не смогло записать видео такого размера. Попробуй качество ниже.',
    'stopped': 'Остановлено',

    'how.h': 'Добавить на главный экран',
    'how.copy': 'Скопировать ссылку',
    'how.copied': 'Скопировано',
    'how.ok': 'Понятно',
    'how.ios': [
      'Открой эту страницу в Safari. Если ты в Telegram или Instagram, нажми «⋯» или значок компаса и выбери «Открыть в Safari».',
      'Внизу экрана нажми «Поделиться»: квадрат со стрелкой вверх.',
      'Прокрути список вниз и выбери «На экран «Домой»».',
      'Нажми «Добавить» справа вверху.',
    ],
    'how.ios.note': 'На iPhone это делается только через Safari. Так ограничила Apple.',
    'how.android': [
      'Открой эту страницу в Chrome. Если ты в Telegram или Instagram, нажми «⋮» и выбери «Открыть в Chrome».',
      'Нажми три точки «⋮» справа вверху.',
      'Выбери «Добавить на гл. экран» или «Установить приложение».',
      'Нажми «Установить».',
    ],
    'how.android.note': 'Иконка появится на главном экране или в списке приложений.',
    'how.pc': [
      'Открой эту ссылку на телефоне: на iPhone в Safari, на Android в Chrome.',
      'iPhone: значок «Поделиться» → «На экран «Домой»».',
      'Android: три точки «⋮» → «Установить приложение».',
    ],
    'how.pc.note': 'На компьютере в Chrome можно нажать значок установки справа в адресной строке.',
  },

  en: {
    'title': 'Trimo: the editor that cuts pauses for you',
    'lang': 'Language',
    'home.new': 'New video',
    'home.sub': 'Cuts the pauses and writes the captions for you',
    'home.install': 'Install as an app',
    'home.foot': 'Your video never leaves the phone. Everything is processed on this device.',
    'busy': 'Listening to the audio',
    'video': 'video',
    'sec': 's',
    'mb': 'MB',

    'err.novideo': 'No video found in this file. Try another one.',
    'err.noaudio': 'This video has no sound, so there are no pauses to find.',
    'err.audiofmt': 'This browser could not open the audio in this video.',
    'err.open': 'Could not open the video. Try another file.',

    'back': 'Close',
    'save': 'Export',
    'play': 'Play',
    'pause': 'Pause',
    'stage': 'Video. Tap to play or pause. Drag text with your finger.',
    'timeline': 'Timeline. Drag it to see the frame under the centre line. Hatched parts are cut; tap one to bring it back.',
    'tools': 'Tools',
    'tools.back': 'Back to tools',
    undo: 'Undo',
    redo: 'Redo',
    'restore': 'Restore',
    'cut': 'Cut',
    'split': 'Split',
    'text': 'Text',
    'subs': 'Captions',

    'stat.pause': (v) => en(v.n, 'pause', 'pauses'),
    'stat.retake': (v) => en(v.n, 'retake', 'retakes'),
    'stat.manual': (v) => en(v.n, 'clip', 'clips'),
    'stat.none': 'Nothing is cut',
    'stat.flat': 'No clear pauses here',
    'stat.nopause': 'No pauses found',
    'retakes': 'Retakes',
    'soft': 'Gentle',
    'hard': 'Tight',

    'clip.del': 'Delete',
    'clip.left': 'Left',
    'clip.right': 'Right',
    'clip.add': 'Add video',
    'tl.text': 'Add text',

    'tx.add': 'Add',
    'tx.auto': 'Auto captions',
    'tx.write': 'Edit',
    'tx.style': 'Style',
    'tx.del': 'Delete',
    'tx.delall': 'Delete all',
    'tx.new': 'Text',

    'sb.go': 'Start',
    'sb.hint': 'Recognises speech on its own, Kazakh only for now. Downloads 95 MB the first time, then keeps it on the phone.',
    'sb.prep': 'Getting ready',
    'sb.net': (v) => `Downloading the model · ${v.mb} / ${v.of} MB`,
    'sb.open': 'Opening the model',
    'sb.run': 'Recognising speech',
    'sb.stop': 'Stop',
    'sb.why': 'The model was not kept. Safari does not keep it in Private mode.',
    'sb.err.load': 'Recognition did not load. Check the connection and try again.',
    'sb.err.device': 'Recognition could not start on this device.',
    'sb.err.nospeech': 'No speech found in this video.',
    'sb.err.browser': 'This browser cannot recognise speech. Try the latest Chrome or Safari.',
    'sb.err.empty': 'No words recognised. Check that the voice is clear.',
    'cores': 'cores',

    'st.label': 'Text look',
    'st.tpl': 'Template',
    'st.font': 'Font',
    'st.color': 'Colour',
    'st.size': 'Size',
    'st.look': 'Look',
    'st.small': 'Small',
    'st.big': 'Large',
    'st.hint': 'You can also drag the dot at the corner of the text on the video.',
    'done': 'Done',
    'wr.ph': 'Type the text',
    'wr.prev': 'Previous line',
    'wr.next': 'Next line',

    'tpl.top': 'Top', 'tpl.juan': 'Bold', 'tpl.sary': 'Yellow', 'tpl.takta': 'Box', 'tpl.jasyl': 'Green', 'tpl.kino': 'Cinema', 'tpl.qol': 'Handwritten',
    'style.shadow': 'Shadow', 'style.outline': 'Outline', 'style.box': 'Box',
    'color.0': 'White', 'color.1': 'Black', 'color.2': 'Yellow', 'color.3': 'Red', 'color.4': 'Green', 'color.5': 'Blue', 'color.6': 'Pink',

    'ex.back': 'Back to the editor',
    'ex.sum.cut': (v) => `${v.a} becomes ${v.b}.`,
    'ex.sum.same': (v) => `The video is ${v.a}, nothing is cut.`,
    'ex.quality': 'Quality',
    'ex.orig': 'Original',
    'ex.go': 'Make the video',
    'ex.running': 'Making the video',
    'ex.keep': 'Keep this page open and do not switch apps until it finishes.',
    'ex.stop': 'Stop',
    'ex.done': 'Done.',
    'ex.dl': 'Download',
    'ex.share': 'Share',
    'ex.info': (v) => `${v.dur} · ${v.size} · made in ${v.secs} s.`,
    'ex.nosound': ' Note: this browser could not write the audio, so the video has no sound.',
    'ex.opus': ' The audio is Opus and may not play in the iPhone gallery.',
    'ex.err.browser': 'This browser cannot save video. Open the page in the latest Chrome or Safari.',
    'ex.err.format': 'This browser cannot process this video format. Try another browser or another video.',
    'ex.err.allcut': 'Everything is cut. Go back to the editor and keep at least one part.',
    'ex.err.fail': 'Something went wrong while making the video. Lower the quality and try again.',
    'ex.err.size': 'This device could not write a video of this size. Try a lower quality.',
    'stopped': 'Stopped',

    'how.h': 'Add to the home screen',
    'how.copy': 'Copy the link',
    'how.copied': 'Copied',
    'how.ok': 'Got it',
    'how.ios': [
      'Open this page in Safari. If you are inside Telegram or Instagram, tap “⋯” or the compass icon and choose “Open in Safari”.',
      'Tap Share at the bottom of the screen: the square with an arrow pointing up.',
      'Scroll the list down and choose “Add to Home Screen”.',
      'Tap “Add” at the top right.',
    ],
    'how.ios.note': 'On iPhone this only works through Safari. That is an Apple restriction.',
    'how.android': [
      'Open this page in Chrome. If you are inside Telegram or Instagram, tap “⋮” and choose “Open in Chrome”.',
      'Tap the three dots “⋮” at the top right.',
      'Choose “Add to Home screen” or “Install app”.',
      'Tap “Install”.',
    ],
    'how.android.note': 'The icon appears on the home screen or in the app list.',
    'how.pc': [
      'Open this link on your phone: Safari on iPhone, Chrome on Android.',
      'iPhone: Share icon → “Add to Home Screen”.',
      'Android: three dots “⋮” → “Install app”.',
    ],
    'how.pc.note': 'On a computer, Chrome shows an install icon at the right of the address bar.',
  },
};

export const LANGS = ['kk', 'ru', 'en'];
const KEY = 'trimo-lang';

let lang = 'kk';
try {
  const saved = localStorage.getItem(KEY);
  if (LANGS.includes(saved)) lang = saved;
} catch { /* сақтау жабық болса, қазақша қаламыз */ }

export function getLang() { return lang; }

// Кілт бойынша жазуды қайтарады. Таңдалған тілде жоқ болса, қазақшасын береді.
export function t(key, vars) {
  const v = D[lang][key] ?? D.kk[key];
  if (typeof v === 'function') return v(vars || {});
  return v ?? key;
}

export function applyI18n(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
  for (const el of root.querySelectorAll('[data-i18n-ph]')) el.setAttribute('placeholder', t(el.dataset.i18nPh));
}

const subs = [];
export function onLang(fn) { subs.push(fn); }

export function setLang(next) {
  if (!LANGS.includes(next)) return;
  lang = next;
  try { localStorage.setItem(KEY, next); } catch { /* сақтау жабық */ }
  document.documentElement.lang = next;
  document.title = t('title');
  applyI18n();
  for (const fn of subs) fn(next);
}
