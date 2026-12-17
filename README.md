# Midnight Post

A cozy night-in sanctuary for private love letters, **Open When** envelopes, and a shared photo scrapbook—protected by an editable shared secret passcode and equipped with both **Web Push** and **Email** notifications.

## Features
- **Always-Available Letters Archive**: Every posted letter stays permanently readable, searchable, and cached offline via the PWA service worker.
- **Open When Mood Shelf**: Seal letters behind wax envelopes until the right moment; once opened, they remain unlocked forever.
- **Shared Photo Scrapbook**: Upload and revisit favorite memories with captions and dates.
- **Editable Shared Passcode & Writer PIN**: Separate reader unlock and protected Writer Desk where you can change passcodes anytime.
- **Email & Push Notifications**: Native browser/mobile Web Push (VAPID) plus email alerts via Gmail SMTP, Brevo, or Resend.

## Hosting Completely Free from GitHub

Because Midnight Post verifies passcodes on the server and dispatches Web Push & Email alerts privately, **GitHub Pages** (static files only) cannot run the backend. Instead, connect your GitHub repo to one of these **$0/month** setups:

1. **Free Persistent Database — Turso (Free Starter Plan)**
   - Create a free SQLite database at [turso.tech](https://turso.tech) and copy `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` into your host's environment variables. This guarantees your posted letters are never wiped on server restarts.
2. **Free Full-Stack Hosting — Render or Koyeb**
   - Connect this GitHub repository as a Node Web Service.
   - Build Command: `npm install && npm run build`
   - Start Command: `npm start`
3. **Free Email Alerts (Pick One)**
   - **Gmail App Password**: Set `GMAIL_USER` and `GMAIL_APP_PASSWORD` (completely free).
   - **Brevo**: Set `BREVO_API_KEY` (300 free emails/day).
   - **Resend**: Set `RESEND_API_KEY` (100 free emails/day).
4. **Recommended Security Env Vars**
   - Set `SESSION_SECRET`, `DEFAULT_SHARED_PASSCODE`, and `DEFAULT_WRITER_PIN`, or update passcodes directly inside **Write → Passcode & Alerts**.
