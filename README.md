# Midnight Post

A cozy night-in sanctuary for private love letters, **Open When** envelopes, and a shared photo scrapbook—hosted **100% free on GitHub Pages** with your letters stored privately in your own **Google Doc** (never checked into GitHub).

## 100% Free & Private Setup (No Credit Card Required)

1. **Deploy the Free Google Apps Script Bridge**
   - Go to [script.google.com](https://script.google.com) and create a new project.
   - Replace the editor contents with `google-apps-script/Code.gs` from this repo (`DRIVE_FOLDER_ID` is already set to your private Google Drive folder, and it automatically creates `Midnight Post — Letters`, `midnight-post-vault.json`, and a `Photos/` subfolder inside that folder).
   - Click **Deploy → New deployment → Web app**:
     - Execute as: **Me**
     - Who has access: **Anyone** *(all letters, photos, and settings remain private in your Drive behind your hashed shared passcode & Writer PIN)*.
   - Authorize Google Docs, Google Drive, and Gmail (`MailApp`) when prompted, and copy the resulting Web App URL ending in `/exec`.

3. **Publish Free on GitHub Pages**
   - Push this repository to GitHub.
   - In your GitHub repo go to **Settings → Secrets and variables → Actions → Variables** and create a variable named `VITE_APPS_SCRIPT_URL` with your `/exec` URL.
   - Go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
   - Every push to `main` automatically builds and publishes your site free at `https://<your-username>.github.io/<repo-name>/`.

4. **First-Time Unlock**
   - Open your live site with starter shared passcode `starlight` and Writer PIN `2468`, then update both passcodes and add his email address under **Write → Passcode & Alerts**.
