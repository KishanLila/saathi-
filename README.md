# Saathi

Saathi means companion in Hindi and Gujarati. It is a personal AI assistant for phone and Windows. The website runs on GitHub Pages. Background work runs on GitHub Actions. There is no always-on server, and this setup is meant to stay on free tiers.

The default bot name is **Saathi**. You can rename the bot and upload an icon in Settings. Helpers keep their own names: Nova the robot, Bolt the lion, Mailo the dog, Tika the cat, and Scout the bird. Every helper can do every task. Specialties are personality only. The characters are 3D. Turn on Lite 2D mode in Settings on a low-end phone or a device without WebGL. Model sources and licences are in CREDITS.md.

## What you get

- Chat with Gemini, Groq, a paid cloud model, or a local model
- Voice in and spoken replies, including Talk mode
- English, Hindi, and Gujarati, including Hinglish and Gujlish
- Skills, Library, Routines, Connectors, Parcels, About me, and Settings
- Markets, Deriv read-only view, trains and PNR, notes, study coach, and government services
- WhatsApp reply drafts, bills, price watches, scanner, festivals, and screen helper
- Five roaming 3D helpers in the app, an Android overlay APK, and a Windows desktop app
- One Saathi account across web, Android, and Windows, synced with a passphrase
- Mail summaries, calendar, Drive, web search, weather, parcels, and phone alerts
- Human takeover when a background page asks for a CAPTCHA, login, OTP, or security question

Saathi never sends email by itself. It can create a Gmail draft. You confirm Send in the app.

Saathi never solves or bypasses a CAPTCHA, login, OTP, 2FA, or security question. If a background browser hits one, the job pauses, saves a screenshot, and asks you to finish the check.

## 1. Put the project on GitHub

This project lives at [KishanLila/saathi-](https://github.com/KishanLila/saathi-). The repository name ends with a hyphen.

1. Create a GitHub repository. A **public** repository is the free path for GitHub Pages and GitHub Actions.
2. Upload this project, or push it with git.
3. Do not commit API keys, Gmail passwords, or your About me details.

## 2. Turn on GitHub Pages

1. Open the repository on GitHub.
2. Go to **Settings → Pages**.
3. Set the source to **GitHub Actions**.
4. Open **Actions** and run **Deploy GitHub Pages**, or push to `main`.
5. Open the Pages URL [https://kishanlila.github.io/saathi-/](https://kishanlila.github.io/saathi-/). On Windows, use Chrome or Edge and choose **Install app**.

The site uses hash links such as `#/chat`, so it works on GitHub Pages. The Vite base path, PWA start URL, and scope follow the `saathi-` repository name.

## 3. Create a GitHub token

Background routines, mail checks, parcels, skills sync, and the library need a token that stays in your browser.

1. GitHub → **Settings → Developer settings → Fine-grained tokens**.
2. Limit it to this one repository.
3. Give it **Contents: Read and write** and **Actions: Read and write**.
4. In Saathi, open **Settings** and paste:
   - GitHub username (`KishanLila`)
   - Repository name (`saathi-`)
   - Branch (`main`)
   - Token

Keys stay in this browser. They are not written into the repository.

## 4. Add an AI key

Open **Settings** and pick a provider.

| Provider | Cost | Where to get a key |
| --- | --- | --- |
| Google Gemini | Free tier | [Google AI Studio](https://aistudio.google.com/apikey) |
| Groq | Free tier | [Groq Console](https://console.groq.com/keys) |
| Paid cloud API | Paid | The provider console for the paid cloud key |
| Local | Free | Download a model in the browser, or use Ollama / LM Studio |
| Demo | Free | No key. Replies stay on the device |

For background routines, also add repository secrets under **Settings → Secrets and variables → Actions**:

- `GEMINI_API_KEY` or `GROQ_API_KEY` or `XAI_API_KEY`
- Optional: `RESULTS_PASSPHRASE` if you want results and About me encrypted

Use the same passphrase in the Saathi Settings screen.

## 5. Local AI

In Settings, choose **Local / downloaded AI**.

- **WebGPU / WebLLM**: best quality in the browser. The page shows download size and progress.
- **CPU / WASM**: works without WebGPU. These small models are mostly English.
- **Ollama** or **LM Studio**: paste the local OpenAI-compatible URL.

Qwen models handle Hindi and Gujarati better than Llama, Phi, or SmolLM.

If the browser cannot call Ollama, start Ollama with:

```bash
OLLAMA_ORIGINS=* ollama serve
```

On Windows, set the user environment variable `OLLAMA_ORIGINS` to `*` and restart Ollama.

## 6. Connectors

Open **Connectors** and turn on what you want.

- Weather uses Open-Meteo, with wttr.in as a fallback. No key.
- Web search uses Tavily. You can leave the key empty for keyless search, or paste a free Tavily key.
- RSS reads the feeds you list.
- GitHub uses the token from Settings.
- Gmail, Calendar, and Drive share one Google setup.
- Phone alerts use an ntfy topic and/or a Telegram bot.
- Parcels can use an optional AfterShip or 17TRACK key in the browser. Without a key, checks run on GitHub Actions.
- Market watcher, Deriv, trains, notes, study, government services, bills, prices, WhatsApp, scanner, festivals, and screen helper can each be turned off.

### Google

1. Create a Google Cloud project.
2. Enable the Gmail API, Google Calendar API, and Google Drive API.
3. Create an OAuth client ID of type **Web application**.
4. Add your GitHub Pages URL as an authorised JavaScript origin.
5. Paste the client ID in Connectors and tap **Connect Google**.

For background mail on Actions, Gmail IMAP is simpler:

1. Turn on 2-Step Verification for the Google account.
2. Create an App Password.
3. Add secrets `GMAIL_ADDRESS` and `GMAIL_APP_PASSWORD`.

Saathi reads and summarises mail. It does not send mail unless you confirm a draft.

## 7. About me and memory

Open **About me**.

- Add name, language, city, time zone, work, family, likes, addresses, writing style, and any other key/value details.
- Mark each detail **Share with AI**, **Background jobs only**, or **Never share with AI**.
- When the bot notices a lasting fact, it asks **Remember this?** Approve, edit, or reject it.
- You can edit or delete memories later.

About me stays in this browser by default. To let background jobs use it:

1. Set **Results passphrase** in Settings.
2. On About me, tap **Sync encrypted copy**.

The repo file `routines/profile.json` is encrypted. Saathi will not load or write personal details to a public repository in plain text. If there is no passphrase, background jobs skip the profile.

## 8. Skills

Open **Skills**.

A skill has a name, a when-to-use description, and markdown instructions. Optional files or scripts can be attached from the Library.

The assistant sees the list of enabled skills. It loads the full instructions only when a skill is relevant.

Starter skills include mail, parcels, research, calendar, WhatsApp, translation, bills, morning brief, price watch, scanner, festivals, screen helper, markets, Deriv, trains, notes, study, and government services.

Skills live in `skills/<slug>/SKILL.md`, so GitHub Actions can use them too. Use Import and Export to move a skill as a file. Add a GitHub token if you want edits saved back to the repo.

## 9. Library

Open **Library** for uploads, chat attachments, voice notes, and background job files.

- Folders, search, preview, download, share, and delete
- Small files can be stored in the repo under `library/`
- Larger files can go to the GitHub Release tagged `library`
- Files are cached in the browser
- Attach a library file to a chat or a skill

## 10. Routines

Open **Routines**.

You can turn on a ready-made template in one tap, accept a suggestion, or write your own routine. Each routine can be enabled, edited, run now, or deleted. Times are India time (IST). The screen shows the next run, last status, and recent history.

Mail checks and parcel checks appear in the same list. A new parcel can suggest a check every 3 hours until delivery. After delivery, that watch can stop.

Activity, job history, and security checks are linked from Routines.

## 11. Parcels

Open **Parcels** and add a tracking number, or let Saathi pick numbers out of shipping email.

Supported carriers include India Post, Delhivery, Blue Dart, DTDC, Ekart, Xpressbees, Shadowfax, Ecom Express, Amazon, Flipkart-style shipments, FedEx, UPS, and DHL.

Status changes can pop the active helper and a phone notification.

## 12. Security checks

If a background page shows a CAPTCHA, login, OTP, or security question:

1. The job pauses.
2. Saathi saves a screenshot.
3. The helper and your phone notification ask you to take over.
4. Open **Activity**, look at the screenshot, type the answer, and resume.

Do not ask Saathi to bypass those checks.

## 13. Themes and layout

On a computer, the left sidebar lists bots and the chat history. Each bot has its own chats, persona, and memory notes. Chat history has New chat, search, pinned chats, optional folders, and groups for Today, Yesterday, Previous 7 days, and Older. Each chat can be renamed, pinned, moved to a folder, archived, deleted, or marked Don't remember this chat. On a phone the same sidebar, with bots and chat history, slides in from the left with the hamburger or a swipe. Chats, including pin, folder, archive, and Don't remember, sync with the Saathi account. Right-click a bot to pin, mark unread, hide, or delete it. Hidden bots stay in **Hidden Bots**. The account name at the bottom opens Settings. **Connect apps** opens Plugins.

Settings is a dialog with General, Account, Usage, Bot, Permissions, and Vault. Open a bot's name to see Details: Overview, Routines, Media, Computer, and Members.

On a phone, the home screen is the chat list. Search, New Bot, and a long press for Pin, Hide, Rename, and Delete. Settings follows the phone list: Account, Usage, Notifications, Appearance, Language, Connect apps, Permissions, Time zone, Manage devices, Import memory, Vault, Bot's computer, Help, and Legal.

In Settings you can choose Dark, Light, AMOLED black, Midnight blue, Sunset, Forest, or Follow system. You can also pick an accent colour. Helper faces keep a dark outline so they stay readable on every theme.

The PWA can still be installed from Edge or Chrome as a lighter option.

## 13a. Memory

Open **Settings → Bot → Personalization**, a bot's Overview, or About me.

- Add, edit, search, pin, categorise, and delete memories.
- Shared memories are used by every bot, chat, routine, and background job. Tick **Only this bot** to keep one local.
- Type or say `remember ...`, `yaad rakhna`, `yaad rakh`, `याद रखना`, `याद रखो`, `યાદ રાખજે`, or `yaad rakhje`. Saathi saves the fact at once and shows a **Saved to memory** chip. Tap the chip to edit or undo.
- `forget ...` removes a matching memory.
- When the list is long, only relevant memories go into the prompt. Saathi uses keyword match and a small local embedding, or the selected provider's embedding when that is available.
- Past chats get a short summary. The bot can call **search past chats**. Turn **Recall past chats** off in Settings, or tick **Don't remember this chat** on one conversation.

Memories and chat summaries sync with the same encrypted account files as the rest of Saathi.

## 13b. Saathi account and sync

One account is your GitHub repository plus a sync passphrase.

1. On first launch, paste a fine-grained GitHub token, the username, the repository, and the passphrase.
2. Saathi writes end-to-end encrypted files under `sync/` in the repo. The key is derived from the passphrase with PBKDF2. A public repo does not get plain bots, chats, settings, routines copies, skills, About me, library index, vault, memories, or chat summaries.
3. Sync runs after changes and on a timer. If two devices edit the same item, the newer write wins.
4. **Settings → Account** shows linked devices and **Sign out of this device**.
5. **Link another device** makes a QR payload of the encrypted GitHub setup. The other device scans or pastes it and still types the passphrase separately.

GitHub device-flow sign-in needs a registered OAuth app and a server for the browser, so Saathi uses the token paste instead.

You can also choose **Use this device without sync**.

## 13c. Windows desktop app

The Windows app is built with Tauri. GitHub Actions on `windows-latest` builds an `.msi` and an NSIS `.exe` and attaches them to the same `saathi-latest` Release as the APK.

1. Open the repository **Releases** and download the Saathi Windows installer.
2. The installer is unsigned. If SmartScreen appears, choose **More info**, then **Run anyway**.
3. The app adds a system tray icon, a **Start when Windows logs in** toggle, and **Ctrl+Shift+Space** to open quick chat.
4. Native notifications appear for routine and job results.
5. The five characters can roam on the Windows desktop over other apps. The overlay is transparent and always on top. Clicks pass through except on a character. Tap a character for the same menu, screen helper, and voice.
6. Screen helper asks you to share a screen before it captures.
7. Local Ollama or LM Studio on the PC can be used from Settings. Allow the local URL if the browser or app asks.

To build locally on Windows with Rust and Node installed:

```bash
npm ci
npm run build
npx tauri build
```

## 14. Android APK and overlay helpers

The website cannot draw helpers on top of other apps. Install the Android APK for that.

1. Open **Actions → Android APK**, or push to `main`.
2. Download `app-debug.apk` from the workflow artifact or the `saathi-latest` Release.
3. On the phone, allow install from this source.
4. Open Saathi → Settings → Phone overlay.
5. Grant **Display over other apps**, notifications, and microphone if you want voice.

The overlay keeps a quiet persistent notification. Helpers pause when the screen is off. Tap a helper for quick chat, voice, or the full app. Routine, mail, parcel, and job results can pop up from GitHub polling or ntfy.

The debug APK is for sideloading. It is not a Play Store build.

## 15. Optional self-hosted Windows runner

If you want background jobs to run on your own Windows PC:

1. In the GitHub repository, open **Settings → Actions → Runners**.
2. Add a self-hosted Windows runner and follow GitHub’s install commands.
3. In `.github/workflows/worker.yml` and `mail.yml`, change `runs-on: ubuntu-latest` to `runs-on: self-hosted`.

Keep the PC awake while jobs run.

## 16. Notifications

- **ntfy**: install the ntfy app, pick a hard-to-guess topic, and paste it in Connectors. Add the same topic as the `NTFY_TOPIC` secret for background alerts.
- **Telegram**: create a bot with BotFather, send it a message, and paste the bot token and chat id.

## 17. Markets and Deriv

Open **More → Markets**.

- Add NSE or BSE stocks, crypto ids such as `bitcoin`, or forex pairs such as `USD/INR`.
- Set a price level or a percent move. Crypto uses CoinGecko. Forex uses Frankfurter. NSE/BSE quotes are fetched by GitHub Actions because the free stock source blocks browser calls.
- This is not investment advice.

For Deriv, open **Connectors** and paste **your own** app id and API token. A read-only token is recommended. Saathi opens `wss://ws.derivws.com/websockets/v3?app_id=...` and reads balance, open contracts, and the profit table. It alerts when a contract closes. It never places or sells a trade. The token stays in this browser and is sent only to Deriv. For background close alerts, add `DERIV_API_TOKEN` and `DERIV_APP_ID` as Actions secrets. Do not commit them.

Deriv contracts can lose the full stake.

## 18. Train and PNR

Open **More → Trains**. Save a 10-digit PNR, train number, and journey date. Background checks use the official Indian Railways enquiry pages. If a CAPTCHA appears, the job pauses and asks you. A waitlisted PNR can be checked every few hours until confirmation or chart preparation, then the watch stops after the journey date. Saathi can also alert on the journey day.

## 19. Notes, reminders, and health

Open **More → Notes**. Save quick notes and to-dos with due times. Voice or typed lines such as “remind me to call Ravi at 6”, Hindi, or Gujarati create a local notification. The Android APK uses a native alarm. The website uses a browser notification while it can. Health nudges for water, medicine, walking, and sleep can be snoozed. A weekly check-in summarises the week.

## 20. Study coach

Open **More → Study**. Add topics, take a daily lesson and quiz in your language, review due cards, and keep a streak.

## 21. Government services

Open **More → Govt**. Saathi shows document checklists and form-field help for Aadhaar, PAN, passport, driving licence, voter ID, ration card, GST, and ITR. It always links official `.gov.in` sites and warns about scam pages. Save a reference number to track status. Background checks use official pages. CAPTCHA and OTP stay with you.

## 22. Bills, prices, WhatsApp, scanner, festivals, screen

- **Bills**: Gmail IMAP checks can add electricity, recharge, card, broadband, insurance, and EMI bills. Reminders go 3 days and 1 day before the due date. Mark a bill paid yourself.
- **Prices**: paste an Amazon.in, Flipkart, or other product link and a target price. Actions checks the page and pauses on CAPTCHA.
- **WhatsApp**: share text or a screenshot into the APK, or paste it. Saathi drafts 2 or 3 replies. Copy one or open WhatsApp. Nothing is sent automatically.
- **Scan**: photograph or upload a document. OCR reads English, Hindi, and Gujarati. Aadhaar and PAN scans need your passphrase and are stored encrypted.
- **Occasions**: save birthdays in About me / Occasions. Festival dates are built in. Reminders go the day before, with greeting drafts in three languages.
- **Screen**: the APK asks for Android screen-capture permission each session. The website cannot read other apps.

The morning brief template is off until you enable it. Default time is 8:00 IST.

## Privacy

- API keys stay in the browser.
- About me, memories, and chat summaries stay in the browser unless you sync an encrypted copy with a passphrase.
- Account sync files in `sync/` are encrypted with the passphrase.
- Do not put personal details, App Passwords, or tokens into a public repository.
- Results can be encrypted with the same passphrase.
- Deriv tokens and app ids stay in Connectors or Actions secrets. They are not written into the repository.
- Screen capture happens only after you grant the Android prompt for that session.

## Develop

```bash
npm ci
npm test
npm run build
npm run preview
```

`npm run lint:workflows` checks the GitHub Actions files.
