-- Novos registros elegíveis recebem protocolo pela mesma fila privada.
-- Sem backfill: não dispara mensagens de denúncias antigas.
alter table private.avisos_status_email add column tipo text not null default 'status'
  check(tipo in ('status','protocolo'));
create unique index avisos_email_protocolo_unico on private.avisos_status_email(denuncia_id) where tipo='protocolo';

create or replace function private.enfileirar_aviso_status()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (new.status_anterior is null and new.status_novo='recebida')
    or (new.status_anterior is not null and new.status_anterior is distinct from new.status_novo) then
    insert into private.avisos_status_email(historico_id,denuncia_id,usuario_id,status_novo,tipo)
    select new.id,new.denuncia_id,d.denunciante_id,new.status_novo,
      case when new.status_anterior is null then 'protocolo' else 'status' end
    from public.denuncias d join public.perfis p on p.id=d.denunciante_id
    join auth.users u on u.id=p.id
    where d.id=new.denuncia_id and p.ativo and p.notif_email and u.email_confirmed_at is not null
    on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function private.enfileirar_aviso_status() from public,anon,authenticated;



create or replace function public.reservar_avisos_email(p_chave text,p_limite integer default 5)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v private.avisos_status_email; r record; jobs jsonb:='[]'::jsonb; lock_token uuid;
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
    lock_token:=gen_random_uuid();
    update private.avisos_status_email set estado='processando',tentativas=tentativas+1,
      reserva_token=lock_token,reserva_ate=now()+interval '5 minutes' where id=v.id;
    jobs:=jobs||jsonb_build_array(jsonb_build_object('id',v.id,'reserva_token',lock_token,
      'destinatario',r.email,'protocolo',r.protocolo,'status',v.status_novo,'tipo',v.tipo));
  end loop;
  return jobs;
end $$;
revoke all on function public.reservar_avisos_email(text,integer) from public,anon,authenticated;
grant execute on function public.reservar_avisos_email(text,integer) to service_role;

