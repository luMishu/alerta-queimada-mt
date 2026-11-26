-- Comprovantes de autoria ficam fora das projeções da denúncia e do acesso direto.
create table private.comprovantes_denuncia (
  denuncia_id uuid primary key references public.denuncias(id) on delete cascade,
  hash text not null check (hash ~ '^[a-f0-9]{64}$'),
  consumido boolean not null default false,
  expira_em timestamptz not null default now() + interval '7 days'
);
alter table private.comprovantes_denuncia enable row level security;
revoke all on private.comprovantes_denuncia from public, anon, authenticated;
grant select, insert on private.comprovantes_denuncia to service_role;

update storage.buckets
set allowed_mime_types = allowed_mime_types || array['audio/webm','audio/ogg','audio/mp4']
where id = 'denuncias';

create or replace function private.verificar_sessao_denuncia(p_usuario uuid,p_sessao uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.perfis p join auth.users u on u.id=p.id
    join auth.sessions s on s.user_id=u.id where p.id=p_usuario and p.ativo
    and p.papel='cidadao'
    and coalesce(u.raw_app_meta_data->>'papel','cidadao')='cidadao'
    and u.email_confirmed_at is not null and s.id=p_sessao
    and (s.not_after is null or s.not_after>now()))
$$;

alter table public.denuncias drop constraint denuncias_descricao_check;
alter table public.denuncias add constraint denuncias_descricao_check
  check (char_length(trim(descricao)) between 0 and 5000);

create or replace function public.registrar_denuncia(p_id uuid,p_chave uuid,p_usuario uuid,p_sessao uuid,p_dados jsonb,p_midias jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_existente public.denuncias; v_protocolo text; v_media jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_chave::text,0));
  select * into v_existente from public.denuncias where chave_envio=p_chave;
  if found then
    if v_existente.denunciante_id is distinct from p_usuario then raise exception 'Envio inválido'; end if;
    return jsonb_build_object('id',v_existente.id,'protocolo',v_existente.protocolo);
  end if;
  if p_usuario is not null and not private.verificar_sessao_denuncia(p_usuario,p_sessao)
    then raise exception 'Sessão inválida'; end if;
  if char_length(trim(coalesce(p_dados->>'descricao','')))<20
    and not exists (select 1 from jsonb_array_elements(p_midias) m where m->>'kind'='audio')
    then raise exception 'Informe uma descrição ou anexe áudio válido' using errcode='23514'; end if;
  insert into public.denuncias(id,chave_envio,denunciante_id,descricao,latitude,longitude,municipio,endereco_referencia,prioridade,detalhes)
  values(p_id,p_chave,p_usuario,p_dados->>'descricao',
    (p_dados#>>'{endereco,coordenadas,latitude}')::numeric,
    (p_dados#>>'{endereco,coordenadas,longitude}')::numeric,
    p_dados#>>'{endereco,municipio}',p_dados#>>'{endereco,pontoReferencia}',
    case p_dados->>'gravidade' when 'pequeno' then 'baixa' when 'grande' then 'alta' when 'muito-grande' then 'critica' else 'media' end,p_dados)
  returning protocolo into v_protocolo;
  for v_media in select value from jsonb_array_elements(p_midias) loop
    insert into public.midias_denuncia(denuncia_id,enviado_por,caminho_storage,tipo_midia,mime_type,tamanho_bytes)
    values(p_id,p_usuario,v_media->>'path',v_media->>'kind',v_media->>'type',(v_media->>'size')::bigint);
  end loop;
  insert into public.historico_status(denuncia_id,status_novo,alterado_por,observacao)
  values(p_id,'recebida',p_usuario,'Denúncia registrada e aguardando triagem.');
  return jsonb_build_object('id',p_id,'protocolo',v_protocolo);
end $$;

create function public.registrar_denuncia_com_comprovante(
  p_id uuid, p_chave uuid, p_usuario uuid, p_sessao uuid,
  p_dados jsonb, p_midias jsonb, p_hash text
)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v_resultado jsonb;
begin
  if p_usuario is not null or p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'Comprovante inválido';
  end if;
  v_resultado := public.registrar_denuncia(p_id,p_chave,p_usuario,p_sessao,p_dados,p_midias);
  if (v_resultado->>'id')::uuid = p_id then
    insert into private.comprovantes_denuncia(denuncia_id,hash) values(p_id,p_hash);
  elsif not exists (
    select 1 from private.comprovantes_denuncia
    where denuncia_id=(v_resultado->>'id')::uuid and hash=p_hash
  ) then
    raise exception 'Comprovante inválido';
  end if;
  return v_resultado;
end $$;
revoke all on function public.registrar_denuncia_com_comprovante(uuid,uuid,uuid,uuid,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.registrar_denuncia_com_comprovante(uuid,uuid,uuid,uuid,jsonb,jsonb,text) to service_role;

create function public.vincular_denuncia_anonima(p_protocolo text,p_comprovante text,p_conta uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_usuario uuid := auth.uid(); v_denuncia public.denuncias; v_hash text;
begin
  if v_usuario is distinct from p_conta or not private.sessao_ativa() or coalesce(auth.jwt()->'app_metadata'->>'papel','cidadao') <> 'cidadao'
    or not exists (select 1 from public.perfis p where p.id=v_usuario and p.papel='cidadao') then
    raise exception 'Acesso restrito ao cidadão' using errcode='42501';
  end if;
  if p_protocolo is null or p_protocolo !~ '^QMD-[0-9]{4}-[A-F0-9]{32}$'
    or p_comprovante is null or p_comprovante !~ '^[a-f0-9]{64}$' then
    return false;
  end if;
  v_hash := encode(sha256(convert_to(p_comprovante,'UTF8')),'hex');
  select d.* into v_denuncia from public.denuncias d
    join private.comprovantes_denuncia c on c.denuncia_id=d.id
    where d.protocolo=p_protocolo and c.hash=v_hash and c.expira_em>now()
    for update of d;
  if not found then return false; end if;
  if v_denuncia.denunciante_id is not null then return v_denuncia.denunciante_id=v_usuario; end if;
  update private.comprovantes_denuncia set consumido=true
    where denuncia_id=v_denuncia.id and not consumido;
  if not found then return false; end if;
  update public.denuncias set denunciante_id=v_usuario where id=v_denuncia.id;
  return true;
end $$;
revoke all on function public.vincular_denuncia_anonima(text,text,uuid) from public,anon;
grant execute on function public.vincular_denuncia_anonima(text,text,uuid) to authenticated;

-- Acompanhar exige a sessão e a política de leitura da própria conta.
revoke execute on function public.consultar_denuncia_publica(text) from service_role;
