-- Para o bot saudar quem já está conectado: devolve o primeiro nome da conta ligada ao chat
-- ('' se o nome estiver vazio) ou null se o chat não estiver conectado. Só para o webhook (service_role).
create function private.nome_vinculo_telegram(p_chat_id bigint)
returns text language sql stable security definer set search_path='' as $$
  select coalesce(split_part(p.nome,' ',1),'') from private.vinculos_telegram v
  join public.perfis p on p.id=v.usuario_id
  where v.chat_id=p_chat_id and p.ativo
$$;
revoke all on function private.nome_vinculo_telegram(bigint) from public,anon,authenticated;
grant execute on function private.nome_vinculo_telegram(bigint) to service_role;
create function public.nome_vinculo_telegram(p_chat_id bigint)
returns text language sql stable security invoker set search_path='' as $$ select private.nome_vinculo_telegram(p_chat_id) $$;
revoke all on function public.nome_vinculo_telegram(bigint) from public,anon,authenticated;
grant execute on function public.nome_vinculo_telegram(bigint) to service_role;
