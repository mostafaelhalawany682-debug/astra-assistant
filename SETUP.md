# تفعيل Astra — خطوات صاحب المشروع مرة واحدة (مجاني)

كل اللي تحت إعداد مرة واحدة بس. **مفيش مفاتيح تتبعت في شات أبداً**:
القيم العامة تتحط في `config.js`، والأسرار في متغيرات Vercel بس.
بعد كل مرحلة افتح `setup.html` على الموقع المنشور واتأكد إن الفحص أخضر.

## 1) Supabase (حسابات + دعوات خادمية + ذاكرة)
1. اعمل مشروعاً مجانياً على supabase.com باسم Astra (من غير بطاقة).
2. SQL Editor ← الصق محتوى `supabase/schema.sql` كله ← Run مرة واحدة.
3. Authentication ← URL Configuration: حط Site URL عنوان الموقع
   `https://astra-assistant-nu.vercel.app` وضيف نفس العنوان في Redirect URLs.
   (لو عاوز تسجيل فوري من غير تأكيد إيميل: Authentication ← Providers ←
   Email واقفل Confirm email — قرارك، والأأمن تسيبه مفعّل.)
4. Project Settings ← API: انسخ Project URL وanon/publishable key
   وحطهما في `config.js` (`supabaseUrl` و`supabaseAnonKey` — قيم عامة).
   وانسخ service_role key وحطه في Vercel بس (الخطوة 3) — **مش في أي ملف**.

## 2) جوجل (الموصلات: إيميل/تقويم/Drive/YouTube/Sheets/Docs/Tasks)
نفس مشروع Google Cloud القائم (Astra) ونفس Client ID:
1. APIs & Services ← Library: فعّل اللي ناقص من: Gmail API،
   Google Calendar API، Google Drive API، YouTube Data API v3،
   Google Sheets API، Google Docs API، Google Tasks API.
2. OAuth consent screen ← Scopes: ضيف بالظبط (أقل صلاحيات):
   `gmail.readonly`، `gmail.send`، `calendar.events`، `drive.file`،
   `youtube.readonly`، `spreadsheets`، `documents`، `tasks`
   (بصيغتها الكاملة `https://www.googleapis.com/auth/…`).
3. Test users: ضيف إيميلك وإيميلات اللي هيجربوا (لحد 100 وانت في Testing).
4. Credentials ← OAuth Client ID (Web): Authorized JavaScript origins فيها
   `https://astra-assistant-nu.vercel.app` بالظبط.
5. حط الـ Client ID في `config.js` (`googleClientId` — قيمة عامة).
   **Client Secret ما يتحطش في أي ملف أبداً** (مش محتاجينه أصلاً).

## 3) Vercel (أسرار الخادم)
Project ← Settings ← Environment Variables، ضيف:
- `SUPABASE_URL` و`SUPABASE_ANON_KEY` (نفس قيم config.js)
- `SUPABASE_SERVICE_ROLE_KEY` (السري — هنا بس)
- مفاتيح المزودين القائمة كما هي (`GEMINI_API_KEY` إلخ)
ثم Redeploy. افتح `/setup.html` و`/api/health`: لازم كله أخضر
(ما عدا «إلزام الحساب» لسه).

## 4) أول حساب ودعوتك
1. سجّل حسابك من قسم «حسابي» في Astra.
2. في Supabase SQL Editor شغّل مرة واحدة (غيّر الكود لقيمة سرية من اختيارك):
   `insert into public.invites (code, owner_id, max_uses) values ('كودك-السري', null, 1);`
3. ادخل بالكود في شاشة الدعوة: هيتعمل ملفك وكود دعوتك الشخصي (10 دعوات).

## 5) الإلزام — آخر خطوة خالص
بعد ما تتأكد إن حسابك ودعوتك شغالين: ضيف في Vercel
`ASTRA_REQUIRE_AUTH=1` واعمل Redeploy. من اللحظة دي لا استخدام
من غير جلسة ودعوة مستبدلة خادمياً.

## حدود مجانية بصراحة
- Supabase المجاني ممكن يوقف المشروع بعد فترة خمول طويلة؛ بيتصحى من لوحته.
- جوجل في وضع Testing: الموصلات تشتغل للمستخدمين التجريبيين بس (100).
  الفتح للجمهور محتاج تحقق جوجل للصلاحيات المقيدة (صفحة خصوصية
  ورئيسية منشورتين + فيديو شرح، وربما تقييم أمان) — قدّم بدري.
- كل موصل بإذن صاحبه، وكل كتابة/إرسال بموافقة صريحة قبل التنفيذ.
