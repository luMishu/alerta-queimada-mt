-- A equipe recebe pares de IDs internos para montar grupos na lista.
create function public.listar_agrupamentos_operacionais()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_array(relato_a,relato_b)), '[]'::jsonb)
    from private.vinculos_operacionais
  );
end $$;
revoke all on function public.listar_agrupamentos_operacionais() from public, anon;
grant execute on function public.listar_agrupamentos_operacionais() to authenticated;
