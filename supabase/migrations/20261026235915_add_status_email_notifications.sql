create table private.avisos_status_email (
  id uuid primary key default gen_random_uuid(),
  historico_id uuid not null unique references public.historico_status(id) on delete cascade,
  denuncia_id uuid not null references public.denuncias(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  status_novo text not null,
  estado text not null default 'pendente' check(estado in ('pendente','processando','enviado','cancelado','falhou')),
  tentativas integer not null default 0,
  tentar_em timestamptz not null default now(),
  reserva_token uuid,
  reserva_ate timestamptz,
  provedor_id text,
  ultimo_erro text,
  criado_em timestamptz not null default now(),
  enviado_em timestamptz
);
alter table private.avisos_status_email enable row level security;
revoke all on private.avisos_status_email from public,anon,authenticated;
grant all on private.avisos_status_email to service_role;
create index avisos_status_email_pendentes on private.avisos_status_email(tentar_em) where estado in ('pendente','processando');
create index avisos_status_email_denuncia on private.avisos_status_email(denuncia_id,criado_em desc);
create index avisos_status_email_usuario on private.avisos_status_email(usuario_id);

create table private.config_avisos_email (
  id boolean primary key default true check(id),
  chave_hash text not null,
  habilitado boolean not null default false
);
alter table private.config_avisos_email enable row level security;
revoke all on private.config_avisos_email from public,anon,authenticated;
grant all on private.config_avisos_email to service_role;

create function private.enfileirar_aviso_status()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status_anterior is not null and new.status_anterior is distinct from new.status_novo then
    insert into private.avisos_status_email(historico_id,denuncia_id,usuario_id,status_novo)
    select new.id,new.denuncia_id,d.denunciante_id,new.status_novo
    from public.denuncias d join public.perfis p on p.id=d.denunciante_id
    join auth.users u on u.id=p.id
    where d.id=new.denuncia_id and p.ativo and p.notif_email and u.email_confirmed_at is not null
    on conflict(historico_id) do nothing;
  end if;
  return new;
end $$;
revoke all on function private.enfileirar_aviso_status() from public,anon,authenticated;
create trigger enfileirar_email_apos_status after insert on public.historico_status for each row execute function private.enfileirar_aviso_status();

create function public.autorizar_avisos_email(p_chave text)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(select 1 from private.config_avisos_email where id and habilitado
    and chave_hash=encode(sha256(convert_to(p_chave,'UTF8')),'hex'))
$$;
revoke all on function public.autorizar_avisos_email(text) from public,anon,authenticated;
grant execute on function public.autorizar_avisos_email(text) to service_role;

-- A tarefa de serviço não recebe leitura geral de auth.users. Esta função
-- privada devolve somente o destino confirmado e elegível de uma denúncia.
create function private.destinatario_aviso_email(p_usuario uuid,p_denuncia uuid)
returns table(email text,protocolo text) language sql stable security definer set search_path='' as $$
  select u.email::text,d.protocolo from public.denuncias d
  join public.perfis p on p.id=d.denunciante_id join auth.users u on u.id=p.id
  where d.id=p_denuncia and p.id=p_usuario and p.ativo and p.notif_email
    and u.email_confirmed_at is not null and u.email is not null
$$;
revoke all on function private.destinatario_aviso_email(uuid,uuid) from public,anon,authenticated;
grant execute on function private.destinatario_aviso_email(uuid,uuid) to service_role;

create function public.reservar_avisos_email(p_chave text,p_limite integer default 5)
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
      'destinatario',r.email,'protocolo',r.protocolo,'status',v.status_novo));
  end loop;
  return jobs;
end $$;
revoke all on function public.reservar_avisos_email(text,integer) from public,anon,authenticated;
grant execute on function public.reservar_avisos_email(text,integer) to service_role;

create function public.finalizar_aviso_email(p_chave text,p_id uuid,p_reserva uuid,p_provedor_id text,p_erro text,p_repetir boolean default true)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if not public.autorizar_avisos_email(p_chave) then raise exception 'Executor não autorizado' using errcode='42501'; end if;
  update private.avisos_status_email set
    estado=case when p_provedor_id is not null then 'enviado' when p_repetir and tentativas<5 then 'pendente' else 'falhou' end,
    provedor_id=left(p_provedor_id,150),ultimo_erro=left(p_erro,100),
    enviado_em=case when p_provedor_id is not null then now() else null end,
    tentar_em=now()+make_interval(secs=>least(3600,(power(2,tentativas)*60)::integer)),
    reserva_ate=null,reserva_token=null
  where id=p_id and reserva_token=p_reserva and estado='processando';
  return found;
end $$;
revoke all on function public.finalizar_aviso_email(text,uuid,uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.finalizar_aviso_email(text,uuid,uuid,text,text,boolean) to service_role;

create function private.listar_avisos_email(p_denuncia uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if (select auth.uid()) is null or not private.tem_papel(array['administrador']) then raise exception 'Acesso restrito ao administrador' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('estado',r.estado,'tentativas',r.tentativas,'erro',r.ultimo_erro,'criado_em',r.criado_em,'enviado_em',r.enviado_em) order by r.criado_em desc) from (select * from private.avisos_status_email where denuncia_id=p_denuncia order by criado_em desc limit 10) r),'[]'::jsonb);
end $$;
revoke all on function private.listar_avisos_email(uuid) from public,anon;
grant execute on function private.listar_avisos_email(uuid) to authenticated;
create function public.listar_avisos_email(p_denuncia uuid)
returns jsonb language sql stable security invoker set search_path='' as $$ select private.listar_avisos_email(p_denuncia) $$;
revoke all on function public.listar_avisos_email(uuid) from public,anon;
grant execute on function public.listar_avisos_email(uuid) to authenticated;
