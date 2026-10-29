
alter table public.perfis
  add column if not exists cpf text unique,
  add column if not exists nascimento date,
  add column if not exists genero text,
  add column if not exists cep text,
  add column if not exists cidade text,
  add column if not exists uf character(2),
  add column if not exists notif_email boolean not null default true,
  add column if not exists telefone_validado boolean not null default false,
  add column if not exists termos_aceitos_em timestamptz;

alter table public.perfis
  add constraint perfis_uf_formato check (uf is null or uf ~ '^[A-Z]{2}$');

create or replace function private.criar_perfil_novo_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfis (
    id, nome, telefone, cpf, nascimento, genero, cep, cidade, uf,
    notif_email, telefone_validado, termos_aceitos_em
  )
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'nome'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(coalesce(new.email, 'usuario'), '@', 1)
    ),
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'telefone', ''), '[^0-9]', '', 'g'), ''),
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'cpf', ''), '[^0-9]', '', 'g'), ''),
    nullif(new.raw_user_meta_data ->> 'nascimento', '')::date,
    nullif(new.raw_user_meta_data ->> 'genero', ''),
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'cep', ''), '[^0-9]', '', 'g'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'cidade'), ''),
    nullif(upper(trim(new.raw_user_meta_data ->> 'uf')), ''),
    coalesce((new.raw_user_meta_data ->> 'notif_email')::boolean, true),
    false,
    now()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.criar_perfil_novo_usuario() from public, anon, authenticated;

revoke update on public.perfis from authenticated;
grant update (nome, telefone, nascimento, genero, cep, cidade, uf, notif_email, avatar_url)
on public.perfis to authenticated;

