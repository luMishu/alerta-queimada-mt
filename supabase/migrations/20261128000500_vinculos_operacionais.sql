create table private.vinculos_operacionais (
  id uuid primary key default gen_random_uuid(),
  relato_a uuid not null references public.denuncias(id) on delete cascade,
  relato_b uuid not null references public.denuncias(id) on delete cascade,
  justificativa text not null check (char_length(justificativa) between 10 and 500),
  criado_por uuid references auth.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (relato_a, relato_b),
  check (relato_a < relato_b)
);
create index vinculos_operacionais_relato_b_idx on private.vinculos_operacionais(relato_b);
alter table private.vinculos_operacionais enable row level security;
revoke all on private.vinculos_operacionais from public, anon, authenticated;

create function public.listar_relacoes_operacionais(p_relato uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare alvo public.denuncias;
begin
  if not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501';
  end if;
  select * into alvo from public.denuncias where id=p_relato;
  if not found then return null; end if;

  return (
    with vinculados as materialized (
      select case when v.relato_a=p_relato then v.relato_b else v.relato_a end as outro,
             v.justificativa, v.criado_em
      from private.vinculos_operacionais v
      where v.relato_a=p_relato or v.relato_b=p_relato
    ), sugestoes as (
      select d.id, d.protocolo, d.municipio, d.criado_em, d.status
      from public.denuncias d
      where d.id <> p_relato and d.status not in ('rejeitada','arquivada')
        and d.criado_em between alvo.criado_em - interval '30 minutes' and alvo.criado_em + interval '30 minutes'
        and d.latitude between alvo.latitude - 0.02 and alvo.latitude + 0.02
        and d.longitude between alvo.longitude - 0.02 and alvo.longitude + 0.02
        and power((d.latitude-alvo.latitude)*111.2,2)
          + power((d.longitude-alvo.longitude)*111.2*cos(radians(alvo.latitude)),2) <= 4
        and not exists (select 1 from vinculados v where v.outro=d.id)
      order by abs(extract(epoch from (d.criado_em-alvo.criado_em))), d.id
      limit 10
    )
    select jsonb_build_object(
      'vinculados', coalesce((select jsonb_agg(jsonb_build_object(
        'id',d.id,'protocolo',d.protocolo,'municipio',d.municipio,'criado_em',d.criado_em,
        'justificativa',v.justificativa,'vinculado_em',v.criado_em
      ) order by v.criado_em desc,d.id) from vinculados v join public.denuncias d on d.id=v.outro),'[]'::jsonb),
      'sugestoes', coalesce((select jsonb_agg(to_jsonb(s)) from sugestoes s),'[]'::jsonb)
    )
  );
end $$;

create function public.alterar_relacao_operacional(p_relato uuid,p_outro uuid,p_vincular boolean,p_justificativa text)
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

  if p_vincular then
    insert into private.vinculos_operacionais(relato_a,relato_b,justificativa,criado_por)
    values(a,b,motivo,auth.uid())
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

revoke all on function public.listar_relacoes_operacionais(uuid) from public, anon;
revoke all on function public.alterar_relacao_operacional(uuid,uuid,boolean,text) from public, anon;
grant execute on function public.listar_relacoes_operacionais(uuid), public.alterar_relacao_operacional(uuid,uuid,boolean,text) to authenticated;
