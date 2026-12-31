-- =====================================================================
-- Sauvegarde en ligne de Nini City (Supabase / PostgreSQL).
-- À exécuter une fois dans le projet Supabase (SQL Editor).
--
-- Principe : la table n'est jamais accessible directement. Le jeu passe
-- par deux fonctions, avec le « code de sauvegarde » secret de la partie.
-- Le code n'est pas stocké en clair : seule son empreinte (SHA-256) l'est.
-- =====================================================================

create table if not exists public.nini_saves (
  code_hash  text primary key,
  data       jsonb not null,
  stamp      bigint not null, -- date (ms) du dernier vrai changement de la partie
  updated_at timestamptz not null default now()
);

alter table public.nini_saves enable row level security;
-- Aucune règle d'accès : personne ne lit ni n'écrit la table directement.

-- Enregistre une partie. Ne remplace jamais une partie plus récente.
-- Renvoie la date de changement gardée par le serveur.
create or replace function public.nini_save(p_code text, p_data jsonb, p_stamp bigint)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hash text := encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  v_current bigint;
begin
  if p_code !~ '^NINI(-[A-HJ-NP-Z2-9]{4}){4}$' then
    raise exception 'code invalide';
  end if;
  if p_stamp is null or p_stamp < 1 or pg_column_size(p_data) > 300000 then
    raise exception 'sauvegarde invalide';
  end if;
  select stamp into v_current from public.nini_saves where code_hash = v_hash;
  if v_current is null then
    insert into public.nini_saves (code_hash, data, stamp) values (v_hash, p_data, p_stamp);
    return p_stamp;
  elsif p_stamp >= v_current then
    update public.nini_saves set data = p_data, stamp = p_stamp, updated_at = now() where code_hash = v_hash;
    return p_stamp;
  end if;
  return v_current;
end;
$$;

-- Récupère une partie : { data, stamp, updated_at }, ou null si le code est inconnu.
create or replace function public.nini_load(p_code text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object('data', data, 'stamp', stamp, 'updated_at', updated_at)
  from public.nini_saves
  where code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
$$;

revoke all on function public.nini_save(text, jsonb, bigint) from public;
revoke all on function public.nini_load(text) from public;
grant execute on function public.nini_save(text, jsonb, bigint) to anon, authenticated;
grant execute on function public.nini_load(text) to anon, authenticated;
