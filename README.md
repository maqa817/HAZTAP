# HAZTAP

A local Azerbaijani exam-preparation marketplace with a responsive React website, native Expo apps for iOS and Android, a Node API, and SQLite persistence. The website and native app use the same booking, capacity, attendance, payment, and fee rules.

## Start the website

Use Node 24.14 or newer and npm. This build was exercised with Node 26.13 on Windows. Run the commands from the directory containing this README.

```powershell
npm.cmd ci
npm.cmd run migrate
npm.cmd run seed
npm.cmd run dev
```

Open [HAZTAP](http://127.0.0.1:4173). The dev command builds the current source, applies the idempotent schema, seeds missing demo data, provisions a local owner, and starts the API and static server together. During development, run `npm.cmd run build` and refresh after a web edit. Restart the server after a backend edit. On macOS and Linux use `npm` in place of `npm.cmd`.

## Try the complete demo in two minutes

1. Open [Nigar’s Əhmədli group](http://127.0.0.1:4173/qrup/1). Select a lesson and **Sınaq dərsinə yazıl**. Choose **Ailə**, select **Şagird A**, then **Sorğunu göndər**. The receipt shows the reply deadline.
2. Use the account button at the top and **Demo hesablar** to switch to **Müəllim · Nigar Məmmədova**. Find Şagird A, select **Sorğunu qəbul et**, then **İştirak edib (demo)**. The demo attendance control lets you exercise a future trial today.
3. Switch to **Ailə**. The booking now contains the private meeting arrangements. Select **İlk aya davam et**.
4. Switch back to Nigar and select **İlk ayın ödənişini təsdiqlə (demo)**. The family pays tuition directly to the teacher in pilot model A.
5. Switch to **Operator → Xidmət haqları**. Find the 10 ₼ invoice for Şagird A and its booking number. **Hesablaşmanı təsdiqlə (demo)** records settlement. A separate seeded invoice belongs to Şagird E.

The two demo families and three demo teachers are independent accounts. Open separate browser profiles or private windows to use several roles simultaneously. Kabinet has a refresh button and refreshes in the background while visible.

## Teacher pages

Open [Nigar’s public profile](http://127.0.0.1:4173/muellim/t1) or select a teacher’s name in search. Each teacher has a stable shareable URL, including teachers who have yet to open a group. The groups tab lists current offers and trial policies. Selecting a lesson carries the date into the usual booking request. The portfolio tab displays teacher-authored achievements, certificates, student outcomes and announcements.

Teachers manage these under **Kabinet → Profil → Açıq profilim** on web or **Açıq profilim** in the native teacher dashboard. Entries support editing, removal, optional group association, and public source links. A teacher can add a profile photo, social links and a public certificate attachment up to 500 KB. Only explicitly published files are served by the public media endpoint. Identity and credential-review documents remain private. Student-outcome entries are written as anonymous stories and have no connection to the private student roster. The owner can inspect the `portfolio` table in the local database editor.

## Register and sign in

Open **Daxil ol → Qeydiyyat**, or use the desktop **Qeydiyyat** button. Choose **Şagird**, **Valideyn**, or **Müəllim**. Sign back in using the same email and password. Credentials use random salts and asynchronous scrypt. Browser sessions use expiring HTTP-only cookies. Native sessions use SecureStore and bearer tokens.

- **Teacher** — Complete **Profil** with your introduction, method, and experience. The private submission area accepts a fictional identity or credential file up to 500 KB. Use **Qruplar → Yeni qrup yarat** to publish a group in the local catalogue. **Ailə görünüşü** opens the shareable group view.
- **Student or existing guardian** — Use **Şagirdlər** to edit a private learner profile, grade, exam goal, subject, and preferred area. Guardians can add siblings. Visitors can browse without supplying these details.
- **Owner** — The server generates an owner login at first launch. On Windows, open `%LOCALAPPDATA%\HAZTAP\owner-access.json`. On other systems the default is `~/.local/share/HAZTAP/owner-access.json`. Use its `email` and `password` with **Daxil ol**. The owner can operate registered accounts’ listing, booking, verification, dispute, and fee queues. Use the demo operator for fictional fixtures.

Registered users and demo shortcuts have separate databases and session stores. Public discovery can show both catalogues. Joining a fictional group opens the demo family flow. A group created by a registered teacher accepts requests from registered families. Public registration offers student and teacher roles. Existing guardian accounts retain access to their earlier bookings.

## See and control the database

Open [the database editor](http://127.0.0.1:4180) and use the **databasePassword** from the owner access file. The editor is already installed in this workspace. To install and run it from a fresh checkout on Windows:

```powershell
python -m venv .dbtools
.\.dbtools\Scripts\python.exe -m pip install sqlite-web==0.8.2
npm.cmd run db:studio
```

On macOS or Linux use `python3 -m venv .dbtools`, `.dbtools/bin/python -m pip install sqlite-web==0.8.2`, and `npm run db:studio`. The editor binds to loopback and requires the separate owner database password. It enables foreign keys.

Use the database name in the upper-left corner to switch between **accounts.sqlite** for registered accounts and **haztap.sqlite** for demonstration data. Select a table and **Content** to inspect and edit rows. **Insert**, **Query**, **Import**, **Export**, and database **Download** are available. Technical table names are in English.

| Tables | Contents |
| --- | --- |
| accounts, logins, auth | Identity, referral attribution, password verifiers, expiring session-token digests |
| students, learner_profiles | Family membership and private student preferences |
| teachers, documents | Public biographies and private review submissions |
| groups, sessions | Terms, capacity, meeting details, dated lessons and cancellations |
| bookings, second_trials | Agreed terms, holds, attendance, enrollment, and payment state |
| acquisition, fees | Original student acquisition, invoice amount, settlement and adjustments |
| issues, events | Reports, disputes, resolutions, and application audit history |

The files are in `data/`. The editor gives the owner direct database access. Use the application workflows for financial corrections and seat changes that need an application audit record. Download a backup before a bulk edit. Owner credentials and runtime databases are excluded from Git and the public web build.

## iOS and Android

The native source uses React Native and Expo SDK 54. The app provides registration, password sign-in, private profiles, search, comparison, group details, a dated booking form, teacher decisions, alternative times, attendance, first-month continuation, demo payment confirmation, and teacher group management.

```powershell
cd mobile
npm.cmd ci
npm.cmd start
```

Use an SDK 54-compatible Expo Go client or a development build. With platform tooling installed, run `npm run android` or, on macOS with Xcode, `npx expo run:ios`. The app connects to the public HAZTAP API by default. It supports Firebase email and password sign-in, immediate registration and password recovery on request.

To build a standalone Android testing APK on Windows, run these commands from `mobile` with Java 17 and the Android SDK installed:

```powershell
npm.cmd exec -- expo prebuild --platform android --no-install
Set-Location android
.\gradlew.bat :app:assembleRelease
```

The APK is written to `mobile/android/app/build/outputs/apk/release/app-release.apk` from the repository root. This local build uses the generated testing key. Google Play distribution requires an Android App Bundle and production signing.

To test with a local demo server, set `EXPO_PUBLIC_API_URL` to `http://10.0.2.2:4173` for the Android emulator or `http://127.0.0.1:4173` for the iOS simulator. For a physical phone on the same trusted Wi-Fi network, start the demo server with a LAN binding in one terminal:

```powershell
$env:HAZTAP_HOST = "0.0.0.0"
npm.cmd run dev
```

In a second terminal, replace the example address with the computer’s actual LAN IPv4 address, then start Expo:

```powershell
cd mobile
$env:EXPO_PUBLIC_API_URL = "http://192.168.1.25:4173"
npm.cmd start
```

That LAN URL also opens the responsive site in the phone browser. Use the same host for a shared web group link. The database editor stays on the computer. Only the computer’s loopback interface is enabled by default.

## Verification

```powershell
npm.cmd run build
npm.cmd test
npm.cmd run test:browser
cd mobile
npm.cmd run typecheck
npm.cmd test
npm.cmd run bundle
```

The browser tests use installed Microsoft Edge on Windows. On another platform install Chromium with `npx playwright install chromium`, or set `PLAYWRIGHT_CHANNEL` to an installed Playwright browser channel. Tests start isolated databases on ephemeral ports. Your local booking and billing data remain available for your own walkthrough.

- HTTP integration tests cover final-seat contention, retry-safe release, siblings, overlap, two-lesson trials, alternative-time consent, expiry, cancelled sessions, restoration, quoted terms, private documents, transfers, imported learners, fee uniqueness, refunds and referral eligibility.
- Browser journeys exercise actual registration, sign-in, profile edits, sharing, comparison, teacher acceptance, family continuation and operator settlement. They generate screenshots in `.test-output/` at 360, 375, 768 and 1360 px. They also check focus restoration, large text, reduced motion, rapid notebook page changes, loading, retry and empty states. Automated axe checks cover discovery, filters, group detail and the operator fee view.
- The Expo component test drives family and teacher screens through the shared HTTP API and verifies the resulting invoice with operator access. Platform bundles are exported for both iOS and Android. Physical keyboard behavior, VoiceOver, TalkBack, installation, signing and device performance still require device or simulator checks.

## Business rules

Amounts are integer qəpik. Dated sessions use UTC timestamps and present-day Asia/Baku civil time. Weekly sessions are generated for a rolling six-week horizon. A request holds one group seat for at most 24 hours and never past the requested start. Acceptance retains that hold. SQLite immediate transactions serialize competing writes. Availability derives from active bookings and teacher-reported existing occupancy. Cancelling, declining, or expiring a hold releases that one seat. Unconfirmed availability older than seven days blocks new requests.

Booking records retain price, lesson count, duration, trial terms, time, and meeting details. A two-trial group records a second dated session. An alternative time requires family consent. Attendance, continuing in the group, confirming the family payment, and settling the teacher invoice are distinct actions.

Model A charges one **1,000 qəpik** fee for the first eligible paid acquisition per student and teacher. Imported learners are exempt. Transfers preserve the original acquisition. For partial refunds, the adjusted fee is the original fee multiplied by the retained tuition fraction, rounded to the nearest qəpik with halves up. Full refund reduces the fee to zero. Collected money remains recorded until the operator reconciles the credit. Model B is a documented alternative only: at 50 ₼ tuition, 45 ₼ would go to the teacher and 5 ₼ would be gross platform revenue.

One referral can be accepted before a family's first request. Reward eligibility requires a qualifying acquisition, collected fee and a 14-day pilot window after first payment. Reversals and refunds invalidate eligibility. No reward price, sponsored ranking or payout is active.

## Design and production scope

The teacher-directory composition made families open biographies to check times. The implemented neighborhood timetable puts the next session, area, price, seats, and freshness together. Its interactive notebook turns between real search results. The printed Bakı neighborhood diagram, paper edges, pen motion and booking receipt connect discovery to confirmation. Reduced-motion and keyboard paths preserve the same selections.

All six requested skills were found. Interface Art Direction and Frontend Design informed composition and the rendered critique. Animate informed interruptible web transitions. Expo Animation informed native press feedback. Adaptive is an Android Compose skill and SwiftUI Pro is a SwiftUI skill; their resizing, large-text, screen-reader and reduced-motion review guidance informed the shared native app. First-pass review led to a single-line tablet navigation, improved small-screen art treatment and availability timestamps on results.

The local demo simulates lesson payments, settlement and future attendance. Student–teacher invitations and messages persist in SQLite. Teacher point sales use an owner-configured external checkout and manual receipt reconciliation. Production authentication uses Firebase and requires a verified administrator account, HTTPS and persistent storage. See the deployment guide for configuration and rollout checks.

Technical references: [CSS 3D transforms](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Transforms/Using), [Node crypto](https://nodejs.org/api/crypto.html), [SQLite-Web](https://github.com/coleifer/sqlite-web), [Expo SDK reference](https://docs.expo.dev/versions/v54.0.0/).



For the database-backed admin page, referral rewards, confirmed-email registration, password recovery, point sales and exam inventory, see [deployment and owner setup](DEPLOYMENT.md). The production web configuration supersedes the local demo instructions above.
