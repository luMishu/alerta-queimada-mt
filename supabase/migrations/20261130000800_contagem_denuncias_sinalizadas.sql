create function public.resumir_denuncias_com_indicios()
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
      select * from sinalizadas order by criado_em desc, id limit 20
    )
    select jsonb_build_object(
      'avaliadas', (select count(*) from avaliadas),
      'sinalizadas', (select count(*) from sinalizadas),
      'relatos', coalesce(jsonb_agg(to_jsonb(s) order by s.criado_em desc, s.id), '[]'::jsonb)
    )
    from selecionadas s
  );
end $$;

revoke all on function public.resumir_denuncias_com_indicios() from public, anon;
grant execute on function public.resumir_denuncias_com_indicios() to authenticated;

-- Preserve o formato utilizado pelas versões anteriores do painel.
create or replace function public.listar_denuncias_com_indicios()
returns jsonb language sql stable security invoker set search_path='' as $$
  select public.resumir_denuncias_com_indicios()->'relatos'
$$;
