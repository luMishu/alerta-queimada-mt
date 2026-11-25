-- Enfileira a confirmação para o titular que acabou de confirmar um vínculo.
-- Reaproveita a entrada inicial do histórico e o índice de protocolo único.
create function private.enfileirar_protocolo_apos_vinculo()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into private.avisos_status_email(historico_id,denuncia_id,usuario_id,status_novo,tipo)
  select h.id,new.id,new.denunciante_id,'recebida','protocolo'
  from public.historico_status h
  join public.perfis p on p.id=new.denunciante_id
  join auth.users u on u.id=p.id
  where h.denuncia_id=new.id and h.status_anterior is null and h.status_novo='recebida'
    and p.ativo and p.notif_email and u.email_confirmed_at is not null
    and exists(select 1 from private.comprovantes_denuncia c where c.denuncia_id=new.id and c.consumido)
  order by h.criado_em,h.id limit 1
  on conflict do nothing;
  return new;
end $$;
revoke all on function private.enfileirar_protocolo_apos_vinculo() from public,anon,authenticated;
create trigger enfileirar_protocolo_apos_vinculo after update of denunciante_id on public.denuncias
  for each row when (old.denunciante_id is null and new.denunciante_id is not null)
  execute function private.enfileirar_protocolo_apos_vinculo();

create or replace function private.listar_avisos_email(p_denuncia uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if (select auth.uid()) is null or not private.tem_papel(array['administrador']) then
    raise exception 'Acesso restrito ao administrador' using errcode='42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('tipo',r.tipo,'estado',r.estado,'tentativas',r.tentativas,
      'erro',r.ultimo_erro,'criado_em',r.criado_em,'enviado_em',r.enviado_em) order by r.criado_em desc)
    from (select * from private.avisos_status_email where denuncia_id=p_denuncia order by criado_em desc,id desc limit 10) r
  ),'[]'::jsonb);
end $$;
