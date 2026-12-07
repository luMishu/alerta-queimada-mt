create function public.detalhar_auditoria(p_log uuid)
returns table(campo text, anterior jsonb, novo jsonb, anterior_registrado boolean, novo_registrado boolean)
language sql stable security invoker set search_path = ''
as $$
  select campos.chave, l.dados_anteriores -> campos.chave, l.dados_novos -> campos.chave,
    coalesce(l.dados_anteriores ? campos.chave, false),
    coalesce(l.dados_novos ? campos.chave, false)
  from public.logs_auditoria l
  join (values
    ('denuncias', 'status'), ('denuncias', 'prioridade'),
    ('denuncias', 'municipio'), ('denuncias', 'estado'),
    ('perfis', 'nome'), ('perfis', 'papel'), ('perfis', 'ativo'),
    ('midias_denuncia', 'tipo_midia'),
    ('validacoes_denuncia', 'resultado'), ('validacoes_denuncia', 'confianca'),
    ('atribuicoes_denuncia', 'ativa'), ('atribuicoes_denuncia', 'encerrado_em'),
    ('vinculos_operacionais', 'justificativa')
  ) campos(entidade, chave) on campos.entidade = l.entidade
  where l.id = p_log
    and (select private.tem_papel(array['administrador']))
    and (l.dados_anteriores -> campos.chave) is distinct from (l.dados_novos -> campos.chave)
  order by campos.chave;
$$;

revoke all on function public.detalhar_auditoria(uuid) from public, anon;
grant execute on function public.detalhar_auditoria(uuid) to authenticated;
