# ABOUT YOU

> "somewhere your name is still being typed."
>
> "words for someone somewhere."

A nostalgic, early-2000s Nokia and flip-phone SMS-inspired web application built with HTML, CSS, vanilla JavaScript, and Supabase.

Developed by **Theresa Valiente**.

---

## Features

- **Public Pages**
  - `index.html`: Minimalist black-and-white landing page.
  - `login.html`: Dedicated login page supporting username or email with SHOW/HIDE password toggle.
  - `register.html`: Registration page with unique username validation, password confirmation, profile creation, and email confirmation handling.
- **Authenticated Application (`app.html`)**
  - **FEED**: Retro Nokia LCD message screens with receiver search and `ALL` / `TEXT` / `MEDIA` filters, full attachment viewer, and direct file download.
  - **RECEIVER**: Create, edit, and delete receiver personas with optional descriptions and avatars, plus per-receiver message history.
  - **COMPOSE**: Elevated envelope entry screen opening into a classic SMS composer (`FROM`, `TO`, `MESSAGE`) with a retro `OPTIONS` menu (`SEND`, `CLEAR`, `SAVE AS DRAFT`, `INSERT MEDIA`, `EXIT`).
  - **PULSE**: 365 unique daily reflection questions, one editable entry per user per day, and a browsable archive of past reflections.
  - **PROFILE**: Edit display name, username, bio, password, avatar, and banner; view sent/pulse stats; browse `MY TEXTS` (sent & drafts) and `MY PULSES` archives; log out cleanly.
- **Retro Loading & Notification System**
  - Phone-style dialogs (`SENDING MESSAGE...`, `SAVING AS DRAFT...`, `UPLOADING MEDIA...`, `SAVING PULSE...`, `UPDATING PROFILE...`, etc.) that only confirm success after Supabase returns a successful response.

---

## Project Structure

```text
About You/
├── assets/
│   └── images/
│       └── about-you-logo.jpeg
├── css/
│   ├── style.css
│   └── responsive.css
├── js/
│   ├── config.js
│   ├── supabase.js
│   ├── retro-ui.js
│   ├── auth.js
│   ├── questions.js
│   ├── app.js
│   ├── feed.js
│   ├── receivers.js
│   ├── compose.js
│   ├── pulse.js
│   └── profile.js
├── sql/
│   └── supabase_setup.sql
├── index.html
├── login.html
├── register.html
├── app.html
└── README.md
```

---

## Setup Instructions

### 1. Create a Supabase Project

1. Go to [Supabase](https://supabase.com/) and create a new project.
2. Open **SQL Editor** in your Supabase Dashboard.
3. Copy and run the entire contents of [`sql/supabase_setup.sql`](sql/supabase_setup.sql).
   - This creates `profiles`, `receivers`, `messages`, and `pulses`.
   - Enables Row Level Security (RLS) policies on every table so users can only access their own records.
   - Creates the `handle_new_user` trigger and `is_username_available` / `get_login_email` RPC functions.
   - Creates the private `about-you-media` storage bucket and per-user storage RLS policies.

### 2. Configure Frontend Credentials

1. In your Supabase Dashboard, open **Project Settings -> API**.
2. Copy your **Project URL** and **Publishable key** (`sb_publishable_...`, or legacy `anon` public key).
3. Edit `js/config.js`:

```js
window.ABOUT_YOU_CONFIG = {
    SUPABASE_URL: 'https://your-project-ref.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_your_key_here',
    STORAGE_BUCKET: 'about-you-media',
    MAX_MEDIA_SIZE_BYTES: 25 * 1024 * 1024
};
```

> Never put your `service_role` or secret key in frontend files.

### 3. Configure Auth Redirect URLs (Optional for Email Confirmation)

In **Authentication -> URL Configuration**:
- Add your local/hosted URL (for example `http://localhost:5500/login.html` or your deployed domain) to **Redirect URLs**.
- To allow immediate login right after signup without waiting for an email link, you can disable **Confirm email** under **Authentication -> Providers -> Email**. If kept enabled, the registration page guides users to confirm their email and return to `login.html`.

### 4. Run Locally

Serve the folder with any static web server (required for clean Supabase session handling):

```bash
npx serve .
```

Or with Python:

```bash
python -m http.server 5500
```

Then open `http://localhost:5500/index.html` in your browser.
