-- Diagnóstico de implantação. Não lê denúncias, perfis ou contadores.
create function public.status_mecanismo_denuncias()
returns boolean language sql stable security invoker set search_path='' as $$
  select to_regprocedure('public.consumir_rajada_denuncias(text)') is not null
    and to_regprocedure('public.verificar_relato_parecido(jsonb)') is not null
    and to_regprocedure('public.vincular_envio_anonimo(text,uuid)') is not null
    and to_regprocedure('public.listar_relacoes_operacionais(uuid)') is not null
    and to_regprocedure('public.alterar_relacao_operacional(uuid,uuid,boolean,text)') is not null;
$$;

revoke all on function public.status_mecanismo_denuncias() from public, anon, authenticated;
grant execute on function public.status_mecanismo_denuncias() to service_role;
