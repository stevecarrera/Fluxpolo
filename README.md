# FluxPolo

FluxPolo is a water polo stat tracking app for coaches. It is built for phones and tablets at poolside, keeps working when the connection drops and syncs when it comes back, and exports game and season PDFs (plus CSV and Excel stat sheets for College and Community College teams).

## Who built it

FluxPolo was built by Steve Carrera, a water polo coach. Steve is a coach, not a programmer, and he used AI to build it. He is sharing the code so other coaches and developers can learn from it and make it their own.

## License

FluxPolo is licensed under the GNU Affero General Public License v3.0 (AGPL-3.0). See [LICENSE](LICENSE). In short, anyone can use, change and share this code, but if you share a changed version, or let people use it over a network, you must make your source code available under the same license.

## Name and logo

If you fork FluxPolo, please give your version its own name and logo. The FluxPolo name and the FLUX logo identify Steve's app, and using them for a fork would confuse coaches about who made it.

## What is in this repository

1. `src/`: the web app (React, Vite, TypeScript, Tailwind).
2. `supabase/migrations/`: the database schema, in order.
3. `drizzle/migrations/0000_tighten_team_and_pdf_storage_rules.sql`: a later rule change for team creation and PDF storage. It is not in `supabase/migrations`, so it must be run separately.
4. `supabase/records/20261225_record_internal_endpoint_hardening.sql`: security hardening for the signup trigger, internal secrets, password reset limits and claiming teams with no members.
5. `supabase/setup/`: the project URL, the two Vault secrets and the weekly guide job.
6. `supabase/functions/`: the backend functions (PDF export, emails, sitemap, guide writer).
7. `.env.example`: the browser settings, with placeholders.

## Setup

You need Node.js, npm and a Supabase project of your own. Use npm, not bun, because the bun lock file is not included.

### 1. Get the code and install

```
npm ci
cp .env.example .env
```

Edit `.env` and fill in your own Supabase project ref, URL and anon (publishable) key. You can find them in your Supabase project settings.

### 2. Set up the database

Run these in your Supabase project's SQL editor, in this order:

1. Every file in `supabase/migrations/`, in filename order (the filenames start with a timestamp).
2. `drizzle/migrations/0000_tighten_team_and_pdf_storage_rules.sql`.
3. `supabase/records/20261225_record_internal_endpoint_hardening.sql`.
4. `supabase/setup/01_project_url_and_vault_secrets.sql`, after replacing `YOUR_PROJECT_REF` with your project ref and replacing `PASTE_NEW_RANDOM_VALUE_1` and `PASTE_NEW_RANDOM_VALUE_2` with two new random values of at least 32 characters. Do not reuse values from another project.
5. `supabase/setup/02_weekly_seo_job.sql`, which creates the weekly guide job (Mondays at 09:00 UTC).

The signup trigger and the weekly job read your project URL from the Vault secret `fluxpolo_supabase_url`, which step 4 creates. If the database setting `app.settings.supabase_url` already exists, they use that setting first. If neither is set, they cannot reach your functions.

To make yourself an admin, sign up in the app first, then add an `admin` row for your user in `public.user_roles`. The admin page controls the guides.

### 3. Deploy the backend functions

Deploy every folder in `supabase/functions/` to your Supabase project, for example with the Supabase CLI (`supabase functions deploy`). Keep the `verify_jwt` settings from `supabase/config.toml`.

Set these function secrets in your Supabase project:

1. `RESEND_API_KEY`: needed by the welcome, invite and password reset emails. Those emails are sent from `Flux <noreply@contact.fluxpolo.com>`, so change the sender to a domain you control in Resend.
2. `LOVABLE_API_KEY`: only needed for the AI guide writer (see below).

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are provided by Supabase automatically.

In Supabase Auth settings, set your site URL and add your site to the redirect allow list, so sign up and password reset links return to your site.

### 4. Run, test and build

```
npm run dev
npx vitest run
npm run build
```

The production build writes the site to `dist/`.

## What depends on Lovable

FluxPolo was built with Lovable, and two parts still depend on Lovable services:

1. Google and Apple sign in go through Lovable's sign in service (`@lovable.dev/cloud-auth-js` in `src/integrations/lovable/`). Outside Lovable hosting, these buttons may not work. Email and password sign in uses Supabase directly. To offer Google or Apple sign in on your own hosting, you would need to switch those buttons to Supabase's own OAuth providers.
2. The AI guide writer (`supabase/functions/generate-seo-post`) calls Lovable's AI gateway with `LOVABLE_API_KEY`. Without that key, guides are not generated. The rest of the app does not need it.

Some development tools (`lovable-tagger` and the Lovable Vite plugins) only run during local development.

## Things a fork should change

The code still contains links to fluxpolo.com, for example in the sitemap, PDF share links, invite links and the password reset link. Emails also load the logo from fluxpolo.com. Change these to your own site before running a public copy.

## Reporting a security problem

Please report security problems privately instead of opening a public issue. Email Steve at stevegcarrera@gmail.com with a description of the problem and how to reproduce it.
