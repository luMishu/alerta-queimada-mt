create index idx_logs_auditoria_data_id on public.logs_auditoria(criado_em desc,id desc);

create or replace function private.listar_ocorrencias(p_offset integer,p_limite integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_admin boolean;
begin
  if (select auth.uid()) is null or not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501'; end if;
  v_admin:=private.tem_papel(array['administrador']);
  return coalesce((select jsonb_agg(r.item order by r.criado_em desc,r.id) from (
    select d.id,d.criado_em,jsonb_build_object('id',d.id,'protocolo',d.protocolo,'numero_operacional',d.numero_operacional,
      'status',d.status,'versao',d.versao,'criado_em',d.criado_em,'descricao',d.descricao,
      'municipio',d.municipio,'anonima',d.denunciante_id is null,
      'envio_anonimo', d.denunciante_id is null or (c.denuncia_id is not null or v.encontrado is true),
      'conta_vinculada_nome', case when d.denunciante_id is not null and (c.denuncia_id is not null or v.encontrado is true) then coalesce(p.nome, 'Conta vinculada sem nome disponível') end,
      'userEmail',case when v_admin then u.email else null end,
      'detalhes',case when v_admin then d.detalhes else d.detalhes-'contato' end,
      'historico_status',coalesce((select jsonb_agg(jsonb_build_object('status_novo',h.status_novo,'criado_em',h.criado_em,'observacao',h.observacao) order by h.criado_em,h.id) from public.historico_status h where h.denuncia_id=d.id),'[]'::jsonb),
      'midias_denuncia',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'caminho_storage',m.caminho_storage,'tipo_midia',m.tipo_midia)) from public.midias_denuncia m where m.denuncia_id=d.id),'[]'::jsonb)) as item
    from public.denuncias d
    left join private.comprovantes_denuncia c on c.denuncia_id=d.id and c.consumido
    left join lateral (
      select true as encontrado from public.logs_auditoria l
      where c.denuncia_id is null and l.registro_id=d.id and l.entidade='denuncias'
        and l.acao='UPDATE' and l.dados_anteriores ? 'denunciante_id'
        and l.dados_anteriores->>'denunciante_id' is null
        and l.dados_novos->>'denunciante_id'=d.denunciante_id::text
      limit 1
    ) v on true
    left join public.perfis p on p.id=d.denunciante_id and (c.denuncia_id is not null or v.encontrado is true)
    left join auth.users u on u.id=d.denunciante_id
    order by d.criado_em desc,d.id offset greatest(p_offset,0) limit least(greatest(p_limite,1),200)
  ) r),'[]'::jsonb);
end $$;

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
    ('perfis', 'nome'), ('perfis', 'papel'), ('perfis', 'ativo'),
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

