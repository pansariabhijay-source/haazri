# Haazri · हाज़िरी — *bolo, aur saboot ban jaaye*

**Voice-first proof of work for India's daily-wage construction workers.**
A mason who can barely read speaks for 15 seconds after work. Haazri turns it into a verified work record. Co-workers who logged the same site confirm each other. The record becomes proof of unpaid wages and the **90-day work certificate** that welfare boards require for registration.

**Demo video (2:55):** https://youtu.be/YxGuOcyC2Zg

**Live demo:** https://haazri-mauve.vercel.app (a shared demo that resets when idle; *Helper desk → Reset demo data* replays 89 → 90)

> Theme: **Livelihoods and small business** · Wispr × Scaler "Build for Bharat", Round 2

---

## Run it: one command, no keys

```bash
git clone https://github.com/pansariabhijay-source/haazri.git
cd haazri
docker compose up
```

Open **http://localhost:3000** in Chrome (desktop or Android) and allow the microphone when asked.
You don't need a `.env` file or any API key. Speech uses the browser's built-in recognition and Hindi voice, and understanding runs on Haazri's offline rules engine.

Optional hosting: [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/pansariabhijay-source/haazri). It uses `render.yaml` and the same Dockerfile on the free plan. The free plan sleeps when idle, so the first load takes about a minute.

The live demo runs on Vercel as a container image (`Dockerfile.vercel` and `vercel.json`, Mumbai region). Vercel containers are stateless, so the database lives in `/tmp` there and each fresh instance re-seeds the demo story.

## Try the core flow in 60 seconds

The demo story: **Ramesh**, a mason from Siwan, Bihar, has **89 verified days**. His co-workers Suresh and Mohan have already logged today at Gupta ji's Sector 62 site.

1. Tap the green 🎙️ and say:
   **"Aaj Gupta ji ki Sector 62 wali site pe shuttering kiya, 8 ghante. 700 tay hua tha, 400 mile."**
2. Haazri fills the entry card live and reads it back in Hindi: *"Sun lijiye: aaj, 28 November. Gupta ji, Sector 62. Shuttering, aath ghante. Tay 700, mila 400, baaki 300. Sahi hai?"* Say **"haan"**.
3. The day turns **Pakka** because two co-workers logged the same site, contractor and date. Haazri says *"Gupta ji pe kul ₹1,750 baaki, paanch din ka"*. The ring moves from **89 to 90**, and Haazri offers the certificate. Say **"haan"** again.
4. The certificate opens, ready to print or send on WhatsApp. **Officer view** shows what a welfare-board officer sees at the verification link.

**Don't speak Hindi?** The **reviewer console** on the right (🧪 on mobile) has one-click sample utterances. They go through exactly the same pipeline as speech: Hinglish, Devanagari, Bhojpuri, English, a correction, a misheard amount, a near-miss name, missing details, dues, complaint, certificate, and two jobs in one sentence. You can also switch the speech language to English (en-IN).
The **Helper desk** (`/helper`) has a *Reset demo data* button to replay the 89 → 90 moment.

## What the prototype does (all of it runs in this repo)

| Step | What happens | Where |
|---|---|---|
| 1. Speak | Tap once and talk. Haazri ends the turn after ~1.7 s of quiet. Browser Web Speech (`hi-IN`/`en-IN`), or Sarvam Saaras v4 if a key is set | `public/js/voice.js` |
| 2. Understand | Rules engine: Devanagari↔Hinglish normalisation, Hindi number words, dates, sites, contractors, work types, wages. Each field gets a confidence. ~1 ms, offline | `server/understand/*` |
| 3. Ask only what's missing | One short question per missing field, at most twice, then keypad | `public/js/convo.js` |
| 4. Double-check the unusual | "₹7,000 या ₹700?", "Gupta ji ya Gupt ji?", hours > 14, paid > agreed, future dates | `convo.js · issue()` |
| 5. Read back, then "haan" | Slow Hindi read-back. **Nothing is saved without a yes.** "Nahi, chhe sau tay tha" changes only that field | `say.js · readback()` |
| 6. Verify by co-workers | A day is **Pakka** when the contractor says "haan", or **2+ other workers** logged the same contractor + site + date. Otherwise **Kaccha**; **Vivaad** if the contractor says no; **Adhoora** if incomplete | `server/records.js · recomputeGroup()` |
| 7. Dues | Running total per contractor, by voice: "Gupta ji pe kitna baaki hai?" | `/hisaab` |
| 8. 90-day certificate | Self-certification listing every date, site, employer and who verified it, in the format the Labour Ministry's 2018 Model Welfare Scheme lets boards accept | `/certificate` |
| 9. Officer verification | Verification page with per-day evidence and a hash-chain integrity check | `/verify/:code` |
| 10. Complaint | "Shikayat karo" gives a letter to the Labour Officer with day-by-day unpaid wages and corroborators | `/shikayat` |
| 11. Contractor "haan" (optional) | The worker can send a one-tap/one-word confirmation link; it's never required | `/confirm/:token` |
| 12. Helper desk | NGO/union volunteer fixes incomplete entries, sees disputes, gets **fraud flags** (closed circles of mutual vouching), audits the chain | `/helper` |

## Built for messy, real speech

- **Mixed scripts and languages.** Chrome's Hindi recogniser returns Devanagari, people type Hinglish, and English words appear in both. Everything is transliterated to one canonical form, so `घंटे`, `ghante` and `hours` all mean hours.
- **Hindi numbers**, irregular from 1 to 99: `saat sau` 700 · `saadhe saat sau` 750 · `dedh hazaar` 1500 · `satrah sau pachaas` 1750 · `paune aath` 7.75 · colloquial `saat pachaas` 750 · `seven fifty` 750. Context decides whether "do" means 2 or "give", and whether "saath" means 60 or "with".
- **Regional forms:** Bhojpuri `kailin`, `milal`, `tay bhail rahe`, `aaju`; Maithili `bhetal`, `kelaun`.
- **Dates and times:** aaj / kal / parson, *pichhle somvaar*, *24 tarikh*, *8 baje se 6 baje tak* = 10 hours, overtime added.
- **Corrections and self-repair:** "700… nahi, 750" keeps the last value. "Nahi, chhe sau tay tha" during read-back changes one field.
- **Noise, silence, no mic:**
  - Noise: re-prompt, then one field per question, then the keypad.
  - Silence: "Kya aap sun rahe hain?", then the half-finished entry is kept and offered back next time.
  - Blocked microphone: keypad plus typing.
  - Offline: saved on the phone and sent when the connection returns.
  - You can tap the mic to talk over Haazri.
- **Two jobs in one sentence** ("…phir Sharma ji ki site pe…") become two entries.
- **Same day twice:** "Is din ki haazri pehle se lagi hai. Badalni hai?"

There are **35 automated tests** (`npm test`): 28 for the understanding engine, covering about 50 real utterances in Hinglish, Devanagari, Bhojpuri, Maithili and English, and 7 end-to-end API tests.

## Environment variables

All optional. Without them the app starts, shows its main screen and the whole voice flow works. Features that need a key report **"key not set"** and fall back.

| Variable | Default | What it does |
|---|---|---|
| `SARVAM_API_KEY` | *(not set)* | Sarvam AI speech-to-text (Saaras v4, with this worker's contractor/site names as `keyterms`) and Hindi text-to-speech (Bulbul v3). Without it: browser Web Speech + the browser's Hindi voice |
| `SARVAM_TTS_SPEAKER` | `shubh` | Bulbul v3 voice |
| `ANTHROPIC_API_KEY` | *(not set)* | When the rules engine is unsure (missing fields, low confidence, odd amounts), Claude re-reads the sentence with structured JSON output and fills only the gaps. Without it: rules engine only |
| `HAAZRI_LLM_MODEL` | `claude-opus-5-5` | Model for that fallback |
| `DEMO_MODE` | `on` | Re-creates the demo story relative to today on each new day. `off` keeps your data |
| `PORT` | `3000` | HTTP port inside the container (compose maps `3000:3000`) |

Copy `.env.example` to `.env` to set any of them. `docker compose up` reads it automatically and never requires it.

## Architecture

```
Browser (phone)                         Node 24 server (one container, port 3000)            Storage
────────────────                        ──────────────────────────────────────────            ───────────────────────────
Web Speech API (hi-IN) ─┐               POST /api/understand                                  SQLite (node:sqlite, built in)
  or MediaRecorder ─────┼─ text ───▶      rules engine (normalise → numbers → dates →        ├ workers, contractors, sites
     → /api/stt (Sarvam)┘                 entities → wages → confidence, ~1 ms)               ├ logs + status
                                          └─ unsure? → Claude (optional, JSON schema)         └ events: append-only,
Conversation state machine  ◀── slots ──  POST /api/logs → co-worker verification engine         SHA-256 hash chain
  ask / check / read back / "haan"        GET /api/certificate · /api/verify · /api/complaint
speechSynthesis (Hindi) or /api/tts ◀──── Sarvam Bulbul (optional, cached)
```

```
server/
  index.js            HTTP server + API (no framework)
  understand/         normalize · numbers · dates · lexicon · parse (rules) · llm (optional fallback)
  records.js          verification engine, dues, certificate, complaint, fraud flags
  db.js               SQLite schema + hash-chained event log
  seed.js             demo story, generated relative to today
  services/sarvam.js  optional speech APIs
shared/hindi.js       Hindi number words, dates, statuses (used by server and browser)
public/               the app: vanilla JS modules, no build step
test/                 35 tests: understanding + end-to-end API
```

Why so few dependencies: one optional SDK, SQLite built into Node, and no front-end build. That leaves very little that can break on `docker compose up`.

## What Haazri depends on, and what happens if it fails

| Dependency | Used for | If it gets costly or stops |
|---|---|---|
| Browser Web Speech (Google / Apple, free) | Speech-to-text with no key | Switch to Sarvam with one env var, or use keypad and typing (built in) |
| Sarvam Saaras v4 / Bulbul v3 (optional) | Better Indian-language STT and a natural Hindi voice | Falls back to the browser automatically: read-back audio on the same request, speech-to-text from the next turn |
| Claude (optional) | Re-reading sentences the rules engine is unsure of | Rules engine runs alone. The LLM is only called when needed |
| SQLite + hash chain | Records, verification, audit | Local file. Nothing external |

## Honest scope

**Built and working here:** everything in the table above.
**Not built yet (roadmap):** missed-call → IVR callback for feature phones (the deck describes it as the production channel), voiceprint matching, geo-checks, direct submission to welfare-board portals, more languages beyond Hindi/Hinglish/Bhojpuri/English.

## Tests

```bash
npm install
npm test        # 35 tests, about 1 s
npm start       # same app without Docker, http://localhost:3000 (Node ≥ 22.13)
```

## How this was built

Requirements and the prompts to the AI coding agent were dictated with **Wispr Flow**. The README and pitch deck were drafted from the same dictated notes.

## Why this matters (sources)

- 5.65 crore construction workers are registered with state welfare boards, and about ₹66,000 crore of welfare cess is unspent (Ministry of Labour, July 2024). Construction employs about 7.5 crore people, about 12% of India's workforce (RBI KLEMS 2022-23 and PLFS 2023-24, cited in Rajya Sabha).
- Registration needs **90 days of building work in the preceding 12 months**, and lapses without it: Code on Social Security, 2020, ss. 106–107, in force since 21 Nov 2025 (earlier BOCW Act 1996, ss. 12, 14).
- The 2018 Model Welfare Scheme lets boards accept self-certification with "full details of the sites, employer and number of days … verifiable at any given time". Indus Action (2025) found labour-chowk workers and migrants are the most excluded, and proposed peer references and a digital work passbook.
- In Delhi, 12.9 lakh of 13.8 lakh registrations had expired by Dec 2024 (board dashboard, via Down To Earth). Only registered workers receive pollution-ban relief: ₹10,000 per worker announced in Dec 2025.

MIT licensed.
