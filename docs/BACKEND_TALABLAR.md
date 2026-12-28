# Backend talablari — Alpha FC CIMS (2026-12-14)

Bu hujjatda shu raund frontend o'zgarishlari uchun backenddan kerak bo'ladigan hamma narsa yozilgan.

Har bir bo'limda quyidagilar bor:
- endpointlar;
- JSON;
- DB / migratsiya;
- biznes qoidalari;
- frontend hozir nima qilayotgani.

Texnik nomlar inglizcha qoldirildi.

Holat belgilari:
- **YANGI** — prodda yo'q, frontend tayyor va kutyapti.
- **YAXSHILASH** — hozir frontendda vaqtinchalik yechim bor, backendda to'g'rilash kerak.
- **ISHLAYAPTI** — prodda bor, faqat ma'lumot uchun.

---

## 1. O'quvchini muzlatish (freeze) — ISHLAYAPTI (prodda, 2026-12-14)

### 1.1 Maqsad

O'quvchi vaqtincha (jarohat, ta'til, oilaviy sabab) shug'ullanmaydi.

Muzlatilgan kunlar uchun:
- to'lov hisoblanmaydi;
- qarz yig'ilmaydi.

O'quvchi profili, tarixi, to'lovlari va statistikasi **bitta yozuvda** qoladi. Yangi o'quvchi yaratilmaydi, arxivlanmaydi.

### 1.2 DB — yangi jadval `student_freezes`

| ustun | tur | izoh |
|---|---|---|
| id | PK | |
| student_id | FK students.id, index | |
| start_date | date, NOT NULL | birinchi muzlatilgan kun (shu kun ham kiradi) |
| end_date | date, NULL | oxirgi muzlatilgan kun (shu kun ham kiradi). `NULL` = muddatsiz, qo'lda tugatilguncha |
| reason | text, NULL | ixtiyoriy, ≤ 500 belgi |
| created_by | FK users.id | |
| created_at | timestamptz | |
| ended_by | FK users.id, NULL | muddatidan oldin tugatgan foydalanuvchi |
| ended_at | timestamptz, NULL | |
| cancelled_at | timestamptz, NULL | hali boshlanmagan muzlatish bekor qilinganda (soft delete) |
| updated_at | timestamptz | |

- Migratsiya faqat yangi jadval qo'shadi. Mavjud ma'lumotga tegilmaydi.
- `students.status` o'zgarmaydi: muzlatilgan o'quvchi `active` bo'lib qoladi. Muzlatish — status emas, sanalar oralig'i.

### 1.3 StudentRead'ga qo'shiladigan maydonlar

Bu maydonlar `GET /students`, `GET /students/{id}`, `GET /students/fullinfo/{id}` (`student` ichida) va `GET /groups/{id}/students` javoblariga qo'shiladi:

```json
{
  "is_frozen": true,
  "frozen_from": "2026-12-01",
  "frozen_until": "2027-01-15"
}
```

- `is_frozen` — **bugun** (Asia/Tashkent) faol muzlatish bormi.
- `frozen_from` / `frozen_until` — joriy faol muzlatish oralig'i. Agar faol muzlatish bo'lmasa, eng yaqin **rejalangan** muzlatish oralig'i qaytariladi; frontend uni "Muzlatish rejalangan" deb ko'rsatadi. Ikkalasi ham bo'lmasa — `null`.
- `frozen_until: null` + `frozen_from` bor bo'lsa, bu muddatsiz muzlatish.

### 1.4 Endpointlar

Frontend UI'ni faqat `/openapi.json` ichida `paths["/students/{student_id}/freezes"]` paydo bo'lganda ko'rsatadi. Shuning uchun path aynan shunday bo'lishi kerak.

**Ro'yxat (profil tarixi):**
```
GET /students/{student_id}/freezes
→ { "success": true, "data": [StudentFreezeRead, ...] }   // start_date bo'yicha kamayish tartibida, bekor qilinganlar kirmaydi
```
```json
StudentFreezeRead = {
  "id": 9,
  "student_id": 202,
  "start_date": "2026-12-01",
  "end_date": "2027-01-15",
  "reason": "Jarohat (tizza)",
  "created_by_name": "Admin",
  "created_at": "2026-11-30T09:00:00Z",
  "ended_by_name": null,
  "ended_at": null
}
```

**Muzlatish:**
```
POST /students/{student_id}/freezes
{ "start_date": "2026-12-14", "end_date": null, "reason": "Oilaviy sabab" }
→ 201 { "success": true, "data": StudentFreezeRead }
```

Validatsiya (xato bo'lsa `400`, `detail` matni bilan):
- O'quvchi `active` bo'lishi kerak: `"Student is not active"`.
- `end_date` bor bo'lsa, `end_date >= start_date` bo'lishi kerak: `"end_date must be on or after start_date"`.
- Shu o'quvchining bekor qilinmagan boshqa muzlatishi bilan **kesishmasligi** kerak: `"Freeze overlaps an existing freeze"`. Muddatsiz muzlatish cheksiz davom etadi deb hisoblanadi.
- `start_date` o'tmishda bo'lishi mumkin (orqaga sana). Chegara: oxirgi to'langan / yopilgan davrdan oldinga o'tmasin (1.6-bandga qarang): `"Freeze cannot start inside an already settled period"`.

**Muddatidan oldin tugatish:**
```
POST /students/{student_id}/freezes/{freeze_id}/end
{ "resume_date": "2026-12-20" }
→ 200 { "success": true, "data": StudentFreezeRead }
```
- `resume_date` — o'quvchi **yana faol bo'ladigan birinchi kun**, ya'ni frontenddagi "Qaytish sanasi". Backend `end_date = resume_date − 1` qilib saqlaydi.
- `resume_date <= start_date` bo'lsa, muzlatish umuman kuchga kirmagan bo'ladi. Unda `cancelled_at` qo'yiladi va ro'yxatda chiqmaydi.
- `resume_date > end_date + 1` (rejalangandan keyin) — `400 "resume_date is after the planned end"`. Muddatni uzaytirish uchun bu endpoint emas, alohida PATCH kerak bo'ladi (hozircha so'ralmagan).
- `ended_by` / `ended_at` yoziladi.

**Rejalangan muzlatishni bekor qilish:**
```
DELETE /students/{student_id}/freezes/{freeze_id}
→ 200
```
- Faqat `start_date > bugun` bo'lsa ruxsat beriladi. Aks holda `400 "Freeze already started; end it instead"`.
- Soft delete: `cancelled_at` qo'yiladi.

**Ro'yxat filtri:**
```
GET /students?frozen=true      // faqat bugun muzlatilganlar (status=active ichidan)
GET /students?frozen=false     // muzlatilmaganlar
```
Boshqa filtrlar (`group_id`, `search`, `page`) bilan birga ishlashi kerak. `meta.total` shu filtr bo'yicha bo'ladi.

**Avtomatik tugash:** alohida scheduler kerak emas. Holat har doim sanadan hisoblanadi (`start_date <= bugun <= end_date`). Agar `is_frozen` DB'da kesh sifatida saqlansa, kunlik job (00:05 Asia/Tashkent, mavjud scheduler ichida) uni yangilashi kerak.

**Ruxsatlar:** `students:update` huquqi borlar (admin / menejer). Murabbiy faqat o'qiy oladi. Har amal audit log'ga yoziladi (`student.freeze.create | end | cancel`, eski va yangi qiymatlar bilan).

### 1.5 Muzlatilgan o'quvchi qayerda chiqmaydi

Hammasi **o'sha kunning sanasi** bo'yicha tekshiriladi: davomatda — sessiya sanasi, o'yinda — `match_date`.

1. **Davomat:**
   - Sessiya o'quvchilari ro'yxatida muzlatilgan o'quvchi bo'lmasin.
   - Uning uchun davomat yozuvi qabul qilinmasin: `400 "Student N is frozen on this date"`.
   - Davomat foizi va hisobotlarda muzlatilgan kunlar maxrajga kirmasin.
2. **O'yin tarkibi:**
   - `GET /coach/groups/{id}/roster` muzlatilganlarni qaytarmasin (3-bo'limga qarang).
   - `POST/PUT /coach/.../matches` va `PATCH .../state` muzlatilgan o'quvchini `participations`, `goals` yoki `subs` ichida qabul qilmasin: `400 "Player N is frozen on the match date"`.
   - **Istisno:** match_date muzlatishdan oldin bo'lgan eski o'yinlar o'zgarmaydi va tahrirlanaveradi.
3. **Guruhning faol soni:**
   - `active_students_count` (guruhlar ro'yxati, dashboard) muzlatilganlarni sanamasin.
   - Kerak bo'lsa alohida `frozen_students_count` qo'shiladi (frontend hozir ishlatmaydi).
4. **Ishlab chiqarilgan ro'yxatlar** (SMS eslatmalar, qarzdorlar ro'yxati, gate / turniket): muzlatilgan kunlari to'lov eslatmasi yuborilmasin.

### 1.6 To'lov va qarz — qoidalar (tanlangan yechim)

**Asosiy qoida:** muzlatilgan kunlar uchun hech narsa hisoblanmaydi.

**Qisman oy uchun kunbay hisob tanlandi:**
```
oy_summasi = monthly_fee × (oydagi_muzlatilmagan_kunlar / oydagi_kunlar)
```
- Yaxlitlash: 1 000 so'mgacha, pastga.
- Misol: 300 000 so'm, dekabr (31 kun), 10-dekabrdan 31-dekabrgacha muzlatilgan (22 kun) → 300 000 × 9/31 = 87 096 → 87 000 so'm.
- Butun oy muzlatilgan bo'lsa → 0, oylik hisob umuman yaratilmaydi.

**Nima uchun kunbay:**
- Tizimda kunlik proratsiya allaqachon bor (`payment_type = INITIAL`, `PRORATED_PAYMENT_FEATURE.md`).
- Kunbay hisob ota-onaga tushunarli va adolatli.
- "Yarim oydan kam bo'lsa hisoblanmaydi" kabi qoidalar bahs tug'diradi.

**Qarz:**
- Muzlatilgan kunlar uchun qarz yig'ilmaydi.
- Muzlatish boshlangan kungacha bo'lgan qarz o'z holicha qoladi.
- Muzlatish qarzni o'chirmaydi va kechiktirmaydi (qarz eslatmasi ixtiyoriy ravishda to'xtatilishi mumkin — 1.5/4).

**Allaqachon to'langan davr ichiga muzlatish tushsa:**
- Tavsiya: pul qaytarilmaydi.
- Muzlatilgan kunlar soni bo'yicha keyingi to'lov davri oxiri (`period_end_date`) / keyingi to'lov sanasi shuncha kunga suriladi. Oddiy qilib aytganda, kredit kunlar sifatida.
- Tranzaksiya qatoriga izoh yoziladi: `freeze_credit_days`.

**Muddatsiz muzlatish:** tugatilmaguncha hisob yaratilmaydi. Tugatilganda (`resume_date`) hisoblash shu kundan qayta boshlanadi. O'sha oy uchun yuqoridagi formula ishlaydi.

**Orqaga sana bilan muzlatish:**
- Faqat hali yopilmagan (to'lanmagan) davrlarga ruxsat.
- Agar o'sha davr uchun hisob allaqachon yaratilgan bo'lsa, u qayta hisoblanadi (kamayadi).
- To'langan davr ichiga tushsa — 400 (1.4-bandga qarang).

**Shartnoma:** `contracts.end_date` avtomatik uzaytirilmaydi. Buni klient alohida so'ramadi.
- Ochiq savol: shartnoma ham muzlatilgan kunlarga uzaysinmi?

**Qayerda qo'llanadi:**
- MONTHLY hisob yaratadigan scheduler;
- "Joriy oy to'lovi" (`fullinfo`);
- qarzdorlik hisoboti;
- SMS eslatma.

### 1.7 Frontend nima qiladi (tayyor, `natijalar/match-type-filter` branchi)

- `src/shared/api/students.ts`: 4 ta funksiya (`apiGetStudentFreezes`, `apiCreateStudentFreeze`, `apiEndStudentFreeze`, `apiCancelStudentFreeze`) va kontrakt izohi.
- `src/shared/lib/freeze.ts`:
  - `useFreezeSupport()` OpenAPI'ni tekshiradi. Backend chiqmaguncha UI butunlay yashirin, hech qanday so'rov yuborilmaydi.
  - `isFrozenOn(student, date)` funksiyasi `frozen_from` / `frozen_until` maydonlarini ishlatadi.
- Profil:
  - "Muzlatish" tugmasi;
  - o'zimizning modal: boshlanish, tugash yoki "Muddatsiz", sabab, ta'sirlar ro'yxati, kunlar soni;
  - "Muzlatilgan" / "Muzlatish rejalangan" badge;
  - "Muzlatishlar" bo'limi (tarix, holat, kim tomonidan, "Muzlatishni tugatish" va "Bekor qilish" — o'zimizning confirm modal bilan).
- O'quvchilar ro'yxati: "Muzlatilgan" filtri (`?frozen=true`), qator ichida badge.
- Davomat sahifasi muzlatilganlarni sessiya sanasi bo'yicha chiqarmaydi. Natijalar tarkibi va guruh kartasidagi faol son esa bugungi sana bo'yicha chiqarmaydi. Bu himoya chorasi; asosiy tekshiruv backendda bo'lishi kerak.
- Frontend to'lovni o'zi **hisoblamaydi**. Faqat backend qaytargan summani ko'rsatadi.

---

## 2. O'yin turi filtri: tashqi / ichki — YAXSHILASH (ixtiyoriy server parametrlar)

### 2.1 Qoida (egasi tasdiqlagan, 2026-12-09)

- **Tashqi o'yin** — bizning BITTA guruh va tashqi raqib.
- **Ichki o'yin** — bizning aynan IKKI guruhimiz o'zaro.

Klient talabi:
- tashqi va ichki o'yinlar statistikasi aralashmasin;
- standart holatda faqat tashqi o'yinlar ko'rsatiladi.

### 2.2 Frontend hozir

- `GET /coach/performance/matches?season_year=` dan hamma o'yinlarni oladi.
- Filtrni **klient tomonda** qiladi (`lib.typedSummary`):
  - "Tashqi" (standart): faqat `is_internal = false`.
  - "Ichki guruh": faqat `is_internal = true`. Guruh tanlangan bo'lsa, natija shu guruh nuqtai nazaridan (G'/D/M uning tomonidan) hisoblanadi. Guruh tanlanmagan bo'lsa, G'/D/M va g'alaba foizi ko'rsatilmaydi (har ichki o'yinda bitta g'olib ham, bitta mag'lub ham bizniki) — faqat o'yinlar soni va jami gollar.
  - "Hammasi" + guruh tanlanmagan: G'/D/M faqat tashqi o'yinlardan, izoh bilan.

### 2.3 Backenddan kerak (tavsiya, majburiy emas)

Ma'lumot ko'payganda klient tomonda filtrlash sekinlashadi. Shuning uchun:

```
GET /coach/performance/matches?season_year=2026&is_internal=false&group_id=21&date_from=2026-09-01&date_to=2026-12-31
```
- `is_internal`: `true | false`, yo'q bo'lsa hammasi.
- `group_id`: o'yin shu guruhga tegishli (`home_group_id = X OR away_group_id = X`).
- `date_from` / `date_to`: `match_date` bo'yicha, ikkala chegara ham kiradi.

**Agregatsiya endpointi (ixtiyoriy):**
```
GET /coach/performance/summary?season_year=2026&type=external|internal|all&group_id=21
→ { "matches": 12, "wins": 7, "draws": 2, "losses": 3, "goals_for": 25, "goals_against": 14,
    "clean_sheets": 4, "win_pct": 58.3, "record_from": "external" }
```
- `type=internal` va `group_id` yo'q → `wins/draws/losses/win_pct/clean_sheets = null`, faqat `matches` va `goals_total`.
- `type=all` va `group_id` yo'q → G'/D/M faqat tashqidan, `record_from: "external"`.
- `group_id` bor va ichki o'yin → natija shu guruh tomonidan hisoblanadi (away bo'lsa hisob teskari).

**Performance-table / Excel eksport** (`/coach/groups/{id}/performance-table`, `/export`): G'/D/M ustunlarida ichki o'yinlar tashqisiga qo'shilmasin. Kerak bo'lsa `?type=` parametri bilan.

---

## 3. Tarkib = faqat faol o'quvchilar — YAXSHILASH (muhim)

### 3.1 Muammo

`GET /coach/groups/{id}/roster` faqat `{student_id, student_name}` qaytaradi va **nofaol hamda shartnomasi tugagan o'quvchilarni ham** beradi.

Prod misoli: guruh kartasida 22 nafar ko'rinadi, tarkibda esa 33 nafar edi.

### 3.2 Frontend hozir (vaqtinchalik)

- `getGroupRoster` roster'ni `GET /groups/{id}/students` (`status = 'active'`) bilan kesishtiradi.
- Endi bugun muzlatilganlarni ham chiqarib tashlaydi.
- `/groups/{id}/students` ruxsat bermasa yoki bo'sh qaytsa, roster o'zgarmaydi.
- Saqlangan o'yinda allaqachon bor o'yinchilar (ketgan bo'lsa ham) shu o'yinni tahrirlash uchun qoladi.

### 3.3 Backenddan kerak

```
GET /coach/groups/{group_id}/roster?on_date=2026-12-14
→ [{ "student_id": 101, "student_name": "Akbarov Jasur", "status": "active", "is_frozen": false }]
```

Qaytariladiganlar faqat:
- `status = 'active'`;
- `on_date` kuni amal qiladigan shartnomasi bor (yoki to'langan INITIAL davri ichida);
- `on_date` kuni muzlatilmagan.

`on_date` default — bugun. Frontend o'yin formasida `match_date` ni yuboradi.

**Talablar:**
- Son guruh kartasidagi `active_students_count` bilan bir xil bo'lishi kerak.
- Match validatsiyasi (S1–S10, "Player N is not in this match's group") ham **shu to'plamni** ishlatsin.
- Istisno: o'yinda allaqachon saqlangan o'yinchi (`participations`) qayta saqlashda rad etilmasin.

---

## 4. O'yinchilar statistikasi: tashqi va ichki alohida — YAXSHILASH

### 4.1 Frontend hozir

"O'yinchilar" va "Statistika" tablari gol, assist va o'yinlarni klient tomonda tanlangan o'yin turi bo'yicha hisoblaydi:
- standart — faqat tashqi;
- o'yini, goli yoki assisti yo'q o'yinchilar ro'yxatda ko'rinmaydi;
- avtogollar hech kimning goli sifatida sanalmaydi.

### 4.2 Backenddan kerak (agregatsiya qilinadigan joylar uchun)

```
GET /coach/performance/players?season_year=2026&type=external|internal|all&group_id=21&date_from=&date_to=
→ [{ "student_id": 101, "student_name": "...", "group_id": 21,
     "games": 9, "starts": 7, "goals": 5, "assists": 3, "minutes": 540 }]
```
- `games` — `participations.status` ∈ {start, sub} va maydonga chiqqanlar. Zaxirada o'tirib, kirmagan o'yinchi sanalmaydi. Bu ochiq savol (6-bo'lim).
- `goals` — faqat `kind = 'goal'`. `own_goal` va `opponent_own_goal` hech kimga qo'shilmaydi.
- Ichki o'yinda ikkala guruh o'yinchilari ham o'z guruhi uchun hisoblanadi.
- Talaba profili / hisobotlarda ham shu tamoyil: tashqi va ichki alohida yoki parametr bilan.

---

## 5. Avvalgi raundlar — ISHLAYAPTI (ma'lumot uchun, o'zgartirish kerak emas)

- `duration_minutes` (1..300, `null` → 90): MatchRead / PUT / PATCH state. 2026-12-07 dan.
- Gol turi `kind` = `goal | own_goal | opponent_own_goal`, nullable `student_id`, `group_id` (opponent_own_goal uchun). Gol validatsiyasi: gollar ≤ hisob, assist = shu jamoa va boshqa o'yinchi, "O'ynamadi" o'yinchi gol urolmaydi va hokazo. Migratsiya 20261209_01.
- `MatchRead.updated_at` — formadagi qoralama (draft) eskirganini aniqlash uchun.
- Almashtirish qoidalari S1–S10 (coach.py):
  - shu jamoa;
  - chiqayotgan o'yinchi maydonda;
  - kirayotgan o'yinchi zaxiradan;
  - qayta kirish yo'q;
  - daqiqa 0–300;
  - daqiqa tartibi;
  - tashqi o'yinda bitta guruh, ichki o'yinda aynan ikkita.
- Backend `detail` matnlari frontendda tarjima qilinadi (`src/shared/i18n/api-errors.ts`). Yangi xato matnlari (1.4 va 1.5) ham shu uslubda, inglizcha bo'lsin. Frontend ularni qo'shib qo'yadi.

---

## 5a. Moliya hisobotlari: endpointlar orasidagi farqlar (2026-12-28, prodda topilgan) — YAXSHILASH

Frontend 1 va 2-bandni o'zi to'g'rilab ko'rsatadi, lekin manba backendda tuzatilgani ma'qul.

1. `GET /reports/fee-distribution` yopilgan (zaglushit) oydagi o'quvchini ham sanaydi. Noyabr: 139 o'quvchi, 41,0 mln; `monthly-ledger` esa 40,7 mln. Oktyabr: 150 o'quvchi, 45,0 mln; ledger 43,8 mln. Kerak: `kind=muted` o'quvchini `by_fee` / `by_group` / `summary` dan chiqarish, sonini alohida `muted_students` maydonida berish.
2. `GET /reports/dashboard/summary` va `GET /reports/kpis` tanlangan oydan qat'i nazar bugungi `active_students` (113) va `mrr` (33,5 mln) ni qaytaradi. `collection_rate` ham shundan noto'g'ri chiqadi (noyabr: 1,43). Kerak: o'sha oyning qiymatlari.
3. `GET /reports/student-payments` o'tgan oylar uchun shartnomaning **bugungi** narxini ishlatadi, ledger esa o'sha oydagi narxni. Kutilgan summa farqi: oktyabr −400 000, noyabr +150 000, dekabr −150 000 so'm. Kerak: bitta umumiy narx funksiyasi.
4. Dekabrda bitta o'quvchining (№265 yoki №291, младшая C) shartnoma narxi 150 000, ledgerda esa 300 000 deb olingan. Narx o'zgarishi qaysi oydan kuchga kirishini tekshirish kerak.

---

## 5b. Golchisi belgilanmagan o'yinni yakunlab bo'lmasin — YANGI (egasi so'ragan, 2026-12-28)

Hozir server `status: "finished"` ni golchilar yo'q bo'lsa ham qabul qiladi (misol: №85 o'yin, 28.12.2026, 1:0, `goals: []`). Sayt buni bloklaydi, lekin eski ilova yoki ochiq qolgan eski sahifa orqali baribir o'tib ketadi.

- Qayerda: `POST .../performance/matches`, `PUT /coach/performance/matches/{id}`, `PATCH /coach/performance/matches/{id}/state`.
- Qoida: natijadagi holat `finished` bo'lsa, bizning har bir tomon uchun `score − shu tomonga yozilgan gollar > 0` bo'lmasin. Tashqi o'yinda faqat `home` tekshiriladi, ichki o'yinda ikkala tomon ham. `own_goal` qarshi tomonga, `opponent_own_goal` `group_id` tomoniga yoziladi.
- Istisno: avvaldan `finished` bo'lgan o'yinda golchisiz gollar soni oshmasa, tahrirlashga ruxsat.
- Xato: `400`, `detail`: `"Cannot finish: 2 goals without a scorer (home)"`. Matn saytda tarjima qilingan.

---

## 6. Ochiq savollar (backend / egasi javob berishi kerak)

1. Daqiqasi yo'q (`minute = null`) almashtirishlar qaysi tartibda tekshiriladi? Frontend ularni oldingi qatordan keyin qo'yadi.
2. Qayta kirish (rolling subs) bolalar futbolida kerakmi? Hozir taqiqlangan.
3. Almashtirishlar soniga limit bormi?
4. "O'yinlar" statistikasi: zaxirada o'tirib, maydonga kirmagan o'yinchi o'yin sifatida sanalsinmi? Tavsiya: yo'q.
5. Muzlatish: shartnoma muddati muzlatilgan kunlarga avtomatik uzaysinmi? Tavsiya: yo'q, faqat to'lov davri surilsin (1.6).
6. Muzlatish: to'langan davr ichidagi muzlatilgan kunlar keyingi davrga kredit qilinsinmi (tavsiya) yoki pul qaytarilsinmi?
