<p align="center">
  <img src="assets/icon.png" width="96" alt="PunchIn icon: a letter P whose bowl is a clock">
</p>

<h1 align="center">PunchIn</h1>

<p align="center">
  Open source office attendance for Android.<br>
  Walk into the office and you're punched in. Leave, and you're punched out.
</p>

<p align="center">
  <img src="docs/screenshots/today.png" width="19%" alt="Employee's Today screen after punching in">
  <img src="docs/screenshots/calendar.png" width="19%" alt="Month calendar showing full days and incomplete days">
  <img src="docs/screenshots/admin.png" width="19%" alt="Admin's overview of who is in, who left and who is working from home">
  <img src="docs/screenshots/requests.png" width="19%" alt="Admin approving a correction request">
  <img src="docs/screenshots/office.png" width="19%" alt="Admin setting the office coordinates and zones">
</p>

PunchIn uses the phone's location, so there are no card readers, fingerprint machines or office Wi-Fi to set up. An admin enters the office coordinates, employees join with a company code, and attendance records itself. You run it on your own [Supabase](https://supabase.com) project, so the data stays in your account.

**Contents:** [Download](#download) · [Features](#features) · [How it works](#how-it-works) · [Set it up](#set-it-up) · [Using the app](#using-the-app) · [Privacy and security](#privacy-and-security) · [Limitations](#limitations) · [Troubleshooting](#troubleshooting) · [Development](#development) · [Contributing](#contributing)

## Download

**[Download the latest PunchIn for Android](https://github.com/galahad-arpit03/PunchIn/releases/latest/download/PunchIn.apk)** (APK). It needs Android 7.0 or later with Google Play services. See the [release notes](https://github.com/galahad-arpit03/PunchIn/releases/latest) for what's new, and [`SHA256SUMS.txt`](https://github.com/galahad-arpit03/PunchIn/releases/latest/download/SHA256SUMS.txt) to check the file.

Open the APK on the phone and allow the install when Android asks. It installs over an older version. Anyone updating from 1.0.0, which can no longer punch, taps **Set up this phone** once on the Today screen.

This APK stores accounts and attendance in a database run by this project's maintainer, with no guarantee of uptime or backups. To keep the data in your own account, [set it up yourself](#set-it-up).

## Features

**Employees**

- Automatic punch-in and punch-out, even when the app is closed
- Manual punching when near the office, with a fingerprint or face check
- A Today screen that shows progress by colour: grey before the first punch, yellow while working, red if punched out early, green once the day is full
- A month calendar of full days, half days, work from home, incomplete days and absences
- One tap to ask for a work from home day
- Correction requests for a missed punch

**Admins**

- A live list of who is in, who has left, who is working from home and who isn't in
- Approval for new employees, corrections, work from home days, phone changes and arrivals nobody confirmed
- A monthly report, and each person's calendar
- Office coordinates, zone sizes, full-day hours and weekly days off

## How it works

### Punching

The admin sets two circles around the office:

| Circle | Default | What it does |
|---|---|---|
| Punch-in area | 100 m | Staying inside for 3 minutes punches you in, dated from when you arrived. Manual punches work only inside it. |
| Auto punch-out | 150 m | Going outside punches you out. |

The gap between them stops small GPS errors at the edge from punching people in and out repeatedly.

Android watches the circles through Google Play services, so PunchIn doesn't keep GPS running itself. If the phone is offline, the punch waits and is sent on reconnecting, with the time it happened. Watching resumes after a restart or an app update.

### Who is punching

- **One phone each.** The first phone a person sets up becomes their registered phone, and only it can punch. Moving to another phone, reinstalling the app or adding a new fingerprint needs the admin's approval. So does a first phone that a colleague already uses.
- **Punching by hand** asks for a fingerprint or face. The admin can allow a PIN for someone whose phone has neither.
- **The first automatic arrival of the day** has to be confirmed with a fingerprint or face within 30 minutes. After that the admin approves or rejects it. It counts unless it's rejected.

### Counting the day

The day's total is the **last punch-out minus the first punch-in**. Breaks are not deducted.

| Day | Rule |
|---|---|
| Full day | 9 hours or more (the admin can change this) |
| Half day | Less than a full day |
| Incomplete | Punched in, but never punched out |
| Work from home | Asked for by the employee and approved by the admin; overrides punches for that day |
| Absent | A working day with no punches |

### Architecture

```mermaid
flowchart LR
  A[PunchIn app<br>React Native, Expo] -->|login session| S[(Supabase<br>Postgres and Auth)]
  G[Android geofencing<br>Google Play services] -->|arrive or leave| Q[Offline queue<br>WorkManager]
  Q -->|phone's auto key| S
```

Automatic punches are sent by native Kotlin code, which is why they work while the app is closed.

## Set it up

You need:

- [Node.js](https://nodejs.org) 24 (or 22.13 and later)
- A [Supabase](https://supabase.com) account
- To build the APK: Java 17 or later and the [Android SDK](https://developer.android.com/studio)
- An Android phone (7.0 or later) with Google Play services

### 1. Get the code

```bash
git clone https://github.com/galahad-arpit03/PunchIn.git
cd PunchIn
npm install
```

### 2. Create the database

Create a project in the [Supabase dashboard](https://supabase.com/dashboard), then run the following. The project ref is the 20-letter ID in your project's URL.

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --remote
```

This creates every table, access rule and function from [`supabase/migrations`](supabase/migrations).

In the dashboard's **Authentication** settings, keep the **Email** provider on and turn **Confirm email** off. The app has no email confirmation step yet, and Supabase's built-in email service allows only a few messages an hour.

### 3. Add your project's settings

```bash
cp .env.example .env
```

Fill in the project URL and the **publishable** key from the dashboard. These are built into the app, so never put a secret or `service_role` key there.

### 4. Build and install the app

Set `ANDROID_HOME` to your Android SDK folder, then:

```bash
npx expo prebuild -p android
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
```

The APK is at `android/app/build/outputs/apk/release/app-release.apk`. Copy it to a phone and open it, or run `adb install` with its path.

The APK contains your project's URL and publishable key, so everyone who installs it uses your database.

### 5. Sign your releases

Without a key of your own, the build is signed with a public debug key. That's fine for trying it out, but not for giving the app to people. Create a keystore outside this folder:

```bash
keytool -genkeypair -keystore ~/punchin-release.jks -alias punchin -keyalg RSA -keysize 2048 -validity 10000
```

Then add it to `~/.gradle/gradle.properties`, using the full path:

```properties
PUNCHIN_STORE_FILE=/full/path/to/punchin-release.jks
PUNCHIN_STORE_PASSWORD=your-password
PUNCHIN_KEY_ALIAS=punchin
PUNCHIN_KEY_PASSWORD=your-password
```

Back up the keystore and password. Updates must be signed with the same key, or everyone has to uninstall the app first. Raise `versionCode` in `app.json` for each release.

When you publish a release on GitHub, attach the APK twice: once as `PunchIn-<version>.apk`, and once as `PunchIn.apk`. The download links in this README and on the website point to `releases/latest/download/PunchIn.apk`, so they always give the newest release, but only if that file is attached to it.

### Updating an existing installation

Migration `20261214120000` ties punching to one registered phone, and apps built before it can't punch afterwards. Build and hand out the new app first, then run `npx supabase db push --remote` when nobody is punching. Everyone has to install the update and tap **Set up this phone** once. Attendance already recorded, and work from home days already marked, stay as they are.

## Using the app

### Admin

1. Choose **Set up a new company** and create your account.
2. Open **Settings → Office location**. Enter the coordinates, or stand in the office and tap **Use my current location**.
3. Check the full-day hours and weekly days off under **Settings → Attendance rules**.
4. Share the company code from **Settings**, then approve people under **Requests** as they join.

### Employee

1. Choose **Join with a company code** and wait for the admin to approve you.
2. On the **Today** screen, tap **Set up this phone**. The phone needs a fingerprint or face unlock that Android rates as strong.
3. Open **Profile → Automatic punching** and allow:
   - **Location, all the time**, so the phone can notice you arriving and leaving
   - **Unrestricted battery**, so Android doesn't put the app to sleep
   - **Notifications**, to be told when to confirm your arrival
4. On Xiaomi, Oppo, Vivo, Realme and OnePlus phones, also turn on **Autostart** for PunchIn in the phone's settings.

## Privacy and security

- **Location isn't tracked.** A position is sent only with a punch. The server uses it to work out the distance to the office, then stores that distance and the GPS accuracy, not the coordinates.
- **Each company is separate.** Employees can read only their own attendance; admins can read only their own company. Postgres row level security enforces this.
- **The app can't write to tables directly.** Every change goes through a database function that checks who is asking.
- **The server checks every punch:** the distance, the GPS accuracy, and whether Android marked the location as fake. It also sets the time, so changing the phone's clock doesn't help with a manual punch.
- **Each phone has two keys, and the server stores only their hashes.** One works in the background and can only send automatic punches. The other is needed to punch by hand or confirm an arrival; Android releases it after a fingerprint or face check, and destroys it when a new fingerprint is added.
- **Logging out doesn't unregister a phone.** Otherwise it would be a way around the admin's approval.

The fingerprint check happens on the phone, so the server can't prove it took place. A determined person with a modified phone can still skip it or fake a location, and someone can hand over their phone after confirming their arrival. Treat PunchIn as a record-keeping tool rather than proof. Continuous background location is sensitive, and workplace monitoring laws differ between countries: tell employees what is recorded, and check what applies to you.

Anyone who has your APK can create an account and their own separate company in your Supabase project. They can't see your company's data.

## Limitations

- Android only. The app is built with React Native, but automatic punching needs separate native work for iOS.
- One office and one admin per company.
- The time zone is `Asia/Kolkata` by default, and there is no setting for it in the app. To change it, edit `time_zone` in the `companies` table. The app shows times in the phone's own time zone, so the two should match.
- No night shifts: a day ends at midnight.
- Android may report an arrival or departure a few minutes late. Some manufacturers' battery savers can block it altogether.
- Forgotten passwords can't be reset from the app yet.
- A punch that stays offline for more than 12 hours is refused, and needs a correction request.

## Troubleshooting

| Problem | What to try |
|---|---|
| Automatic punches don't happen | Open **Profile → Automatic punching** and complete every step. Check Autostart on the phone brands listed above. If you force-stopped the app, open it once. |
| "Location is off, or Google location accuracy is off" | Tap **Turn on**. Android needs both to watch the office. |
| Can't punch in at your desk | GPS is weaker indoors. Move near a window, or ask the admin for a larger punch-in area. Less than 100 m is often too small. |
| "This isn't your registered phone" | Tap **Request phone change**, then ask the admin to approve it under **Requests**. |
| "Set up this phone again" | A fingerprint or face was added, so Android erased the key. Tap **Set up again** and ask the admin to approve it. |
| "Too many tries" when signing up | Turn **Confirm email** off in Supabase. |
| The app stopped connecting | Free Supabase projects are paused after a period without use. Resume yours from the dashboard. |

## Development

```bash
npx expo start
```

Expo Go must match the SDK version in `package.json`. Automatic punching and the fingerprint check need the built app.

### Project layout

| Path | Contents |
|---|---|
| `src/app` | Screens, using Expo Router |
| `src/components` | Shared interface components |
| `src/lib/attendance.ts` | Attendance, distance and punching rules |
| `src/lib/phone.ts` | This phone's keys and the fingerprint check |
| `src/lib/autopunch.ts` | Automatic punching setup |
| `src/data/store.tsx` | Loads data from Supabase and sends changes |
| `modules/punchin-geofence` | Kotlin module: geofences, offline queue and restart handling |
| `plugins/with-release-signing.js` | Release signing |
| `supabase/migrations` | Tables, access rules and functions |
| `tests` | Rule tests and database security tests |

The `android` folder is generated by `expo prebuild`, so don't edit it by hand.

### Checks

```bash
npm run typecheck
npm run lint
npm test
```

The database tests run against a local copy of Supabase and need Docker:

```bash
npx supabase start
npm run test:db
```

## Contributing

Issues and pull requests are welcome. Before opening a pull request, run the checks above. If you change the database, add a new migration rather than editing an existing one, and add a test for any new access rule.

Useful places to start: CSV export, password reset, several offices or admins per company, a time zone setting, and iOS support.

Please don't post security problems with working details in a public issue. Open an issue asking for a private contact instead.

## License

[MIT](LICENSE)
