# Rinku Kotarya — Developer Portfolio

A responsive, colourful single-page portfolio website for GitHub Pages.

## Included
- Responsive long-scroll portfolio: Home, About, Skills, Services, Projects, Process, Gallery and Contact.
- Animated multicolour heading and rotating typewriter line.
- WhatsApp floating action button and direct chat link.
- Profile photo preview from the device gallery.
- Supabase-ready email/password admin login, media gallery upload and contact enquiry storage.

## Publish the frontend
1. Open repository **Settings → Pages**.
2. Select **Deploy from a branch**, branch `main`, folder `/ (root)`, then Save.
3. Your site will be published at `https://kotaryarambaori-ship-it.github.io/Jesus-/` after GitHub Pages finishes.

## Connect the real backend (required for permanent online uploads)
The frontend alone cannot securely provide a database or permanent media storage. Connect a Supabase project:

1. Create a project at https://supabase.com/ (free tier availability and limits are controlled by Supabase).
2. In Supabase **Project Settings → API**, copy the Project URL and the **anon/public** key.
3. Open `index.html` in GitHub and edit the constants near the bottom:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `ADMIN_EMAIL` (the email you will use for admin login)
4. In Supabase **Authentication → Users**, create your admin user with that email and a strong password. Do not put the password in website code.
5. In Supabase **SQL Editor**, run the contents of `supabase-setup.sql`.
6. In **Storage**, create a bucket named `portfolio-media` and make it public so visitors can view portfolio media. The SQL file adds admin-only upload/delete policies.
7. Reload the published site, open the Gallery section, sign in with the admin email/password and select photos or videos from your phone gallery.

## Important security notes
- Never put a Supabase `service_role` key or database password in frontend code. Only the anon/public key belongs in the browser.
- The SQL policies restrict media writes and message reads to the configured admin email. Replace `ADMIN_EMAIL_HERE` in the SQL with the same admin email before running it.
- Public visitors can submit contact enquiries. Protect against spam before advertising the form widely.
- A photo selected in the hero area is only a local preview; gallery uploads are the permanent online media workflow.
- The listed project names are showcase placeholders. Add only accurate project details and live links.
- The WhatsApp number currently uses the contact number supplied for this portfolio; verify it before launch.

## Current status
Frontend files are committed to GitHub. The backend is **not yet connected** until you complete the Supabase setup above. GitHub Pages hosting is also not enabled automatically by this commit.
