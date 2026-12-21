# Evo Meals: December 2026 update

Eight phases, one commit each on `main`. Automated tests went from 92 to 126, all passing.

## What you need to do

1. On Render, set `EVO_ADMIN_EMAIL` and `EVO_ADMIN_PASSWORD` (8 or more characters with a letter, a number and a symbol), then redeploy. Without both, there is no nutrition admin account.
2. Leave `PAYMENTS_LIVE` unset or `false` until KNET really works. The site then says no money has been taken.
3. Check that `DATABASE_FILE` on Render points to a persistent disk. Nutrition edits, bookings and messages live in that file. On temporary storage, a deploy would erase them. I could not see your Render settings.
4. Ask a native Arabic speaker to review the strings at the end of this report.
5. Before real families use the site, change or remove the sample parent and school admin accounts. Their passwords come from the starting data in this repository, so anyone who can read it can sign in. I left them alone because removing them was not part of this work.
6. Have the kitchen confirm the nutrition values. Every dish is still marked Estimated.

## What changed

| Phase | Commit | Result |
|---|---|---|
| 1. Login | `8bc8ebe` | The password field and Log In button stay inside the card, even if a stray closing tag appears in the page. |
| 2. One school | `d247b94` | Only The English School is offered. The other schools are switched off, not deleted. School pickers return by themselves if a second school is switched on. |
| 3. Wording | `23ef162` | Demo and simulation wording is gone. Contact messages are now saved. Forgot password shows your real contact details. |
| 4. Nutrition admin | `0ccdfd9` | New Evo Meals admin at `/admin/menu`, with a Messages tab. |
| 5. Homepage dishes | `db8259a` | 57 dishes move slowly in two rows, with a pause button. No Drink is left out. |
| 6. Menu grid | `c633053` | 5, 4, 3 or 2 dishes per row depending on screen width. Each card shows one portion at a time. |
| 7. Language and colours | `7b45136` | One language menu on every page, and the green, yellow and tangerine palette, including the PDF invoice. |
| 8. Checks | this commit | Small fixes from testing, the README and this report. |

## How Evo Meals edits nutrition

1. Go to `/login` and sign in with the Evo admin email and password.
2. Find the dish by name, category or status and press **Edit**.
3. Change the Junior and Senior values. Tick **Confirmed by the kitchen** when they are final, which removes the Estimated tag.
4. Press **Save**. The homepage, school menu, corporate menu, parent menu and booking page show the new values straight away.
5. **Reset to original value** undoes the edits for that portion. The history lists every change, who made it and when.

**Export** downloads all edited values. **Import** checks the whole file first and changes nothing if any value is wrong.

## Adding a third language

1. Add one line to `LANGUAGES` in `lib/i18n.js`: code, name, direction, URL prefix, date format and font.
2. Add `locales/<code>.json` with the same keys as `en.json`.
3. Add its font family to the `--font-body` and `--font-heading` rules in `style.css` if it needs a different one.

The header menus, page addresses, hreflang tags and sitemap need no edits. The privacy policy, terms and PDF invoice are in English only.

## Decisions made

- Schools: bookings and invoices from a switched-off school keep that school's name, because they are records.
- The seeded school admin login email was not changed, so existing access keeps working.
- Class is not linked to Junior or Senior anywhere, so booking shows both calorie values instead of guessing.
- Payment: the KNET option is hidden, and "Pay" now reads "Confirm booking". Bookings made before payments go live keep the "no money has been taken" line for good. Connecting KNET will need a database change to record real payments.
- Admin account: it follows the two variables. Changing the email replaces the account. Removing the variables leaves the existing account in place. A weak password is refused.
- Homepage dishes show the Junior value, or Senior when that is the only size. A note under the rows says so.
- On narrow phones, long dish names take three or more lines instead of being cut off. Cards in a row still line up.
- Export and import cover edited values only, not the original estimates.
- `No Drink` appears in the admin list but cannot be edited.

## How it was checked

- 126 automated tests. New ones cover the login structure, single school, banned wording, admin access, nutrition order, limits, history, import and export, contact saving and languages.
- Chrome at 320, 375, 430, 768, 1024, 1280, 1440 and 1920px, in English and Arabic: home, school menu, corporate menu, login, register, dashboard, history, booking to confirmation, and `/admin/menu`. Other pages were checked at 320, 768 and 1280px.
- Nothing scrolled sideways and there were no console or content-security errors. Measured text contrast met 4.5:1, or 3:1 for large text.
- The dish rows loop with no jump in either direction or language. Pause, reduced motion and JavaScript turned off all work.
- Login through to a confirmed booking was completed by keyboard only, in both languages.

## Not finished or not checked

- KNET payment and card readers are not connected.
- Only Chrome was used. Safari, Firefox and real phones were not tested.
- Sessions are kept in memory, as before, so a restart signs everyone out.
- Booking always starts from the current bookable month. A child already booked for that month cannot book the next one yet. This is an existing booking rule and was left alone.

## Arabic strings: needs native review

168 strings are new or changed.

| Key | English | Arabic |
|---|---|---|
| `meta.home.description` | School meals in Kuwait: see The English School menu, check nutrition for each dish and book your child's school lunches online. | وجبات مدرسية في الكويت: شاهد قائمة The English School وراجع القيم الغذائية لكل طبق واحجز وجبات طفلك المدرسية عبر الإنترنت. |
| `meta.parents.description` | Browse main dishes, sides and drinks by Junior or Senior portion, then book monthly school lunches in three steps. | تصفّح الأطباق الرئيسية والجانبية والمشروبات حسب حصة الصغار أو الكبار، ثم احجز وجبات الشهر في ثلاث خطوات. |
| `meta.schools.description` | Bring Evo Meals to your school: agree the menu and calendar, let parents book online and see meal bookings in one dashboard. | قدّم Evo Meals في مدرستك: اتفق على القائمة والتقويم، ودع أولياء الأمور يحجزون عبر الإنترنت، وتابع الحجوزات في لوحة واحدة. |
| `meta.howItWorks.description` | How to book monthly school meals with Evo Meals: select the month, choose a meal for each day and confirm your booking. | كيفية حجز الوجبات المدرسية الشهرية مع Evo Meals: اختر الشهر، ثم وجبة لكل يوم، ثم أكّد حجزك. |
| `meta.login.description` | Log in to Evo Meals to manage your children, meal bookings and invoices, or open your school dashboard. | سجّل الدخول إلى Evo Meals لإدارة أبنائك وحجوزات الوجبات والفواتير، أو لفتح لوحة مدرستك. |
| `meta.register.description` | Create an Evo Meals parent account to add your children and book their school meals. | أنشئ حساب ولي أمر في Evo Meals لإضافة أبنائك وحجز وجباتهم المدرسية. |
| `meta.forgotPassword.description` | Get help resetting your Evo Meals password by WhatsApp or email. | احصل على المساعدة لإعادة تعيين كلمة مرور Evo Meals عبر واتساب أو البريد الإلكتروني. |
| `meta.about.description` | Why Evo Meals exists and how it brings parents, schools and workplace teams together around clear meal information. | لماذا أُنشئت Evo Meals وكيف تجمع أولياء الأمور والمدارس وفرق العمل حول معلومات وجبات واضحة. |
| `meta.corporateRegister.title` | Set Up Workplace Meals — Evo Meals | توفير وجبات مكان العمل — Evo Meals |
| `meta.corporateRegister.description` | Tell Evo Meals about your team size and needs to set up daily workplace meals in Kuwait. | أخبر Evo Meals عن حجم فريقك واحتياجاته لتوفير وجبات يومية في مكان العمل في الكويت. |
| `nav.languageLabel` | Language: {name} | اللغة: {name} |
| `home.supportedSchools.eyebrow` | Where we serve | أين نقدّم وجباتنا |
| `home.supportedSchools.intro` | Parents can see the menu, plan each school day and keep every booking in one account. {link} to bring Evo Meals to your school. | يمكن لأولياء الأمور الاطلاع على القائمة والتخطيط لكل يوم دراسي والاحتفاظ بجميع الحجوزات في حساب واحد. {link} لتقديم Evo Meals في مدرستك. |
| `home.menuProof.eyebrow` | On the menu | على القائمة |
| `home.menuProof.intro` | Dishes from The English School menu, with nutrition you can check first. | أطباق من قائمة The English School، مع قيم غذائية يمكنك مراجعتها أولًا. |
| `home.menuProof.cta` | See the full menu | شاهد القائمة الكاملة |
| `home.collectionProof.intro` | When a meal is collected, a record can appear in the parent account. Card readers are not connected yet. | عند استلام الوجبة يمكن أن يظهر سجل في حساب ولي الأمر. لم يتم توصيل قارئات البطاقات بعد. |
| `home.multipleChildren.child1School` | The English School · Grade 3 | المدرسة الإنجليزية · الصف الثالث |
| `home.multipleChildren.child2School` | The English School · Grade 1 | المدرسة الإنجليزية · الصف الأول |
| `home.faq.a1` | A child taps a meal card at the counter and the parent sees a collection record. Card readers are not connected yet. A collection record does not confirm that the meal was eaten. | يمرّر الطفل بطاقة الوجبة عند الكاونتر ويرى ولي الأمر سجل الاستلام. لم يتم توصيل قارئات البطاقات بعد. تسجيل الاستلام لا يؤكد تناول الوجبة. |
| `home.faq.a2` | You review the total in KWD before confirming. | تراجع الإجمالي بالدينار الكويتي قبل التأكيد. |
| `home.faq.a3` | Our meals are free from nuts, shellfish, sesame and soy. Allergy notes you add to a child are kept for reference only and are not matched to dishes automatically. Contact the team about a specific dietary requirement. | وجباتنا خالية من المكسرات والمحار والسمسم والصويا. ملاحظات الحساسية التي تضيفها لطفلك مرجعية فقط ولا تُطابق مع الأطباق تلقائيًا. تواصل مع الفريق بشأن أي متطلب غذائي محدد. |
| `home.finalCta.parentBody` | See the menu, then register or log in to start booking. | اطّلع على القائمة، ثم أنشئ حسابًا أو سجّل الدخول لتبدأ الحجز. |
| `home.marquee.label` | Dishes on the menu | أطباق القائمة |
| `home.marquee.pause` | Pause | إيقاف الحركة |
| `home.marquee.play` | Play | تشغيل الحركة |
| `home.marquee.protein` | {grams}g protein | {grams} غ بروتين |
| `home.marquee.portionNote` | Values are for the Junior portion, or Senior when that is the only size. | القيم لحصة الصغار، أو لحصة الكبار عندما تكون الحجم الوحيد. |
| `home.marquee.estimateNote` | They are estimates until our kitchen confirms them. | وهي تقديرية حتى يؤكدها مطبخنا. |
| `howItWorks.steps.title3` | Confirm your booking | أكّد حجزك |
| `howItWorks.steps.body3` | Check the total and accept the terms to confirm. Book or change your meals by Thursday for service from the following Sunday. | راجع الإجمالي ووافق على الشروط للتأكيد. احجز وجباتك أو عدّلها بحلول يوم الخميس لتبدأ الخدمة من يوم الأحد التالي. |
| `featuresSection.intro` | What each person can do with Evo Meals. | ما يمكن لكل شخص القيام به مع Evo Meals. |
| `featuresSection.studentsChip2` | Card collection | الاستلام بالبطاقة |
| `featuresSection.adminsChip2` | Bookings for their own school only | حجوزات مدرستهم فقط |
| `featuresSection.corporateChip2` | Set up with our team | يتم الإعداد مع فريقنا |
| `parents.hero.toastSub` | 12:14 PM · Arabiatta Chicken Pasta | 12:14 ظ · باستا أرابياتا بالدجاج |
| `parents.journey.intro` | One simple journey, from choosing meals to the collection record. | رحلة واحدة بسيطة، من اختيار الوجبات إلى سجل الاستلام. |
| `parents.journey.step2Label` | Confirm | أكّد |
| `parents.journey.step2Body` | Check the days and the total in KWD, then confirm your booking. | راجع الأيام والإجمالي بالدينار الكويتي، ثم أكّد حجزك. |
| `parents.journey.step3Body` | Your child collects the meal at school with a meal card. | يستلم طفلك الوجبة في المدرسة باستخدام بطاقة الوجبات. |
| `parents.journey.step4Body` | You see that the meal was collected. It does not show whether it was eaten. | ترى أن الوجبة قد استُلمت، ولا يوضح ذلك ما إذا تم تناولها. |
| `parents.journey.headingWithoutCollection` | From choosing to confirmed. | من الاختيار إلى التأكيد. |
| `parents.journey.introWithoutCollection` | Choose your meals, check the total and confirm. | اختر وجباتك، وراجع الإجمالي، ثم أكّد. |
| `parents.multipleChildren.child1School` | The English School · Grade 3 | المدرسة الإنجليزية · الصف الثالث |
| `parents.multipleChildren.child2School` | The English School · Grade 1 | المدرسة الإنجليزية · الصف الأول |
| `parents.finalCta.body` | See the menu, then create a parent account. | اطّلع على القائمة، ثم أنشئ حساب ولي الأمر. |
| `schools.hero.lede` | Parents book online and your school sees its own bookings in one dashboard. Talk to us about the programme your school needs. | يحجز أولياء الأمور عبر الإنترنت، وتتابع مدرستك حجوزاتها في لوحة واحدة. تحدث معنا عن البرنامج الذي تحتاجه مدرستك. |
| `schools.partnerForm.intro` | Tell us about your school and what you need. | أخبرنا عن مدرستك وما تحتاج إليه. |
| `schools.partnerForm.successMsg` | Thank you. Your inquiry has been received. | شكرًا لك. تم استلام استفسارك. |
| `schools.partnerForm.submit` | Send inquiry | إرسال الاستفسار |
| `schools.operations.body1` | Agree the menu, calendar and responsibilities before the programme starts. | الاتفاق على القائمة والتقويم والمسؤوليات قبل بدء البرنامج. |
| `forgotPassword.body` | Contact Evo Meals and we will help you reset your password. Please include the name on your account. Never send us your password. | تواصل مع Evo Meals وسنساعدك على إعادة تعيين كلمة المرور. يرجى ذكر الاسم المسجل في حسابك. لا ترسل لنا كلمة المرور أبدًا. |
| `forgotPassword.whatsapp` | Message us on WhatsApp | راسلنا عبر واتساب |
| `forgotPassword.email` | Email us | راسلنا عبر البريد الإلكتروني |
| `dashboard.historyBody` | View your subscriptions and download invoices. | اعرض اشتراكاتك ونزّل الفواتير. |
| `dashboard.periodTotal` | Total {amount} | الإجمالي {amount} |
| `notifications.bookingConfirmedRenewed` | {student} — Booking confirmed: {meal}, renewed subscription, total {amount}. | {student} — تم تأكيد الحجز: {meal}، اشتراك مُجدَّد، الإجمالي {amount}. |
| `notifications.bookingConfirmedCount` | {student} — Booking confirmed: {meal}, {count} {unit}, total {amount}. | {student} — تم تأكيد الحجز: {meal}، {count} {unit}، الإجمالي {amount}. |
| `notifications.bookingCancelled` | {student} — Booking cancelled. The total was {amount}. | {student} — تم إلغاء الحجز. كان الإجمالي {amount}. |
| `notifications.subscriptionConfirmed` | {student} — Subscription confirmed: {months} month(s), total {total}. | {student} — تم تأكيد الاشتراك: {months} شهر، الإجمالي {total}. |
| `contact.hero.lede` | Reach us directly by email or WhatsApp, or send us a message below. | تواصل معنا مباشرة عبر البريد الإلكتروني أو واتساب، أو أرسل لنا رسالة أدناه. |
| `contact.form.heading` | Send us a message | أرسل لنا رسالة |
| `contact.form.successMsg` | Thank you. Your message has been received. | شكرًا لك. تم استلام رسالتك. |
| `contact.form.submit` | Send message | إرسال الرسالة |
| `students.schoolNeeded` | School not selected | لم يتم اختيار المدرسة |
| `students.schoolNeededHint` | This child's previous school is no longer available. Choose a school before booking again. Past bookings and invoices are kept. | لم تعد مدرسة هذا الطفل السابقة متاحة. اختر مدرسة قبل الحجز مرة أخرى. تبقى الحجوزات والفواتير السابقة محفوظة. |
| `students.chooseSchool` | Choose a school | اختر مدرسة |
| `history.intro` | View your subscriptions and download their invoices. | اعرض اشتراكاتك ونزّل فواتيرها. |
| `history.emptyBody` | Your subscriptions and invoices will appear here. | ستظهر اشتراكاتك وفواتيرك هنا. |
| `history.colBooked` | Booked on | تاريخ الحجز |
| `schoolAdminLogin.errInvalid` | Email or password is incorrect. | البريد الإلكتروني أو كلمة المرور غير صحيحة. |
| `schoolAdminDashboard.colBooked` | Booked on | تاريخ الحجز |
| `food.dishSource` | Nutrition and exclusions have not been confirmed by the kitchen yet. | لم يؤكد المطبخ القيم الغذائية والاستثناءات بعد. |
| `collection.reader` | MEAL COLLECTION | استلام الوجبة |
| `corporate.hero.lede` | Plan a month of working-day meals and choose what you eat each day — the same simple approach our schools use. | خطّط لوجبات أيام العمل لشهر كامل واختر ما تأكله كل يوم — بنفس الطريقة البسيطة المستخدمة في مدارسنا. |
| `corporate.point3` | One clear monthly total in KWD | إجمالي شهري واضح بالدينار الكويتي |
| `corporate.form.intro` | Tell us about your team and we can plan daily meals together. | أخبرنا عن فريقك لنخطط معًا للوجبات اليومية. |
| `corporate.form.successMsg` | Thank you. Your inquiry has been received. | شكرًا لك. تم استلام استفسارك. |
| `corporate.form.submit` | Send inquiry | إرسال الاستفسار |
| `subscription.titles.payment` | Booking summary | ملخص الحجز |
| `subscription.titles.knet` | Confirm booking | تأكيد الحجز |
| `subscription.payable` | Total | الإجمالي |
| `subscription.continuePayment` | Continue | متابعة |
| `subscription.proceed` | Continue | متابعة |
| `subscription.saveBeforeProceed` | Save your meal changes before continuing or switching months. | احفظ تغييرات الوجبات قبل المتابعة أو الانتقال إلى شهر آخر. |
| `subscription.calendarNote` | Meal dates currently follow a Sunday to Thursday school week with provisional holidays. Dates may change once the school calendar is confirmed. Only meal days are counted in the total. | تتبع مواعيد الوجبات حاليًا أسبوعًا دراسيًا من الأحد إلى الخميس مع عطل مبدئية. قد تتغير المواعيد بعد اعتماد تقويم المدرسة. تُحتسب أيام الوجبات فقط ضمن الإجمالي. |
| `subscription.confirmBooking` | Confirm booking | تأكيد الحجز |
| `invoice.payment` | Payment method: KNET | طريقة الدفع: كي نت |
| `schoolMenu.seeMenu` | See the menu | شاهد قائمة الطعام |
| `schoolMenu.estimated` | Estimated | تقديري |
| `schoolMenu.confirmed` | Confirmed | مؤكد |
| `schoolMenu.portionFor` | Portion for {dish} | حصة {dish} |
| `payments.inactive` | Online payment is not active yet. No money has been taken. | الدفع عبر الإنترنت غير مفعّل بعد. لم يتم خصم أي مبلغ. |
| `payments.inactiveFaq` | Online payment is not active yet, so no money is taken when you book. | الدفع عبر الإنترنت غير مفعّل بعد، لذلك لا يُخصم أي مبلغ عند الحجز. |
| `admin.tabsLabel` | Evo Meals admin | إدارة Evo Meals |
| `admin.tabs.menu` | Menu nutrition | القيم الغذائية |
| `admin.tabs.messages` | Messages | الرسائل |
| `admin.menuTitle` | Menu nutrition | القيم الغذائية للقائمة |
| `admin.menuIntro` | Edit the values parents see. Changes appear on every menu straight away. | عدّل القيم التي يراها أولياء الأمور. تظهر التغييرات فورًا في جميع القوائم. |
| `admin.category` | Category | الفئة |
| `admin.allCategories` | All categories | جميع الفئات |
| `admin.status` | Status | الحالة |
| `admin.allStatuses` | All statuses | جميع الحالات |
| `admin.filter` | Show dishes | عرض الأطباق |
| `admin.clearFilters` | Clear filters | مسح التصفية |
| `admin.count` | {shown} of {total} dishes | {shown} من {total} طبقًا |
| `admin.noDishes` | No dishes match. Try another name or filter. | لا توجد أطباق مطابقة. جرّب اسمًا أو تصفية أخرى. |
| `admin.edit` | Edit | تعديل |
| `admin.notOffered` | Not offered | غير متوفر |
| `admin.back` | Back to all dishes | العودة إلى جميع الأطباق |
| `admin.fields.serving_g` | Portion (g) | الحصة (غرام) |
| `admin.fields.calories` | Calories (kcal) | السعرات (سعرة حرارية) |
| `admin.fields.protein` | Protein (g) | البروتين (غرام) |
| `admin.fields.carbs` | Carbs (g) | الكربوهيدرات (غرام) |
| `admin.fields.fat` | Fat (g) | الدهون (غرام) |
| `admin.confirmed` | Confirmed by the kitchen | مؤكد من المطبخ |
| `admin.original` | Original value, not changed yet. | القيمة الأصلية، لم تتغير بعد. |
| `admin.changedBy` | Last changed by {email}, | آخر تعديل بواسطة {email}، |
| `admin.save` | Save | حفظ |
| `admin.cancel` | Cancel | إلغاء |
| `admin.reset` | Reset to original value | استعادة القيمة الأصلية |
| `admin.fixErrors` | Nothing was saved. Check the marked fields. | لم يتم حفظ أي شيء. راجع الحقول المحددة. |
| `admin.done.saved` | Saved. All menus now show these values. | تم الحفظ. تعرض جميع القوائم هذه القيم الآن. |
| `admin.done.reset` | The original value is back. | تمت استعادة القيمة الأصلية. |
| `admin.done.same` | Nothing changed, so nothing was saved. | لم يتغير شيء، لذلك لم يُحفظ شيء. |
| `admin.errors.number` | Enter a number, 0 or more, with up to 2 decimals. | أدخل رقمًا، 0 أو أكثر، بحد أقصى منزلتين عشريتين. |
| `admin.errors.portion` | The portion must be more than 0 g. | يجب أن تكون الحصة أكبر من 0 غرام. |
| `admin.errors.limit` | This looks too high. The limit is {limit}. | هذه القيمة تبدو مرتفعة جدًا. الحد الأقصى {limit}. |
| `admin.errors.macros` | Protein, carbs and fat together weigh more than this portion. | مجموع البروتين والكربوهيدرات والدهون أكبر من وزن هذه الحصة. |
| `admin.historyTitle` | Change history | سجل التغييرات |
| `admin.actions.save` | Edited | تعديل |
| `admin.actions.reset` | Reset | استعادة |
| `admin.actions.import` | Imported | استيراد |
| `admin.before` | Before: | قبل: |
| `admin.after` | After: | بعد: |
| `admin.backupTitle` | Backup | النسخ الاحتياطي |
| `admin.backupIntro` | Portions changed by Evo Meals: {count}. Export them to keep a copy or move them to another server. | عدد الحصص التي عدّلتها Evo Meals: {count}. صدّرها للاحتفاظ بنسخة أو نقلها إلى خادم آخر. |
| `admin.export` | Export | تصدير |
| `admin.import` | Import a backup | استيراد نسخة احتياطية |
| `admin.importHint` | Every value is checked first. If one is wrong, nothing is imported. Dishes not in the file stay as they are. | تُفحص جميع القيم أولًا. إذا كانت إحداها خاطئة فلن يُستورد شيء. تبقى الأطباق غير الموجودة في الملف كما هي. |
| `admin.importFile` | Backup file | ملف النسخة الاحتياطية |
| `admin.importText` | Backup text | نص النسخة الاحتياطية |
| `admin.importButton` | Import | استيراد |
| `admin.imported` | Import complete. Portions changed: {count}. | اكتمل الاستيراد. عدد الحصص المعدّلة: {count}. |
| `admin.importNothingSaved` | Nothing was imported. | لم يُستورد شيء. |
| `admin.importRow` | Entry {row}: {reason} | السجل {row}: {reason} |
| `admin.importErrors.format` | This is not a valid Evo Meals nutrition backup. | هذه ليست نسخة احتياطية صالحة للقيم الغذائية من Evo Meals. |
| `admin.importErrors.dish` | The dish or portion does not exist on this menu. | الطبق أو الحصة غير موجودة في هذه القائمة. |
| `admin.importErrors.duplicate` | The same dish and portion appears twice. | الطبق نفسه والحصة نفسها مكرران. |
| `admin.importErrors.values` | One of the values is missing or not allowed. | إحدى القيم ناقصة أو غير مسموح بها. |
| `admin.messagesTitle` | Messages | الرسائل |
| `admin.messagesIntro` | Messages sent through the website, newest first. | الرسائل المرسلة عبر الموقع، الأحدث أولًا. |
| `admin.noMessages` | No messages yet. | لا توجد رسائل بعد. |
| `admin.typeLabel` | Message type | نوع الرسالة |
| `admin.types.all` | All | الكل |
| `admin.types.contact` | Contact | تواصل |
| `admin.types.corporate` | Corporate | شركات |
| `admin.types.school` | School | مدارس |
| `admin.types.other` | Other | أخرى |
| `admin.message.organization` | Organisation | الجهة |
| `admin.message.role` | Role | الصفة |
| `admin.message.email` | Email | البريد الإلكتروني |
| `admin.message.phone` | Phone | الهاتف |
| `admin.message.size` | Size | العدد |
| `admin.message.arrangement` | Current arrangement | الوضع الحالي |
| `admin.pagesLabel` | Pages | الصفحات |
| `admin.newer` | Newer | الأحدث |
| `admin.older` | Older | الأقدم |
