/*
# Auto-create profile on signup

1. Plain-English explanation
- Adds a trigger on `auth.users` so that every new account (email/password sign-up)
  automatically gets a matching row in `public.profiles`, with the same id, the
  account email and a default nickname taken from the email's local part.
- This prevents the app from showing a missing/empty profile for new users.

2. New functions
- `public.handle_new_user()` — SECURITY DEFINER function that inserts the profile row.

3. Modified tables
- `public.profiles` — no schema change; rows are now auto-populated on signup.

4. Security
- The function is SECURITY DEFINER so the trigger can write into `profiles`
  on behalf of the signing-up user (who cannot INSERT during the auth flow).
- EXECUTE is revoked from PUBLIC/anon and granted only where needed by the trigger.
*/

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, nickname)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(split_part(NEW.email, '@', 1), 'player')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon;
