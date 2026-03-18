# Evite App

Event invitation app with backend, email invites, and RSVP tracking.

## Setup

```bash
npm install
npm start
```

The app runs at **http://localhost:8888**.

> If port 8888 is in use (e.g. by the previous Python server), stop that process first, or set `PORT=3000 npm start` to use a different port.

## How to test

### 1. Create an event (as host)

1. Go to http://localhost:8888
2. Fill in event details (title, host, location, message)
3. Click **Create event**
4. You’ll be redirected to `/events/:id` — your event is saved

### 2. Add guests and send invites

1. Open the **Guests** tab
2. Add guests by email (e.g. `alice@test.com`, `bob@test.com`)
3. Open the **Share** tab
4. Enter emails and click **Send invitations**, or use **Copy link** to share manually

**Email (testing):** By default the app uses [Ethereal](https://ethereal.email), a test SMTP service. After sending, the terminal prints Ethereal login details and a preview URL for each sent email.

## Sending real emails with Gmail (optional)

To send real invite emails, configure Gmail SMTP credentials via environment variables:

```bash
export GMAIL_USER="yourgmailaddress@gmail.com"
export GMAIL_PASS="your-gmail-app-password"
export GMAIL_FROM="Your Name <yourgmailaddress@gmail.com>" # optional
```

Then restart the backend (`npm start`). When `GMAIL_USER` and `GMAIL_PASS` are set, the app will send via Gmail instead of Ethereal.

### 3. Act as a guest

**Option A – Email link:** Use the preview link shown in the terminal after sending invites. That shows the exact email guests receive, including the invite URL with their personal token.

**Option B – Copy link + token:** In the Share tab, after adding guests, copy the general link (e.g. `http://localhost:8888/e/abc123`). For a personalized RSVP, append `?token=xxx` — the token is generated when you add the guest. You can get it from the API or by inspecting the sent email.

**Option C – Social share:** Use the Facebook, Twitter, WhatsApp, or iMessage buttons to share the general link. Anyone with the link can view the invitation; to RSVP they need their personal link (from email).

### 4. RSVP

1. Open the invite link (with `?token=xxx` if you have it)
2. Click **Yes, I'll be there!**, **Maybe**, or **Regretfully decline**
3. The host’s **Guests** tab updates with the new RSVP status

## API

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/events | Create event |
| GET | /api/events/:id | Get event (public) |
| PATCH | /api/events/:id | Update event |
| POST | /api/events/:id/guests | Add guests |
| POST | /api/events/:id/rsvp | Guest RSVP |
| POST | /api/events/:id/send-invites | Send invite emails |

## Data

- **Local (no database):** Events and guest emails are stored in `data/events.json`.
- **With PostgreSQL:** Set `DATABASE_URL` (e.g. on Railway when you add a Postgres service). The app will create `events` and `guests` tables and store everything there. Guest emails and RSVPs persist across deploys.
