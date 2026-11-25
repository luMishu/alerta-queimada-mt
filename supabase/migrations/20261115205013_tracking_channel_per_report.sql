-- Canal de acompanhamento escolhido no envio de cada denúncia (detalhes->>'canal'):
-- 'email' ou 'telegram'. Denúncias antigas, sem o campo, continuam recebendo por e-mail.
-- A preferência geral notif_email do perfil segue valendo como desligamento total do e-mail.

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
      and coalesce(d.detalhes->>'canal','email')='email'
    on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function private.enfileirar_aviso_status() from public,anon,authenticated;

-- Conferido de novo na reserva: o canal pode ter mudado depois do enfileiramento.
create or replace function private.destinatario_aviso_email(p_usuario uuid,p_denuncia uuid)
returns table(email text,protocolo text) language sql stable security definer set search_path='' as $$
  select u.email::text,d.protocolo from public.denuncias d
  join public.perfis p on p.id=d.denunciante_id join auth.users u on u.id=p.id
  where d.id=p_denuncia and p.id=p_usuario and p.ativo and p.notif_email
    and u.email_confirmed_at is not null and u.email is not null
    and coalesce(d.detalhes->>'canal','email')='email'
$$;
revoke all on function private.destinatario_aviso_email(uuid,uuid) from public,anon,authenticated;
grant execute on function private.destinatario_aviso_email(uuid,uuid) to service_role;

-- Telegram: vale para a denúncia que escolheu o canal, com a conta conectada ao bot.
create or replace function private.enfileirar_aviso_telegram()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (new.status_anterior is null and new.status_novo='recebida')
    or (new.status_anterior is not null and new.status_anterior is distinct from new.status_novo) then
    insert into private.avisos_telegram(historico_id,denuncia_id,usuario_id,status_novo,tipo)
    select new.id,new.denuncia_id,d.denunciante_id,new.status_novo,
      case when new.status_anterior is null then 'protocolo' else 'status' end
    from public.denuncias d join public.perfis p on p.id=d.denunciante_id
    join auth.users u on u.id=p.id
    where d.id=new.denuncia_id and p.ativo and u.email_confirmed_at is not null
      and d.detalhes->>'canal'='telegram'
      and exists(select 1 from private.vinculos_telegram v where v.usuario_id=p.id)
    on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function private.enfileirar_aviso_telegram() from public,anon,authenticated;

create or replace function private.destinatario_aviso_telegram(p_usuario uuid,p_denuncia uuid)
returns table(chat_id bigint,protocolo text) language sql stable security definer set search_path='' as $$
  select v.chat_id,d.protocolo from public.denuncias d
  join public.perfis p on p.id=d.denunciante_id join auth.users u on u.id=p.id
  join private.vinculos_telegram v on v.usuario_id=p.id
  where d.id=p_denuncia and p.id=p_usuario and p.ativo
    and u.email_confirmed_at is not null and d.detalhes->>'canal'='telegram'
$$;
revoke all on function private.destinatario_aviso_telegram(uuid,uuid) from public,anon,authenticated;
grant execute on function private.destinatario_aviso_telegram(uuid,uuid) to service_role;

-- O botão "Abrir no Telegram" aparece depois do envio, quando o protocolo já foi
-- registrado. Ao conectar, o protocolo das denúncias das últimas 24 h que escolheram
-- Telegram entra na fila (uma vez por denúncia, pelo índice único de protocolo).
create or replace function private.confirmar_vinculo_telegram(p_token text,p_chat_id bigint)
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
  insert into private.avisos_telegram(historico_id,denuncia_id,usuario_id,status_novo,tipo)
  select h.id,d.id,d.denunciante_id,h.status_novo,'protocolo'
  from public.denuncias d join public.historico_status h on h.denuncia_id=d.id and h.status_anterior is null
  where d.denunciante_id=v_usuario and d.detalhes->>'canal'='telegram' and d.criado_em>now()-interval '24 hours'
  on conflict do nothing;
  return coalesce(nullif(v_nome,''),'tudo certo');
end $$;
revoke all on function private.confirmar_vinculo_telegram(text,bigint) from public,anon,authenticated;
grant execute on function private.confirmar_vinculo_telegram(text,bigint) to service_role;
