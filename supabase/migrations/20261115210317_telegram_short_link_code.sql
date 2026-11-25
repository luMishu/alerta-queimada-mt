-- Código de conexão curto (XXXX-XXXX, 32 símbolos sem O/0/I/1 = 40 bits), que vai no link
-- do bot e também pode ser colado na conversa quando o app abre o chat sem enviá-lo.
-- Vale 10 minutos, uma tentativa ativa por conta, guardado só como hash; o webhook limita
-- as tentativas por chat. A comparação ignora maiúsculas, espaços e hífen.

create or replace function private.gerar_vinculo_telegram()
returns text language plpgsql security definer set search_path='' as $$
declare
  v_alfabeto constant text:='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea:=decode(replace(gen_random_uuid()::text,'-',''),'hex');
  v_codigo text:='';
  i integer;
begin
  if (select auth.uid()) is null or not private.sessao_ativa() then
    raise exception 'Entre novamente para conectar o Telegram' using errcode='42501';
  end if;
  -- Bytes 0-5 e 10-11 do UUID v4 são totalmente aleatórios; 256 é múltiplo de 32.
  foreach i in array array[0,1,2,3,4,5,10,11] loop
    v_codigo:=v_codigo||substr(v_alfabeto,(get_byte(v_bytes,i)%32)+1,1);
  end loop;
  insert into private.tokens_vinculo_telegram(token_hash,usuario_id,expira_em)
  values(encode(sha256(convert_to(v_codigo,'UTF8')),'hex'),(select auth.uid()),now()+interval '10 minutes')
  on conflict(usuario_id) do update set token_hash=excluded.token_hash,expira_em=excluded.expira_em;
  return substr(v_codigo,1,4)||'-'||substr(v_codigo,5,4);
end $$;
revoke all on function private.gerar_vinculo_telegram() from public,anon;
grant execute on function private.gerar_vinculo_telegram() to authenticated;

create or replace function private.confirmar_vinculo_telegram(p_token text,p_chat_id bigint)
returns text language plpgsql security definer set search_path='' as $$
declare v_usuario uuid; v_nome text;
  v_codigo text:=upper(regexp_replace(coalesce(p_token,''),'[^A-Za-z0-9]','','g'));
begin
  delete from private.tokens_vinculo_telegram where expira_em<now();
  if v_codigo='' then return null; end if;
  delete from private.tokens_vinculo_telegram
    where token_hash=encode(sha256(convert_to(v_codigo,'UTF8')),'hex')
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
  -- Protocolo das denúncias recentes que escolheram Telegram, uma vez por denúncia.
  insert into private.avisos_telegram(historico_id,denuncia_id,usuario_id,status_novo,tipo)
  select h.id,d.id,d.denunciante_id,h.status_novo,'protocolo'
  from public.denuncias d join public.historico_status h on h.denuncia_id=d.id and h.status_anterior is null
  where d.denunciante_id=v_usuario and d.detalhes->>'canal'='telegram' and d.criado_em>now()-interval '24 hours'
  on conflict do nothing;
  return coalesce(nullif(v_nome,''),'tudo certo');
end $$;
revoke all on function private.confirmar_vinculo_telegram(text,bigint) from public,anon,authenticated;
grant execute on function private.confirmar_vinculo_telegram(text,bigint) to service_role;
