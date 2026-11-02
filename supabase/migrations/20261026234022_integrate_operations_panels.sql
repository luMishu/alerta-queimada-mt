alter table public.denuncias add column versao bigint not null default 1;

-- Operadores usam uma projeção operacional, sem o contato ou a identidade.
alter policy denuncias_ver_propria_ou_equipe on public.denuncias
using ((select auth.uid())=denunciante_id or (select private.tem_papel(array['administrador'])));
alter policy perfis_ver_proprio_ou_equipe on public.perfis
using ((select auth.uid())=id or (select private.tem_papel(array['administrador'])));

create function private.listar_ocorrencias(p_offset integer,p_limite integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_admin boolean;
begin
  if (select auth.uid()) is null or not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501'; end if;
  v_admin:=private.tem_papel(array['administrador']);
  return coalesce((select jsonb_agg(r.item order by r.criado_em desc,r.id) from (
    select d.id,d.criado_em,jsonb_build_object('id',d.id,'protocolo',d.protocolo,
      'status',d.status,'versao',d.versao,'criado_em',d.criado_em,'descricao',d.descricao,
      'municipio',d.municipio,'anonima',d.denunciante_id is null,
      'userEmail',case when v_admin then u.email else null end,
      'detalhes',case when v_admin then d.detalhes else d.detalhes-'contato' end,
      'historico_status',coalesce((select jsonb_agg(jsonb_build_object('status_novo',h.status_novo,'criado_em',h.criado_em,'observacao',h.observacao) order by h.criado_em,h.id) from public.historico_status h where h.denuncia_id=d.id),'[]'::jsonb),
      'midias_denuncia',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'caminho_storage',m.caminho_storage,'tipo_midia',m.tipo_midia)) from public.midias_denuncia m where m.denuncia_id=d.id),'[]'::jsonb)) as item
    from public.denuncias d left join auth.users u on u.id=d.denunciante_id
    order by d.criado_em desc,d.id offset greatest(p_offset,0) limit least(greatest(p_limite,1),200)
  ) r),'[]'::jsonb);
end $$;
revoke all on function private.listar_ocorrencias(integer,integer) from public,anon;
grant execute on function private.listar_ocorrencias(integer,integer) to authenticated;
create function public.listar_ocorrencias(p_offset integer default 0,p_limite integer default 200)
returns jsonb language sql stable security invoker set search_path='' as $$ select private.listar_ocorrencias(p_offset,p_limite) $$;
revoke all on function public.listar_ocorrencias(integer,integer) from public,anon;
grant execute on function public.listar_ocorrencias(integer,integer) to authenticated;

create function private.atualizar_status_ocorrencia(p_id uuid,p_status text,p_observacao text,p_versao bigint)
returns void language plpgsql security definer set search_path='' as $$
declare v public.denuncias; v_admin boolean; v_nota text:=trim(coalesce(p_observacao,''));
begin
  if (select auth.uid()) is null or not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501'; end if;
  v_admin:=private.tem_papel(array['administrador']);
  if p_status is null or p_status not in ('recebida','em_analise','validada','encaminhada','resolvida','rejeitada','arquivada') or length(v_nota)>1000 then raise exception 'Status ou observação inválidos'; end if;
  select * into v from public.denuncias where id=p_id for update;
  if not found then raise exception 'Ocorrência não encontrada'; end if;
  if p_versao is distinct from v.versao then raise exception 'A ocorrência foi atualizada por outra pessoa. Atualize a lista antes de salvar.' using errcode='40001'; end if;
  if p_status=v.status and v_nota='' then return; end if;
  if not v_admin and p_status<>v.status and not (
    (v.status='recebida' and p_status in ('em_analise','rejeitada')) or
    (v.status in ('em_analise','validada') and p_status in ('encaminhada','resolvida','rejeitada')) or
    (v.status='encaminhada' and p_status in ('resolvida','rejeitada'))
  ) then raise exception 'Essa mudança de status exige um administrador'; end if;
  if p_status<>v.status and (p_status='rejeitada' or v.status in ('resolvida','rejeitada','arquivada')) and length(v_nota)<10 then
    raise exception 'Informe uma justificativa com pelo menos 10 caracteres'; end if;
  perform set_config('app.status_observacao',nullif(v_nota,''),true);
  update public.denuncias set status=p_status,versao=versao+1 where id=p_id;
  if p_status=v.status then
    insert into public.historico_status(denuncia_id,status_anterior,status_novo,alterado_por,observacao)
    values(p_id,v.status,p_status,(select auth.uid()),v_nota);
  end if;
  perform set_config('app.status_observacao','',true);
end $$;
revoke all on function private.atualizar_status_ocorrencia(uuid,text,text,bigint) from public,anon;
grant execute on function private.atualizar_status_ocorrencia(uuid,text,text,bigint) to authenticated;
create function public.atualizar_status_ocorrencia(p_id uuid,p_status text,p_observacao text,p_versao bigint)
returns void language sql security invoker set search_path='' as $$ select private.atualizar_status_ocorrencia(p_id,p_status,p_observacao,p_versao) $$;
revoke all on function public.atualizar_status_ocorrencia(uuid,text,text,bigint) from public,anon;
grant execute on function public.atualizar_status_ocorrencia(uuid,text,text,bigint) to authenticated;

create or replace function private.registrar_mudanca_status()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.status is distinct from new.status then
    insert into public.historico_status(denuncia_id,status_anterior,status_novo,alterado_por,observacao)
    values(new.id,old.status,new.status,(select auth.uid()),nullif(current_setting('app.status_observacao',true),''));
  end if;
  return new;
end $$;

create function private.midia_operacional_permitida(p_caminho text)
returns boolean language sql stable security definer set search_path='' as $$
  select (select auth.uid()) is not null and private.tem_papel(array['operador','administrador'])
    and exists(select 1 from public.midias_denuncia m where m.caminho_storage=p_caminho)
$$;
revoke all on function private.midia_operacional_permitida(text) from public,anon;
grant execute on function private.midia_operacional_permitida(text) to authenticated;
create policy equipe_midias_operacionais on storage.objects for select to authenticated
using(bucket_id='denuncias' and private.midia_operacional_permitida(name));

create function private.listar_usuarios_painel()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if (select auth.uid()) is null or not private.tem_papel(array['administrador']) then raise exception 'Acesso restrito ao administrador' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'nome',p.nome,'email',u.email,'papel',p.papel,'ativo',p.ativo,'criado_em',p.criado_em) order by p.criado_em desc,p.id) from public.perfis p join auth.users u on u.id=p.id),'[]'::jsonb);
end $$;
revoke all on function private.listar_usuarios_painel() from public,anon;
grant execute on function private.listar_usuarios_painel() to authenticated;
create function public.listar_usuarios_painel() returns jsonb language sql stable security invoker set search_path='' as $$ select private.listar_usuarios_painel() $$;
revoke all on function public.listar_usuarios_painel() from public,anon;
grant execute on function public.listar_usuarios_painel() to authenticated;

create function private.editar_usuario_painel(p_id uuid,p_nome text,p_papel text,p_ativo boolean)
returns void language plpgsql security definer set search_path='' as $$
declare v public.perfis;
begin
  -- Serializa mudanças de privilégios; impede perda do último administrador.
  perform pg_advisory_xact_lock(74219301);
  if (select auth.uid()) is null or not private.tem_papel(array['administrador']) then raise exception 'Acesso restrito ao administrador' using errcode='42501'; end if;
  if p_nome is null or length(trim(p_nome)) not between 3 and 150 or p_papel is null or p_papel not in ('cidadao','operador','administrador') or p_ativo is null then raise exception 'Dados de usuário inválidos'; end if;
  select * into v from public.perfis where id=p_id for update;
  if not found then raise exception 'Usuário não encontrado'; end if;
  if p_id=(select auth.uid()) and (p_papel<>'administrador' or not p_ativo) then raise exception 'Você não pode remover seu próprio acesso administrativo'; end if;
  if v.papel='administrador' and v.ativo and (p_papel<>'administrador' or not p_ativo)
    and not exists(select 1 from public.perfis where id<>p_id and papel='administrador' and ativo)
    then raise exception 'Mantenha pelo menos um administrador ativo'; end if;
  update public.perfis set nome=trim(p_nome),papel=p_papel,ativo=p_ativo where id=p_id;
  update auth.users set raw_app_meta_data=jsonb_set(coalesce(raw_app_meta_data,'{}'::jsonb),'{papel}',to_jsonb(p_papel),true) where id=p_id;
  if v.papel<>p_papel or v.ativo<>p_ativo then delete from auth.sessions where user_id=p_id; end if;
end $$;
revoke all on function private.editar_usuario_painel(uuid,text,text,boolean) from public,anon;
grant execute on function private.editar_usuario_painel(uuid,text,text,boolean) to authenticated;
create function public.editar_usuario_painel(p_id uuid,p_nome text,p_papel text,p_ativo boolean)
returns void language sql security invoker set search_path='' as $$ select private.editar_usuario_painel(p_id,p_nome,p_papel,p_ativo) $$;
revoke all on function public.editar_usuario_painel(uuid,text,text,boolean) from public,anon;
grant execute on function public.editar_usuario_painel(uuid,text,text,boolean) to authenticated;
create trigger auditar_perfis after update of nome,papel,ativo on public.perfis for each row execute function private.registrar_auditoria();
