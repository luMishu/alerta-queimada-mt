create function private.auditar_cadastro()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  administrador uuid;
begin
  if private.tem_papel(array['administrador']) then
    administrador := auth.uid();
  end if;
  insert into public.logs_auditoria (ator_id, acao, entidade, registro_id, dados_novos)
  values (administrador, 'INSERT', 'perfis', new.id,
    jsonb_build_object('evento', 'conta_criada', 'nome', new.nome, 'papel', new.papel));

  if exists (select 1 from auth.users u where u.id = new.id and u.email_confirmed_at is not null) then
    insert into public.logs_auditoria (acao, entidade, registro_id, dados_anteriores, dados_novos)
    values ('UPDATE', 'perfis', new.id,
      jsonb_build_object('nome', new.nome, 'email_confirmado', false),
      jsonb_build_object('evento', 'email_confirmado', 'nome', new.nome, 'email_confirmado', true));
  end if;
  return new;
end;
$$;

create function private.auditar_confirmacao_email()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.logs_auditoria (acao, entidade, registro_id, dados_anteriores, dados_novos)
  select 'UPDATE', 'perfis', p.id,
    jsonb_build_object('nome', p.nome, 'email_confirmado', false),
    jsonb_build_object('evento', 'email_confirmado', 'nome', p.nome, 'email_confirmado', true)
  from public.perfis p where p.id = new.id;
  return new;
end;
$$;

revoke all on function private.auditar_cadastro() from public, anon, authenticated;
revoke all on function private.auditar_confirmacao_email() from public, anon, authenticated;

create trigger auditar_criacao_conta
after insert on public.perfis
for each row execute function private.auditar_cadastro();

create trigger auditar_email_confirmado
after update of email_confirmed_at on auth.users
for each row
when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
execute function private.auditar_confirmacao_email();

create or replace function public.detalhar_auditoria(p_log uuid)
returns table(campo text, anterior jsonb, novo jsonb, anterior_registrado boolean, novo_registrado boolean)
language sql stable security invoker set search_path = ''
as $$
  with evento as (
    select * from public.logs_auditoria where id=p_log
      and (select private.tem_papel(array['administrador']))
  )
  select campos.chave, l.dados_anteriores -> campos.chave, l.dados_novos -> campos.chave,
    coalesce(l.dados_anteriores ? campos.chave, false),
    coalesce(l.dados_novos ? campos.chave, false)
  from evento l
  join (values
    ('denuncias', 'status'), ('denuncias', 'prioridade'),
    ('denuncias', 'municipio'), ('denuncias', 'estado'),
    ('perfis', 'email_confirmado'), ('perfis', 'nome'), ('perfis', 'papel'), ('perfis', 'ativo'),
    ('midias_denuncia', 'tipo_midia'),
    ('validacoes_denuncia', 'resultado'), ('validacoes_denuncia', 'confianca'),
    ('atribuicoes_denuncia', 'ativa'), ('atribuicoes_denuncia', 'encerrado_em'),
    ('vinculos_operacionais', 'justificativa')
  ) campos(entidade, chave) on campos.entidade = l.entidade
  where (l.dados_anteriores -> campos.chave) is distinct from (l.dados_novos -> campos.chave)
  union all
  select 'conta_vinculada', to_jsonb('Sem vínculo'::text),
    to_jsonb(coalesce(p.nome, 'Conta vinculada sem nome disponível')), true, true
  from evento l
  left join public.perfis p on p.id::text=l.dados_novos->>'denunciante_id'
  where l.entidade='denuncias' and l.acao='UPDATE'
    and l.dados_anteriores ? 'denunciante_id'
    and l.dados_anteriores->>'denunciante_id' is null
    and l.dados_novos->>'denunciante_id' is not null
  order by 1;
$$;

