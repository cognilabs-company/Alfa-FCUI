// @ts-nocheck
/*
 * Language for the "Natijalar" pages. The app language comes from useT() (uz | ru);
 * the page shell calls setNtLang(lang) on every render, before any child renders,
 * so plain helpers (lib.ts) and components can just call tr().
 *
 *   tr('O‘yinlar')                 → "Матчи" in RU, the Uzbek text itself in UZ
 *   tr('{n} o‘yin', { n: 5 })      → "5 матчей"   (RU value may hold "one|few|many")
 */
import { useT } from '@/shared/i18n/lang';

let LANG = 'uz';
export function setNtLang(l) { LANG = l === 'ru' ? 'ru' : 'uz'; }
export const ntLang = () => LANG;

/**
 * Called by the page shell (index.tsx) on every render: subscribes the whole Natijalar tree
 * to the app language (useT context) and points tr() at it before any child renders.
 */
export function useNtLang() {
  const { lang } = useT();
  setNtLang(lang);
  return LANG;
}

function plural(forms, n) {
  if (forms.length < 3 || n == null) return forms[forms.length - 1];
  const a = Math.abs(Number(n)), d = a % 10, h = a % 100;
  return forms[d === 1 && h !== 11 ? 0 : d >= 2 && d <= 4 && (h < 12 || h > 14) ? 1 : 2];
}

export function tr(uz, vars) {
  let s = uz;
  if (LANG === 'ru') {
    const v = RU[uz];
    if (v != null) s = v.includes('|') ? plural(v.split('|'), vars?.n) : v;
  }
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? String(vars[k]) : ''));
  return s;
}

const MONTHS = {
  uz: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'],
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
};
const MONTHS_GEN = {
  uz: MONTHS.uz,
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
};
const MONTHS_SHORT = {
  uz: ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'],
  ru: ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'],
};
const WEEKDAYS = {
  uz: ['Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'],
  ru: ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'],
};
/** month name for headings ("Dekabr" / "Декабрь") */
export const monthWord = (m) => MONTHS[LANG][m - 1] || '';
/** month inside a date ("4 Dekabr" / "4 декабря") */
export const monthInDate = (m) => MONTHS_GEN[LANG][m - 1] || '';
export const monthShortWord = (m) => MONTHS_SHORT[LANG][m - 1] || '';
export const weekdayWord = (i) => WEEKDAYS[LANG][i] || '';

/* Russian for every Uzbek string on these pages. Keys are the Uzbek source text. */
const RU = {
  // shell / hero
  'Yuklanmoqda…': 'Загрузка…',
  'Guruhlarni yuklashda xatolik.': 'Ошибка загрузки групп.',
  'Sizga biriktirilgan guruh yo‘q.': 'За вами не закреплено ни одной группы.',
  '{y}-mavsum': 'Сезон {y}',
  'Alpha FC akademiyasi · {y}-mavsum': 'Академия Alpha FC · сезон {y}',
  'O‘yin': 'Матч',
  'Natijalar': 'Результаты',
  'O‘yinlar hisobi, tarkiblar va mavsum ko‘rsatkichlari — bir joyda.': 'Счёт матчей, составы и показатели сезона — в одном месте.',
  'Jonli': 'Live',
  'O‘yinlar': 'Матчи',
  'yakunlangan': 'завершено',
  'G‘alaba': 'Победа',
  'Gollar': 'Голы',
  'farq {v}': 'разница {v}',
  'G‘alaba ulushi': 'Доля побед',
  '{n} ta toza himoya': '{n} сухой матч|{n} сухих матча|{n} сухих матчей',
  'Bo‘limlar': 'Разделы',
  'Jadval': 'Таблица',
  'O‘yinchilar': 'Игроки',
  'Statistika': 'Статистика',
  '"{name}" o‘yinini o‘chirasizmi?': 'Удалить матч «{name}»?',
  'O‘yin o‘chirildi': 'Матч удалён',
  'Xatolik': 'Ошибка',
  // filters
  'Davr': 'Период',
  'Guruh': 'Группа',
  'Butun mavsum': 'Весь сезон',
  'Barcha guruhlar': 'Все группы',
  'Tozalash': 'Сбросить',
  '{n} ta o‘yin': '{n} матч|{n} матча|{n} матчей',
  // lib
  'Mag‘lubiyat': 'Поражение',
  'Durang': 'Ничья',
  'Rejada': 'В плане',
  'Tugadi': 'Завершён',
  'G': 'В',
  'D': 'Н',
  'M': 'П',
  // jadval
  'Natijalarni yuklashda xatolik.': 'Ошибка загрузки результатов.',
  'O‘yin topilmadi': 'Матчи не найдены',
  'O‘yin qo‘shish': 'Добавить матч',
  'Mavsum shakli': 'Форма сезона',
  'gollar farqi': 'разница мячей',
  'ichki o‘yinlarsiz': 'без внутренних матчей',
  'So‘nggi {n}': 'Последние {n}',
  'Boshqaruv': 'Управление',
  'Sana yo‘q': 'Без даты',
  '{n} o‘yin': '{n} матч|{n} матча|{n} матчей',
  'O‘yin kutilmoqda': 'Матч ещё не сыгран',
  'Ichki o‘yin · durang': 'Внутренний матч · ничья',
  'Ichki o‘yin · {name} g‘olib': 'Внутренний матч · победил {name}',
  'Ichki o‘yin': 'Внутренний матч',
  'O‘rtoqlik o‘yini': 'Товарищеский матч',
  'Guruhlararo': 'Между группами',
  'Tashqi raqib': 'Внешний соперник',
  // detail
  'Tahrirlash': 'Редактировать',
  'O‘chirish': 'Удалить',
  'Hisob yo‘q': 'Счёта нет',
  '{name} g‘olib': 'Победил {name}',
  '{n} gol': '{n} гол|{n} гола|{n} голов',
  'Xronologiya': 'Хронология',
  '0–{n}’ daqiqa': '0–{n}’ мин',
  'gol': 'гол',
  'almashtirish': 'замена',
  'TA': 'ПП',
  '{m}’ gol: {name}': '{m}’ гол: {name}',
  ', assist: {name}': ', ассист: {name}',
  '{m}’ almashtirish: {inn} kirdi, {out} chiqdi': '{m}’ замена: вышел {inn}, ушёл {out}',
  'Gol · {m}’': 'Гол · {m}’',
  'Assist: {name}': 'Ассист: {name}',
  'Almashtirish · {m}’': 'Замена · {m}’',
  'Voqealar': 'События',
  'O‘yin bayoni': 'Ход матча',
  'Raqib goli': 'Гол соперника',
  'Daqiqasi kiritilmagan voqealar “—” bilan ko‘rsatilgan.': 'События без указанной минуты отмечены «—».',
  'Taqqoslash': 'Сравнение',
  'O‘yin ko‘rsatkichlari': 'Показатели матча',
  'Assistlar': 'Ассисты',
  'Almashtirishlar': 'Замены',
  'Asosiy tarkib': 'Основной состав',
  'Tarkib': 'Состав',
  'Asosiy': 'Основной',
  'Zaxira': 'Запас',
  'O‘ynamadi': 'Не играл',
  'Raqib': 'Соперник',
  'Bu o‘yin rejalashtirilgan': 'Этот матч запланирован',
  'Hakam hushtagi chalinganda jonli boshqaruvni yoqing.': 'Включите live-управление со свистком судьи.',
  'Jonli boshlash': 'Начать live',
  'Jonli boshqaruv': 'Live-управление',
  'Har bir o‘zgarish darhol saqlanadi': 'Каждое изменение сохраняется сразу',
  'Saqlanmoqda': 'Сохранение',
  'Saqlandi': 'Сохранено',
  'Gol': 'Гол',
  'Almashtirish': 'Замена',
  'Daqiqa': 'Минута',
  'Bir daqiqa kamaytirish': 'Минус минута',
  'Bir daqiqa oshirish': 'Плюс минута',
  'O‘yinni yakunlash': 'Завершить матч',
  'Gol urgan': 'Забил',
  'Assist': 'Ассист',
  'O‘yinchini tanlang': 'Выберите игрока',
  'Assist yo‘q': 'Без ассиста',
  'Ixtiyoriy': 'Необязательно',
  'Bekor': 'Отмена',
  'Golni qo‘shish': 'Добавить гол',
  '↓ Maydondan chiqdi': '↓ Ушёл с поля',
  '↑ Maydonga kirdi': '↑ Вышел на поле',
  'Kiritish uchun o‘yinchi yo‘q (hamma maydonda).': 'Некого выпустить (все на поле).',
  // form
  'kamaytirish': 'уменьшить',
  'oshirish': 'увеличить',
  'daq': 'мин',
  'O‘yinchini qidirish…': 'Поиск игрока…',
  'Topilmadi': 'Не найдено',
  'Guruhni tanlang': 'Выберите группу',
  'Raqib nomini kiriting': 'Введите название соперника',
  'Ikkinchi guruhni tanlang': 'Выберите вторую группу',
  'O‘yin yangilandi': 'Матч обновлён',
  'O‘yin qo‘shildi': 'Матч добавлен',
  'Saqlashda xatolik': 'Ошибка сохранения',
  'Biz': 'Мы',
  'Ikkinchi guruh': 'Вторая группа',
  'Orqaga': 'Назад',
  'Yangi o‘yin': 'Новый матч',
  'O‘yinni tahrirlash': 'Редактирование матча',
  'Yangi o‘yin qo‘shish': 'Добавить новый матч',
  'Hisob, tarkib, gollar va almashtirishlarni kiriting.': 'Укажите счёт, состав, голы и замены.',
  'O‘yin ma’lumotlari': 'Данные матча',
  'O‘yin turi': 'Тип матча',
  'Ichki (guruhlararo)': 'Внутренний (между группами)',
  'Holat': 'Статус',
  'Guruh (biz)': 'Группа (мы)',
  'Raqib jamoa': 'Команда соперника',
  'Raqib jamoa nomi': 'Название команды соперника',
  'Tanlang': 'Выберите',
  'Sana': 'Дата',
  'Tur / bosqich': 'Тур / этап',
  'Tur raqami yoki bosqich': 'Номер тура или этап',
  'daqiqa': 'мин',
  'Har bir o‘yinchi uchun holatni belgilang': 'Отметьте статус каждого игрока',
  'Bu guruhda o‘quvchi topilmadi.': 'В этой группе нет учеников.',
  'Belgilanmagan': 'Не отмечен',
  'Gol qo‘shish': 'Добавить гол',
  'Chiqdi': 'Ушёл',
  'Kirdi': 'Вышел',
  'Almashtirish qo‘shish': 'Добавить замену',
  'Hali gol kiritilmagan': 'Голов пока нет',
  'Hali almashtirish kiritilmagan': 'Замен пока нет',
  'Saqlanmoqda…': 'Сохранение…',
  'Saqlash': 'Сохранить',
  'Qo‘shish': 'Добавить',
  // players
  'G+A': 'Г+П',
  'O‘yin qo‘shilgach, o‘yinchilar reytingi shu yerda chiqadi.': 'После добавления матча здесь появится рейтинг игроков.',
  'Reyting': 'Рейтинг',
  'Barcha o‘yinchilar': 'Все игроки',
  'Saralash': 'Сортировка',
  'O‘yinchi': 'Игрок',
  'O‘yinchilar reytingi': 'Рейтинг игроков',
  'G-D-M': 'В-Н-П',
  'I': 'Вн',
  'gollar': 'голы',
  'toza himoya': 'сухих матчей',
  'O‘': 'М',
  'As': 'Ос',
  'A': 'П',
  // stats
  'Statistika uchun yakunlangan o‘yin yo‘q': 'Нет завершённых матчей для статистики',
  'Birinchi natija kiritilgach, mavsum ko‘rsatkichlari shu yerda paydo bo‘ladi.': 'После первого результата здесь появятся показатели сезона.',
  'Urildi': 'Забито',
  'O‘tkazildi': 'Пропущено',
  'Toza himoya': 'Сухие матчи',
  '{p}% o‘yinda darvozaga gol o‘tkazilmagan': 'В {p}% матчей не пропущено ни одного гола',
  'O‘yin boshiga': 'В среднем за матч',
  'Urilgan': 'Забито',
  'O‘tkazilgan': 'Пропущено',
  '{n} ta yakunlangan o‘yin': '{n} завершённый матч|{n} завершённых матча|{n} завершённых матчей',
  'Guruhlar jadvali': 'Таблица групп',
  'G‘alaba 3 · durang 1 ochko': 'Победа 3 · ничья 1 очко',
  'So‘nggi 5': 'Последние 5',
  'Ochko': 'Очки',
  'To‘purarlar': 'Бомбардиры',
  'Eng ko‘p gol': 'Больше всего голов',
  'Assistentlar': 'Ассистенты',
  'Eng ko‘p assist': 'Больше всего ассистов',
  'Oylar kesimida': 'По месяцам',
  'Urilgan va o‘tkazilgan gollar': 'Забитые и пропущенные голы',
  '{month}: {gf} urildi, {ga} o‘tkazildi, {n} o‘yin': '{month}: забито {gf}, пропущено {ga}, матчей {n}',
  'Ma’lumot yo‘q.': 'Нет данных.',
  // v4: filters, duration, lineup, live desk
  'Filtrlar': 'Фильтры',
  'Davrni tanlash': 'Выбор периода',
  'Tez tanlash': 'Быстрый выбор',
  'Shu oy': 'Этот месяц',
  'O‘tgan oy': 'Прошлый месяц',
  '{y}-mavsum oylari': 'Месяцы сезона {y}',
  'Oraliq': 'Диапазон',
  'Dan': 'С',
  'Gacha': 'По',
  'Qo‘llash': 'Применить',
  '{d} dan': 'с {d}',
  '{d} gacha': 'по {d}',
  'Tanlangan davr va guruh bo‘yicha o‘yin yo‘q.': 'За выбранный период и группу матчей нет.',
  'Bu mavsumda hali o‘yin kiritilmagan.': 'В этом сезоне матчей пока нет.',
  'Bu tanlov bo‘yicha statistika yo‘q': 'По этому фильтру статистики нет',
  '{n} g‘alaba': '{n} победа|{n} победы|{n} побед',
  '{n} durang': '{n} ничья|{n} ничьи|{n} ничьих',
  '{n} mag‘lubiyat': '{n} поражение|{n} поражения|{n} поражений',
  '{n} assist': '{n} ассист|{n} ассиста|{n} ассистов',
  '{n} asosiy': '{n} в основе|{n} в основе|{n} в основе',
  '{n} zaxira': '{n} в запасе|{n} в запасе|{n} в запасе',
  '{n} o‘ynamadi': '{n} не играл|{n} не играли|{n} не играли',
  '{n} o‘quvchi': '{n} ученик|{n} ученика|{n} учеников',
  'O‘yin davomiyligi (daqiqa)': 'Длительность матча (мин)',
  'Joriy daqiqa': 'Текущая минута',
  'Jonli o‘yinda hozirgi daqiqa.': 'Текущая минута идущего матча.',
  'O‘yin davomiyligi {n}’ — qo‘shilgan vaqtmi?': 'Длительность матча {n}’ — добавленное время?',
  'Ikkinchi guruhni tanlang — uning tarkibi shu yerda chiqadi.': 'Выберите вторую группу — здесь появится её состав.',
  'O‘yin tarkibi': 'Составы на матч',
  '{name}: hisobni kamaytirish': '{name}: уменьшить счёт',
  '{name}: hisobni oshirish': '{name}: увеличить счёт',
  'O‘yin davomiyligi: {n} daqiqa': 'Длительность матча: {n} мин.',
  'Davomiylik kiritilmagan — 90 daqiqa deb olindi': 'Длительность не указана — взято 90 мин.',
  'Tanaffus': 'Перерыв',
  'Xronologiya 0–{n}’ bo‘lib chiziladi.': 'Хронология строится на 0–{n}’.',
  'Bo‘sh qolsa, xronologiya 90 daqiqa deb chiziladi. 1–{max} daqiqa.': 'Если пусто, хронология строится на 90 минут. От 1 до {max} мин.',
  'O‘yin davomiyligi 1 dan {max} gacha daqiqa bo‘lishi kerak': 'Длительность матча должна быть от 1 до {max} минут',
  'Davomiyligi': 'Длительность',
  'Davomiylikni 5 daqiqaga kamaytirish': 'Уменьшить длительность на 5 минут',
  'Davomiylikni 5 daqiqaga oshirish': 'Увеличить длительность на 5 минут',
  '(standart)': '(по умолчанию)',
};
