-- O aviso de mudança de status passa a levar a observação registrada junto com a mudança.
-- Só no tipo 'status' e só quando houver texto; o e-mail de protocolo inicial não a recebe.
-- A observação já é visível ao próprio denunciante em Minhas denúncias (historico_status).
create or replace function public.reservar_avisos_email(p_chave text,p_limite integer default 5)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v private.avisos_status_email; r record; jobs jsonb:='[]'::jsonb; lock_token uuid; obs text;
begin
  if not public.autorizar_avisos_email(p_chave) then raise exception 'Executor não autorizado' using errcode='42501'; end if;
  update private.avisos_status_email set estado='falhou',ultimo_erro='prazo_ou_tentativas_excedidos'
  where estado in ('pendente','processando') and (reserva_ate is null or reserva_ate<now())
    and (tentativas>=5 or criado_em<now()-interval '23 hours');
  for v in select * from private.avisos_status_email
    where estado in ('pendente','processando') and tentar_em<=now()
      and (reserva_ate is null or reserva_ate<now()) and tentativas<5
    order by tentar_em,id limit least(greatest(p_limite,1),5) for update skip locked
  loop
    select * into r from private.destinatario_aviso_email(v.usuario_id,v.denuncia_id);
    if not found or r.email like '%.invalid' then
      update private.avisos_status_email set estado='cancelado',ultimo_erro='preferencia_conta_ou_destino_indisponivel' where id=v.id;
      continue;
    end if;
    obs:=null;
    if v.tipo='status' then
      select nullif(left(btrim(h.observacao),1000),'') into obs from public.historico_status h where h.id=v.historico_id;
    end if;
    lock_token:=gen_random_uuid();
    update private.avisos_status_email set estado='processando',tentativas=tentativas+1,
      reserva_token=lock_token,reserva_ate=now()+interval '5 minutes' where id=v.id;
    jobs:=jobs||jsonb_build_array(jsonb_build_object('id',v.id,'reserva_token',lock_token,
      'destinatario',r.email,'protocolo',r.protocolo,'status',v.status_novo,'tipo',v.tipo)
      ||case when obs is not null then jsonb_build_object('observacao',obs) else '{}'::jsonb end);
  end loop;
  return jobs;
end $$;
revoke all on function public.reservar_avisos_email(text,integer) from public,anon,authenticated;
grant execute on function public.reservar_avisos_email(text,integer) to service_role;
