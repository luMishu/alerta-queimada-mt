-- Conflito de versão é HTTP 409; não é falha interna HTTP 500.
-- Mantém bloqueio da linha, sessão, papel e histórico da implementação original.
create or replace function private.atualizar_status_ocorrencia(p_id uuid,p_status text,p_observacao text,p_versao bigint)
returns void language plpgsql security definer set search_path='' as $$
declare v public.denuncias; v_admin boolean; v_nota text:=trim(coalesce(p_observacao,''));
begin
  if (select auth.uid()) is null or not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501'; end if;
  v_admin:=private.tem_papel(array['administrador']);
  if p_status is null or p_status not in ('recebida','em_analise','validada','encaminhada','resolvida','rejeitada','arquivada') or length(v_nota)>1000 then raise exception 'Status ou observação inválidos'; end if;
  select * into v from public.denuncias where id=p_id for update;
  if not found then raise exception 'Ocorrência não encontrada'; end if;
  if p_versao is distinct from v.versao then raise exception 'A ocorrência foi atualizada por outra pessoa. Atualize a lista antes de salvar.' using errcode='PT409'; end if;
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
