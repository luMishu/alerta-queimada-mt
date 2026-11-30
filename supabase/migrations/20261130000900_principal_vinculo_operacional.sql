alter table private.vinculos_operacionais add column principal uuid
  check (principal in (relato_a, relato_b));

-- Vínculos antigos eram simétricos. O representante é o relato com mais
-- vínculos diretos, com desempate pelo registro mais antigo.
create function private.principal_operacional(p_relato uuid)
returns uuid language sql stable set search_path='' as $$
  with recursive grupo(id) as (
    select p_relato
    union
    select case when v.relato_a=g.id then v.relato_b else v.relato_a end
    from grupo g join private.vinculos_operacionais v on v.relato_a=g.id or v.relato_b=g.id
  )
  select g.id
  from grupo g join public.denuncias d on d.id=g.id
  left join private.vinculos_operacionais v on v.relato_a=g.id or v.relato_b=g.id
  group by g.id,d.criado_em
  order by count(*) filter (where v.principal=g.id) desc, count(v.id) desc, d.criado_em, g.id
  limit 1
$$;
revoke all on function private.principal_operacional(uuid) from public,anon,authenticated;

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
      select d.id, d.protocolo, d.municipio, d.criado_em, d.status
      from public.denuncias d
      where principal_id=p_relato and d.id <> p_relato and d.status not in ('rejeitada','arquivada')
        and d.criado_em between alvo.criado_em - interval '30 minutes' and alvo.criado_em + interval '30 minutes'
        and d.latitude between alvo.latitude - 0.02 and alvo.latitude + 0.02
        and d.longitude between alvo.longitude - 0.02 and alvo.longitude + 0.02
        and power((d.latitude-alvo.latitude)*111.2,2)
          + power((d.longitude-alvo.longitude)*111.2*cos(radians(alvo.latitude)),2) <= 4
        and not exists (select 1 from private.vinculos_operacionais v where v.relato_a=d.id or v.relato_b=d.id)
      order by abs(extract(epoch from (d.criado_em-alvo.criado_em))), d.id
      limit 10
    )
    select jsonb_build_object(
      'principal', (select jsonb_build_object('protocolo',d.protocolo)
        from public.denuncias d where d.id=principal_id and d.id<>p_relato),
      'vinculados', coalesce((select jsonb_agg(jsonb_build_object(
        'id',d.id,'protocolo',d.protocolo,'municipio',d.municipio,'criado_em',d.criado_em,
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
        and d.latitude between alvo.latitude - 0.02 and alvo.latitude + 0.02
        and d.longitude between alvo.longitude - 0.02 and alvo.longitude + 0.02
        -- Aproximação em quilômetros para pontos a até 2 km em Mato Grosso.
        and power((d.latitude - alvo.latitude) * 111.2, 2)
          + power((d.longitude - alvo.longitude) * 111.2 * cos(radians(alvo.latitude)), 2) <= 4
        and private.principal_operacional(d.id) is distinct from principal_id
      limit 10
    ) candidatas;
  end if;

  return jsonb_build_object('risco', risco, 'volume_repetido', repeticao,
    'proximas', proximas, 'tem_coordenadas', alvo.latitude is not null and alvo.longitude is not null);
end $$;

create or replace function public.resumir_denuncias_com_indicios()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not private.tem_papel(array['administrador']) then
    raise exception 'Acesso restrito à administração' using errcode='42501';
  end if;

  return (
    with recentes as materialized (
      select d.id, d.protocolo, d.municipio, d.criado_em,
        d.denunciante_id is null or exists (
          select 1 from private.comprovantes_denuncia c where c.denuncia_id=d.id
        ) as envio_anonimo
      from public.denuncias d
      where d.criado_em >= now() - interval '24 hours'
        and d.status not in ('rejeitada','arquivada','resolvida')
      order by d.criado_em desc, d.id
      limit 60
    ), avaliadas as materialized (
      select recentes.*, public.consultar_indicios_triagem(id) as indicios from recentes
    ), sinalizadas as materialized (
      select * from avaliadas
      where (indicios->>'proximas')::int > 0
        or (indicios->>'volume_repetido')::boolean
        or indicios->>'risco' = 'atencao_prioritaria'
    ), selecionadas as (
      select p.id,p.protocolo,p.municipio,p.criado_em,
        p.denunciante_id is null or exists (
          select 1 from private.comprovantes_denuncia c where c.denuncia_id=p.id
        ) as envio_anonimo,
        jsonb_build_object(
          'proximas',max((s.indicios->>'proximas')::int),
          'volume_repetido',bool_or((s.indicios->>'volume_repetido')::boolean),
          'risco',case when bool_or(s.indicios->>'risco'='atencao_prioritaria')
            then 'atencao_prioritaria' else 'revisar' end
        ) as indicios
      from sinalizadas s
      join public.denuncias p on p.id=private.principal_operacional(s.id)
      group by p.id
      order by max(s.criado_em) desc, p.id limit 20
    )
    select jsonb_build_object(
      'avaliadas', (select count(*) from avaliadas),
      'sinalizadas', (select count(*) from sinalizadas),
      'relatos', coalesce(jsonb_agg(to_jsonb(s) order by s.criado_em desc, s.id), '[]'::jsonb)
    )
    from selecionadas s
  );
end $$;

