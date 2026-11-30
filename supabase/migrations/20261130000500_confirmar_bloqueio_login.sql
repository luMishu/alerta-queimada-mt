-- A tentativa que atingiu o limite já informa o bloqueio ao navegador.
create function public.concluir_login_com_estado(p_chave text,p_reserva uuid,p_email text,p_resultado text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  perform public.concluir_login_protegido(p_chave,p_reserva,p_email,p_resultado);
  return p_resultado='falha' and exists (
    select 1 from private.protecao_login where chave=p_chave and bloqueado_ate>now()
  );
end $$;
revoke all on function public.concluir_login_com_estado(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.concluir_login_com_estado(text,uuid,text,text) to service_role;
