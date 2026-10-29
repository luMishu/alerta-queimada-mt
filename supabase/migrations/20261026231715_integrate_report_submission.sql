-- Escritas passam pela Edge Function, que valida e aplica limites antes do upload.
alter table public.denuncias alter column denunciante_id drop not null;
alter table public.denuncias alter column latitude drop not null;
alter table public.denuncias alter column longitude drop not null;
alter table public.midias_denuncia alter column enviado_por drop not null;
alter table public.denuncias
  add column protocolo text not null default ('QMD-' || extract(year from now())::text || '-' || upper(replace(gen_random_uuid()::text,'-',''))) unique,
  add column chave_envio uuid unique,
  add column detalhes jsonb not null default '{}'::jsonb,
  add constraint denuncia_coordenadas_pares check ((latitude is null) = (longitude is null)),
  add constraint denuncia_detalhes_objeto check (jsonb_typeof(detalhes) = 'object');
revoke insert, update on public.denuncias from authenticated;
revoke insert, delete on public.midias_denuncia from authenticated;

create table private.limites_denuncias (
  chave text not null,
  janela timestamptz not null,
  quantidade integer not null default 1,
  primary key(chave, janela)
);
alter table private.limites_denuncias enable row level security;
revoke all on private.limites_denuncias from public, anon, authenticated;
grant all on private.limites_denuncias to service_role;

-- Único acesso privilegiado a auth: somente a função interna, nunca o navegador.
create function private.verificar_sessao_denuncia(p_usuario uuid,p_sessao uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.perfis p join auth.users u on u.id=p.id
    join auth.sessions s on s.user_id=u.id where p.id=p_usuario and p.ativo
    and u.email_confirmed_at is not null and s.id=p_sessao
    and (s.not_after is null or s.not_after>now()))
$$;
revoke all on function private.verificar_sessao_denuncia(uuid,uuid) from public,anon,authenticated;
grant execute on function private.verificar_sessao_denuncia(uuid,uuid) to service_role;
create function public.verificar_sessao_denuncia(p_usuario uuid,p_sessao uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select private.verificar_sessao_denuncia(p_usuario,p_sessao)
$$;
revoke all on function public.verificar_sessao_denuncia(uuid,uuid) from public,anon,authenticated;
grant execute on function public.verificar_sessao_denuncia(uuid,uuid) to service_role;

create function public.consumir_limite_denuncias(p_chave text, p_limite integer, p_segundos integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare v_quantidade integer; v_janela timestamptz;
begin
  if p_limite < 1 or p_segundos < 1 or length(p_chave)>150 then raise exception 'Limite inválido'; end if;
  v_janela := to_timestamp(floor(extract(epoch from now())/p_segundos)*p_segundos);
  insert into private.limites_denuncias as l(chave,janela) values(p_chave,v_janela)
  on conflict(chave,janela) do update set quantidade=least(l.quantidade+1,p_limite+1)
  returning quantidade into v_quantidade;
  delete from private.limites_denuncias where janela < now()-interval '2 days';
  return v_quantidade <= p_limite;
end $$;
revoke all on function public.consumir_limite_denuncias(text,integer,integer) from public,anon,authenticated;
grant execute on function public.consumir_limite_denuncias(text,integer,integer) to service_role;

-- Recebe apenas dados validados pelo servidor. Sem SECURITY DEFINER e sem acesso público.
create function public.registrar_denuncia(p_id uuid,p_chave uuid,p_usuario uuid,p_sessao uuid,p_dados jsonb,p_midias jsonb)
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
revoke all on function public.registrar_denuncia(uuid,uuid,uuid,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.registrar_denuncia(uuid,uuid,uuid,uuid,jsonb,jsonb) to service_role;

-- Sem descrição livre, observações internas, identidade, endereço exato ou anexos.
create function public.consultar_denuncia_publica(p_protocolo text)
returns jsonb language sql security invoker set search_path='' as $$
  select jsonb_build_object('protocolo',d.protocolo,'status',d.status,'criado_em',d.criado_em,
    'tipo',d.detalhes->>'tipo','gravidade',d.detalhes->>'gravidade','municipio',d.municipio,
    'historico',coalesce((select jsonb_agg(jsonb_build_object('status',h.status_novo,'data',h.criado_em) order by h.criado_em)
      from public.historico_status h where h.denuncia_id=d.id),'[]'::jsonb))
  from public.denuncias d where d.protocolo=p_protocolo
$$;
revoke all on function public.consultar_denuncia_publica(text) from public,anon,authenticated;
grant execute on function public.consultar_denuncia_publica(text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('denuncias','denuncias',false,26214400,array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime']);
create policy denuncias_midias_leitura on storage.objects for select to authenticated
using(bucket_id='denuncias' and (select private.sessao_ativa()) and exists(
  select 1 from public.midias_denuncia m where m.caminho_storage=storage.objects.name
));
