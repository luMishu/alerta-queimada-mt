-- O navegador apresenta somente o segredo. O identificador operacional fica no servidor.
create index comprovantes_denuncia_hash_idx on private.comprovantes_denuncia(hash);

create function public.vincular_envio_anonimo(p_comprovante text,p_conta uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_protocolo text; v_count bigint;
begin
  if auth.uid() is distinct from p_conta or not private.sessao_ativa()
    or coalesce(auth.jwt()->'app_metadata'->>'papel','cidadao') <> 'cidadao'
    or not exists(select 1 from public.perfis where id=p_conta and papel='cidadao') then
    raise exception 'Acesso restrito ao cidadão' using errcode='42501';
  end if;
  if p_comprovante is null or p_comprovante !~ '^[a-f0-9]{64}$' then return false; end if;
  select min(d.protocolo), count(*) into v_protocolo,v_count
    from private.comprovantes_denuncia c join public.denuncias d on d.id=c.denuncia_id
    where c.hash=encode(sha256(convert_to(p_comprovante,'UTF8')),'hex') and c.expira_em>now();
  if v_count<>1 then return false; end if;
  return public.vincular_denuncia_anonima(v_protocolo,p_comprovante,p_conta);
end $$;
revoke all on function public.vincular_envio_anonimo(text,uuid) from public,anon;
grant execute on function public.vincular_envio_anonimo(text,uuid) to authenticated;

-- Restringe a mensagem à conta vinculada que aceitou avisos. Nenhum endereço
-- de e-mail é recebido ou retornado pelo endpoint.
create function public.enfileirar_mensagem_denuncia(p_denuncia uuid,p_envio uuid,p_mensagem text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v public.denuncias; v_mensagem text := trim(coalesce(p_mensagem,''));
begin
  if not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501';
  end if;
  if p_envio is null or length(v_mensagem) not between 1 and 1000 then
    raise exception 'Escreva uma mensagem de até 1.000 caracteres.';
  end if;
  select * into v from public.denuncias where id=p_denuncia for update;
  if not found then return false; end if;
  if exists(select 1 from private.avisos_status_email a join public.historico_status h on h.id=a.historico_id
    where h.id=p_envio and h.denuncia_id=v.id and h.alterado_por=auth.uid()
    and h.status_anterior=h.status_novo and h.observacao=v_mensagem) then return true; end if;
  if not exists(select 1 from private.destinatario_aviso_email(v.denunciante_id,v.id)) then return false; end if;
  if exists(select 1 from private.avisos_status_email a join public.historico_status h on h.id=a.historico_id
    where a.denuncia_id=v.id and h.status_anterior=h.status_novo and a.criado_em>now()-interval '5 minutes') then
    raise exception 'Já foi enfileirada uma mensagem para esta denúncia nos últimos 5 minutos.';
  end if;

  insert into public.historico_status(id,denuncia_id,status_anterior,status_novo,alterado_por,observacao)
  values(p_envio,v.id,v.status,v.status,auth.uid(),v_mensagem);
  insert into private.avisos_status_email(historico_id,denuncia_id,usuario_id,status_novo,tipo)
  values(p_envio,v.id,v.denunciante_id,v.status,'status');
  insert into public.logs_auditoria(ator_id,acao,entidade,registro_id)
  values(auth.uid(),'INSERT','mensagens_denuncia',p_envio);
  return true;
end $$;
revoke all on function public.enfileirar_mensagem_denuncia(uuid,uuid,text) from public,anon;
grant execute on function public.enfileirar_mensagem_denuncia(uuid,uuid,text) to authenticated;
