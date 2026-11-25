-- Avisos pelo Telegram: vínculo opcional feito pelo próprio titular, fila privada
-- e envio por Edge Function, no mesmo modelo dos avisos por e-mail.
-- Sem backfill: só denúncias e mudanças de status posteriores ao vínculo geram mensagens.
alter table public.perfis add column if not exists notif_telegram boolean not null default false;
grant update (notif_telegram) on public.perfis to authenticated;

-- O chat_id nunca é gravado em perfis nem entregue ao navegador.
create table private.vinculos_telegram (
  usuario_id uuid primary key references auth.users(id) on delete cascade,
  chat_id bigint not null unique,
  vinculado_em timestamptz not null default now()
);
-- Token de uso único (guardado só como hash), uma tentativa ativa por conta.
create table private.tokens_vinculo_telegram (
  token_hash text primary key,
  usuario_id uuid not null unique references auth.users(id) on delete cascade,
  expira_em timestamptz not null
);
alter table private.vinculos_telegram enable row level security;
alter table private.tokens_vinculo_telegram enable row level security;
revoke all on private.vinculos_telegram from public,anon,authenticated;
revoke all on private.tokens_vinculo_telegram from public,anon,authenticated;
grant all on private.vinculos_telegram to service_role;
grant all on private.tokens_vinculo_telegram to service_role;

create function private.desvincular_usuario_telegram(p_usuario uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  update public.perfis set notif_telegram=false where id=p_usuario;
  delete from private.vinculos_telegram where usuario_id=p_usuario;
  delete from private.tokens_vinculo_telegram where usuario_id=p_usuario;
end $$;
revoke all on function private.desvincular_usuario_telegram(uuid) from public,anon,authenticated;
grant execute on function private.desvincular_usuario_telegram(uuid) to service_role;

-- Titular autenticado: gera o código que vai no link t.me/<bot>?start=<código>.
create function private.gerar_vinculo_telegram()
returns text language plpgsql security definer set search_path='' as $$
declare v_token text;
begin
  if (select auth.uid()) is null or not private.sessao_ativa() then
    raise exception 'Entre novamente para conectar o Telegram' using errcode='42501';
  end if;
  v_token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  insert into private.tokens_vinculo_telegram(token_hash,usuario_id,expira_em)
  values(encode(sha256(convert_to(v_token,'UTF8')),'hex'),(select auth.uid()),now()+interval '10 minutes')
  on conflict(usuario_id) do update set token_hash=excluded.token_hash,expira_em=excluded.expira_em;
  return v_token;
end $$;
revoke all on function private.gerar_vinculo_telegram() from public,anon;
grant execute on function private.gerar_vinculo_telegram() to authenticated;
create function public.gerar_vinculo_telegram()
returns text language sql security invoker set search_path='' as $$ select private.gerar_vinculo_telegram() $$;
revoke all on function public.gerar_vinculo_telegram() from public,anon;
grant execute on function public.gerar_vinculo_telegram() to authenticated;

create function private.status_telegram()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if (select auth.uid()) is null or not private.sessao_ativa() then
    raise exception 'Entre novamente para ver o Telegram' using errcode='42501';
  end if;
  return jsonb_build_object(
    'vinculado',exists(select 1 from private.vinculos_telegram where usuario_id=(select auth.uid())),
    'avisos',coalesce((select notif_telegram from public.perfis where id=(select auth.uid())),false));
end $$;
revoke all on function private.status_telegram() from public,anon;
grant execute on function private.status_telegram() to authenticated;
create function public.status_telegram()
returns jsonb language sql stable security invoker set search_path='' as $$ select private.status_telegram() $$;
revoke all on function public.status_telegram() from public,anon;
grant execute on function public.status_telegram() to authenticated;

create function private.desvincular_telegram()
returns void language plpgsql security definer set search_path='' as $$
begin
  if (select auth.uid()) is null or not private.sessao_ativa() then
    raise exception 'Entre novamente para desconectar o Telegram' using errcode='42501';
  end if;
  perform private.desvincular_usuario_telegram((select auth.uid()));
end $$;
revoke all on function private.desvincular_telegram() from public,anon;
grant execute on function private.desvincular_telegram() to authenticated;
create function public.desvincular_telegram()
returns void language sql security invoker set search_path='' as $$ select private.desvincular_telegram() $$;
revoke all on function public.desvincular_telegram() from public,anon;
grant execute on function public.desvincular_telegram() to authenticated;

-- Webhook do bot (service_role): consome o código e grava o chat. Devolve o primeiro
-- nome para a saudação, ou null se o código for inválido, usado ou expirado.
create function private.confirmar_vinculo_telegram(p_token text,p_chat_id bigint)
returns text language plpgsql security definer set search_path='' as $$
declare v_usuario uuid; v_nome text;
begin
  delete from private.tokens_vinculo_telegram where expira_em<now();
  delete from private.tokens_vinculo_telegram
    where token_hash=encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex')
    returning usuario_id into v_usuario;
  if v_usuario is null then return null; end if;
  select split_part(p.nome,' ',1) into v_nome from public.perfis p
    join auth.users u on u.id=p.id
    where p.id=v_usuario and p.ativo and u.email_confirmed_at is not null;
  if not found then return null; end if;
  -- Um chat pertence a uma só conta: o vínculo anterior desse chat é desfeito.
  update public.perfis set notif_telegram=false
    where id in (select usuario_id from private.vinculos_telegram where chat_id=p_chat_id and usuario_id<>v_usuario);
  delete from private.vinculos_telegram where chat_id=p_chat_id and usuario_id<>v_usuario;
  insert into private.vinculos_telegram(usuario_id,chat_id) values(v_usuario,p_chat_id)
    on conflict(usuario_id) do update set chat_id=excluded.chat_id,vinculado_em=now();
  update public.perfis set notif_telegram=true where id=v_usuario;
  return coalesce(nullif(v_nome,''),'tudo certo');
end $$;
revoke all on function private.confirmar_vinculo_telegram(text,bigint) from public,anon,authenticated;
grant execute on function private.confirmar_vinculo_telegram(text,bigint) to service_role;
create function public.confirmar_vinculo_telegram(p_token text,p_chat_id bigint)
returns text language sql security invoker set search_path='' as $$ select private.confirmar_vinculo_telegram(p_token,p_chat_id) $$;
revoke all on function public.confirmar_vinculo_telegram(text,bigint) from public,anon,authenticated;
grant execute on function public.confirmar_vinculo_telegram(text,bigint) to service_role;

-- Comando /parar enviado no próprio Telegram.
create function private.desvincular_telegram_chat(p_chat_id bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_usuario uuid;
begin
  select usuario_id into v_usuario from private.vinculos_telegram where chat_id=p_chat_id;
  if v_usuario is null then return false; end if;
  perform private.desvincular_usuario_telegram(v_usuario);
  return true;
end $$;
revoke all on function private.desvincular_telegram_chat(bigint) from public,anon,authenticated;
grant execute on function private.desvincular_telegram_chat(bigint) to service_role;
create function public.desvincular_telegram_chat(p_chat_id bigint)
returns boolean language sql security invoker set search_path='' as $$ select private.desvincular_telegram_chat(p_chat_id) $$;
revoke all on function public.desvincular_telegram_chat(bigint) from public,anon,authenticated;
grant execute on function public.desvincular_telegram_chat(bigint) to service_role;

-- Fila privada, espelho da de e-mail (mesma chave de executor, mesmas regras de reserva).
create table private.avisos_telegram (
  id uuid primary key default gen_random_uuid(),
  historico_id uuid not null unique references public.historico_status(id) on delete cascade,
  denuncia_id uuid not null references public.denuncias(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  status_novo text not null,
  tipo text not null default 'status' check(tipo in ('status','protocolo')),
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
alter table private.avisos_telegram enable row level security;
revoke all on private.avisos_telegram from public,anon,authenticated;
grant all on private.avisos_telegram to service_role;
create index avisos_telegram_pendentes on private.avisos_telegram(tentar_em) where estado in ('pendente','processando');
create index avisos_telegram_denuncia on private.avisos_telegram(denuncia_id,criado_em desc);
create unique index avisos_telegram_protocolo_unico on private.avisos_telegram(denuncia_id) where tipo='protocolo';

create function private.enfileirar_aviso_telegram()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (new.status_anterior is null and new.status_novo='recebida')
    or (new.status_anterior is not null and new.status_anterior is distinct from new.status_novo) then
    insert into private.avisos_telegram(historico_id,denuncia_id,usuario_id,status_novo,tipo)
    select new.id,new.denuncia_id,d.denunciante_id,new.status_novo,
      case when new.status_anterior is null then 'protocolo' else 'status' end
    from public.denuncias d join public.perfis p on p.id=d.denunciante_id
    join auth.users u on u.id=p.id
    where d.id=new.denuncia_id and p.ativo and p.notif_telegram and u.email_confirmed_at is not null
      and exists(select 1 from private.vinculos_telegram v where v.usuario_id=p.id)
    on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function private.enfileirar_aviso_telegram() from public,anon,authenticated;
create trigger enfileirar_telegram_apos_status after insert on public.historico_status for each row execute function private.enfileirar_aviso_telegram();

-- O destino é conferido de novo na reserva: preferência, conta e vínculo podem ter mudado.
create function private.destinatario_aviso_telegram(p_usuario uuid,p_denuncia uuid)
returns table(chat_id bigint,protocolo text) language sql stable security definer set search_path='' as $$
  select v.chat_id,d.protocolo from public.denuncias d
  join public.perfis p on p.id=d.denunciante_id join auth.users u on u.id=p.id
  join private.vinculos_telegram v on v.usuario_id=p.id
  where d.id=p_denuncia and p.id=p_usuario and p.ativo and p.notif_telegram
    and u.email_confirmed_at is not null
$$;
revoke all on function private.destinatario_aviso_telegram(uuid,uuid) from public,anon,authenticated;
grant execute on function private.destinatario_aviso_telegram(uuid,uuid) to service_role;

create function public.reservar_avisos_telegram(p_chave text,p_limite integer default 5)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare v private.avisos_telegram; r record; jobs jsonb:='[]'::jsonb; lock_token uuid; obs text;
begin
  if not public.autorizar_avisos_email(p_chave) then raise exception 'Executor não autorizado' using errcode='42501'; end if;
  update private.avisos_telegram set estado='falhou',ultimo_erro='prazo_ou_tentativas_excedidos'
  where estado in ('pendente','processando') and (reserva_ate is null or reserva_ate<now())
    and (tentativas>=5 or criado_em<now()-interval '23 hours');
  for v in select * from private.avisos_telegram
    where estado in ('pendente','processando') and tentar_em<=now()
      and (reserva_ate is null or reserva_ate<now()) and tentativas<5
    order by tentar_em,id limit least(greatest(p_limite,1),5) for update skip locked
  loop
    select * into r from private.destinatario_aviso_telegram(v.usuario_id,v.denuncia_id);
    if not found then
      update private.avisos_telegram set estado='cancelado',ultimo_erro='preferencia_conta_ou_destino_indisponivel' where id=v.id;
      continue;
    end if;
    obs:=null;
    if v.tipo='status' then
      select nullif(left(btrim(h.observacao),1000),'') into obs from public.historico_status h where h.id=v.historico_id;
    end if;
    lock_token:=gen_random_uuid();
    update private.avisos_telegram set estado='processando',tentativas=tentativas+1,
      reserva_token=lock_token,reserva_ate=now()+interval '5 minutes' where id=v.id;
    jobs:=jobs||jsonb_build_array(jsonb_build_object('id',v.id,'reserva_token',lock_token,
      'chat_id',r.chat_id,'protocolo',r.protocolo,'status',v.status_novo,'tipo',v.tipo)
      ||case when obs is not null then jsonb_build_object('observacao',obs) else '{}'::jsonb end);
  end loop;
  return jobs;
end $$;
revoke all on function public.reservar_avisos_telegram(text,integer) from public,anon,authenticated;
grant execute on function public.reservar_avisos_telegram(text,integer) to service_role;

-- p_desvincular: o Telegram recusou o chat (bot bloqueado ou conta apagada); o vínculo cai.
create function public.finalizar_aviso_telegram(p_chave text,p_id uuid,p_reserva uuid,p_provedor_id text,p_erro text,p_repetir boolean default true,p_desvincular boolean default false)
returns boolean language plpgsql security invoker set search_path='' as $$
declare v_usuario uuid;
begin
  if not public.autorizar_avisos_email(p_chave) then raise exception 'Executor não autorizado' using errcode='42501'; end if;
  if p_desvincular then
    update private.avisos_telegram set estado='cancelado',ultimo_erro=left(p_erro,100),reserva_ate=null,reserva_token=null
    where id=p_id and reserva_token=p_reserva and estado='processando' returning usuario_id into v_usuario;
    if v_usuario is null then return false; end if;
    perform private.desvincular_usuario_telegram(v_usuario);
    return true;
  end if;
  update private.avisos_telegram set
    estado=case when p_provedor_id is not null then 'enviado' when p_repetir and tentativas<5 then 'pendente' else 'falhou' end,
    provedor_id=left(p_provedor_id,150),ultimo_erro=left(p_erro,100),
    enviado_em=case when p_provedor_id is not null then now() else null end,
    tentar_em=now()+make_interval(secs=>least(3600,(power(2,tentativas)*60)::integer)),
    reserva_ate=null,reserva_token=null
  where id=p_id and reserva_token=p_reserva and estado='processando';
  return found;
end $$;
revoke all on function public.finalizar_aviso_telegram(text,uuid,uuid,text,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.finalizar_aviso_telegram(text,uuid,uuid,text,text,boolean,boolean) to service_role;

-- Agendamento (só na plataforma hospedada; PGlite não tem pg_cron/pg_net).
-- Reaproveita a chave do executor e o JWT público do gateway já guardados no Vault.
do $$ begin
  if not exists(select 1 from pg_available_extensions where name='pg_cron')
    or not exists(select 1 from pg_available_extensions where name='pg_net') then return; end if;
  if not exists(select 1 from vault.decrypted_secrets where name='ff_status_email_worker')
    or not exists(select 1 from vault.decrypted_secrets where name='ff_status_email_gateway') then return; end if;
  if not exists(select 1 from cron.job where jobname='fire-force-telegram-notify') then
    perform cron.schedule('fire-force-telegram-notify','* * * * *',$job$
      select net.http_post(
        url:='https://gzvkfxjrvxioclgxrldq.supabase.co/functions/v1/telegram-notify',
        headers:=jsonb_build_object('Content-Type','application/json',
          'Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='ff_status_email_gateway'),
          'x-notification-key',(select decrypted_secret from vault.decrypted_secrets where name='ff_status_email_worker')),
        body:='{}'::jsonb,timeout_milliseconds:=120000);
    $job$);
  end if;
end $$;
