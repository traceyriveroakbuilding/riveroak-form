# How to deploy the Riveroak Form
## Total time: about 15 minutes, no coding required

---

## What you need
- A free GitHub account → https://github.com
- A free Render account → https://render.com
- Your work email SMTP settings (see Step 5 below)

---

## Step 1 — Create a GitHub repository

1. Go to https://github.com and sign in (or create a free account).
2. Click the **+** button in the top-right corner → **New repository**.
3. Name it: `riveroak-form`
4. Make sure it's set to **Public**.
5. Click **Create repository**.

---

## Step 2 — Upload the project files

You should have received a ZIP file called `riveroak-form.zip`.

1. Unzip it on your computer — you'll see a folder called `riveroak-form`.
2. On your new GitHub repository page, click **uploading an existing file**.
3. Drag ALL the files and folders from the `riveroak-form` folder into the upload area.
   You should see: `server.js`, `package.json`, `.gitignore`, `DEPLOY_GUIDE.md`, and a folder called `public`.
4. Scroll down and click **Commit changes**.

---

## Step 3 — Deploy on Render

1. Go to https://render.com and sign in (you can sign in with your GitHub account).
2. Click **New** → **Web Service**.
3. Click **Connect** next to your `riveroak-form` repository.
4. Fill in these settings:
   - **Name:** `riveroak-form`
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
5. Click **Create Web Service**.

Render will build and deploy your form. This takes 2–3 minutes.

---

## Step 4 — Add your email settings (Environment Variables)

This is how the form knows which email account to send from.

1. In Render, go to your `riveroak-form` service.
2. Click **Environment** in the left sidebar.
3. Add the following variables (click **Add Environment Variable** for each):

| Key         | Value (example)                  | Notes                          |
|-------------|----------------------------------|--------------------------------|
| SMTP_HOST   | smtp.office365.com               | See common settings below      |
| SMTP_PORT   | 587                              | Usually 587                    |
| SMTP_USER   | you@riveroakbuilding.com         | Your work email address        |
| SMTP_PASS   | your-password                    | Your email password or app password |
| EMAIL_FROM  | you@riveroakbuilding.com         | Same as SMTP_USER usually      |

The recipient (`tracey@riveroakbuilding.com`) is already set in the code.

4. Click **Save Changes** — Render will restart the server automatically.

### Common SMTP settings by provider

| Provider            | SMTP_HOST                  | SMTP_PORT |
|---------------------|----------------------------|-----------|
| Microsoft 365       | smtp.office365.com         | 587       |
| Outlook / Hotmail   | smtp-mail.outlook.com      | 587       |
| Google Workspace    | smtp.gmail.com             | 587       |
| Gmail (personal)    | smtp.gmail.com             | 587       |
| GoDaddy             | smtpout.secureserver.net   | 587       |

> **Gmail / Google Workspace note:** You may need to create an "App Password" instead of using your regular password. Go to your Google Account → Security → 2-Step Verification → App Passwords.

---

## Step 5 — Get your link

Once deployed, Render will show you a URL at the top of the page:

```
https://riveroak-form.onrender.com
```

That's your form link. Share it with clients.

---

## How email works

Every time a client submits the form:
1. Their selections are saved to Smartsheet instantly.
2. An Excel file (`riveroak-selections.xlsx`) is generated and emailed to `tracey@riveroakbuilding.com` automatically.
3. The email subject includes the client's name and address for easy identification.
4. The Excel file can also be downloaded at any time using the **Download Excel** button on the form.

---

## Notes

- Render's free tier may "sleep" after 15 minutes of inactivity. The first load after sleep takes ~30 seconds. Upgrade to a paid plan ($7/month) to keep it always-on.
- Excel files are stored on the server per calendar month. These reset if the server is restarted on the free tier — but since the file is emailed on every submission, you'll always have a copy in your inbox.
