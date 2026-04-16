# Mritunjay Blog

Next.js application for the Mritunjay blog and admin editor.

## Local development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Environment variables

Copy `.env.example` to `.env.local` and fill values.

### Current (Firebase legacy)

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_ADMIN_EMAIL`

### New (Supabase)

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server only)

## Firebase -> Supabase migration scaffold

The repository now includes:

1. Supabase client scaffolding in `src/lib/supabase`.
2. SQL migration at `supabase/migrations/202604160001_initial_blog_schema.sql`.
3. Policy migration at `supabase/migrations/202604160002_open_policies_for_current_app.sql`.
4. Migration notes in `docs/firebase-to-supabase-migration.md`.

## Next migration steps

1. Rewrite data access in `src/lib/blog.ts` from Firestore to Supabase.
2. Update migration/import API routes and scripts to use Supabase.
3. Run one-time Firestore export/import while preserving document IDs.
4. Validate production flows, then remove Firebase dependencies.
