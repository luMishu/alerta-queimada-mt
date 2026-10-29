-- Confere sessão real e conta ativa em todas as operações autenticadas.
-- SECURITY DEFINER é necessário apenas para consultar auth.sessions sem expor
-- essa tabela. A função fica em private e só examina a identidade do chamador.
create or replace function private.sessao_ativa()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.sessions s
    join auth.users u on u.id=s.user_id
    join public.perfis p on p.id=u.id
    where u.id=(select auth.uid())
      and s.id::text=((select auth.jwt())->>'session_id')
      and (s.not_after is null or s.not_after > now())
      and u.email_confirmed_at is not null and p.ativo
  );
$$;
revoke all on function private.sessao_ativa() from public, anon;
grant execute on function private.sessao_ativa() to authenticated, service_role;

-- Exige que o papel assinado e o papel atual do perfil coincidam. Uma
-- redução de privilégios no banco passa a valer mesmo com JWT ainda válido.
create or replace function private.tem_papel(papeis text[])
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.sessao_ativa() and exists (
    select 1 from public.perfis p where p.id=(select auth.uid()) and p.ativo
      and p.papel=any(papeis)
      and p.papel=((select auth.jwt())->'app_metadata'->>'papel')
  );
$$;
revoke all on function private.tem_papel(text[]) from public, anon;
grant execute on function private.tem_papel(text[]) to authenticated, service_role;

do $$ declare tabela text; begin
  foreach tabela in array array['perfis','denuncias','midias_denuncia','validacoes_denuncia','historico_status','atribuicoes_denuncia','tentativas_submissao','logs_auditoria'] loop
    execute format('create policy exigir_sessao_ativa on public.%I as restrictive for all to authenticated using ((select private.sessao_ativa())) with check ((select private.sessao_ativa()))',tabela);
  end loop;
end $$;
