# Vibe Store setup
1. Supabase > SQL Editor: paste and run `supabase/schema.sql`.
2. Supabase > Authentication > Users > Add user (your admin email + password).
3. Supabase > Authentication > Sign In / Providers: turn OFF "Allow new users to sign up".
   (Every logged-in user is treated as admin, so nobody else may create accounts.)
4. `cp .env.local.example .env.local` and fill in the 3 values.
5. `npm install && npm run dev`, open /admin, add delivery cities and products.
6. Deploy: push to GitHub, import in Vercel, add the same 3 env vars.
