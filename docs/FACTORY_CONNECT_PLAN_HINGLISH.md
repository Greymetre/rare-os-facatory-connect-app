# Factory Connect — shop floor ka mobile app (plan)

29 Dec 2026 ko client meeting ke baad tay hua. Ye dastavez pehle padhiye, phir code.

## Kya banana hai

v16.14 handover ki `RARE_OS_Nilkamal_v16_14_17Nov2026.html` jo operator views dikhati hai,
wahi ek **asli Android app** me — React Native CLI par, taaki kal iOS bhi isi code se nikale.
Phone aur tablet dono par chale. Sabhi floor users apne hi login se aayein, aur jiske paas jo
permission hai usko wahi dikhe.

**UI/UX aur layout bilkul HTML jaisa rahega.** Rang aur naap andaze se nahi liye gaye: sab
`_working/v16_14_shopfloor_17Nov2026/source/shopfloor_ui.js` ki stylesheet se uthaye gaye hain
(header `#172c40`, banner `#fff5de`, primary `#1d7958`, danger `#b83928`, chuni hui tile
`#fff8e8` + `#d79a3c`, card border `#dce2e5`, button min-height 48, bada button 58).

## Kaun kya dekhta hai

Handover ki apni nav se, `shopfloor_ui.js` lines 7 aur 11:

| Role       | Screens                                                     |
| ---------- | ----------------------------------------------------------- |
| Operator   | **My section** — bas yahi ek                                |
| Supervisor | Live floor · Shift report · Lot slip reprint                |
| Plant head | Live floor · Shift report (sirf padhna)                     |
| Planner    | Planning app · Re-plan requests · Live floor · Shift report |

Role kahin column me nahi rakha jaata — jo sabse ooncha code aadmi ke paas hai wahi uska role
hai (`packages/engines/shopfloor.mjs`). App wahi niyam API se poochhti hai, apna nahi banati.

## Do faisle jo client ne 29 Dec ko diye

1. **Offline — beech ka raasta.** Padhne wali cheezein (machine list, lot list, reasons) phone
   par cache hongi taaki network jhapakne par screen khaali na ho. **Likhna — start, end, stop,
   scan — ke liye network zaroori hai.** Jo bheja nahi gaya use "ho gaya" kabhi nahi dikhayenge;
   ye hi sabse badi galti hoti hai. Poora offline outbox (Reach jaisa) abhi nahi.
2. **Planner — jaisa handover me hai.** Uski teen floor screens (inbox, live floor, shift
   report) app me native banengi. Chauthi "Planning app" wali tab handover me poora web planning
   app hi kholti hai — mobile par wo WebView me `rare.greymetre.io` khulega, dobara nahi banega.
   Scheduler/Gantt chhote screen ka kaam nahi hai. _(Ye maan kar chal rahe hain; client ko dikha
   kar pakka karna hai.)_

## API — lagbhag sab pehle se hai

Naya endpoint banane ki zaroorat abhi nahi dikhti. Jo chahiye:

| Screen                                | Endpoint                                                      |
| ------------------------------------- | ------------------------------------------------------------- |
| Role, section, lanes                  | `GET plants/:id/floor/me`                                     |
| Machine list (section se chhanti hui) | `floor/me` ki `lanes` — neeche dekhiye                        |
| Board, agla lot, stop                 | `GET plants/:id/machine-board`                                |
| Reasons                               | `GET plants/:id/shopfloor-reasons?kind=`                      |
| Scan / start / end / stop / return    | `POST plants/:id/machine-board/*`                             |
| Live floor                            | `GET plants/:id/live-floor`                                   |
| Machine stops + confirm               | `GET`/`POST plants/:id/machine-stops`                         |
| Shift report + confirm                | `GET`/`POST plants/:id/shift-report`                          |
| Slip reprint                          | `GET`/`POST plants/:id/slip-reprints`                         |
| Re-plan inbox                         | `GET`/`POST plants/:id/replan-requests`                       |
| Shift approve                         | `POST plants/:id/shift-approvals`                             |
| Login                                 | Keycloak direct grant, `apps/mobile/src/auth.ts` wala tareeka |

Kaam karte waqt jo kami nikli:

- **`/api/me` device par kaam nahi karta.** Wo `req.session.tenantId` padhta hai, aur bearer token
  wali request ka koi session nahi hota — jawaab 200 aata hai par `user: null`. Isliye app us par
  naam ke liye bhi bharosa nahi karti: naam access token ke claims se aata hai
  (`src/jwt.ts`), aur role/section/lanes `floor/me` se.
- **`GET plants/:id/machines` ki zaroorat nahi padi.** `floor/me` ka `lanes` wahi cheez behtar
  deta hai: har resource ke har machine ka alag lane, aur operator ke liye sirf uske section ke.
  Lane banana aur chhanti — dono engine (`floorAccess`) karta hai, app nahi.
- **MFA wala account device par chalega hi nahi.** `device-auth.ts` saaf mana karta hai
  (`MFA_NOT_SUPPORTED_ON_DEVICE`), chahe Keycloak direct grant code maang kar token de de. App
  code ka field rakhti hai (field app bhi rakhta hai) par floor ke logins par MFA off hona
  chahiye — ye admin ke liye ek kaam hai, app ke liye nahi.

## Milestones

- **FC-0 — ho gaya.** RN CLI 0.89.1 + TypeScript, `src/theme.ts` (prototype ke CSS se ek-ek
  rang aur naap), `src/config.ts` (server ka pata, sign-in screen se badla ja sakta hai),
  `src/auth.ts` (Keycloak direct grant, refresh token keychain me), `src/api.ts` (29 Dec wala
  offline faisla), `src/ui.tsx` (prototype ke parts: Button/Card/Pill/Field/Select/ErrorBox/Note).
- **FC-1 — ho gaya.** Sign-in card (`sfLoginView` ka frame, asli email/password/MFA field),
  `plants?kind=plant` → plant chunna, `floor/me` → role + landing + section + lanes, header ka
  nav bilkul `sfHeader` jaisa, aur sign-out jo cached reads bhi mita deta hai.
- **FC-2 — pehla roop khada hai.** Operator: section tab ka title + approved revision, machine
  strip, aaj ke lot (status pill, planned/good/rejected, upstream waiting), lot slip check →
  START, running lot par good/reject/reason → END AND REPORT, aur Machine down.
  **Baaki:** camera se QR padhna aur haath se lot id — abhi "Check this lot slip" hi hai.

### Emulator par dekhne se jo nikla (29 Dec, 1280x800 tablet, LIVE data)

Teen cheezein aisi thi jo type check, lint aur test sab paas kar rahi thi aur phir bhi galat
thi. Screen dekhe bina koi bhi nahi milti:

1. **START refusal par bhi hara ho jaata tha.** `POST machine-board/scan` har haal me 200 deta
   hai — 200 ka matlab sirf "maine sun liya". Faisla `ok` field me hai. App message padh rahi
   thi, flag nahi, to "Waiting for the whole batch from the previous operation." ke baad bhi
   START khul jaata tha. Server khud START mana kar deta (kuch galat record nahi hota), par
   jis operator ko button diya jaye aur phir mana kiya jaye, usse screen ne jhooth bola.
   Ab rule do pure function me hai aur test me: `scanOutcome` aur `canStart`.
2. **App galat plant par khulti thi.** `/api/plants` code ke kram me jawaab deta hai, aur
   chaar me se pehla wo nahi hai jahan operator khada hai — Test rep Barjora me posted hai par
   app Hosur par khul rahi thi, "You are not posted to a section yet" ke saath. Ab `openOn`
   pehle yaad kiya hua plant poochhta hai, warna har plant se tab tak poochhta hai jab tak
   lanes na mil jayein.
3. **Machine strip par status ki jagah section ka naam chhap raha tha** — chhe baar wahi
   "Quilting and decorative", jabki upar heading me wahi likha tha. Prototype wahan machine ka
   haal dikhata hai, to ab `live-floor` se asli state aati hai.

Chhoti cheezein jo saath me theek hui: status bar ka text page ke upar chadh raha tha
(RN ka `SafeAreaView` Android par kuch nahi karta — ab `react-native-safe-area-context`), lot
number aur uski pill alag-alag line par thi (ab ek hi row, prototype jaisa), lot list apne
andar scroll nahi hoti thi (ab karti hai, taki START wala card jagah par rahe), aur refusal ka
message hare rang me chhapta tha jo "theek hai" padhta hai (ab laal).

## Camera scan (29 Dec, usi tablet par)

Slip ka QR sirf lot id le kar chalta hai (AV-13.2, `packages/engines/qr.mjs`), isliye app ka
kaam itna hi hai: code padho, 64 akshar se lamba ho to wo lot id nahi hai, aur jo mila wahi
`machine-board/scan` ko bhej do — faisla server ka hi rahega. Camera `react-native-camera-kit`
se hai; VisionCamera 5 ka code scanner Android par hai hi nahi.

- `CAMERA` permission maangi jaati hai tabhi jab operator "Open rear camera" dabata hai. App
  koi photo nahi rakhti, isliye library ki `READ/WRITE_EXTERNAL_STORAGE` manifest me hata di
  gayi hain — `dumpsys package com.factoryconnect` par sirf `CAMERA` dikhti hai.
- Slip phata ho ya camera na ho, to **Manual lot ID** wahi id type karne deta hai; server usko
  usi tarah jaanchta hai.
- Emulator par dekhne se jo theek hua: START camera ke box ke neeche fold se bahar chala gaya
  tha (prototype use `position:sticky;bottom:0` se chipkaye rakhta hai) — ab card ki upar wali
  cheezein apne box me scroll hoti hain aur START card ke pair me pinned hai; band camera ka
  placeholder prototype jaisa chhota hai taki dono button ek saath dikhein; camera khulne par
  box utna hi bada hota hai jitne me "Close the camera" bhi dikhta rahe.
- Library apna frame aur laal line khud kheenchti hai, jiski raftaar uske Kotlin me ek private
  const hai (`ANIMATION_SPEED`) — koi prop wahan nahi pahunchta, aur node_modules patch karna
  agle `npm install` par ud jaata. Isliye `showFrame={false}` karke frame aur line app ne khud
  banaye hain: ek taraf ka safar 2.6 second, aur rang prototype ke — kone amber, line hari.

## Phone par dekhne se jo nikla (29 Dec, Pixel 8 emulator, 411dp)

- Lot list ki height seema sirf tablet par lagti thi. Quilting M1 ki shift me terah lot the,
  aur phone par wo saare page me khul gaye — operator aur uske ekmatra kaam ke beech **aath
  swipe**. Prototype ka `.sf-jobs{max-height:calc(100vh - 455px)}` har chaudai par lagta hai,
  ab app me bhi lagta hai: do swipe me scan card aa jaata hai.
- Button ek doosre se chipke the, dono size me. Prototype me `.sf-button{margin:4px 5px 4px 0}`
  hai; wo margin RN me chhoot gaya tha. Ab base Button me hai, aur jo rows apne aap `gap` se
  jagah dete hain (machine strip, lot list, header) wahan `margin: 0` se saaf kar diya gaya.
- Us margin ne tablet par START ko kinare se neeche dhakel diya tha, isliye action box ka cap
  `jobsHeight - 90` hua aur START ke neeche ka margin hata — ab dono poore dikhte hain.

## FC-3 — supervisor (29 Dec)

Teen screen bane: **Live floor**, **Shift report**, **Lot slip reprint**. Teeno `shopfloor.read`
par padhe jaate hain, isliye plant head aur planner bhi wahi dekhte hain; kaun kya **daba**
sakta hai wo role tay karta hai, screen nahi.

- **Live floor** (`sfFloorView`) — KPI patti (`live-floor` ke counts + `lotCounts.onPlan / lots`),
  phir har rukee hui machine ka note (`machine-stops`, sabse lambi pehle), phir section ke hisaab
  se machine card: pill, naam, LOT, aur ek vaakya. Wo vaakya `laneLine()` me hai aur test me —
  "Nothing reported for 41 min" aur "Running for 41 min" ka farq hi tay karta hai ki supervisor
  uth kar jaayega ya nahi, aur itni baat JSX ki ek line ke `&&` me nahi rehni chahiye.
  - Supervisor ko do hi kaam milte hain: **Machine down** (`machine-board/stop`) aur
    **Confirm machine down** (`machine-stops/:id/confirm`). Confirm karna machine theek karna
    nahi hai — wo kehna hai ki ye stop asli hai, aur server usi se planner ka re-plan request
    uthata hai. Plant head wahi floor padhta hai aur usko ek bhi button nahi dikhta (test me).
  - Jiska stop padha hi nahi ja sakta (right nahi hai) uski wajah se machines chhup na jayein —
    stop list fail ho to floor phir bhi khulta hai.
- **Shift report** (`sfReportView`) — approval ki shift window + revision, KPI, "entered against
  planned" table, held operations, aur agli shift ko kya carry karna hai. Confirmation ki haalat
  bataayi jaati hai: `none` / `confirmed` / `stale` — aur stale ka matlab likha hai, ki uske baad
  kitni entry aa chuki hain.
- **Lot slip reprint** — prototype me ek lot dropdown aur "Preview lot slip" hai; server ka
  endpoint usse behtar sawaal poochhta hai: **pichhle re-plan ne kaunsa kaagaz galat kar diya**.
  App slip chhaapti nahi, sirf reissue darj karti hai (29 Dec ka faisla). Withdrawn lot ka kuch
  chhapna nahi hota — uska slip kisi ke haath se **wapas lena** hota hai, aur button wahi kehta hai.

Prototype ki do cheezein jaan-bujh kar nahi banayi, kyunki server par unka koi act hi nahi hai
aur bina act ke button banana ek jhootha record banana hai:

- "Close shift · carry open quantity" aur "Open next shift" — agli shift kholna matlab schedule
  approve karna, jo planner ka kaam hai (`shift-approvals`). Carry wali list screen par hai, par
  button nahi.
- Shift report ka planner wala signature — `shift-report/confirm` ko `shopfloor.confirm` chahiye,
  jo supervisor ke paas nahi hai. Screen batati hai signature kahan khada hai; dena FC-5 me —
  ab ho gaya, neeche FC-5 dekhiye.

Lint ke baare me: pehle 40 warning tak chhoot thi aur wo badhti ja rahi thi. Wajah dekhi to do
rule hi the — `no-void` (jaan-bujh kar, taki na-await kiya promise nishaan ke saath dikhe) aur
`no-bitwise` (`src/jwt.ts` haath se base64url kholta hai) — plus generated iOS files jo lint hi
nahi honi chahiye thi. Dono rule config me band, `.eslintignore` jod di, aur chhoot 40 se **2**
kar di.

- **FC-3** — ho gaya, aur 30 Dec ko emulator (Floor_Tablet_10in_API36, 1280×800) par supervisor
  login se dekh bhi liya. Do fault aankh se hi mile: Shift report ka `Op` column teen-ank wale
  step par toot raha tha, aur Live floor "209132 min" likh raha tha jahan web "3485 h 32 min"
  kehta hai. Dono theek. Lot slip reprint ka **bhara hua** roop abhi bhi kabhi nahi dekha —
  uske liye LIVE par ek re-plan accept karna padega, jo client ka asli schedule hilata hai.
- **FC-4** — Plant head: read-only Live floor + Shift report. Code ke taur par FC-3 ke saath hi
  ho gaya — wahi do screen, aur role ke hisaab se ek bhi button nahi (test me pakka kiya). Bacha
  sirf ek head login se aankh se dekhna.
- **FC-5** — Planner. **Ho gaya (30 Dec).** Teen cheezein:
  - **Re-plan requests** (`src/screens/Inbox.tsx`) — `sfInboxView` jitna. Jo sawaal ek confirm
    kiye hue machine stop ne poocha hai: request card, uske neeche proposal ki table (lot, step,
    kya badal raha hai, machine, was → becomes), aur do jawab — agli revision approve karna, ya
    wajah likh kar schedule waise hi chhod dena. Accept wahi `revision` + `events` ka joda wapas
    bhejta hai jiske against proposal banaya tha; floor khisak gaya to server mana kar deta hai
    aur screen wahi inkaar dikhati hai, proposal hataye bina.
  - **Shift report ka signature** — FC-3 ne jo "FC-5 me" chhoda tha. `POST shift-report/confirm`
    ko `shopfloor.confirm` chahiye, isliye button sirf planner ko. Button tabhi dikhta hai jab
    server haan kahega: `confirmBlocker` wahi teen inkaar hai jo
    `packages/engines/shiftreport.mjs` ka `confirmProblems` deta hai, is taraf padha hua.
  - **Planning** (`src/screens/Planning.tsx`) — demo me ye screen hai hi nahi. `renderAll` padhiye:
    planner "Planning" dabata hai to prototype poora RARE OS Scheduler khol deta hai aur upar ek
    patti rakh deta hai. Tablet par Scheduler ka doosra, kamzor roop banana do jagah schedule
    banana hai. Isliye yahan wahi patti hai: plant abhi kahan khada hai, kya aapka intezaar kar
    raha hai, aur do darwaze (Re-plan requests, Lot slips). Jo ye app nahi karti — shift approve
    karna aur schedule dobara banana — unka naam aur jagah likhi hai, button nahi diya.

  Emulator par planner login se dekha. Teen fault aankh se hi mile aur theek hue: khaali inbox
  par bhi "A supervisor confirmed a machine stop" likha aa raha tha (jo us waqt jhooth hai),
  Planning ke do darwaze poori chaudai ke `big` button the (demo me ye ek row hai), aur planner
  ko uske apne button ke theek upar likha aa raha tha ki "only the planner ... can give it".
  **Inbox ka bhara hua roop abhi bhi kabhi nahi dekha** — Lot slip reprint jaisi hi baat: uske
  liye LIVE par machine down karke supervisor se confirm karna padega.
- **FC-6** — phone/tablet dono ka layout, signed APK, aur is dastavez ka aakhri roop.

## Jo is app me nahi hai

- Machine se apne aap data lena (factory connect wala matlab **nahi**) — koi PLC/SCADA/OPC nahi.
  Har report aadmi ke haath se hai, bilkul handover jaisa.
- Scheduler/Gantt native me.
- Slip ka asli print. Handover me bhi printer par kabhi test nahi hua; app sirf reprint darj
  karegi, kaagaz office se nikalega.

## Yaad rakhne layak

- **30-Dec-2026 se ye apni alag repo hai**: `Greymetre/rare-os-facatory-connect-app`. Pehle ye
  `rare-os` ke andar `apps/factory-connect` tha. Niche wali baatein usi badlav ke baad ki hain.
- Apna check: **`npm run check`** (types + lint + jest). `rare-os` ka `verify:quick` is code ko
  ab chhoota hi nahi, aur `factory:*` scripts wahan se hata di gayi hain.
- **Dependency gate ab is repo ko audit nahi karta.** Pehle `scripts/audit.mjs` ke `OWN_TREES`
  me iski lockfile thi; split ke baad wo entry hata di gayi, kyunki `rare-os` ke CI checkout par
  ye folder hota hi nahi aur gate "lockfile gayab" keh kar red ho jata. Yani is repo ko apna
  audit chahiye — abhi `npm audit` haath se chalana padta hai. **Ye ek asli khali jagah hai.**
- **API contract ki koi raksha nahi hai.** `src/floor.ts` ke ~15 endpoint paths haath se likhe
  hain. `rare-os` me koi shop-floor route ka naam badle to na wahan kuch laal hota hai, na yahan.
  Route badlo to is repo me wo path grep karna zaroori hai.
- Screen ka layout Playwright se nahi dekha ja sakta. Har badlav ke baad emulator/tablet par
  aankh se dekhna hoga — phone (narrow) aur tablet (>= 700dp) dono.

---

## Lot par kitna samay laga (30-Dec-2026)

Client ka sawaal tha: _"lot start karke end kiya, to kitna time laga ye kahan dikhega?"_ Jawaab
ye nikla ki **kahin nahi**. Data poora maujood tha — `report_sessions` har run ka `started_at`
aur `ended_at` rakhta hai — par koi screen ek lot ka apna samay nahi dikhati thi. Execution Loop
ka `Elapsed min` column hai, lekin wo `production_orders.elapsed_work_minutes` hai, jo **sirf
order complete karne par** likha jaata hai aur poore order ka jod hota hai, ek lot ka nahi.

Ab ye juda:

- **Engine** — `runTimes()` aur `timesOf()` (`packages/engines/report.mjs`). Ek operation kai baar
  chal sakta hai, to minutes har **band** run ka jod hain, start sabse pehla, end sabse aakhri.
  Khula run zero minute deta hai (chalta hua kaam "0 min" nahi hai) aur bina chale operation ke
  saare field `null` rehte hain, `0` nahi.
- **Server** — `machineBoard` aur shift report ab revision ke **saare** runs padhte hain, sirf
  khule hue nahi. Live floor khud `!ended_at` filter karta hai, isliye ek hi read dono ko chalta
  hai aur dono kabhi alag jawaab nahi de sakte.
- **Web** — My machine ki board par ek `Time taken` column, aur uske neeche shuru→khatam ki
  ghadi. Teen alag column **nahi** banaye: My machine tablet par padhi jaati hai aur teen column
  Status ko kinare se bahar dhakel dete. Shift report par bhi `Time taken`.
- **App** — job card par ek line (`runLine`), aur shift report me wahi column. App koi duration
  **khud nahi ginta**: server ka number shabd me badalta hai, bas.

Jo jaan-bujh kar nahi kiya: Live floor ki Lots table me per-lot total machine time. Wo `lotProgress`
ka kaam hai aur abhi kisi ne maanga nahi.
