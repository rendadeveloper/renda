# Turning on accounts and sync (optional)

Renda works fully without this. Do these steps only if you want to sign in and
keep your habits in sync across devices. It takes about 15 minutes.

**What you are adding:** a free Supabase project. It stores one row per account
(your habits as JSON) and handles email and Google sign-in. Renda's code reaches it
through one library loaded from a CDN, and only when you've filled in `js/config.js`.
Plans, limits and pricing change, so check https://supabase.com/pricing before
relying on it.

## 1. Create the project
1. Go to https://supabase.com, sign up and click **New project**.
2. Pick a name, a database password (save it somewhere), and a region near you.

## 2. Create the table
1. In the project, open **SQL Editor → New query**.
2. Paste the whole contents of `supabase/schema.sql` and press **Run**.
   This creates the `user_data` table, the rules that let each account read and write
   only its own row, and a `delete_my_account` function used by the "Delete my account"
   button. If you set up an earlier version of Renda, run the file again. It's safe to repeat.

## 3. Allow your local address
Renda must run through VS Code's **Live Server** (an address like
`http://127.0.0.1:5500`). Double-clicking `index.html` works for guests but not for
Google sign-in.

1. Open **Authentication → URL Configuration**.
2. Set **Site URL** to `http://127.0.0.1:5500`.
3. Under **Redirect URLs** add `http://127.0.0.1:5500/**` and `http://localhost:5500/**`.
   (If Live Server uses a different port, use that number.)

## 4. Email sign-in
**Authentication → Providers → Email** is on by default.
- With **Confirm email** on, new accounts must click a link in an email before signing in.
- For quick local testing you can switch it off, and switch it back on before real use.

## 5. Google sign-in (optional)
1. In Google Cloud Console (https://console.cloud.google.com), create a project, then
   **APIs & Services → Credentials → Create credentials → OAuth client ID → Web application**.
2. Add this under **Authorised redirect URIs** (copy the exact URL shown in Supabase under
   **Authentication → Providers → Google**):
   `https://<your-project-ref>.supabase.co/auth/v1/callback`
3. Copy the **Client ID** and **Client secret** into Supabase, under
   **Authentication → Providers → Google**, and switch the provider on.

## 6. Connect Renda
1. In Supabase open **Project Settings → API**.
2. Copy the **Project URL** and the **anon public** key.
3. Paste them into `js/config.js`:
   ```js
   Renda.config = {
     supabaseUrl: "https://your-project-ref.supabase.co",
     supabaseAnonKey: "your-anon-public-key"
   };
   ```
4. Reload Renda through Live Server and open **Settings → Account and sync**.

**Never** paste the `service_role` key anywhere in Renda. The anon key is designed to be
public, because the row-level security rules protect your data.

## How syncing behaves
- Your data is always saved on the device first, then uploaded a moment later.
- If you are offline, changes wait and upload when the connection is back.
- The first time you sign in with habits already on the device, they are uploaded. If your
  account also has habits, you choose how to combine them (see below). Download a backup
  first if you're unsure.
- If two devices change data at the same time, Renda notices and asks, as above.
- Signing out leaves your data on that device.

## Passwords and deleting your account
- **Forgot password:** on the sign-in form, type your email and press "Forgot password?".
  Open the link from the email on the same device, then choose a new password.
  The reset email links back to your Site URL, so step 3 must be correct.
- **Change password:** Settings → Account and sync → Change password.
- **Delete my account:** permanently deletes your login and your saved data. Habits already
  on the device stay, and you can keep using Renda as a guest. This needs the
  `delete_my_account` function from `supabase/schema.sql`.

## Signing in when both sides already have habits
Renda asks and never overwrites silently:
- **Merge both** keeps everything from the account and from this device. Default categories
  and routines are matched by name so you don't get duplicates, and repeating a merge adds
  nothing new. If the same habit was created separately on two devices you'll see it twice,
  and you can delete one in Routines.
- **Use my account's data** drops this device's habits.
- **Keep this device's data** replaces the account's copy.

## What is not included
- Reminders while the browser is closed (that needs an installable web app).
- Sharing data between people. Renda is built for one person on a few devices.

## Troubleshooting
- **Google says "redirect_uri_mismatch":** the URI in Google Cloud doesn't exactly match
  the one in Supabase (step 5).
- **Redirected to the wrong address after signing in:** check Site URL and Redirect URLs (step 3).
- **"Couldn't load the sync library":** you're offline, or a blocker stopped
  `cdn.jsdelivr.net`.
- **Nothing syncs and no error:** check `js/config.js` has both values, and look for red
  messages in the browser console (F12).
