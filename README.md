# Smeta AI

AI yordamida qurilish smetasini tuzadigan platforma. Talablar: [TZ.md](TZ.md).

## Ishga tushirish

```powershell
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Sayt manzili: http://localhost:3010. Sinov uchun hisob: `demo@smeta.ai` / `demo12345`.

## AI ni ulash

`.env` fayliga `ANTHROPIC_API_KEY` yozing. Kalit bo'lmasa platforma **DEMO rejimida** ishlaydi: smeta tavsifdagi maydon va qavatlar soniga qarab odatiy nisbatlar bilan taxmin qilinadi.

## Tuzilishi

| Fayl | Vazifasi |
|---|---|
| `src/lib/catalog.ts` | DEMO yiriklashtirilgan me'yorlar (61 pozitsiya), hududlar |
| `src/lib/pricing.ts` | Narxlar kitobi: ERSN / DEMO / resurs kodi → 1 birlik narxi (hudud koeffitsiyenti nisbiy) |
| `scripts/import-ersn.ts` | Haqiqiy smetalardan (bv*.xlsx + *_vrmu.xlsx) ERSN me'yorlari va resurs narxlarini import |
| `scripts/check-calc.ts` | Hisob yadrosini ekspertizadan o'tgan yig'ma smeta bilan solishtirish |
| `src/lib/ai/claude.ts` | Claude: hujjat → ishlar ro'yxati, hajmlar, me'yor kodlari, farazlar |
| `src/lib/ai/demo.ts` | AI'siz demo dvigatel |
| `src/lib/ai/pipeline.ts` | Konveyer: AI qoralama → me'yorga bog'lash → narxlash → saqlash |
| `src/lib/calc.ts` | Hisoblash yadrosi (yig'ma smeta tuzilishi) va tender strategiyasi — faqat kod, AI emas |
| `src/lib/excel.ts` | Formulali Excel eksport |

## Holat (1-bosqich: Broker MVP)

Tayyor: ro'yxatdan o'tish, loyiha va fayl yuklash (PDF/Excel/rasm/matn), AI va demo smeta, jadvalda tahrir, versiyalar, ustama foizlari, tender narx strategiyasi va arxivi, Excel eksport.

## Ustamalar va narxlar

Yig'ma smeta: materiallar +5% transport, kabel +1.5%, uskuna +2% → to'g'ridan-to'g'ri xarajatlar →
pudratchi xarajatlari 17% (uskunasiz) → sug'urta 0.32% → buyurtmachi xarajatlari (asos bilan, standart 0%) → QQS 12%.
`npm run check:calc` — ekspertizadan o'tgan haqiqiy yig'ma smeta bilan tiyingacha solishtiradi.

Narxlarni import qilish (hujjatlar `namunalar/` papkasida — gitga tushmaydi, shaxsiy ma'lumotlar bor):

```
npm run import:ersn -- namunalar/angor --region SUR --date 2026-04 --source "Angor"
```

Importer har bo'lim "ИТОГО" si bilan solishtirib, fayldagi nomuvofiqliklarni ko'rsatadi.

Keyingi ishlar:
- ERSN bazasini kengaytirish (ko'proq smetalar yoki rasmiy baza), narxlarni yangilab turish;
- Click/Payme to'lovlari va tarif cheklovlari;
- PDF eksport;
- PRO hujjat shakllari;
- chizma ustida hajm o'lchash;
- PostgreSQL ga o'tish va serverga joylash.

## Audit, rasmiy shakllar, tenderlar, tariflar (2026-12-05)
- **/audit** — tayyor smeta papkasini (bv*/vrmu xlsx) yuklab tekshirish: qo'lda yozilgan noto'g'ri jamilar, qator arifmetikasi,
  bir resursga turli narx, bazadan qimmat/arzon narxlar, ish haqi stavkasi, uskuna soni ↔ montaj hajmi, markasiz beton,
  asossiz foizlar (buyurtmachi 3.2% kabi), ixtiyoriy AI texnologik tekshiruvi (faqat ish nomlari/hajmlar yuboriladi). Excel hisobot.
- **Rasmiy shakllar (Pro)** — loyiha sahifasida: Сводный расчет, Объектная смета, Форма 5 (ЛРВ), Ресурсная смета (`src/lib/official-forms.ts`).
- **/sozlamalar** — kompaniyaning haqiqiy ustama % va kerakli foyda % → tender zarar chegarasi 8% taxmin o'rniga shundan.
- **/tenderlar** — o'tgan tender g'olib narxlari (admin Excel/CSV import yoki qo'lda; shablon bor). Broker loyihasida
  "O'tgan tenderlar bozori" paneli: g'olib chegirmasi va 1 m² narxi medianasi. etender.uzex.uz da ochiq API yo'q,
  g'olib narxi bayonnoma PDF larida — avtomatik yig'ish (scraper) qilinmadi; UZEX bilan ma'lumot almashuvi kelishilsa ulanadi.
- **Tariflar** (`src/lib/plans.ts`): Bepul sinov / Broker / Pro, oylik limitlar (AI smeta, audit). Ro'yxatdan o'tish — sinov;
  taklif kodi (`/admin`) bilan — Pro N kun. **/tarif** — to'lov so'rovi; admin pul tushganini tekshirib "To'landi" bosadi.
- **Click / Payme** — `/api/payments/click`, `/api/payments/payme`; kalitlar `.env` da bo'lmasa o'chiq. Sandbox sinovidan keyin yoqiladi.
- **Fikr bildirish** tugmasi har sahifada → `/admin`.
- Serverga joylash: `deploy/DEPLOY.md`.

## Hajmlar hisobi vedomosti (2026-12-05)
- Har smetada **asosiy o'lchamlar** (perimetr, balandlik, maydonlar... chizma varag'i bilan) va har pozitsiyada **hajm formulasi**
  (`(P_tashqi*H_qavat*n_qavat - S_teshik)*t_devor`). AI ham, DEMO ham shunday tuzadi; formula hisoblansa hajm formuladan olinadi.
- Loyiha sahifasi: o'lchamni o'zgartirsangiz — unga bog'liq barcha hajmlar qayta hisoblanadi; nom o'zgarsa formulalarda ham almashadi;
  ishlatilayotgan o'lchamni o'chirib bo'lmaydi. Hajm katagiga son yoki formula yoziladi (yozish paytida natija ko'rinadi).
- Excel: "Hajmlar hisobi" varag'i — o'lchamlar kataklari va haqiqiy Excel formulalari; smetadagi hajm kataklari unga havola qiladi.
  Rasmiy shakllarga ham qo'shiladi. Sariq — formula yo'q yoki o'lcham "taxmin".
- Formula tahlilchisi: `src/lib/formula.ts` (eval ishlatilmaydi). Kasr: 3,5 yoki 3.5; funksiya argumentlari `;` (yoki `,` agar `;` bo'lmasa).

## Ish sharoiti koeffitsiyentlari (SRN 4.02.00-25)
Manba: SRN 4.02.00-25 (QXV 29.12.2025 y. 194-son buyruq, 2026-y. martdan kuchda), nusxasi `normativ/` da (gitignore — qayta tarqatilmaydi).
- `src/lib/conditions.ts` — 3-ilova (qurilish), 5-ilova (ta'mirlash), 6-ilova (maxsus sharoitlar), 4.4-band (demontaj), II bo'lim 1.10-band.
- Koeffitsiyentlar faqat ish haqi va mashinaga qo'llanadi; bazadagi birlik narxlari o'zgarmaydi, `calc.ts effUnits` jami hisobda ko'paytiradi.
- Smeta bo'yicha: bitta asosiy band + qo'shiladigan bandlar (elektr liniyasi zonasi, yerosti), asos matni bilan. Avtomatik: 46-to'plamga va
  (shahar tor sharoiti bandlari) ichki pardozlash/santexnika/elektrga qo'llanmaydi.
- Pozitsiya bo'yicha (ⓘ): demontaj (materiallarsiz), 6-ilova (guruhdan bittasi, ko'paytiriladi), 1.10-band, smeta koeffitsiyentini o'chirish.
- Excel: L–O ustunlari (K ish haqi / mashina / material, asos), formulalar shular bilan. Forma 5: koeffitsiyent resurs miqdoriga qo'llanadi.
- AI faqat tavsiya beradi (CHECK faraz) — pulga ta'sir qilgani uchun foydalanuvchi o'zi qo'llaydi.

## Vaqtinchalik bino va qishki xarajat — Cp (ShNK 4.09.06, ShNK 4.07.01-19)

`src/lib/overheads.ts` (me'yorlar jadvali, `resolveCp`), panel `CpPanel.tsx`, action `updateCpAction`.
- Ikkalasi uskunasiz qurilish-montaj xarajatidan %; ShNK 4.01.16-09 bo'yicha pudratchi xarajatlari bazasiga qo'shiladi: Pp = (SMR + Cp) × U.
- Vaqtinchalik bino: 4.09.06 1-ilova (yangi qurilish) yoki ta'mirlash to'plami (kapital ta'mir); ishlab chiqarish obyektini ta'mirlash/rekonstruksiya — × 0,8; joriy ta'mirda hisoblanmaydi.
- Qishki: 3-jadval (qurilish) / 7-jadval (ta'mir, uy-joy va jamoat rekonstruksiyasi) × hudud koeffitsiyenti (1-ilova; Surxondaryo — 0). Tashqi tarmoq bilan uy-joy × 1,7 / × 2. Qurilish 1 yildan qisqa bo'lsa × qish kunlari / hudud qish davri (sana + oy kalkulyatori).
- Smetada sozlamalar (tempType, winterType, ...) va samarali foizlar (cpTempPct, cpWinterPct) saqlanadi; hisob calc.ts da faqat samarali foizlardan.
- Yangi smetaga AVTOMATIK QO'LLANMAYDI: ekspertizadan o'tgan Angor smetasida alohida qator yo'q (pudratchi % ichida bo'lishi mumkin) — tavsiya CHECK faraz sifatida chiqadi, foydalanuvchi panelda qo'llaydi. Oldingi versiyada sozlangan bo'lsa yangi versiyaga o'tadi.

## Tasdiq va javobgarlik — 3 yo'l (src/lib/review.ts)

- **Broker** — tender uchun taxminiy smeta, tasdiq yo'q (eksportda "tasdiqlanmagan qoralama").
- **Pro** — smetachi o'zi tekshirib "Tasdiqlayman" bosadi (SELF): javobgarlik tuzuvchida, eksportda "Проверил: F.I.O".
- **Pro Max** (PROMAX, narx/limit qoralama: 3,5 mln/oy, 5 tekshiruv) — "Smetachiga yuborish" → PENDING ("Moderator tekshiruvida", smeta qulflanadi) →
  platforma smetachisi (role MODERATOR yoki ADMIN, /tekshiruv navbati) tasdiqlaydi (APPROVED) yoki izoh bilan qaytaradi (RETURNED).
- SELF/PENDING/APPROVED holatida barcha tahrirlash amallari serverda bloklanadi (assertEditable); "Qayta ochish" tasdiqni bekor qiladi.
- Moderator rolini /admin → Foydalanuvchilar jadvalida beriladi.
