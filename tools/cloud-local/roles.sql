-- Rôles d'un projet Supabase, recréés sur une base PostgreSQL locale de test.
-- (Sur un vrai projet Supabase ils existent déjà : ne pas exécuter ce fichier là-bas.)
do $$
begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticator') then
    create role authenticator login noinherit password 'local-test';
  end if;
end $$;
grant anon, authenticated to authenticator;
grant usage on schema public to anon, authenticated;
