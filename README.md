# Rinku Kotarya — Portfolio Website

Full-stack portfolio built with HTML/CSS/JavaScript, Node.js + Express and Render PostgreSQL.

## Render Web Service settings

- Repository: `kotaryarambaori-ship-it/Jesus-`
- Branch: `main`
- Runtime / Language: **Node**
- Root Directory: leave blank
- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/api/health`

## Environment variables

Set these in Render → your Web Service → Environment:

| Key | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Render PostgreSQL **Internal Database URL** |
| `ADMIN_EMAIL` | Your chosen admin email |
| `ADMIN_PASSWORD` | A strong, unique admin password |
| `JWT_SECRET` | A random secret of at least 32 characters |

Do not commit real passwords, database URLs, or secrets to GitHub. Do not use the External Database URL when the web service and database are in the same Render region. Keep the PostgreSQL database and web service in the same region.

## Features

- Responsive long-scroll portfolio and animated text.
- WhatsApp contact link.
- Admin-only sign-in using Render environment variables.
- Admin photo/video gallery upload, listing and delete.
- Profile photo upload from phone gallery.
- Public contact form; enquiries saved in PostgreSQL.
- Admin enquiry inbox and delete.
- Projects loaded from PostgreSQL with admin create/edit/delete.
- Database tables are created automatically when the server starts.

## Media storage note

For simplicity, uploaded media bytes are stored in PostgreSQL (`BYTEA`) with a **15 MB per-file limit**. This works for modest portfolio photos and short clips, but storing many or large videos in a relational database is not ideal and can increase database usage quickly. For a large public video library, use dedicated object storage later.

## Deploy steps

1. Create a Render **Web Service** connected to this repository and select **Node** (not Docker).
2. Enter the Build and Start commands above.
3. Add all five environment variables. Copy the Internal Database URL from your Render PostgreSQL database page; never paste it into GitHub or chat.
4. Click **Create Web Service** / **Deploy** and wait for the deploy to finish.
5. Open `https://YOUR-SERVICE.onrender.com/api/health`. It should return `{"ok":true,"database":"connected"}`.
6. Open the service URL, sign in from the Gallery admin panel and test uploads/contact form/projects.

## Security

- Admin password is stored only as a Render environment variable (not in browser code or GitHub).
- JWT tokens expire after 12 hours.
- Never expose the PostgreSQL URL, database password, JWT secret or admin password.
- Public enquiries are validated server-side. Admin routes require a valid signed token.
