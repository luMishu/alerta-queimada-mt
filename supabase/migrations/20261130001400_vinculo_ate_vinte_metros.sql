-- Compara a localização informada para o fogo, em metros, na região de MT.
create function private.mesmo_foco_operacional(lat_a double precision, lng_a double precision,
                                               lat_b double precision, lng_b double precision)
returns boolean language sql immutable strict set search_path='' as $$
  select power((lat_b-lat_a)*111200,2)
       + power((lng_b-lng_a)*111200*cos(radians((lat_a+lat_b)/2)),2) <= 400
$$;
revoke all on function private.mesmo_foco_operacional(double precision,double precision,double precision,double precision)
  from public,anon,authenticated;

create or replace function public.listar_relacoes_operacionais(p_relato uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare alvo public.denuncias; principal_id uuid;
begin
  if not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501';
  end if;
  select * into alvo from public.denuncias where id=p_relato;
  if not found then return null; end if;

  principal_id := private.principal_operacional(p_relato);
  return (
    with vinculados as materialized (
      select case when v.relato_a=p_relato then v.relato_b else v.relato_a end as outro,
             v.justificativa, v.criado_em
      from private.vinculos_operacionais v
      where v.relato_a=p_relato or v.relato_b=p_relato
    ), sugestoes as (
      select d.id, d.protocolo, d.numero_operacional, d.municipio, d.criado_em, d.status
      from public.denuncias d
      where principal_id=p_relato and d.id <> p_relato and d.status not in ('rejeitada','arquivada')
        and d.criado_em between alvo.criado_em - interval '30 minutes' and alvo.criado_em + interval '30 minutes'
        and d.latitude between alvo.latitude - 0.00025 and alvo.latitude + 0.00025
        and d.longitude between alvo.longitude - 0.00025 and alvo.longitude + 0.00025
        and private.mesmo_foco_operacional(alvo.latitude,alvo.longitude,d.latitude,d.longitude)
        and not exists (select 1 from private.vinculos_operacionais v where v.relato_a=d.id or v.relato_b=d.id)
      order by abs(extract(epoch from (d.criado_em-alvo.criado_em))), d.id
      limit 10
    )
    select jsonb_build_object(
      'principal', (select jsonb_build_object('protocolo',d.protocolo,'numero_operacional',d.numero_operacional)
        from public.denuncias d where d.id=principal_id and d.id<>p_relato),
      'vinculados', coalesce((select jsonb_agg(jsonb_build_object(
        'id',d.id,'protocolo',d.protocolo,'numero_operacional',d.numero_operacional,'municipio',d.municipio,'criado_em',d.criado_em,
        'justificativa',v.justificativa,'vinculado_em',v.criado_em
      ) order by v.criado_em desc,d.id) from vinculados v join public.denuncias d on d.id=v.outro),'[]'::jsonb),
      'sugestoes', coalesce((select jsonb_agg(to_jsonb(s)) from sugestoes s),'[]'::jsonb)
    )
  );
end $$;

create or replace function public.alterar_relacao_operacional(p_relato uuid,p_outro uuid,p_vincular boolean,p_justificativa text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  a uuid := least(p_relato,p_outro);
  b uuid := greatest(p_relato,p_outro);
  motivo text := btrim(p_justificativa);
  vinculo private.vinculos_operacionais;
begin
  if not private.tem_papel(array['operador','administrador'])
    or (p_vincular is not true and not private.tem_papel(array['administrador'])) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501';
  end if;
  if p_relato is null or p_outro is null or a=b or p_vincular is null
    or motivo is null or char_length(motivo) not between 10 and 500 then
    raise exception 'Selecione dois relatos e informe uma justificativa de 10 a 500 caracteres.';
  end if;

  -- Serializa alterações para impedir duas inclusões concorrentes do mesmo relato.
  perform pg_advisory_xact_lock(28000500);
  if p_vincular then
    if exists (select 1 from private.vinculos_operacionais where relato_a=a and relato_b=b) then
      return false;
    end if;
    if private.principal_operacional(p_relato) is distinct from p_relato then
      raise exception 'Abra o relato principal para adicionar outro relato.';
    end if;
    if exists (select 1 from private.vinculos_operacionais where relato_a=p_outro or relato_b=p_outro) then
      raise exception 'O relato selecionado já faz parte de um grupo.';
    end if;
    if not exists (
      select 1 from public.denuncias origem cross join public.denuncias destino
      where origem.id=p_relato and destino.id=p_outro
        and private.mesmo_foco_operacional(origem.latitude,origem.longitude,destino.latitude,destino.longitude)
    ) then
      raise exception 'Para vincular, marque os dois pontos do fogo no mapa a até 20 metros um do outro.';
    end if;
    insert into private.vinculos_operacionais(relato_a,relato_b,justificativa,criado_por,principal)
    values(a,b,motivo,auth.uid(),p_relato)
    on conflict (relato_a,relato_b) do nothing returning * into vinculo;
    if not found then return false; end if;
    insert into public.logs_auditoria(ator_id,acao,entidade,registro_id,dados_novos)
    values(auth.uid(),'INSERT','vinculos_operacionais',vinculo.id,to_jsonb(vinculo));
  else
    delete from private.vinculos_operacionais where relato_a=a and relato_b=b returning * into vinculo;
    if not found then return false; end if;
    insert into public.logs_auditoria(ator_id,acao,entidade,registro_id,dados_anteriores,dados_novos)
    values(auth.uid(),'DELETE','vinculos_operacionais',vinculo.id,
      to_jsonb(vinculo),jsonb_build_object('justificativa',motivo,'relato_a',a,'relato_b',b));
  end if;
  return true;
end $$;

create or replace function public.consultar_indicios_triagem(p_denuncia uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  alvo public.denuncias;
  repeticao boolean := false;
  proximas integer := 0;
  principal_id uuid;
  risco text := 'revisar';
begin
  if not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501';
  end if;

  select * into alvo from public.denuncias where id = p_denuncia;
  if not found then return null; end if;

  if alvo.detalhes->>'riscoAVidaResposta' = 'sim'
    or (alvo.detalhes->>'situacao' = 'ativo'
        and alvo.detalhes->>'gravidade' in ('grande','muito-grande')) then
    risco := 'atencao_prioritaria';
  end if;

  if alvo.denunciante_id is not null
     and not exists (select 1 from private.comprovantes_denuncia where denuncia_id = alvo.id) then
    select count(*) >= 4 into repeticao from (
      select 1 from public.denuncias d
      where d.denunciante_id = alvo.denunciante_id
        and d.criado_em between alvo.criado_em - interval '1 hour' and alvo.criado_em
        and not exists (select 1 from private.comprovantes_denuncia c where c.denuncia_id = d.id)
      limit 4
    ) recentes;
  end if;

  if alvo.latitude is not null and alvo.longitude is not null then
    principal_id := private.principal_operacional(alvo.id);
    select count(*) into proximas from (
      select 1 from public.denuncias d
      where d.id <> alvo.id and d.status not in ('rejeitada','arquivada')
        and d.criado_em between alvo.criado_em - interval '30 minutes' and alvo.criado_em + interval '30 minutes'
        and d.latitude between alvo.latitude - 0.00025 and alvo.latitude + 0.00025
        and d.longitude between alvo.longitude - 0.00025 and alvo.longitude + 0.00025
        and private.mesmo_foco_operacional(alvo.latitude,alvo.longitude,d.latitude,d.longitude)
        and private.principal_operacional(d.id) is distinct from principal_id
      limit 10
    ) candidatas;
  end if;

  return jsonb_build_object('risco', risco, 'volume_repetido', repeticao,
    'proximas', proximas, 'tem_coordenadas', alvo.latitude is not null and alvo.longitude is not null);
end $$;

