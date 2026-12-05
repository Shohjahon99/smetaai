# TEXNIK TOPSHIRIQ (TZ)
## "Smeta AI" — sun'iy intellekt asosida qurilish smetasi tuzish platformasi

**Versiya:** 0.1 (qoralama, muhokama uchun)
**Sana:** 2026-12-05
**Holat:** Tasdiqlanmagan. ⚠️ belgisi bilan berilgan joylar hali tekshirilishi yoki qaror qilinishi kerak.

---

## 1. Loyiha maqsadi

O'zbekiston qurilish bozori uchun smetani AI yordamida tez va to'g'ri tuzadigan veb-platforma yaratish. Platforma ikki xil foydalanuvchiga ikki xil mahsulot beradi:

| | **Broker tarifi ("Tender Smeta")** | **Mutaxassis tarifi ("Pro Smeta")** |
|---|---|---|
| Kim uchun | Tender brokerlari, tenderga qatnashuvchi firmalar, pudratchi menejerlari | Smetachi mutaxassislar, loyiha institutlari, bosh pudratchilar, ekspertizaga hujjat topshiruvchilar |
| Maqsad | Tenderga narx taklifi uchun **tez** taxminiy smeta | Qurilish va davlat ekspertizasi uchun **to'liq, me'yoriy** smeta hujjati |
| Tezlik | 5–15 daqiqa | 1–2 soat (AI qoralama) + mutaxassis tekshiruvi |
| Aniqlik maqsadi | ±10–15% | ±3–5% (me'yorlar bo'yicha to'liq asoslangan) |
| Narx | Arzonroq | Qimmatroq |

**Asosiy g'oya:** AI smetachining o'rnini bosmaydi — u chizmadan hajmlarni chiqarish, ishlarni me'yorlarga (rasenkalarga) bog'lash va narxlarni qo'yish kabi qo'l mehnatini 70–80% ga qisqartiradi. Yakuniy javobgarlik foydalanuvchida qoladi.

---

## 2. Dunyo tajribasi: raqobatchilar tahlili

### 2.1. Ko'rib chiqilgan platformalar

| Platforma | Mamlakat | Nima qiladi | Narx (taxminan) | Bizga nima olamiz |
|---|---|---|---|---|
| **Togal.AI** | AQSh | PDF chizmadan xonalar, devorlar, maydonlarni AI bilan avtomatik o'lchash (takeoff) | ~$299/oy/foydalanuvchi | Chizmani yuklash → bir tugma bilan avto-o'lchash; o'lchangan elementlar rang bilan chizma ustida ko'rinadi |
| **Beam AI (Attentive.ai)** | AQSh/Hindiston | To'liq avtomatlashtirilgan takeoff **xizmati**: chizma yuborasiz, tayyor hajmlar qaytadi; material ro'yxati (BOM) | Hajm va murakkablikka qarab (usage-based) | "Bajarilgan ish uchun to'lov" modeli; natijada materiallar vedomosti |
| **Handoff** | AQSh | Kichik pudratchilar uchun AI smeta; AI takeoff natijasida **rangli PDF + "qilingan farazlar ro'yxati"** qaytaradi; o'z MCP serveri bor (Claude/ChatGPT ga ulanadi) | Tariflar bo'yicha, AI takeoff faqat yuqori tarifda | **"Farazlar ro'yxati"** — AI nimani taxmin qilganini ochiq ko'rsatish. AI funksiyalarni tariflarga bo'lish |
| **Buildxact (Blu AI)** | Avstraliya | Uy quruvchilar uchun; AI yordamchi foydalanuvchining **o'z narxlari va yetkazib beruvchilari** asosida smeta va kommersiya taklifi tuzadi | Oylik obuna | Foydalanuvchining shaxsiy narx bazasi; smetadan chiroyli kommersiya taklifi (KP) chiqarish |
| **ConstructConnect Takeoff Boost** | AQSh | Auto Takeoff, Auto Count (belgilarni sanash), Auto Link (varaqlarni bog'lash) | So'rov bo'yicha | Belgilarni avto-sanash (rozetka, eshik, deraza va h.k.) |
| **Trimble (MEP)** | AQSh | Muhandislik tarmoqlari uchun: belgilarni tanish, kabel/quvur yo'lini avto-hisoblash, **tabiiy tilda savol berish** | Korporativ | Tabiiy tilda smetaga savol: "Jami kabel necha metr?" |
| **Kreo** | Buyuk Britaniya | 2D takeoff, qo'lda + AI yordam | Obuna | Qulay qo'lda o'lchash vositalari (AI xato qilganda tuzatish uchun) |
| **Autodesk / Procore / STACK / InEight** | AQSh | Katta ekotizimlar, yarim-avtomat takeoff, BIM bilan ishlash | Qimmat | BIM (IFC) fayldan hajm olish |
| **Rossiya: Grand-Smeta, ABC va ChatGPT/Claude asosidagi yordamchilar** | Rossiya | Klassik me'yoriy smeta (GESN/FER/TER); AI asosan qoralama, narx qidirish, tekshiruv uchun | Litsenziya | Me'yoriy baza tuzilishi, hujjat shakllari, mutaxassislar ko'nikkan interfeys (jadval ko'rinishi) |

### 2.2. Ilmiy tadqiqotlardan xulosalar (2024–2026)
- LLM (katta til modellari) ish tavsifini me'yoriy baza pozitsiyasiga **bog'lashda** yaxshi natija beradi — bu smetaning eng ko'p vaqt oladigan qismi.
- Bir tadqiqotda LLM boshqaradigan smeta qo'lda tuzilgan smetadan **~5%** farq qilgan.
- Hajmni avtomatik chiqarish yechilgan bo'lsa ham, **klassifikatsiya, rasenka tanlash va hisobot tuzish** hali ham asosan qo'lda — **bizning asosiy imkoniyatimiz aynan shu yerda**.

### 2.3. Bozordagi bo'shliq (bizning ustunligimiz)
1. G'arb platformalari faqat **hajm (takeoff)** chiqaradi, narxni foydalanuvchi o'zi qo'yadi. **O'zbekiston me'yoriy bazasi (ShNQ, resurs usuli) bilan ishlaydigan AI yo'q.**
2. Rossiya dasturlari me'yoriy, lekin AI yo'q yoki yuzaki, va O'zbekiston bazasiga moslashtirilmagan.
3. **Tender brokerlari uchun alohida tez va arzon mahsulot** dunyoda deyarli yo'q.
4. O'zbek tilida interfeys + o'zbek/rus tilidagi chizma va hujjatlarni tushunish.

---

## 3. Me'yoriy asos (O'zbekiston)

Platforma O'zbekistonda amaldagi smeta tuzish tartibiga mos bo'lishi kerak:

- **Resurs usuli** — smeta qiymati ish haqi, mashina-mexanizmlar, materiallar va buyumlar bo'yicha resurslarga ajratib hisoblanadi.
- **ShNQ 4.02.00-04** — elementli resurs-smeta me'yorlarini ishlab chiqish va qo'llash bo'yicha umumiy qoidalar.
- **ShNQ 4.01.16-09** — qurilish qiymatini shartnoma joriy narxlarida hisoblash.
- **Joriy resurs narxlari** — Qurilish vazirligi va hududlar bo'yicha narxlar banki/narx indekslari (Statistika agentligi metodikasi).
- Davlat xaridlari va tenderlar: **xarid.uzex.uz** va boshqa elektron tizimlar.

⚠️ **Tekshirilishi kerak (loyiha boshlanishidan oldin, smetachi-maslahatchi bilan):**
- Hozirda amaldagi ShNQ/QMQ smeta me'yorlarining aniq ro'yxati va oxirgi tahrirlari (ba'zi hukumat qarorlari 2024-yil 16-avgustdan kuchini yo'qotgan — o'rniga nima kelganini aniqlash).
- Elementli resurs-smeta me'yorlari (ERSN) bazasini **qanday formatda va qaysi litsenziya asosida** olish mumkin.
- Joriy narxlar qayerda, qanday davriylikda (choraklik?) e'lon qilinadi va ularni avtomatik yuklash imkoniyati.
- Davlat ekspertizasi qabul qiladigan smeta shakllari va fayl formatlari.
- Mahalliy smeta dasturlari (bozorda eng ko'p ishlatiladigan) va ularning import/eksport formati.

---

## 4. Foydalanuvchi rollari

| Rol | Imkoniyatlari |
|---|---|
| **Mehmon** | Landing sahifa, narxlar, demo smeta ko'rish |
| **Broker** | Tez smeta yaratish, eksport (Excel/PDF), tender arxivi |
| **Mutaxassis (smetachi)** | To'liq smeta, barcha shakllar, me'yoriy baza bilan qo'lda ishlash, versiyalar |
| **Kompaniya admini** | Jamoa a'zolarini qo'shish, kompaniya narx bazasi, rekvizitlar, obuna boshqaruvi |
| **Jamoa a'zosi** | Kompaniya loyihalarida ishlash (admin bergan huquq bo'yicha) |
| **Platforma admini** | Foydalanuvchilar, to'lovlar, me'yoriy baza va narxlarni yangilash, AI sifat monitoringi |

---

## 5. Funksional talablar

### 5.1. Umumiy (ikkala tarif uchun)

**F-01. Ro'yxatdan o'tish va kirish**
- Telefon raqam (SMS kod) yoki email orqali; Google orqali kirish.
- Jismoniy shaxs yoki kompaniya (STIR/INN, rekvizitlar).

**F-02. Loyiha yaratish**
- Loyiha nomi, obyekt turi (turar-joy, ijtimoiy, sanoat, yo'l, ta'mirlash...), hudud (viloyat/tuman — narxlar hududga bog'liq), qurilish turi (yangi / rekonstruksiya / kapital ta'mir / joriy ta'mir).

**F-03. Kiruvchi ma'lumotlarni yuklash** (bir loyihaga bir nechta fayl)
| Format | Nima qilinadi |
|---|---|
| PDF chizmalar (vektor yoki skaner) | AI o'qiydi: varaq turi, masshtab, xonalar, devorlar, eshik/derazalar, belgilar, spetsifikatsiya jadvallari |
| DWG/DXF | Qatlamlar va bloklar bo'yicha hajm chiqarish |
| IFC (BIM) | Elementlar va hajmlarni to'g'ridan-to'g'ri olish (2-bosqich) |
| Excel/PDF — ishlar hajmi vedomosti (VOR/defekt akt) | Tayyor hajmlarni o'qib, me'yorlarga bog'lash |
| Tender hujjati (texnik topshiriq, shartnoma loyihasi) | Ishlar ro'yxatini va talablarni ajratib olish |
| Matn yoki ovozli tavsif | "2 qavatli, 12×10 m, g'ishtli, tom shiferli uy" kabi tavsifdan taxminiy smeta |
| Foto (ta'mirlash uchun) | Obyekt holatini tahlil qilib, taxminiy ishlar ro'yxati |

**F-04. AI smeta konveyeri (pipeline)** — har bir bosqich foydalanuvchiga ko'rinadi:
1. **Hujjatni tanish** — varaqlarni turlarga ajratish (arxitektura, konstruksiya, elektr, suv, isitish...), masshtabni aniqlash.
2. **Hajmlarni chiqarish (takeoff)** — maydon, uzunlik, hajm, dona; chizma ustida rangli ko'rsatish.
3. **Ishlar ro'yxatini tuzish** — hajmlardan ish turlariga o'tish (masalan: devor maydoni → g'isht terish, suvoq, bo'yoq).
4. **Me'yorga bog'lash** — har bir ishni me'yoriy baza pozitsiyasiga (rasenkaga) bog'lash; ishonch darajasi (%) va 2–3 muqobil variant.
5. **Narxlash** — resurslar (ish haqi, mashina, material) bo'yicha joriy hududiy narxlar bilan.
6. **Ustamalar** — qo'shimcha xarajatlar, rejali jamg'arma, QQS, kutilmagan xarajatlar va h.k. (amaldagi me'yorlar bo'yicha).
7. **Tekshiruv** — AI o'z ishini tekshiradi: tushib qolgan ishlar ("deraza bor, lekin deraza tokchasi yo'q"), takrorlanishlar, g'ayritabiiy narxlar (1 m² narxini o'xshash obyektlar bilan solishtirish).
8. **Farazlar ro'yxati** *(Handoff'dan olingan g'oya)* — AI nimani taxmin qildi, nima aniq emas, qayerda foydalanuvchi tekshirishi kerak — alohida ro'yxat.

**F-05. Smeta muharriri**
- Excel'ga o'xshash jadval: bo'limlar, pozitsiyalar, hajm, birlik, narx, jami.
- Har bir qatorni bosganda: qaysi chizma/varaqdan olingani (manba), AI ishonch darajasi, muqobil rasenkalar.
- Qo'lda qo'shish/o'chirish/tahrirlash, bekor qilish (undo), o'zgarishlar tarixi.
- **AI chat yordamchi** — tabiiy tilda buyruq: "Pol qoplamasini laminatdan kafelga almashtir", "Jami beton necha kub?", "Smetani 10% arzonlashtirish yo'llarini ko'rsat".

**F-06. Eksport**
- Excel (.xlsx) — tahrirlanadigan, formulalar bilan.
- PDF — imzo va muhr joyi bilan, kompaniya rekvizitlari bilan.
- ⚠️ Mahalliy smeta dasturlari formatiga eksport (qaysi dastur — aniqlanadi).

**F-07. Shaxsiy kabinet** — loyihalar ro'yxati, qidiruv, nusxa olish ("shablon sifatida"), arxiv, obuna va balans.

**F-08. Til** — o'zbek (lotin), o'zbek (kirill), rus. Hujjat chiqishi tanlangan tilda.

### 5.2. Broker tarifi — "Tender Smeta"

Maqsad: tenderga **tez va arzon** narx taklifi.

| # | Funksiya | Tavsif |
|---|---|---|
| B-01 | **Tez rejim** | Chizma yoki tender hujjatini yuklash → 5–15 daqiqada jami narx va yiriklashtirilgan bo'limlar |
| B-02 | **Yiriklashtirilgan smeta** | Bo'limlar darajasida (yer ishlari, poydevor, karkas, tom, pardozlash, tarmoqlar), batafsil resurs vedomostisiz |
| B-03 | **Analog usuli** | O'xshash obyektlar bazasi bo'yicha 1 m² / 1 m³ narxi bilan tekshirish va baholash |
| B-04 | **Tender narx strategiyasi** | Smeta narxi, tavsiya etiladigan tender taklifi, minimal (zarar ko'rmaslik) chegarasi; chegirma foizini o'zgartirib ko'rish (slayder) |
| B-05 | **Tender hujjatidan o'qish** | Tender TZ'sidan ishlar ro'yxati, muddat, kafolat, avans shartlarini ajratish |
| B-06 | **Tez eksport** | Tender talab qiladigan shaklda Excel/PDF (narx taklifi + qisqa smeta) |
| B-07 | **Tender arxivi** | Qaysi tenderga qancha narx berildi, yutildi/yutqazildi — statistika |
| B-08 *(2-bosqich)* | **Tender qidiruv** | xarid.uzex.uz va boshqa maydonchalardan sohaga mos tenderlarni topib, avtomatik taxminiy smeta |

**Cheklovlar:** batafsil resurs vedomostisi yo'q, me'yoriy shakllar to'liq emas, qo'lda rasenka tahriri cheklangan. Kerak bo'lsa smetani bir tugma bilan **Pro'ga o'tkazish** (upgrade) mumkin.

### 5.3. Mutaxassis tarifi — "Pro Smeta"

Maqsad: qurilish va ekspertiza uchun **to'liq, me'yoriy** hujjat.

| # | Funksiya | Tavsif |
|---|---|---|
| P-01 | **To'liq me'yoriy smeta** | Resurs usuli bo'yicha har bir pozitsiya me'yoriy bazaga bog'langan, resurslarga ajratilgan |
| P-02 | **Barcha hujjat shakllari** | Lokal smeta, obyekt smetasi, yig'ma smeta hisobi (svodnyy), resurslar vedomostisi (materiallar, ish haqi, mashinalar), shartnoma joriy narxi hisobi, tushuntirish xati ⚠️ (aniq shakllar me'yorlardan olinadi) |
| P-03 | **Me'yoriy baza bilan qo'lda ishlash** | Baza bo'yicha qidiruv (kod, nom, AI semantik qidiruv), koeffitsiyentlar (qishki, tor sharoit, rekonstruksiya va h.k.), resurslarni almashtirish |
| P-04 | **Hajmlar hisobi (VOR)** | Har bir hajm qaysi chizmadan, qanday formula bilan hisoblangani — tekshiruvchi uchun shaffof |
| P-05 | **Chizma ustida takeoff** | AI natijasini ko'rish va tuzatish; qo'lda o'lchash vositalari (chiziq, maydon, sanash) — *Kreo/Togal'dan olingan* |
| P-06 | **AI tekshiruvchi (audit)** | Tayyor smetani (o'zimizniki yoki tashqaridan yuklangan Excel) tekshirish: arifmetik xatolar, noto'g'ri rasenka, eskirgan narx, tushib qolgan ishlar |
| P-07 | **Versiyalar va solishtirish** | Smeta versiyalari, ikki versiya farqi, narxlar yangilanganda qayta hisoblash |
| P-08 | **Jamoa ishi** | Bir loyihada bir necha smetachi; bo'limlarni taqsimlash; izohlar |
| P-09 | **Kompaniya narx bazasi** | O'z yetkazib beruvchilari narxlari (Buildxact g'oyasi), joriy narx bilan solishtirish |
| P-10 | **Bajarilgan ishlar aktlari** *(2-bosqich)* | Smeta asosida oylik bajarilgan ishlar dalolatnomasi |
| P-11 | **BIM (IFC) import** *(2-bosqich)* | 3D modeldan hajmlarni avtomatik olish |

---

## 6. AI arxitekturasi

### 6.1. Tamoyillar
1. **Har bir raqamning manbai bo'lsin** — har bir hajm va narx qayerdan kelganini ko'rsatish (chizma varag'i, me'yor kodi, narx manbasi va sanasi).
2. **AI taklif qiladi, inson tasdiqlaydi** — ishonchi past pozitsiyalar sariq/qizil rang bilan belgilanadi.
3. **Hisob-kitobni AI emas, kod qiladi** — LLM faqat tushunish va moslashtirishni qiladi; ko'paytirish, yig'ish, ustamalar — aniq dastur kodi bilan (LLM arifmetik xatosiga yo'l qo'ymaslik).
4. **Me'yoriy baza — RAG orqali** — LLM rasenkani "eslab" emas, bazadan qidirib topadi (vektor qidiruv + kod bo'yicha filtr).

### 6.2. Komponentlar
| Komponent | Vazifa | Texnologiya (taklif) |
|---|---|---|
| Hujjatni o'qish | PDF/skaner → matn, jadval, chizma tasvirlari | Vision LLM (Claude), OCR, vektor PDF parser |
| Chizmani tahlil | Xona, devor, eshik/deraza, belgilarni topish va o'lchash | Vision LLM + kompyuter ko'rish modeli (segmentatsiya/detektsiya), DXF parser |
| Ishlar generatori | Hajmlar → ishlar ro'yxati | LLM + qoidalar (shablon texnologik kartalar) |
| Me'yorga moslash | Ish tavsifi → me'yor kodi | Embedding qidiruv (pgvector) + LLM qayta tartiblash (re-rank) |
| Hisoblash yadrosi | Resurs usulida hisob, koeffitsiyentlar, ustamalar | Deterministik kod (TypeScript/Python), unit testlar bilan |
| Tekshiruvchi agent | Tushib qolgan ishlar, anomaliyalar | LLM + qoidalar + analog obyektlar statistikasi |
| Chat yordamchi | Smeta ustida tabiiy tilda ishlash | LLM tool-calling (smeta tahrirlash funksiyalari bilan) |

### 6.3. Model tanlash
- Asosiy model: Claude (eng so'nggi Opus/Sonnet) — murakkab tahlil va chizma o'qish uchun; arzon vazifalar (klassifikatsiya, qisqa matn) uchun Haiku.
- **Broker tarifi** arzon modellar va kamroq qadamlar bilan ishlaydi (tannarxni pasaytirish uchun).
- Har bir loyiha bo'yicha AI xarajati (token) hisoblanadi va tarif limiti bilan bog'lanadi.

### 6.4. Sifatni o'lchash
- **Etalon to'plam:** 30–50 ta haqiqiy smetachilar tuzgan smeta + chizmalar (turli obyekt turlari).
- Metrikalar: jami narx farqi (%), hajmlar aniqligi, to'g'ri rasenka foizi, tushib qolgan pozitsiyalar soni.
- Har bir yangi model/prompt versiyasi shu to'plamda sinovdan o'tadi.

---

## 7. Ma'lumotlar bazasi (asosiy obyektlar)

- **User**, **Company**, **Membership** (rol)
- **Subscription**, **Payment**, **UsageLog** (AI limitlar)
- **Project** (obyekt turi, hudud, tarif turi: broker/pro)
- **Document** (yuklangan fayllar), **Sheet** (chizma varaqlari), **TakeoffItem** (o'lchangan elementlar, koordinatalar)
- **Estimate** (smeta, versiya), **EstimateSection**, **EstimateItem** (hajm, birlik, me'yor kodi, ishonch, manba)
- **NormItem** (me'yoriy baza pozitsiyasi), **NormResource** (pozitsiya resurslari), **Resource** (material/ish haqi/mashina), **ResourcePrice** (hudud, davr, narx, manba)
- **CompanyPrice** (kompaniya o'z narxlari)
- **Assumption** (AI farazlari), **Comment**, **AuditLog**
- **Tender** (broker uchun: tender ma'lumoti, berilgan narx, natija)

---

## 8. Texnik stek (taklif)

| Qatlam | Tanlov |
|---|---|
| Frontend | Next.js (React), TypeScript, Tailwind; jadval uchun AG Grid yoki shunga o'xshash; PDF ko'rish/belgilash uchun PDF.js + canvas |
| Backend | Next.js API + alohida Python xizmati (chizma tahlili, DXF/IFC parsing) |
| Ma'lumotlar bazasi | PostgreSQL + pgvector (me'yoriy baza qidiruvi uchun) |
| Fayllar | S3-mos saqlash (Hetzner Object Storage yoki MinIO) |
| Navbat | Redis + BullMQ (uzoq AI vazifalari fonda) |
| AI | Anthropic Claude API |
| Eksport | ExcelJS (xlsx), PDF generatsiya (Playwright/HTML→PDF) |
| Server | Hetzner (mavjud server), Docker, Nginx, SSL |
| To'lov | Click, Payme, Uzum (O'zbekiston) |

---

## 9. Tarif rejasi (qoralama ⚠️ — narxlar bozor tadqiqotidan keyin aniqlanadi)

Taqqoslash uchun: G'arbda AI takeoff vositalari oyiga ~$35–$299 (bir foydalanuvchiga).

| Tarif | Kimga | Narx (taxminiy) | Limit | Imkoniyatlar |
|---|---|---|---|---|
| **Bepul sinov** | Hamma | 0 | 1 ta loyiha, 10 varaqgacha | Broker funksiyalari, eksportda suv belgisi |
| **Broker** | Tender brokerlari | ~300–500 ming so'm/oy | 15 loyiha/oy | 5.2 bo'lim |
| **Broker+** | Faol tender firmalari | ~800 ming so'm/oy | 50 loyiha/oy + tender qidiruv | 5.2 + B-08 |
| **Pro** | Smetachi | ~1–1.5 mln so'm/oy | 10 to'liq smeta/oy | 5.2 + 5.3 |
| **Pro Jamoa** | Loyiha institutlari, pudratchilar | Kelishuv bo'yicha | Ko'p foydalanuvchi | Hammasi + jamoa, API |
| **Bir martalik** | Tasodifiy mijoz | Har smeta uchun to'lov | — | Obunasiz bitta smeta |

---

## 10. Nofunksional talablar

- **Tezlik:** broker smetasi ≤15 daqiqa (50 varaqgacha); sahifalar ≤2 soniyada ochiladi.
- **Xavfsizlik:** fayllar shifrlangan holda saqlanadi; kompaniyalar ma'lumotlari bir-biridan ajratilgan; foydalanuvchi chizmalari AI modelini o'qitishga uning roziligisiz ishlatilmaydi.
- **Shaxsiy ma'lumotlar:** O'zbekiston "Shaxsga doir ma'lumotlar to'g'risida"gi qonuniga muvofiq — ma'lumotlarni mahalliy serverda saqlash talabi ⚠️ tekshirilsin.
- **Ishonchlilik:** kunlik zaxira nusxa, 99.5% ishlash vaqti.
- **Mobil:** smeta ko'rish va tasdiqlash telefonda; tahrir asosan kompyuterda.
- **Javobgarlik:** har bir eksport qilingan hujjatda "AI yordamida tayyorlangan, mutaxassis tekshiruvi talab qilinadi" eslatmasi (Pro'da sozlanadi).

---

## 11. Bosqichlar (roadmap)

| Bosqich | Muddat (taxm.) | Natija |
|---|---|---|
| **0. Tayyorgarlik** | 2–3 hafta | Smetachi-maslahatchi jalb qilish; me'yoriy baza va narxlarni olish; 30 ta etalon smeta yig'ish; 3 bo'limdagi ⚠️ savollarni yopish |
| **1. MVP — Broker** | 6–8 hafta | Ro'yxatdan o'tish, loyiha, PDF/Excel yuklash, tez AI smeta, yiriklashtirilgan smeta, Excel/PDF eksport, Click/Payme to'lov |
| **2. Pro asosiy** | 8–10 hafta | To'liq me'yoriy smeta, muharrir, me'yoriy baza qidiruvi, hujjat shakllari, chizma ustida takeoff, AI tekshiruvchi |
| **3. Kengaytma** | 6–8 hafta | Jamoa ishi, versiyalar, DWG/DXF, chat yordamchi, tender arxivi |
| **4. O'sish** | keyin | Tender qidiruv, IFC/BIM, bajarilgan ishlar aktlari, API, mobil ilova |

**Birinchi pilot:** 5–10 ta broker va 3–5 ta smetachi bilan bepul sinov, fikr-mulohaza asosida tuzatish.

---

## 12. Muvaffaqiyat mezonlari (MVP uchun)

- Broker smetasining jami narxi mutaxassis smetasidan ±15% ichida (etalon to'plamda ≥80% holatda).
- Rasenka to'g'ri tanlanishi ≥85% (Pro, mutaxassis tuzatishidan oldin).
- Smeta tuzish vaqti qo'lda ishlashga nisbatan ≥60% qisqargan.
- Pilotdan keyin ≥30% foydalanuvchi pullik tarifga o'tgan.

---

## 13. Ochiq savollar (buyurtmachi qaror qilishi kerak)

1. Me'yoriy baza (ERSN) va joriy narxlarni qayerdan, qanday huquq asosida olamiz? Hamkor smetachi/dastur kompaniyasi bormi?
2. Birinchi navbatda qaysi obyekt turlari? (Taklif: turar-joy va ijtimoiy binolar, kapital ta'mir — tenderlarda eng ko'p uchraydi.)
3. Davlat ekspertizasi qaysi format/dasturdagi smetani qabul qiladi?
4. Broker uchun "smeta" bilan birga **tender hujjatlari paketi** (narx taklifi xati, grafik va h.k.) ham kerakmi?
5. Platforma nomi va domeni.
6. Jamoa: kim smeta bo'yicha ekspert (domen bilimi) sifatida loyihada qatnashadi?

---

## Manbalar
- [ConstructConnect — AI takeoff va smeta dasturlari, 2026](https://www.constructconnect.com/blog/ai-powered-takeoff-and-estimating-software-a-contractors-guide-to-the-top-players-in-2026)
- [AI construction estimating: narx va cheklovlar, 2026](https://www.technbrains.com/blog/ai-construction-estimating/)
- [Togal.AI — Capterra](https://www.capterra.com/p/10001876/Togal-AI/)
- [Beam AI — Capterra](https://capterra.com/p/10017154/Beam-AI)
- [Handoff vs Buildxact](https://www.handoff.ai/comparison/handoff-vs-buildxact)
- [Buildxact](https://buildxact.com/)
- [Trimble MEP AI vositalari — AEC Magazine](https://aecmag.com/ai/trimble-adds-ai-driven-takeoff-and-estimating-tools-for-mep-contractors/)
- [Rossiyada AI smeta vositalari — directline.pro](https://www.directline.pro/connect/p/ii-dlya-sostavleniya-smet/)
- [LLM va BIM asosida smeta — MDPI Buildings 2026](https://www.mdpi.com/2075-5309/16/3/485)
- [LLM bilan IFC-smeta bog'lash — CIB W78 2024](https://re.public.polimi.it/retrieve/19b38145-cd05-44fe-94b3-2f1894d078e7/cibw782024_paper_86.pdf)
- [Shaharsozlik normalari va qoidalari — gov.uz](https://gov.uz/oz/mc/pages/shaharsozlik-normalari-va-qoidalari)
- [Resurs usuli metodik tavsiyalari — mc.uz](https://mc.uz/uploads/mcuz_91174898367874.pdf)
- [Qurilishda narx indekslari metodikasi — stat.uz](https://lib.stat.uz/images/metodika-po-indeksam-tsen-v-stroitelstve-rus.pdf)
