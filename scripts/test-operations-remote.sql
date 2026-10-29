-- Executar como proprietário em uma única conexão. Sempre termina com ROLLBACK.
begin;
do $$ declare a uuid:=gen_random_uuid(); o uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); os uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); begin
  perform set_config('fireforce_test.admin',a::text,true);
  perform set_config('fireforce_test.operator',o::text,true);
  perform set_config('fireforce_test.session',s::text,true);
  perform set_config('fireforce_test.operator_session',os::text,true);
  perform set_config('fireforce_test.report',r::text,true);
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data,raw_app_meta_data)
  values(a,'ff-test-'||a||'@example.invalid',now(),'{"nome":"TESTE TEMPORÁRIO ADMIN"}','{"papel":"administrador"}'),
        (o,'ff-test-'||o||'@example.invalid',now(),'{"nome":"TESTE TEMPORÁRIO OPERADOR"}','{"papel":"operador"}');
  update public.perfis set papel='administrador' where id=a;
  update public.perfis set papel='operador' where id=o;
  insert into auth.sessions(id,user_id) values(s,a),(os,o);
  insert into public.denuncias(id,denunciante_id,descricao,municipio,detalhes)
  values(r,a,'TESTE TEMPORÁRIO TRANSACIONAL - SEM OCORRÊNCIA REAL','Cuiabá','{"tipo":"queimada","gravidade":"pequeno","contato":"PRIVADO","endereco":{"municipio":"Cuiabá"}}');
end $$;
select set_config('request.jwt.claim.sub',current_setting('fireforce_test.operator'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('fireforce_test.operator'),'session_id',current_setting('fireforce_test.operator_session'),'role','authenticated','app_metadata',jsonb_build_object('papel','operador'))::text,true);
set local role authenticated;
do $$ declare r jsonb; begin
  select value into r from jsonb_array_elements(public.listar_ocorrencias()) where value->>'id'=current_setting('fireforce_test.report');
  if r is null or r#>>'{detalhes,contato}' is not null or r->>'userEmail' is not null then raise exception 'FAIL: projeção de operador'; end if;
  perform public.atualizar_status_ocorrencia(current_setting('fireforce_test.report')::uuid,'em_analise','TESTE: equipe verificando.',1);
  begin
    perform public.atualizar_status_ocorrencia(current_setting('fireforce_test.report')::uuid,'resolvida','',1);
    raise exception 'FAIL: versão antiga aceita';
  exception when sqlstate 'PT409' then null; end;
  begin
    perform public.listar_usuarios_painel();
    raise exception 'FAIL: operador listou usuários';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('fireforce_test.admin'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('fireforce_test.admin'),'session_id',current_setting('fireforce_test.session'),'role','authenticated','app_metadata',jsonb_build_object('papel','administrador'))::text,true);
set local role authenticated;
do $$ declare r jsonb; begin
  select value into r from jsonb_array_elements(public.listar_ocorrencias()) where value->>'id'=current_setting('fireforce_test.report');
  if r#>>'{detalhes,contato}'<>'PRIVADO' or (r->>'versao')::integer<>2 then raise exception 'FAIL: projeção de administrador'; end if;
  perform public.editar_usuario_painel(current_setting('fireforce_test.operator')::uuid,'TESTE TEMPORÁRIO EDITADO','operador',false);
end $$;
reset role;
do $$ begin
  if exists(select 1 from auth.sessions where id=current_setting('fireforce_test.operator_session')::uuid) then raise exception 'FAIL: sessão não revogada'; end if;
  if not exists(select 1 from public.historico_status where denuncia_id=current_setting('fireforce_test.report')::uuid and alterado_por=current_setting('fireforce_test.operator')::uuid and observacao='TESTE: equipe verificando.') then raise exception 'FAIL: histórico sem autor/nota'; end if;
end $$;
select jsonb_build_object('triagem',true,'conflito_bloqueado',true,'privacidade',true,'auditoria',true,'revogacao',true,'rollback_obrigatorio',true) as validacao;
rollback;
