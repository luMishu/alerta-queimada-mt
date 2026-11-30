-- A equipe recebe pares de IDs internos para montar grupos na lista.
create or replace function public.listar_agrupamentos_operacionais()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_array(relato_a,relato_b,coalesce(principal,private.principal_operacional(relato_a)))), '[]'::jsonb)
    from private.vinculos_operacionais
  );
end $$;

create or replace function private.atualizar_status_ocorrencia(p_id uuid,p_status text,p_observacao text,p_versao bigint)
returns void language plpgsql security definer set search_path='' as $$
declare
  v public.denuncias;
  v_admin boolean;
  v_nota text:=trim(coalesce(p_observacao,''));
  vinculadas uuid[];
  tem_encerrada boolean;
begin
  if (select auth.uid()) is null or not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501'; end if;
  v_admin:=private.tem_papel(array['administrador']);
  if p_status is null or p_status not in ('recebida','em_analise','validada','encaminhada','resolvida','rejeitada','arquivada') or length(v_nota)>1000 then raise exception 'Status ou observação inválidos'; end if;
  -- Mesmo bloqueio das operações de vínculo para congelar a composição do grupo.
  perform pg_advisory_xact_lock(28000500);
  select * into v from public.denuncias where id=p_id for update;
  if not found then raise exception 'Ocorrência não encontrada'; end if;
  if p_versao is distinct from v.versao then raise exception 'A ocorrência foi atualizada por outra pessoa. Atualize a lista antes de salvar.' using errcode='PT409'; end if;
  if not v_admin and p_status<>v.status and not (
    (v.status='recebida' and p_status in ('em_analise','rejeitada')) or
    (v.status in ('em_analise','validada') and p_status in ('encaminhada','resolvida','rejeitada')) or
    (v.status='encaminhada' and p_status in ('resolvida','rejeitada'))
  ) then raise exception 'Essa mudança de status exige um administrador'; end if;
  if p_status<>v.status and (p_status='rejeitada' or v.status in ('resolvida','rejeitada','arquivada')) and length(v_nota)<10 then
    raise exception 'Informe uma justificativa com pelo menos 10 caracteres'; end if;
  if private.principal_operacional(p_id) = p_id then
    with recursive grupo(id) as (
      select p_id
      union
      select case when r.relato_a=g.id then r.relato_b else r.relato_a end
      from grupo g join private.vinculos_operacionais r on r.relato_a=g.id or r.relato_b=g.id
    )
    select array_agg(d.id order by d.id) into vinculadas
    from grupo g join public.denuncias d on d.id=g.id
    where d.id<>p_id and d.status is distinct from p_status;

    perform 1 from public.denuncias where id=any(vinculadas) order by id for update;
    select exists (
      select 1 from public.denuncias
      where id=any(vinculadas) and status<>p_status
        and status in ('resolvida','rejeitada','arquivada')
    ) into tem_encerrada;
    if tem_encerrada and not v_admin then
      raise exception 'Há um relato vinculado já encerrado. A mudança do grupo exige um administrador.';
    end if;
    if vinculadas is not null and p_status='rejeitada' and length(v_nota)<10 then
      raise exception 'Informe uma justificativa com pelo menos 10 caracteres para invalidar os relatos vinculados.';
    end if;
    if tem_encerrada and length(v_nota)<10 then
      raise exception 'Informe uma justificativa com pelo menos 10 caracteres para alterar o relato vinculado já encerrado.';
    end if;
  end if;

  if p_status<>v.status or v_nota<>'' then
    perform set_config('app.status_observacao',nullif(v_nota,''),true);
    update public.denuncias set status=p_status,versao=versao+1 where id=p_id;
    if p_status=v.status then
      insert into public.historico_status(denuncia_id,status_anterior,status_novo,alterado_por,observacao)
      values(p_id,v.status,p_status,(select auth.uid()),v_nota);
    end if;
  end if;
  if vinculadas is not null then
    -- Os avisos individuais usam o histórico de cada relato. Não compartilhe
    -- a observação livre do principal com os outros denunciantes.
    perform set_config('app.status_observacao','Situação atualizada a partir do relato principal da mesma ocorrência.',true);
    update public.denuncias
    set status=p_status, versao=versao+1
    where id=any(vinculadas) and status is distinct from p_status;
  end if;
  perform set_config('app.status_observacao','',true);
end $$;
