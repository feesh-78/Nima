-- =====================================================================
-- Sauvegarde en ligne de Nini City (Supabase / PostgreSQL).
-- À exécuter une fois dans un projet Supabase réservé au jeu.
-- On peut le relancer sans risque : il ne supprime aucune partie.
--
-- Principe : pas de compte. Chaque partie a un « code de sauvegarde »
-- secret, connu seulement du téléphone de la joueuse. Le code n'est pas
-- stocké : seule son empreinte (SHA-256) sert de clé.
--
-- Isolation par RLS (sécurité au niveau des lignes) : une requête ne voit
-- et ne modifie que la ligne dont l'empreinte correspond au code fourni.
-- Sans code, ou avec le code d'une autre joueuse, elle ne voit rien.
-- Les deux fonctions s'exécutent avec les droits de l'appelant
-- (security invoker) : elles ne contournent donc jamais ces règles.
-- =====================================================================

create table if not exists public.nini_saves (
  code_hash  text primary key,
  data       jsonb not null,
  stamp      bigint not null, -- date (ms) du dernier vrai changement de la partie
  updated_at timestamptz not null default now()
);

-- Garde-fous sur le contenu, même si une fonction était mal écrite un jour.
alter table public.nini_saves drop constraint if exists nini_saves_hash_ok;
alter table public.nini_saves add constraint nini_saves_hash_ok check (code_hash ~ '^[0-9a-f]{64}$');
alter table public.nini_saves drop constraint if exists nini_saves_data_ok;
alter table public.nini_saves add constraint nini_saves_data_ok
  check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 300000);
alter table public.nini_saves drop constraint if exists nini_saves_stamp_ok;
alter table public.nini_saves add constraint nini_saves_stamp_ok check (stamp > 0);

alter table public.nini_saves enable row level security;

-- Droits : lire, créer, mettre à jour. Jamais supprimer ni vider la table.
revoke all on table public.nini_saves from public, anon, authenticated;
grant select, insert, update on table public.nini_saves to anon, authenticated;

-- Règles RLS : uniquement la ligne du code présenté dans la requête en cours.
-- « nini.code_hash » est posé par les fonctions ci-dessous, pour la durée de
-- la requête seulement. Par défaut il est vide : aucune ligne ne correspond.
drop policy if exists nini_saves_select on public.nini_saves;
create policy nini_saves_select on public.nini_saves
  for select to anon, authenticated
  using (code_hash = current_setting('nini.code_hash', true));

drop policy if exists nini_saves_insert on public.nini_saves;
create policy nini_saves_insert on public.nini_saves
  for insert to anon, authenticated
  with check (code_hash = current_setting('nini.code_hash', true));

drop policy if exists nini_saves_update on public.nini_saves;
create policy nini_saves_update on public.nini_saves
  for update to anon, authenticated
  using (code_hash = current_setting('nini.code_hash', true))
  with check (code_hash = current_setting('nini.code_hash', true));

-- Enregistre une partie. Ne remplace jamais une partie plus récente.
-- Renvoie la date de changement gardée par le serveur.
create or replace function public.nini_save(p_code text, p_data jsonb, p_stamp bigint)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_hash text;
  v_kept bigint;
begin
  if p_code is null or p_code !~ '^NINI(-[A-HJ-NP-Z2-9]{4}){4}$' then
    raise exception 'code invalide' using errcode = '22023';
  end if;
  if p_stamp is null or p_stamp < 1 or p_data is null
     or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 300000 then
    raise exception 'sauvegarde invalide' using errcode = '22023';
  end if;
  v_hash := encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  perform set_config('nini.code_hash', v_hash, true);

  insert into public.nini_saves as s (code_hash, data, stamp)
  values (v_hash, p_data, p_stamp)
  on conflict (code_hash) do update
    set data = excluded.data, stamp = excluded.stamp, updated_at = now()
    where excluded.stamp >= s.stamp
  returning s.stamp into v_kept;

  if v_kept is null then -- la partie du serveur est plus récente : on la garde
    select s.stamp into v_kept from public.nini_saves s where s.code_hash = v_hash;
  end if;
  perform set_config('nini.code_hash', '', true);
  return v_kept;
end;
$$;

-- Récupère une partie : { data, stamp, updated_at }, ou null si le code est inconnu.
create or replace function public.nini_load(p_code text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_hash text;
  v_out jsonb;
begin
  if p_code is null or p_code !~ '^NINI(-[A-HJ-NP-Z2-9]{4}){4}$' then
    return null;
  end if;
  v_hash := encode(sha256(convert_to(p_code, 'UTF8')), 'hex');
  perform set_config('nini.code_hash', v_hash, true);
  select jsonb_build_object('data', s.data, 'stamp', s.stamp, 'updated_at', s.updated_at)
    into v_out
    from public.nini_saves s
    where s.code_hash = v_hash;
  perform set_config('nini.code_hash', '', true);
  return v_out;
end;
$$;

revoke all on function public.nini_save(text, jsonb, bigint) from public;
revoke all on function public.nini_load(text) from public;
grant execute on function public.nini_save(text, jsonb, bigint) to anon, authenticated;
grant execute on function public.nini_load(text) to anon, authenticated;
