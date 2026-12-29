# Putting The Comic Library online

You need two free accounts: [Supabase](https://supabase.com) (database, sign-in, files, live updates) and [Vercel](https://vercel.com) (the website).

## 1. Supabase

1. Create a project. Pick a region close to your visitors and keep the database password somewhere safe. The site never needs it.
2. **SQL Editor**, New query: paste all of `supabase/setup.sql` and run it once. It makes the tables, rules, file storage, the comics catalogue and the coffee menu. (With the command line instead: `npx supabase link`, then `npx supabase db push`.)
3. **Authentication, Sign In / Providers**: turn on **Allow anonymous sign-ins**. Guests need it: without it nobody gets past the door. Keep Email on. Set the minimum password length to 8.
4. **Authentication, Rate Limits**: anonymous sign-ins start at 30 an hour for one IP address. Raise it if many visitors share a network, such as a classroom or an exhibition.
5. **Realtime, Settings**: leave "Allow public access to channels" **on**, as it is by default. Seats, messages, notes and orders arrive on ordinary channels, where Row Level Security decides who gets each row. Presence and movement use a private channel of their own.
6. **Project Settings, API Keys**: copy the project URL and the **publishable** (or older "anon") key. Never use the secret or `service_role` key: the site refuses to start with it.

## 2. Vercel

1. Put this folder in a private GitHub repository. `.gitignore` already keeps `.env` files out.
2. In Vercel choose **Add New, Project** and import it. The settings come from `vercel.json`.
3. Add two environment variables for Production and Preview: `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. They are built into the site, so deploy again after changing them.
4. To count visitors, open **Analytics** in the project and press **Enable**, then deploy again. The site already has the code for it.
5. Deploy, and add your own domain under **Settings, Domains** if you have one.

## 3. Tell Supabase the address

**Authentication, URL Configuration**: set Site URL to `https://your-domain` and add `https://your-domain/**` to Redirect URLs. Add the preview address too if you use it. Confirmation and password letters lead here.

Supabase's own letter service is only for testing and sends very few letters. Before opening to the public, set your own SMTP under **Authentication, Emails**.

## 4. Make yourself the library's staff

Join on the site with your email, then run this in the SQL Editor:

    insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';

Reload. Your account menu now has **Coffee orders**, and the Creator Studio has **Comics to Review**.

## 5. Check it

Open the site in two different browsers. You should see each other within a few seconds. To run the full check against a **test** project (it leaves rows behind):

    SUPABASE_URL=https://xxx.supabase.co SUPABASE_KEY=sb_publishable_xxx node tests/backend.test.mjs

It signs in several guests, so the hourly limit above applies.

## Limits worth knowing

- Supabase's free plan allows 200 people connected at once and 100 live messages a second. The site slows its movement updates as more people arrive, but more than about ten people walking at the same moment can reach that. The Pro plan raises it to 2,500.
- Guests are rows in the database. To clear out old ones now and then: `delete from auth.users where is_anonymous and created_at < now() - interval '60 days';` This also deletes their messages, notes and orders.
- Turn on CAPTCHA protection in Supabase if strangers abuse guest sign-in. The site does not send a CAPTCHA token yet, so that needs a small change first.

## On your own machine

    cp .env.example .env.local   # fill in the two values
    npm install && npm run dev

`tools/local/` is a stand-in for Supabase in front of a real PostgreSQL 16. It exists for the tests: `bash tools/local/db.sh && RESET=1 node tools/local/server.mjs`. It is not Supabase and not for production.
