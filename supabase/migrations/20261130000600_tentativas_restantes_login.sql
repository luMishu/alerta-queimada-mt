create function public.concluir_login_com_tentativas(p_chave text,p_reserva uuid,p_email text,p_resultado text)
returns integer language plpgsql security definer set search_path='' as $$
begin
  if public.concluir_login_com_estado(p_chave,p_reserva,p_email,p_resultado) then
    return 0;
  end if;
  if p_resultado is distinct from 'falha' then return null; end if;
  return (
    select (case when etapa=0 then 5 else 3 end)-falhas
    from private.protecao_login where chave=p_chave
  );
end $$;
revoke all on function public.concluir_login_com_tentativas(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.concluir_login_com_tentativas(text,uuid,text,text) to service_role;
