-- Preserva a origem anônima para a triagem e informa o vínculo atual separadamente.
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
        (p.denunciante_id is not null) as vinculado_a_conta,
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
