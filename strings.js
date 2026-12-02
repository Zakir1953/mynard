'use strict';
// Тексты интерфейса на четырёх языках (перенос Strings.kt). Строка, начинающаяся с GOLD, выводится золотым.
const GOLD = '§';
const cap = (s, loc) => s ? s.charAt(0).toLocaleUpperCase(loc) + s.slice(1) : s;

const Ru = {
  code: 'ru', nativeName: 'Русский', locale: 'ru',
  whoFirst: 'КТО ПЕРВЫЙ?', openingRoll: 'РОЗЫГРЫШ', tie: (a, b) => `ПОРОВНУ ${a}:${b}`, again: 'ЕЩЁ РАЗ',
  openingScore: (me, them, online) => `ВЫ ${me} · ${online ? 'ОН' : 'ПК'} ${them}`,
  firstMove: (mine, online) => mine ? 'ВЫ ПЕРВЫЙ' : online ? 'ОН ПЕРВЫЙ' : 'ПК ПЕРВЫЙ',
  yourTurn: 'ВАШ ХОД', pcTurn: 'ХОД ПК', oppTurn1: 'ХОД', oppTurn2: 'СОПЕРНИКА', noMove: 'НЕТ ХОДА', thinking: 'ДУМАЕТ…',
  win: 'ПОБЕДА!', loss: 'ПОРАЖЕНИЕ', mars: 'МАРС', decided: 'ИТОГ ЯСЕН', score: 'СЧЁТ', roll: 'БРОСОК', restart: 'ЗАНОВО',
  menuWord: 'МЕНЮ', net: 'СЕТЬ', waiting1: 'ЖДЁМ', waiting2: 'СОПЕРНИКА', oppOffline1: 'СОПЕРНИК', oppOffline2: 'НЕ В СЕТИ',
  opponent: 'Соперник', pcLabel: 'ПК', computer: 'Приложение', computerObject: 'приложение',
  menuTitle: 'МЕНЮ', rivals: 'МОИ СОПЕРНИКИ', createOnline: 'СЕТЕВАЯ ИГРА: СОЗДАТЬ', joinByCode: 'СЕТЕВАЯ ИГРА: ВОЙТИ ПО КОДУ',
  newGamePc: 'НОВАЯ ИГРА С ПК', language: 'ЯЗЫК', close: 'ЗАКРЫТЬ', onlineTitle: 'СЕТЕВАЯ ИГРА',
  leaveOnline: 'ВЫЙТИ ИЗ СЕТЕВОЙ ИГРЫ',
  onlineMenuText: (code, me, oppName, opp) => `${GOLD}Код игры: ${code}\n${GOLD}Счёт: вы ${me} — ${oppName} ${opp}`,
  newGameTitle: 'НОВАЯ ИГРА',
  newGameText: (hasScore, me, opp) => (hasScore ? `Счёт ${me} : ${opp} будет обнулён, текущая партия прервётся. ` : 'Текущая партия прервётся. ') +
    'Первый ход разыграем заново.',
  cancel: 'ОТМЕНА', start: 'НАЧАТЬ', joinTitle: 'ВОЙТИ ПО КОДУ', enterCode: 'Введите код, который сообщил соперник.', join: 'ВОЙТИ',
  resultHow: (meWon, mars, online, them) => meWon && mars ? 'Вы выиграли с марсом: соперник не выбросил ни одной шашки.'
    : meWon ? 'Вы выиграли партию.'
      : mars ? (online ? `${them} выигрывает с марсом: вы не выбросили ни одной шашки.` : 'Приложение выиграло с марсом: вы не выбросили ни одной шашки.')
        : (online ? `${them} выигрывает партию.` : 'Приложение выиграло партию.'),
  earlyNote: ' Итог ясен заранее — дальнейшие ходы ничего не меняют.',
  scoreLine: (me, label, opp) => `${GOLD}Счёт: вы ${me} — ${label} ${opp}`,
  nextStarts: (meWon, them) => meWon ? 'Следующую партию начинаете вы.' : `Следующую партию начинает ${them}.`,
  board: 'ДОСКА', nextGame: 'СЛЕДУЮЩАЯ ПАРТИЯ', yourNameTitle: 'ВАШЕ ИМЯ', nameText: 'Его увидит соперник в сетевой игре.',
  space: 'ПРОБЕЛ', done: 'ГОТОВО', rivalsEmpty: 'Здесь появятся те, с кем вы сыграете по сети.',
  rivalsText: 'Выберите соперника — откроется ваша общая игра. Попросите его выбрать вас у себя.',
  changeName: 'ИЗМЕНИТЬ МОЁ ИМЯ', gameN: (code) => `Игра ${code}`,
  connecting: 'Подключение к серверу…', connectingGame: (code) => `Подключение к игре ${code}…`, noConnection: 'НЕТ СВЯЗИ',
  createFailed: (err) => `Не удалось создать игру: ${err}`, joinFailed: (err) => `Не получилось войти: ${err}`,
  connectionLost: (err) => `Связь с сетевой игрой потеряна: ${err}`, leave: 'ВЫЙТИ', codeTitle: 'КОД ИГРЫ',
  codeText: (code) => `${GOLD}Код: ${code}\nСообщите этот код сопернику. Партия начнётся, когда он войдёт в игру.`,
  wait: 'ЖДАТЬ', gameDeleted: 'игра удалена', noServerConn: 'нет связи с сервером', codeFailed: 'не удалось подобрать код',
  gameNotFound: (code) => `игра с кодом ${code} не найдена`, gameFull: 'в этой игре уже два игрока',
  rotate: 'Поверните телефон горизонтально',
  journal: 'ЖУРНАЛ', you: 'Вы', offWord: 'выброс', errorTitle: 'ОШИБКА',
  errorText: 'Сделайте, пожалуйста, снимок экрана и пришлите разработчику.',
};

const En = {
  code: 'en', nativeName: 'English', locale: 'en',
  whoFirst: 'WHO STARTS?', openingRoll: 'OPENING ROLL', tie: (a, b) => `TIE ${a}:${b}`, again: 'ROLL AGAIN',
  openingScore: (me, them, online) => `YOU ${me} · ${online ? 'OPP' : 'PC'} ${them}`,
  firstMove: (mine, online) => mine ? 'YOU START' : online ? 'OPP STARTS' : 'PC STARTS',
  yourTurn: 'YOUR TURN', pcTurn: "PC'S TURN", oppTurn1: "OPPONENT'S", oppTurn2: 'TURN', noMove: 'NO MOVE', thinking: 'THINKING…',
  win: 'VICTORY!', loss: 'DEFEAT', mars: 'MARS', decided: 'DECIDED', score: 'SCORE', roll: 'ROLL', restart: 'NEXT',
  menuWord: 'MENU', net: 'ONLINE', waiting1: 'WAITING FOR', waiting2: 'OPPONENT', oppOffline1: 'OPPONENT', oppOffline2: 'OFFLINE',
  opponent: 'Opponent', pcLabel: 'PC', computer: 'The computer', computerObject: 'the computer',
  menuTitle: 'MENU', rivals: 'MY OPPONENTS', createOnline: 'ONLINE GAME: CREATE', joinByCode: 'ONLINE GAME: JOIN BY CODE',
  newGamePc: 'NEW GAME VS PC', language: 'LANGUAGE', close: 'CLOSE', onlineTitle: 'ONLINE GAME',
  leaveOnline: 'LEAVE ONLINE GAME',
  onlineMenuText: (code, me, oppName, opp) => `${GOLD}Game code: ${code}\n${GOLD}Score: you ${me} — ${oppName} ${opp}`,
  newGameTitle: 'NEW GAME',
  newGameText: (hasScore, me, opp) => (hasScore ? `The score ${me} : ${opp} will be reset and the current game will be interrupted. `
    : 'The current game will be interrupted. ') + 'The first move will be rolled for again.',
  cancel: 'CANCEL', start: 'START', joinTitle: 'JOIN BY CODE', enterCode: 'Enter the code your opponent gave you.', join: 'JOIN',
  resultHow: (meWon, mars, online, them) => meWon && mars ? "You won with a mars: your opponent didn't bear off a single checker."
    : meWon ? 'You won the game.'
      : mars ? (online ? `${them} wins with a mars: you didn't bear off a single checker.` : "The computer won with a mars: you didn't bear off a single checker.")
        : (online ? `${them} wins the game.` : 'The computer won the game.'),
  earlyNote: ' The outcome is already decided — further moves change nothing.',
  scoreLine: (me, label, opp) => `${GOLD}Score: you ${me} — ${label} ${opp}`,
  nextStarts: (meWon, them) => meWon ? 'You start the next game.' : `${cap(them, 'en')} starts the next game.`,
  board: 'BOARD', nextGame: 'NEXT GAME', yourNameTitle: 'YOUR NAME', nameText: 'Your opponent will see it in online games.',
  space: 'SPACE', done: 'DONE', rivalsEmpty: 'Players you meet online will appear here.',
  rivalsText: 'Pick an opponent to open your shared game. Ask them to pick you on their phone.',
  changeName: 'CHANGE MY NAME', gameN: (code) => `Game ${code}`,
  connecting: 'Connecting to the server…', connectingGame: (code) => `Joining game ${code}…`, noConnection: 'NO CONNECTION',
  createFailed: (err) => `Couldn't create the game: ${err}`, joinFailed: (err) => `Couldn't join: ${err}`,
  connectionLost: (err) => `Connection to the online game was lost: ${err}`, leave: 'LEAVE', codeTitle: 'GAME CODE',
  codeText: (code) => `${GOLD}Code: ${code}\nGive this code to your opponent. The game starts as soon as they join.`,
  wait: 'WAIT', gameDeleted: 'the game was deleted', noServerConn: 'no connection to the server', codeFailed: "couldn't pick a free code",
  gameNotFound: (code) => `no game with code ${code}`, gameFull: 'this game already has two players',
  rotate: 'Turn your phone sideways',
  journal: 'GAME LOG', you: 'You', offWord: 'off', errorTitle: 'ERROR',
  errorText: 'Please take a screenshot and send it to the developer.',
};

const Az = {
  code: 'az', nativeName: 'Azərbaycan', locale: 'az',
  whoFirst: 'KİM BAŞLAYIR?', openingRoll: 'İLK ATIŞ', tie: (a, b) => `BƏRABƏR ${a}:${b}`, again: 'YENİDƏN',
  openingScore: (me, them, online) => `SİZ ${me} · ${online ? 'RƏQİB' : 'KOMP'} ${them}`,
  firstMove: (mine, online) => mine ? 'İLK SİZ' : online ? 'İLK RƏQİB' : 'İLK KOMPÜTER',
  yourTurn: 'SİZİN GEDİŞ', pcTurn: 'KOMPÜTER GEDİR', oppTurn1: 'RƏQİBİN', oppTurn2: 'GEDİŞİ', noMove: 'GEDİŞ YOXDUR', thinking: 'DÜŞÜNÜR…',
  win: 'QƏLƏBƏ!', loss: 'MƏĞLUBİYYƏT', mars: 'MARS', decided: 'NƏTİCƏ BƏLLİ', score: 'HESAB', roll: 'ZƏR AT', restart: 'YENİDƏN',
  menuWord: 'MENYU', net: 'ŞƏBƏKƏ', waiting1: 'RƏQİB', waiting2: 'GÖZLƏNİLİR', oppOffline1: 'RƏQİB', oppOffline2: 'ŞƏBƏKƏDƏ DEYİL',
  opponent: 'Rəqib', pcLabel: 'Kompüter', computer: 'Kompüter', computerObject: 'kompüter',
  menuTitle: 'MENYU', rivals: 'RƏQİBLƏRİM', createOnline: 'ŞƏBƏKƏ OYUNU: YARAT', joinByCode: 'ŞƏBƏKƏ OYUNU: KODLA QOŞUL',
  newGamePc: 'KOMPÜTERLƏ YENİ OYUN', language: 'DİL', close: 'BAĞLA', onlineTitle: 'ŞƏBƏKƏ OYUNU',
  leaveOnline: 'ŞƏBƏKƏ OYUNUNDAN ÇIX',
  onlineMenuText: (code, me, oppName, opp) => `${GOLD}Oyun kodu: ${code}\n${GOLD}Hesab: siz ${me} — ${oppName} ${opp}`,
  newGameTitle: 'YENİ OYUN',
  newGameText: (hasScore, me, opp) => (hasScore ? `${me} : ${opp} hesabı sıfırlanacaq, cari oyun dayandırılacaq. ` : 'Cari oyun dayandırılacaq. ') +
    'İlk gediş yenidən zər atışı ilə müəyyən ediləcək.',
  cancel: 'LƏĞV ET', start: 'BAŞLA', joinTitle: 'KODLA QOŞUL', enterCode: 'Rəqibin verdiyi kodu daxil edin.', join: 'QOŞUL',
  resultHow: (meWon, mars, online, them) => meWon && mars ? 'Siz marsla qalib gəldiniz: rəqib heç bir daş çıxarmadı.'
    : meWon ? 'Siz oyunu uddunuz.'
      : mars ? (online ? `${them} marsla qalib gəlir: siz heç bir daş çıxarmadınız.` : 'Kompüter marsla qalib gəldi: siz heç bir daş çıxarmadınız.')
        : (online ? `${them} oyunu udur.` : 'Kompüter oyunu uddu.'),
  earlyNote: ' Nəticə artıq bəllidir — sonrakı gedişlər heç nəyi dəyişmir.',
  scoreLine: (me, label, opp) => `${GOLD}Hesab: siz ${me} — ${label} ${opp}`,
  nextStarts: (meWon, them) => meWon ? 'Növbəti oyuna siz başlayırsınız.' : `Növbəti oyuna ${cap(them, 'az')} başlayır.`,
  board: 'LÖVHƏ', nextGame: 'NÖVBƏTİ OYUN', yourNameTitle: 'ADINIZ', nameText: 'Rəqib onu şəbəkə oyununda görəcək.',
  space: 'BOŞLUQ', done: 'HAZIR', rivalsEmpty: 'Şəbəkədə oynadığınız rəqiblər burada görünəcək.',
  rivalsText: 'Rəqibi seçin — ortaq oyununuz açılacaq. Ondan da sizi öz telefonunda seçməsini xahiş edin.',
  changeName: 'ADIMI DƏYİŞ', gameN: (code) => `Oyun ${code}`,
  connecting: 'Serverə qoşulur…', connectingGame: (code) => `${code} oyununa qoşulur…`, noConnection: 'ƏLAQƏ YOXDUR',
  createFailed: (err) => `Oyun yaradıla bilmədi: ${err}`, joinFailed: (err) => `Qoşulmaq alınmadı: ${err}`,
  connectionLost: (err) => `Şəbəkə oyunu ilə əlaqə kəsildi: ${err}`, leave: 'ÇIX', codeTitle: 'OYUN KODU',
  codeText: (code) => `${GOLD}Kod: ${code}\nBu kodu rəqibinizə bildirin. O qoşulan kimi oyun başlayacaq.`,
  wait: 'GÖZLƏ', gameDeleted: 'oyun silinib', noServerConn: 'serverlə əlaqə yoxdur', codeFailed: 'boş kod tapılmadı',
  gameNotFound: (code) => `${code} kodlu oyun tapılmadı`, gameFull: 'bu oyunda artıq iki oyunçu var',
  rotate: 'Telefonu üfüqi vəziyyətə çevirin',
  journal: 'JURNAL', you: 'Siz', offWord: 'çıxış', errorTitle: 'XƏTA',
  errorText: 'Zəhmət olmasa ekranın şəklini çəkib tərtibatçıya göndərin.',
};

const Tr = {
  code: 'tr', nativeName: 'Türkçe', locale: 'tr',
  whoFirst: 'KİM BAŞLAR?', openingRoll: 'İLK ZAR', tie: (a, b) => `BERABERE ${a}:${b}`, again: 'TEKRAR',
  openingScore: (me, them, online) => `SİZ ${me} · ${online ? 'RAKİP' : 'PC'} ${them}`,
  firstMove: (mine, online) => mine ? 'İLK SİZ' : online ? 'İLK RAKİP' : 'İLK BİLGİSAYAR',
  yourTurn: 'SIRA SİZDE', pcTurn: 'BİLGİSAYAR OYNUYOR', oppTurn1: 'SIRA', oppTurn2: 'RAKİPTE', noMove: 'HAMLE YOK', thinking: 'DÜŞÜNÜYOR…',
  win: 'ZAFER!', loss: 'YENİLGİ', mars: 'MARS', decided: 'SONUÇ BELLİ', score: 'SKOR', roll: 'ZAR AT', restart: 'YENİDEN',
  menuWord: 'MENÜ', net: 'ÇEVRİMİÇİ', waiting1: 'RAKİP', waiting2: 'BEKLENİYOR', oppOffline1: 'RAKİP', oppOffline2: 'ÇEVRİMDIŞI',
  opponent: 'Rakip', pcLabel: 'Bilgisayar', computer: 'Bilgisayar', computerObject: 'bilgisayar',
  menuTitle: 'MENÜ', rivals: 'RAKİPLERİM', createOnline: 'ÇEVRİMİÇİ OYUN: OLUŞTUR', joinByCode: 'ÇEVRİMİÇİ OYUN: KODLA KATIL',
  newGamePc: 'BİLGİSAYARLA YENİ OYUN', language: 'DİL', close: 'KAPAT', onlineTitle: 'ÇEVRİMİÇİ OYUN',
  leaveOnline: 'ÇEVRİMİÇİ OYUNDAN ÇIK',
  onlineMenuText: (code, me, oppName, opp) => `${GOLD}Oyun kodu: ${code}\n${GOLD}Skor: siz ${me} — ${oppName} ${opp}`,
  newGameTitle: 'YENİ OYUN',
  newGameText: (hasScore, me, opp) => (hasScore ? `${me} : ${opp} skoru sıfırlanacak, mevcut oyun yarıda kalacak. ` : 'Mevcut oyun yarıda kalacak. ') +
    'İlk hamle yeniden zarla belirlenecek.',
  cancel: 'İPTAL', start: 'BAŞLA', joinTitle: 'KODLA KATIL', enterCode: 'Rakibinizin verdiği kodu girin.', join: 'KATIL',
  resultHow: (meWon, mars, online, them) => meWon && mars ? 'Marsla kazandınız: rakip hiç pul toplayamadı.'
    : meWon ? 'Oyunu kazandınız.'
      : mars ? (online ? `${them} marsla kazanıyor: hiç pul toplayamadınız.` : 'Bilgisayar marsla kazandı: hiç pul toplayamadınız.')
        : (online ? `${them} oyunu kazanıyor.` : 'Bilgisayar oyunu kazandı.'),
  earlyNote: ' Sonuç zaten belli — sonraki hamleler hiçbir şeyi değiştirmez.',
  scoreLine: (me, label, opp) => `${GOLD}Skor: siz ${me} — ${label} ${opp}`,
  nextStarts: (meWon, them) => meWon ? 'Sonraki oyuna siz başlıyorsunuz.' : `Sonraki oyuna ${cap(them, 'tr')} başlıyor.`,
  board: 'TAHTA', nextGame: 'SONRAKİ OYUN', yourNameTitle: 'ADINIZ', nameText: 'Rakibiniz onu çevrimiçi oyunda görecek.',
  space: 'BOŞLUK', done: 'TAMAM', rivalsEmpty: 'Çevrimiçi oynadığınız rakipler burada görünecek.',
  rivalsText: 'Bir rakip seçin — ortak oyununuz açılacak. Onun da kendi telefonunda sizi seçmesini isteyin.',
  changeName: 'ADIMI DEĞİŞTİR', gameN: (code) => `Oyun ${code}`,
  connecting: 'Sunucuya bağlanılıyor…', connectingGame: (code) => `${code} oyununa bağlanılıyor…`, noConnection: 'BAĞLANTI YOK',
  createFailed: (err) => `Oyun oluşturulamadı: ${err}`, joinFailed: (err) => `Katılınamadı: ${err}`,
  connectionLost: (err) => `Çevrimiçi oyunla bağlantı koptu: ${err}`, leave: 'ÇIK', codeTitle: 'OYUN KODU',
  codeText: (code) => `${GOLD}Kod: ${code}\nBu kodu rakibinize söyleyin. Rakip katılınca oyun başlayacak.`,
  wait: 'BEKLE', gameDeleted: 'oyun silindi', noServerConn: 'sunucuya bağlanılamıyor', codeFailed: 'boş kod bulunamadı',
  gameNotFound: (code) => `${code} kodlu oyun bulunamadı`, gameFull: 'bu oyunda zaten iki oyuncu var',
  rotate: 'Telefonu yatay çevirin',
  journal: 'GÜNLÜK', you: 'Siz', offWord: 'çıkış', errorTitle: 'HATA',
  errorText: 'Lütfen ekran görüntüsü alıp geliştiriciye gönderin.',
};

const Lang = {
  all: [Az, En, Tr, Ru],
  current: Ru,
  byCode(code) { return this.all.find((t) => t.code === code) || null; },
  /** Язык телефона, если он среди поддерживаемых, иначе английский. */
  fromSystem() {
    for (const l of (navigator.languages || [navigator.language || 'en'])) {
      const t = this.byCode(String(l).slice(0, 2).toLowerCase());
      if (t) return t;
    }
    return En;
  },
};
