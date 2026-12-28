// @ts-nocheck
// Backend error messages are English (FastAPI `detail` strings); this maps
// every known message to uz/ru. Patterns are regexes so templated messages
// ("Group with ID 7 not found") keep their dynamic parts via $1/$2.
// Unknown messages pass through unchanged.

const RULES = [
  // Auth / session
  [/^Incorrect phone\/email or password$/i, "Telefon/email yoki parol noto'g'ri", 'Неверный телефон/email или пароль'],
  [/^Account is not active\. Please contact administrator\.$/i, 'Hisob faol emas. Administratorga murojaat qiling.', 'Аккаунт не активен. Обратитесь к администратору.'],
  [/^User account is not active$/i, 'Foydalanuvchi hisobi faol emas', 'Аккаунт пользователя не активен'],
  [/^Auth failed$/i, 'Avtorizatsiya amalga oshmadi', 'Ошибка авторизации'],
  [/^Invalid or expired refresh token$/i, "Sessiya muddati tugagan. Qaytadan kiring.", 'Сессия истекла. Войдите заново.'],
  [/^(Invalid token or token expired|Invalid token payload|Invalid user ID in token|Token missing user ID)$/i, "Sessiya yaroqsiz. Qaytadan kiring.", 'Сессия недействительна. Войдите заново.'],
  [/^Permission denied: (.+)$/i, "Ruxsat yo'q: $1", 'Нет доступа: $1'],
  [/^(Super admin access required|This operation requires super admin privileges)$/i, 'Bu amal uchun super admin huquqi kerak', 'Требуются права супер-админа'],
  [/^Only superusers can archive data$/i, 'Faqat super admin arxivlashi mumkin', 'Только супер-админ может архивировать'],
  [/^Only superusers can unarchive data$/i, 'Faqat super admin arxivdan chiqarishi mumkin', 'Только супер-админ может разархивировать'],
  [/^Only superusers can view archive stats$/i, "Arxiv statistikasini faqat super admin ko'ra oladi", 'Статистику архива видит только супер-админ'],

  // Users / roles
  [/^(Phone already registered|Phone number already registered)$/i, "Bu telefon raqam allaqachon ro'yxatdan o'tgan", 'Этот номер телефона уже зарегистрирован'],
  [/^(Email already registered|This email is already registered)$/i, "Bu email allaqachon ro'yxatdan o'tgan", 'Этот email уже зарегистрирован'],
  [/^Cannot delete super admin user$/i, "Super admin foydalanuvchini o'chirib bo'lmaydi", 'Нельзя удалить супер-админа'],
  [/^User not found$/i, 'Foydalanuvchi topilmadi', 'Пользователь не найден'],
  [/^Role not found$/i, 'Rol topilmadi', 'Роль не найдена'],
  [/^One or more role IDs are invalid$/i, "Bir yoki bir nechta rol ID noto'g'ri", 'Один или несколько ID ролей неверны'],
  [/^No user IDs provided$/i, 'Foydalanuvchilar tanlanmagan', 'Пользователи не выбраны'],

  // Students
  // Student freeze (docs/BACKEND_TALABLAR.md §1.4–1.5)
  [/^Student is not active$/i, "O'quvchi faol emas", 'Ученик не активен'],
  [/^end_date must be on or after start_date$/i, "Tugash sanasi boshlanish sanasidan oldin bo'lishi mumkin emas", 'Дата окончания не может быть раньше даты начала'],
  [/^Freeze overlaps an existing freeze$/i, "Bu sanalar boshqa muzlatish bilan ustma-ust tushadi", 'Эти даты пересекаются с другой заморозкой'],
  [/^Freeze cannot start inside an already settled period$/i, "Muzlatish to'langan (yopilgan) davr ichidan boshlana olmaydi", 'Заморозка не может начинаться внутри уже оплаченного периода'],
  [/^resume_date is after the planned end$/i, "Qaytish sanasi rejalangan tugash sanasidan keyin bo'lishi mumkin emas", 'Дата возвращения позже запланированного окончания'],
  [/^Freeze already started; end it instead$/i, "Muzlatish boshlangan — bekor qilib bo'lmaydi, uni tugating", 'Заморозка уже началась — её можно только завершить'],
  [/^Student (\d+) is frozen on this date$/i, "O'quvchi #$1 shu sanada muzlatilgan", 'Ученик #$1 заморожен на эту дату'],
  [/^Player (\d+) is frozen on the match date$/i, "O'yinchi #$1 o'yin kuni muzlatilgan", 'Игрок #$1 заморожен на дату матча'],
  [/^Student not found$/i, "O'quvchi topilmadi", 'Ученик не найден'],
  [/^Student with ID (\d+) not found$/i, "ID $1 o'quvchi topilmadi", 'Ученик с ID $1 не найден'],
  [/^Student not found or not in your groups$/i, "O'quvchi topilmadi yoki sizning guruhlaringizda emas", 'Ученик не найден или не в ваших группах'],
  [/^Student not found for this contract$/i, "Bu shartnoma uchun o'quvchi topilmadi", 'Ученик по этому контракту не найден'],
  [/^PNFL already exists\. Please use a unique PNFL$/i, "Bu PNFL allaqachon mavjud. Boshqa PNFL kiriting", 'Такой ПИНФЛ уже существует. Введите уникальный ПИНФЛ'],
  [/^Invalid student status: (.+)$/i, "O'quvchi statusi noto'g'ri: $1", 'Неверный статус ученика: $1'],
  [/^No student IDs provided$/i, "O'quvchilar tanlanmagan", 'Ученики не выбраны'],
  [/^At least one parent phone number \(father or mother\) is required$/i, "Kamida bitta ota-ona telefon raqami (ota yoki ona) kerak", 'Требуется хотя бы один номер телефона родителя (отца или матери)'],
  [/^Cannot change student's group\. Students cannot be transferred between groups\.$/i, "O'quvchi guruhini o'zgartirib bo'lmaydi.", 'Нельзя изменить группу ученика.'],
  [/^Student is already in group (\d+)\.?$/i, "O'quvchi allaqachon $1-guruhda.", 'Ученик уже в группе $1.'],
  [/^Invalid student_ids for this group: (.+)$/i, "Bu guruh uchun noto'g'ri o'quvchi IDlari: $1", 'Неверные ID учеников для этой группы: $1'],

  // Groups
  [/^Group not found$/i, 'Guruh topilmadi', 'Группа не найдена'],
  [/^Group (?:with ID )?(\d+) not found$/i, 'ID $1 guruh topilmadi', 'Группа с ID $1 не найдена'],
  [/^Group not found or has been deleted$/i, "Guruh topilmadi yoki o'chirilgan", 'Группа не найдена или удалена'],
  [/^New group not found or has been deleted$/i, "Yangi guruh topilmadi yoki o'chirilgan", 'Новая группа не найдена или удалена'],
  [/^Group not found or not assigned to you$/i, 'Guruh topilmadi yoki sizga biriktirilmagan', 'Группа не найдена или не закреплена за вами'],
  [/^Group\(s\) not found or deleted: (.+)$/i, "Guruh(lar) topilmadi yoki o'chirilgan: $1", 'Группа(ы) не найдены или удалены: $1'],
  [/^group_id must be a valid integer$/i, "Guruh ID raqam bo'lishi kerak", 'ID группы должен быть числом'],
  [/^No group IDs provided$/i, 'Guruh tanlanmagan', 'Группы не выбраны'],
  [/^No active students found for group (.+)$/i, "$1 guruhida faol o'quvchilar yo'q", 'В группе $1 нет активных учеников'],
  [/^Failed to create group: (.+)$/i, 'Guruh yaratilmadi: $1', 'Не удалось создать группу: $1'],
  [/^Failed to update group: (.+)$/i, 'Guruh yangilanmadi: $1', 'Не удалось обновить группу: $1'],
  [/^Coach with ID (\d+) not found$/i, 'ID $1 murabbiy topilmadi', 'Тренер с ID $1 не найден'],

  // Sessions / attendance
  [/^Session not found$/i, "Sessiya topilmadi", 'Сессия не найдена'],
  [/^Session not found or group has been deleted$/i, "Sessiya topilmadi yoki guruh o'chirilgan", 'Сессия не найдена или группа удалена'],
  [/^Session not found or you do not have permission to mark attendance$/i, "Sessiya topilmadi yoki davomat belgilashga ruxsat yo'q", 'Сессия не найдена или нет права отмечать посещаемость'],
  [/^Session not found or you do not have permission to upload konspekt$/i, "Sessiya topilmadi yoki konspekt yuklashga ruxsat yo'q", 'Сессия не найдена или нет права загружать конспект'],
  [/^Session not found or you do not have permission to view it$/i, "Sessiya topilmadi yoki ko'rishga ruxsat yo'q", 'Сессия не найдена или нет права просматривать'],
  [/^Session ID mismatch$/i, "Sessiya ID mos emas", 'Несовпадение ID сессии'],
  [/^No sessions provided$/i, "Sessiyalar ko'rsatilmagan", 'Сессии не указаны'],
  [/^Bu dars uchun davomat allaqachon qilib bo'lingan\..*$/i, "Bu dars uchun davomat allaqachon qilib bo'lingan. Bir darsga faqat bir marta davomat qilish mumkin.", 'Посещаемость для этой сессии уже отмечена. Отмечать можно только один раз.'],

  // Performance table
  [/^This match involves another coach's group; you can only view it$/i, 'Bu o‘yinda boshqa trenerning guruhi bor — uni faqat ko‘rishingiz mumkin', 'В этом матче участвует группа другого тренера — его можно только просматривать'],
  [/^This month is already paid; it cannot be muted$/i, "Bu oy to'langan — uni yopib bo'lmaydi", 'Этот месяц оплачен — закрыть нельзя'],
  [/^Range is limited to 36 months$/i, "Davr 36 oydan oshmasligi kerak", 'Период не может быть больше 36 месяцев'],
  [/^date_from must be on or before date_to$/i, "Boshlanish sanasi tugash sanasidan keyin bo'lmasligi kerak", 'Дата начала не может быть позже даты окончания'],
  [/^Performance table not found for this season$/i, 'Bu mavsum uchun o‘yinlar ma’lumoti topilmadi', 'Данные матчей за этот сезон не найдены'],
  [/^Column not found for this group$/i, 'Bu guruh uchun ustun topilmadi', 'Колонка для этой группы не найдена'],
  [/^Duplicate student_id in (?:column values|rows payload)$/i, "Takroriy o'quvchi ID yuborildi", 'Отправлен дублирующийся ID ученика'],
  [/^match_ids must exactly match the table's current columns$/i, 'Ustunlar jadvalning joriy ustunlariga mos kelishi kerak', 'Колонки должны совпадать с текущими колонками таблицы'],
  [/^Row for student_id (\d+) must have exactly (\d+) cells$/i, "ID $1 o'quvchi qatori $2 ta katakdan iborat bo'lishi kerak", 'Строка ученика с ID $1 должна содержать ровно $2 ячеек'],

  // Contracts
  [/^effective_from cannot be before the contract start date \((.+)\)$/i, "Sana shartnoma boshlanish sanasidan ($1) oldin bo'lishi mumkin emas", 'Дата не может быть раньше даты начала договора ($1)'],
  [/^effective_from cannot be after the contract end date \((.+)\)$/i, "Sana shartnoma tugash sanasidan ($1) keyin bo'lishi mumkin emas", 'Дата не может быть позже даты окончания договора ($1)'],
  [/^Contract not found$/i, 'Shartnoma topilmadi', 'Контракт не найден'],
  [/^Contract is already terminated$/i, 'Shartnoma allaqachon tugatilgan', 'Контракт уже завершён'],
  [/^Could not generate unique terminated contract number$/i, "Tugatilgan shartnoma raqamini yaratib bo'lmadi", 'Не удалось создать номер завершённого контракта'],
  [/^PDF not generated for this contract$/i, 'Bu shartnoma uchun PDF yaratilmagan', 'PDF для этого контракта не создан'],
  [/^PDF file not found: (.+)$/i, 'PDF fayl topilmadi: $1', 'PDF файл не найден: $1'],

  // Transactions
  [/^Transaction not found$/i, "To'lov topilmadi", 'Платёж не найден'],
  [/^No transaction IDs provided$/i, "To'lovlar tanlanmagan", 'Платежи не выбраны'],

  // Waiting list
  [/^Waiting list entry not found$/i, 'Navbat yozuvi topilmadi', 'Запись в списке ожидания не найдена'],

  // Files / uploads
  [/^Failed to upload file: (.+)$/i, 'Fayl yuklanmadi: $1', 'Не удалось загрузить файл: $1'],
  [/^Failed to upload proof file: (.+)$/i, 'Chek fayli yuklanmadi: $1', 'Не удалось загрузить файл чека: $1'],
  [/^File link expired$/i, 'Fayl havolasi muddati tugagan', 'Срок ссылки на файл истёк'],
  [/^Invalid file token$/i, "Fayl havolasi yaroqsiz", 'Ссылка на файл недействительна'],
  [/^File not found: (.+)$/i, 'Fayl topilmadi: $1', 'Файл не найден: $1'],
  [/^Invalid file type\. Allowed: (.+)$/i, "Fayl turi noto'g'ri. Ruxsat etilgan: $1", 'Неверный тип файла. Разрешены: $1'],
  [/^Only Excel files \(\.xlsx, \.xls\) are supported$/i, "Faqat Excel fayllar (.xlsx, .xls) qo'llab-quvvatlanadi", 'Поддерживаются только Excel файлы (.xlsx, .xls)'],
  [/^Error processing Excel file: (.+)$/i, 'Excel faylni qayta ishlashda xatolik: $1', 'Ошибка обработки Excel файла: $1'],
  [/^S3 service not configured\..*$/i, 'Fayl xizmati sozlanmagan. Administratorga murojaat qiling.', 'Файловый сервис не настроен. Обратитесь к администратору.'],

  // Archive / backup / settings
  [/^Backup failed: (.+)$/i, 'Zaxira nusxa olishda xatolik: $1', 'Ошибка резервного копирования: $1'],
  [/^Backup is disabled\..*$/i, "Zaxira nusxalash o'chirilgan. Sozlamalardan yoqing.", 'Резервное копирование отключено. Включите его в настройках.'],
  [/^Cannot archive future year (\d+)$/i, "Kelajakdagi $1-yilni arxivlab bo'lmaydi", 'Нельзя архивировать будущий $1 год'],
  [/^Invalid year (\d+)$/i, "Yil noto'g'ri: $1", 'Неверный год: $1'],
  [/^This endpoint has been removed$/i, "Bu funksiya o'chirilgan", 'Эта функция удалена'],

  // Natijalar — match goal / lineup validation (backend 2026-12-09; ids are student ids)
  [/^Goal (\d+): (?:the )?player (\d+) did not play.*$/i, "$1-gol: o'yinchi (ID $2) “O'ynamadi” deb belgilangan", 'Гол $1: игрок (ID $2) отмечен как «Не играл»'],
  [/^Goal (\d+): (?:the )?player (\d+) has no lineup status.*$/i, "$1-gol: o'yinchi (ID $2) holati belgilanmagan — avval Asosiy yoki Zaxira deb belgilang", 'Гол $1: у игрока (ID $2) не отмечен статус — отметьте Основа или Запас'],
  [/^Goal (\d+): (?:the )?bench player (\d+) (?:was not|wasn't) substituted (?:in|on).*$/i, "$1-gol: zaxiradagi o'yinchi (ID $2) almashtirib kiritilmagan", 'Гол $1: запасной игрок (ID $2) не выходил на замену'],
  [/^Goal (\d+): (?:the )?player (\d+) came on at (\d+)['’]?,? (?:but )?(?:the )?goal (?:is )?at (\d+)['’]?.*$/i, "$1-gol: o'yinchi (ID $2) $3’ da kirgan, gol esa $4’ da", 'Гол $1: игрок (ID $2) вышел на $3’, а гол на $4’'],
  [/^Goal (\d+): (?:the )?player (\d+) was substituted off at (\d+)['’]?,? (?:but )?(?:the )?goal (?:is )?at (\d+)['’]?.*$/i, "$1-gol: o'yinchi (ID $2) $3’ da almashtirilib chiqqan, gol esa $4’ da", 'Гол $1: игрок (ID $2) заменён на $3’, а гол на $4’'],
  [/^Cannot finish: (\d+) goals? without a scorer.*$/i, "$1 ta golning muallifi belgilanmagan — o'yinni yakunlab bo'lmaydi", 'Матч нельзя завершить: голов без автора — $1'],
  [/^Goal (\d+): (?:the )?assist cannot be the scorer.*$/i, "$1-gol: assist gol urganning o'zi bo'lolmaydi", 'Гол $1: ассистент не может быть автором гола'],
  [/^Goal (\d+): (?:the )?assist must be from the scorer['’]?s team.*$/i, "$1-gol: assist gol urgan bilan bir jamoadan bo'lishi kerak", 'Гол $1: ассистент должен быть из команды автора гола'],
  [/^Goal (\d+): own goals? cannot have an assist.*$/i, "$1-gol: avtogolda assist bo'lmaydi", 'Гол $1: у автогола не бывает ассиста'],
  [/^Goal (\d+): opponent own goal is only allowed in external matches.*$/i, "$1-gol: raqib avtogoli faqat tashqi o'yinda bo'ladi", 'Гол $1: автогол соперника возможен только во внешнем матче'],
  [/^Goal (\d+): (?:the )?(?:assist )?player (\d+) is not in this match['’]?s groups.*$/i, "$1-gol: o'yinchi (ID $2) bu o'yin guruhlarida yo'q", 'Гол $1: игрока (ID $2) нет в группах этого матча'],
  [/^Goal (\d+): (?:the )?assist (?:player )?(\d+) did not play.*$/i, "$1-gol: assist (ID $2) “O'ynamadi” deb belgilangan", 'Гол $1: ассистент (ID $2) отмечен как «Не играл»'],
  [/^Goal (\d+): (?:the )?assist (?:player )?(\d+) has no lineup status.*$/i, "$1-gol: assist (ID $2) holati belgilanmagan", 'Гол $1: у ассистента (ID $2) не отмечен статус'],
  [/^Score home \((\d+)\) is lower than (?:the )?recorded goals \((\d+)\).*$/i, "Uy jamoasi hisobi ($1) kiritilgan gollar sonidan ($2) kam — hisobni oshiring yoki golni o'chiring", 'Счёт хозяев ($1) меньше числа введённых голов ($2) — увеличьте счёт или удалите гол'],
  [/^Score away \((\d+)\) is lower than (?:the )?recorded goals \((\d+)\).*$/i, "Mehmon jamoa hisobi ($1) kiritilgan gollar sonidan ($2) kam — hisobni oshiring yoki golni o'chiring", 'Счёт гостей ($1) меньше числа введённых голов ($2) — увеличьте счёт или удалите гол'],
  [/^Substitution (\d+): (?:the )?out and in players are required.*$/i, "$1-almashtirish: chiqqan va kirgan o'yinchini tanlang", 'Замена $1: выберите, кто ушёл и кто вышел'],
  [/^Substitution (\d+): out and in are the same player.*$/i, "$1-almashtirish: chiqqan va kirgan bir o'yinchi", 'Замена $1: ушёл и вышел один и тот же игрок'],
  [/^Substitution (\d+): (?:the )?player (\d+) is not in this match['’]?s groups?.*$/i, "$1-almashtirish: o'yinchi (ID $2) bu o'yin guruhlarida yo'q", 'Замена $1: игрока (ID $2) нет в группах этого матча'],
  [/^Substitution (\d+): (?:the )?(?:out and in )?players must be from the same (?:team|group).*$/i, "$1-almashtirish: chiqqan va kirgan bir jamoadan bo'lishi kerak", 'Замена $1: оба игрока должны быть из одной команды'],
  [/^Substitution (\d+): (?:the )?player (\d+) is not on the pitch.*$/i, "$1-almashtirish: o'yinchi (ID $2) maydonda emas", 'Замена $1: игрока (ID $2) нет на поле'],
  [/^Substitution (\d+): (?:the )?player (\d+) has already gone off.*$/i, "$1-almashtirish: o'yinchi (ID $2) allaqachon chiqqan", 'Замена $1: игрок (ID $2) уже ушёл с поля'],
  [/^Substitution (\d+): (?:the )?player (\d+) is not a bench player.*$/i, "$1-almashtirish: o'yinchi (ID $2) zaxirada emas — Zaxira deb belgilang", 'Замена $1: игрок (ID $2) не в запасе — отметьте «Запас»'],
  [/^Substitution (\d+): (?:the )?player (\d+) is already on the pitch.*$/i, "$1-almashtirish: o'yinchi (ID $2) allaqachon maydonda", 'Замена $1: игрок (ID $2) уже на поле'],
  [/^Substitution (\d+): (?:the )?player (\d+) cannot come back on.*$/i, "$1-almashtirish: o'yinchi (ID $2) qayta kira olmaydi", 'Замена $1: игрок (ID $2) не может вернуться'],
  [/^Substitution (\d+): (?:the )?minute must be between 0 and 300.*$/i, "$1-almashtirish: daqiqa 0 dan 300 gacha bo'lishi kerak", 'Замена $1: минута должна быть от 0 до 300'],
  // "Oddiy o'yin" (tracking_mode = simple)
  [/^Simple match has no substitutions.*$/i, "Oddiy o'yinda almashtirish bo'lmaydi — almashtirishlarni o'chiring yoki “To'liq” rejimga o'ting", 'В простом матче нет замен — удалите замены или включите полный режим'],
  [/^Simple match: player (\d+) cannot be a bench player.*$/i, "Oddiy o'yin: o'yinchi (ID $1) zaxirada bo'la olmaydi — Asosiy yoki Kelmadi deb belgilang", 'Простой матч: игрок (ID $1) не может быть в запасе — отметьте «Основной» или «Не пришёл»'],
  [/^Invalid tracking_mode '([^']*)'.*$/i, "Noto'g'ri kiritish usuli: “$1” (to'liq yoki oddiy bo'lishi kerak)", 'Неверный способ ввода: «$1» (допустимо: полный или простой)'],
  [/^Substitution (\d+): (.+)$/i, '$1-almashtirish: $2', 'Замена $1: $2'],
  // external match: all our players from the one group; internal: exactly the two groups
  [/^(?:the )?player (\d+) is not in this match['’]?s groups?.*$/i, "O'yinchi (ID $1) bu o'yin guruhiga tegishli emas", 'Игрок (ID $1) не из группы этого матча'],
  [/^Goal (\d+): (.+)$/i, '$1-gol: $2', 'Гол $1: $2'],

  // Dates / filters
  [/^At least one date field is required$/i, 'Kamida bitta sana maydoni kerak', 'Требуется хотя бы одно поле даты'],
  [/^from_date must be before or equal to to_date$/i, "Boshlanish sanasi tugash sanasidan kech bo'lmasligi kerak", 'Дата начала должна быть не позже даты окончания'],
  [/^Use either 'date' or 'from_date\/to_date' filters, not both$/i, 'Faqat bitta sana filtridan foydalaning', 'Используйте только один фильтр даты'],

  // Network / generic
  [/^Network Error$/i, "Internet aloqasi yo'q yoki server javob bermayapti", 'Нет соединения с сервером'],
  [/^Xatolik: (\d+)$/i, 'Xatolik: $1', 'Ошибка: $1'],
  [/^__network__$/, "Server bilan aloqa yo'q. Internet aloqasini tekshiring.", 'Нет связи с сервером. Проверьте интернет.'],
  [/^__validation__$/, "Ma'lumotlar noto'g'ri to'ldirilgan. Maydonlarni tekshiring.", 'Данные заполнены неверно. Проверьте поля.'],
];

function currentLang() {
  try { return localStorage.getItem('alpha_lang') || 'uz'; } catch { return 'uz'; }
}

export function translateApiError(message) {
  const msg = String(message ?? '').trim();
  if (!msg) return msg;
  const idx = currentLang() === 'ru' ? 2 : 1;
  for (const rule of RULES) {
    const m = msg.match(rule[0]);
    if (m) return rule[idx].replace(/\$(\d)/g, (_, n) => m[+n] ?? '');
  }
  return msg;
}
