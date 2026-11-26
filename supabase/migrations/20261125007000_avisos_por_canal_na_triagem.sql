-- A triagem usa a mesma fila nos dois painéis. Uma observação registrada pela
-- equipe também é uma atualização, mesmo quando a situação permanece igual.
create or replace function private.enfileirar_aviso_status()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (new.status_anterior is null and new.status_novo='recebida')
    or (new.status_anterior is not null and new.status_anterior is distinct from new.status_novo)
    or (new.status_anterior = new.status_novo and nullif(btrim(new.observacao),'') is not null
      and new.alterado_por=auth.uid() and private.tem_papel(array['operador','administrador'])) then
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

create or replace function private.enfileirar_aviso_telegram()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (new.status_anterior is null and new.status_novo='recebida')
    or (new.status_anterior is not null and new.status_anterior is distinct from new.status_novo)
    or (new.status_anterior = new.status_novo and nullif(btrim(new.observacao),'') is not null
      and new.alterado_por=auth.uid() and private.tem_papel(array['operador','administrador'])) then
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
