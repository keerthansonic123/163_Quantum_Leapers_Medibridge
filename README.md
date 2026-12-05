# MediBridge

**Healthcare that goes home with the patient.**

MediBridge is a care-continuity platform that connects doctors and patients beyond the clinic visit. It helps patients start treatment, show up for appointments and stay on track, in their own language, on any phone, even with poor connectivity.

Built for **HackBites 4.0** at Global Academy of Technology, Bengaluru. Theme: **I-SHC (Innovations in Sustainable Health and Connectivity)**.

**Team:** Quantum Leapers (Team 163)
**Members:** [Name 1], [Name 2], [Name 3], [Name 4]

**Live demo:** [paste your AI Studio / Cloud Run URL]
**Demo video:** [optional link]

---

## The problem

Many patients delay or avoid treatment. Fear, cost, distance, confusing prescriptions and busy lives lead to missed appointments, skipped doses and follow-ups that never happen, in cities and villages alike. Doctors usually find out only when a manageable condition has already become an emergency.

**How can we make it easy for every patient to start treatment, show up, and stay on track, in their own language and on any phone?**

## Our solution

MediBridge gives doctors and patients two separate logins on one shared record, so that whatever the patient does is instantly visible to the doctor, and whatever the doctor decides reaches the patient in simple words.

### For doctors
- Dashboard focused on what needs attention now: critical patients, missed doses, SOS alerts and today's appointments
- Chronic disease and remote patient tracking: vitals, medication adherence and daily check-ins
- Automatic escalation when doses are missed or readings cross a threshold
- Prescribe medicines, order tests and request supplies
- AI-generated patient history summaries
- Send alerts to patients by WhatsApp or SMS

### For patients
- Simple "Today" view: next medicine, next appointment, daily check-in and an SOS button
- Recovery roadmap with milestones and progress
- Book, reschedule or cancel doctor visits
- Prescription decoder: turns a doctor's note into plain language and a daily medicine schedule
- Pill reminders and daily check-ins
- **Simple view for health numbers:** each parameter keeps its medical name and value, with a colour, icon and plain-language explanation (Normal, Keep an eye on this, Talk to your doctor soon)
- Personal health record vault with sharing controls

### Built to reach everyone
- **Five languages:** English, Hindi, Kannada, Tamil and Telugu, with voice input and read-aloud
- **No app needed for patients:** reminders and alerts through WhatsApp and SMS
- **Works offline:** actions are saved on the device and synced when the connection returns
- **Layout toggle:** Focus view keeps the screen calm; Full view shows everything

## How it works

1. **Connect:** doctor and patient each log in to their own view.
2. **Understand:** AI turns the prescription into plain, spoken language.
3. **Follow:** reminders for visits and doses arrive by app, WhatsApp or SMS.
4. **Respond:** the doctor sees trends and acts before it turns critical.

## Tech stack

- Frontend: React, TypeScript, Tailwind CSS
- Backend: Node.js (server-side runtime from Google AI Studio)
- AI: Google Gemini API (prescription decoding, plain-language explanations, message drafting, summaries)
- Messaging: WhatsApp and SMS through a messaging service layer
- Offline support: Progressive Web App with a local sync queue
- Built with Google AI Studio

## Messaging modes (WhatsApp and SMS)

| Mode | What it does |
|---|---|
| Demo mode (default) | Shows the outgoing message in an in-app preview and saves it to the message log |
| Send from my phone | Opens a prefilled WhatsApp chat or SMS draft that the user sends with one tap |
| Provider mode | Placeholder for WhatsApp Business API / Twilio through a backend endpoint (needs your own keys and approved templates) |

Messages are only sent to users who have given consent.

## Getting started

```bash
git clone https://github.com/keerthansonic123/163_Quantum_Leapers_Medibridge.git
cd 163_Quantum_Leapers_Medibridge
npm install
cp .env.example .env      # then add your own GEMINI_API_KEY
npm run dev
```

**Environment variables**

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Gemini API access (never commit this) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | Optional: real WhatsApp/SMS sending |

## Demo credentials

| Role | Login | Password |
|---|---|---|
| Doctor | [demo doctor login] | [password] |
| Patient | [demo patient login] | [password] |

## Safety and privacy

- AI explains, summarises and reminds. It **never diagnoses**, and the doctor stays in the loop.
- Health status colours are computed from reference ranges, not decided by AI.
- All AI outputs show a disclaimer. Data sharing and messaging are consent-based.
- This is a hackathon prototype using demo data. It is not a medical device.

## What's next

- Connect the real WhatsApp Business API and an SMS provider
- Pilot with village health workers
- Partner with private hospitals
- Secure authentication and a production database

To view the application, use the below link :

[Click here](https://medibridge-163ql.ai.studio)

## Team

163 - Team Quantum Leapers, HackBites 4.0, Global Academy of Technology, Bengaluru.
