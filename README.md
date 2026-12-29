# KM Link
Uzbekcha havola qisqartirgich. Vercel Functions + TiDB Cloud (MySQL protokoli).

## 1. TiDB Cloud
1. TiDB Cloud'dagi mavjud klasteringizni oching.
2. SQL Editor'da schema.sql ichidagi buyruqlarni bajaring. Agar editor bir marta faqat bitta SQL operatorini bajarsa, avval CREATE DATABASE, keyin USE, so'ng CREATE TABLE va SHOW TABLES'ni alohida ishga tushiring. Kerak bo'lsa, baza tanlash menyusidan km_link ni tanlang.
3. Connect oynasidan host, port, user va password qiymatlarini oling. Mavjud parolni bilmasangiz, hisob sozlamalaridagi tegishli usul bilan yangilang. Server parolini GitHub'ga yoki brauzer kodiga yozmang.

## 2. GitHub
ZIP'ni oching. Ichidagi public/, api/, lib/, tests/ papkalari va package.json, vercel.json, schema.sql, README.md, .gitignore, .env.example fayllarini yangi repository'ning root (asosiy) qismiga yuklang. Papkalarni yassi qilib, hammasini bitta joyga aralashtirmang. .env.example — faqat bo'sh namuna, haqiqiy .env faylini yuklamang.

## 3. Vercel
1. Add New Project → GitHub repository import.
2. Framework Preset: Other. Root Directory: repository root. Output Directory: public (vercel.json ham belgilaydi). Build Command talab etilmaydi.
3. Environment Variables'ga quyidagilarni qo'shing (Production va kerak bo'lsa Preview):
   - TIDB_HOST — Connect oynasidagi host, https:// qo'shilmaydi.
   - TIDB_PORT — Connect oynasidagi port, ko'pincha 4000.
   - TIDB_USER — Connect oynasidagi to'liq username, prefiksini olib tashlamang.
   - TIDB_PASSWORD — TiDB paroli, maxfiy.
   - TIDB_DATABASE — km_link.
   - TIDB_SSL_CA — ixtiyoriy, agar klaster alohida CA sertifikatini talab qilsa, PEM matni.
4. Deploy. O'zgaruvchilarni keyin qo'shsangiz, Redeploy qiling.
5. Domenni ochib, https://example.com kabi test havola yarating. Qisqa havolani ochganda asl manzilga 302 orqali o'tishi kerak.

## 4. Click hisobini tekshirish
SQL Editor'da:
```sql
SELECT code, url, clicks, created_at FROM km_link.links ORDER BY created_at DESC LIMIT 10;
```
Har bir muvaffaqiyatli GET redirect clicks ustunini 1 ga oshiradi. Chat ilovalarining oldindan ko'rish botlari ham GET yuborishi mumkin, shuning uchun clicks noyob odamlar soni emas.

## API
- POST /api/create — JSON { "url": "https://example.com" } → 201 { "code": "Ab12Cd", "path": "/Ab12Cd" }.
- GET /Ab12Cd — Vercel rewrite orqali /api/go?code=Ab12Cd → 302 Location: asl URL.
- Noto'g'ri havola → 400; kod topilmasa → 404; noto'g'ri HTTP method → 405.
- Kodlar 6 ta katta-kichik lotin harfi va raqamdan iborat. UNIQUE indeks va qayta urinish parallel so'rovlardagi to'qnashuvni hal qiladi. SQL parametrlari ? bilan uzatiladi.
- TLS yoqilgan, sertifikat tekshiruvi o'chirilmagan. Server sozlamalari faqat backendda ishlatiladi.

## Test
Node.js 22 yoki undan yuqori versiyada npm test. Testlar soxta DB bilan API va biznes mantiqini tekshiradi; haqiqiy TiDB uchun sozlashdan keyin alohida sinov kerak.

## Ommaviy foydalanish
Bu topshiriq uchun minimal versiya. Ommaviy tarqatishdan oldin spamga qarshi rate limiting, zararli URL shikoyatlari, moderatsiya va o'chirish mexanizmini qo'shish kerak. 6 belgili kod maxfiylik himoyasi emas; havolani bilgan odam manzilga o'tishi mumkin. Maxfiy URLlarni joylamang.

## Rasmiy qo'llanmalar
- https://vercel.com/docs/routing/rewrites
- https://vercel.com/docs/builds/configure-a-build
- https://docs.pingcap.com/tidbcloud/connect-via-standard-connection-serverless/
- https://sidorares.github.io/node-mysql2/docs/documentation/ssl
