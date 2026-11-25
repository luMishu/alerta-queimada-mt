-- A função de envio anterior guarda a chave de idempotência, mas ignora o
-- campo comprovante. Para novos envios, a chave deriva do segredo da aba.
create or replace function public.vincular_envio_anonimo(p_comprovante text,p_conta uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_protocolo text; v_count bigint; v_hash text; v_chave uuid; v_id uuid;
begin
  if auth.uid() is distinct from p_conta or not private.sessao_ativa()
    or coalesce(auth.jwt()->'app_metadata'->>'papel','cidadao') <> 'cidadao'
    or not exists(select 1 from public.perfis where id=p_conta and papel='cidadao') then
    raise exception 'Acesso restrito ao cidadão' using errcode='42501';
  end if;
  if p_comprovante is null or p_comprovante !~ '^[a-f0-9]{64}$' then return false; end if;
  v_hash := encode(sha256(convert_to(p_comprovante,'UTF8')),'hex');
  select min(d.protocolo), count(*) into v_protocolo,v_count
    from private.comprovantes_denuncia c join public.denuncias d on d.id=c.denuncia_id
    where c.hash=v_hash and c.expira_em>now();
  if v_count>1 then return false; end if;
  if v_count=0 then
    v_chave := (substr(v_hash,1,12)||'4'||substr(v_hash,14,3)||'8'||substr(v_hash,18,15))::uuid;
    select d.id,d.protocolo into v_id,v_protocolo
      from public.denuncias d
      where d.chave_envio=v_chave and d.denunciante_id is null
        and d.criado_em>now()-interval '7 days'
      for update of d;
    if not found then return false; end if;
    insert into private.comprovantes_denuncia(denuncia_id,hash)
      values(v_id,v_hash) on conflict(denuncia_id) do nothing;
  end if;
  return public.vincular_denuncia_anonima(v_protocolo,p_comprovante,p_conta);
end $$;
