-- Baseline reconstruído dos catálogos do projeto gzvkfxjrvxioclgxrldq.

-- Estado anterior à migration 20260920224518; sem dados de usuários.

set search_path = public, extensions;

create schema if not exists private;

revoke all on schema private from public, anon;

grant usage on schema private to authenticated, service_role;

create table "public"."denuncias" (
  "id" uuid default gen_random_uuid() not null,
  "denunciante_id" uuid not null,
  "descricao" text not null,
  "latitude" numeric(9,6) not null,
  "longitude" numeric(9,6) not null,
  "endereco_referencia" text,
  "municipio" text not null,
  "estado" character(2) default 'MT'::bpchar not null,
  "status" text default 'recebida'::text not null,
  "prioridade" text default 'media'::text not null,
  "data_ocorrencia" timestamp with time zone,
  "criado_em" timestamp with time zone default now() not null,
  "atualizado_em" timestamp with time zone default now() not null
);

alter table "public"."denuncias" enable row level security;

create table "public"."midias_denuncia" (
  "id" uuid default gen_random_uuid() not null,
  "denuncia_id" uuid not null,
  "enviado_por" uuid not null,
  "caminho_storage" text not null,
  "tipo_midia" text not null,
  "mime_type" text,
  "tamanho_bytes" bigint,
  "hash_sha256" text,
  "metadados" jsonb default '{}'::jsonb not null,
  "criado_em" timestamp with time zone default now() not null
);

alter table "public"."midias_denuncia" enable row level security;

create table "public"."validacoes_denuncia" (
  "id" uuid default gen_random_uuid() not null,
  "denuncia_id" uuid not null,
  "validador_id" uuid not null,
  "resultado" text not null,
  "confianca" numeric(5,2),
  "justificativa" text,
  "evidencias" jsonb default '{}'::jsonb not null,
  "criado_em" timestamp with time zone default now() not null,
  "atualizado_em" timestamp with time zone default now() not null
);

alter table "public"."validacoes_denuncia" enable row level security;

create table "public"."historico_status" (
  "id" uuid default gen_random_uuid() not null,
  "denuncia_id" uuid not null,
  "status_anterior" text,
  "status_novo" text not null,
  "alterado_por" uuid,
  "observacao" text,
  "criado_em" timestamp with time zone default now() not null
);

alter table "public"."historico_status" enable row level security;

create table "public"."atribuicoes_denuncia" (
  "id" uuid default gen_random_uuid() not null,
  "denuncia_id" uuid not null,
  "operador_id" uuid not null,
  "atribuido_por" uuid,
  "observacao" text,
  "ativa" boolean default true not null,
  "atribuido_em" timestamp with time zone default now() not null,
  "encerrado_em" timestamp with time zone
);

alter table "public"."atribuicoes_denuncia" enable row level security;

create table "public"."tentativas_submissao" (
  "id" uuid default gen_random_uuid() not null,
  "usuario_id" uuid,
  "hash_ip" text,
  "hash_dispositivo" text,
  "hash_conteudo" text,
  "resultado" text not null,
  "motivo" text,
  "criado_em" timestamp with time zone default now() not null
);

alter table "public"."tentativas_submissao" enable row level security;

create table "public"."logs_auditoria" (
  "id" uuid default gen_random_uuid() not null,
  "ator_id" uuid,
  "acao" text not null,
  "entidade" text not null,
  "registro_id" uuid,
  "dados_anteriores" jsonb,
  "dados_novos" jsonb,
  "criado_em" timestamp with time zone default now() not null
);

alter table "public"."logs_auditoria" enable row level security;

create table "public"."perfis" (
  "id" uuid not null,
  "nome" text not null,
  "telefone" text,
  "avatar_url" text,
  "papel" text default 'cidadao'::text not null,
  "ativo" boolean default true not null,
  "criado_em" timestamp with time zone default now() not null,
  "atualizado_em" timestamp with time zone default now() not null
);

alter table "public"."perfis" enable row level security;

alter table public."midias_denuncia" add constraint "midias_denuncia_denuncia_id_caminho_storage_key" UNIQUE (denuncia_id, caminho_storage);

alter table public."validacoes_denuncia" add constraint "validacoes_denuncia_resultado_check" CHECK ((resultado = ANY (ARRAY['valida'::text, 'invalida'::text, 'inconclusiva'::text])));

alter table public."perfis" add constraint "perfis_nome_check" CHECK (((char_length(TRIM(BOTH FROM nome)) >= 2) AND (char_length(TRIM(BOTH FROM nome)) <= 150)));

alter table public."perfis" add constraint "perfis_papel_check" CHECK ((papel = ANY (ARRAY['cidadao'::text, 'operador'::text, 'administrador'::text])));

alter table public."perfis" add constraint "perfis_pkey" PRIMARY KEY (id);

alter table public."denuncias" add constraint "denuncias_descricao_check" CHECK (((char_length(TRIM(BOTH FROM descricao)) >= 20) AND (char_length(TRIM(BOTH FROM descricao)) <= 5000)));

alter table public."denuncias" add constraint "denuncias_latitude_check" CHECK (((latitude >= ('-90'::integer)::numeric) AND (latitude <= (90)::numeric)));

alter table public."denuncias" add constraint "denuncias_longitude_check" CHECK (((longitude >= ('-180'::integer)::numeric) AND (longitude <= (180)::numeric)));

alter table public."denuncias" add constraint "denuncias_estado_check" CHECK ((estado ~ '^[A-Z]{2}$'::text));

alter table public."denuncias" add constraint "denuncias_status_check" CHECK ((status = ANY (ARRAY['recebida'::text, 'em_analise'::text, 'validada'::text, 'rejeitada'::text, 'encaminhada'::text, 'resolvida'::text, 'arquivada'::text])));

alter table public."denuncias" add constraint "denuncias_prioridade_check" CHECK ((prioridade = ANY (ARRAY['baixa'::text, 'media'::text, 'alta'::text, 'critica'::text])));

alter table public."denuncias" add constraint "denuncias_data_ocorrencia_check" CHECK (((data_ocorrencia IS NULL) OR (data_ocorrencia <= now())));

alter table public."denuncias" add constraint "denuncias_pkey" PRIMARY KEY (id);

alter table public."midias_denuncia" add constraint "midias_denuncia_tipo_midia_check" CHECK ((tipo_midia = ANY (ARRAY['imagem'::text, 'video'::text, 'audio'::text, 'documento'::text])));

alter table public."midias_denuncia" add constraint "midias_denuncia_tamanho_bytes_check" CHECK (((tamanho_bytes IS NULL) OR (tamanho_bytes > 0)));

alter table public."midias_denuncia" add constraint "midias_denuncia_hash_sha256_check" CHECK (((hash_sha256 IS NULL) OR (hash_sha256 ~ '^[a-fA-F0-9]{64}$'::text)));

alter table public."midias_denuncia" add constraint "midias_denuncia_metadados_check" CHECK ((jsonb_typeof(metadados) = 'object'::text));

alter table public."midias_denuncia" add constraint "midias_denuncia_pkey" PRIMARY KEY (id);

alter table public."validacoes_denuncia" add constraint "validacoes_denuncia_confianca_check" CHECK (((confianca >= (0)::numeric) AND (confianca <= (100)::numeric)));

alter table public."validacoes_denuncia" add constraint "validacoes_denuncia_evidencias_check" CHECK ((jsonb_typeof(evidencias) = 'object'::text));

alter table public."validacoes_denuncia" add constraint "validacoes_denuncia_pkey" PRIMARY KEY (id);

alter table public."validacoes_denuncia" add constraint "validacoes_denuncia_denuncia_id_validador_id_key" UNIQUE (denuncia_id, validador_id);

alter table public."historico_status" add constraint "historico_status_status_novo_check" CHECK ((status_novo = ANY (ARRAY['recebida'::text, 'em_analise'::text, 'validada'::text, 'rejeitada'::text, 'encaminhada'::text, 'resolvida'::text, 'arquivada'::text])));

alter table public."historico_status" add constraint "historico_status_status_anterior_check" CHECK (((status_anterior IS NULL) OR (status_anterior = ANY (ARRAY['recebida'::text, 'em_analise'::text, 'validada'::text, 'rejeitada'::text, 'encaminhada'::text, 'resolvida'::text, 'arquivada'::text]))));

alter table public."historico_status" add constraint "historico_status_pkey" PRIMARY KEY (id);

alter table public."atribuicoes_denuncia" add constraint "atribuicoes_denuncia_check" CHECK (((ativa AND (encerrado_em IS NULL)) OR ((NOT ativa) AND (encerrado_em IS NOT NULL))));

alter table public."atribuicoes_denuncia" add constraint "atribuicoes_denuncia_pkey" PRIMARY KEY (id);

alter table public."tentativas_submissao" add constraint "tentativas_submissao_resultado_check" CHECK ((resultado = ANY (ARRAY['aceita'::text, 'duplicada'::text, 'limite_excedido'::text, 'rejeitada'::text])));

alter table public."tentativas_submissao" add constraint "tentativas_submissao_pkey" PRIMARY KEY (id);

alter table public."logs_auditoria" add constraint "logs_auditoria_acao_check" CHECK ((acao = ANY (ARRAY['INSERT'::text, 'UPDATE'::text, 'DELETE'::text])));

alter table public."logs_auditoria" add constraint "logs_auditoria_pkey" PRIMARY KEY (id);

alter table public."midias_denuncia" add constraint "midias_denuncia_denuncia_id_fkey" FOREIGN KEY (denuncia_id) REFERENCES denuncias(id) ON DELETE CASCADE;

alter table public."midias_denuncia" add constraint "midias_denuncia_enviado_por_fkey" FOREIGN KEY (enviado_por) REFERENCES auth.users(id) ON DELETE RESTRICT;

alter table public."perfis" add constraint "perfis_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public."denuncias" add constraint "denuncias_denunciante_id_fkey" FOREIGN KEY (denunciante_id) REFERENCES auth.users(id) ON DELETE RESTRICT;

alter table public."validacoes_denuncia" add constraint "validacoes_denuncia_denuncia_id_fkey" FOREIGN KEY (denuncia_id) REFERENCES denuncias(id) ON DELETE CASCADE;

alter table public."validacoes_denuncia" add constraint "validacoes_denuncia_validador_id_fkey" FOREIGN KEY (validador_id) REFERENCES auth.users(id) ON DELETE RESTRICT;

alter table public."historico_status" add constraint "historico_status_denuncia_id_fkey" FOREIGN KEY (denuncia_id) REFERENCES denuncias(id) ON DELETE CASCADE;

alter table public."historico_status" add constraint "historico_status_alterado_por_fkey" FOREIGN KEY (alterado_por) REFERENCES auth.users(id) ON DELETE SET NULL;

alter table public."atribuicoes_denuncia" add constraint "atribuicoes_denuncia_denuncia_id_fkey" FOREIGN KEY (denuncia_id) REFERENCES denuncias(id) ON DELETE CASCADE;

alter table public."atribuicoes_denuncia" add constraint "atribuicoes_denuncia_operador_id_fkey" FOREIGN KEY (operador_id) REFERENCES auth.users(id) ON DELETE RESTRICT;

alter table public."atribuicoes_denuncia" add constraint "atribuicoes_denuncia_atribuido_por_fkey" FOREIGN KEY (atribuido_por) REFERENCES auth.users(id) ON DELETE SET NULL;

alter table public."tentativas_submissao" add constraint "tentativas_submissao_usuario_id_fkey" FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE SET NULL;

alter table public."logs_auditoria" add constraint "logs_auditoria_ator_id_fkey" FOREIGN KEY (ator_id) REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE INDEX idx_denuncias_denunciante ON public.denuncias USING btree (denunciante_id);

CREATE INDEX idx_denuncias_status_criado ON public.denuncias USING btree (status, criado_em DESC);

CREATE INDEX idx_denuncias_localizacao ON public.denuncias USING btree (latitude, longitude);

CREATE INDEX idx_midias_denuncia ON public.midias_denuncia USING btree (denuncia_id);

CREATE INDEX idx_midias_enviado_por ON public.midias_denuncia USING btree (enviado_por);

CREATE INDEX idx_validacoes_denuncia ON public.validacoes_denuncia USING btree (denuncia_id);

CREATE INDEX idx_validacoes_validador ON public.validacoes_denuncia USING btree (validador_id);

CREATE INDEX idx_historico_denuncia_criado ON public.historico_status USING btree (denuncia_id, criado_em DESC);

CREATE INDEX idx_historico_alterado_por ON public.historico_status USING btree (alterado_por);

CREATE INDEX idx_atribuicoes_denuncia ON public.atribuicoes_denuncia USING btree (denuncia_id);

CREATE INDEX idx_atribuicoes_operador ON public.atribuicoes_denuncia USING btree (operador_id);

CREATE UNIQUE INDEX uq_atribuicao_ativa_por_denuncia ON public.atribuicoes_denuncia USING btree (denuncia_id) WHERE ativa;

CREATE INDEX idx_atribuicoes_atribuido_por ON public.atribuicoes_denuncia USING btree (atribuido_por);

CREATE INDEX idx_tentativas_usuario_criado ON public.tentativas_submissao USING btree (usuario_id, criado_em DESC);

CREATE INDEX idx_tentativas_hash_ip_criado ON public.tentativas_submissao USING btree (hash_ip, criado_em DESC);

CREATE INDEX idx_logs_ator_criado ON public.logs_auditoria USING btree (ator_id, criado_em DESC);

CREATE INDEX idx_logs_entidade_registro ON public.logs_auditoria USING btree (entidade, registro_id);

CREATE OR REPLACE FUNCTION private.registrar_auditoria()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
begin
  v_id := case when tg_op = 'DELETE' then old.id else new.id end;

  insert into public.logs_auditoria
    (ator_id, acao, entidade, registro_id, dados_anteriores, dados_novos)
  values (
    (select auth.uid()),
    tg_op,
    tg_table_name,
    v_id,
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) else null end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) else null end
  );

  return case when tg_op = 'DELETE' then old else new end;
end;
$function$
;

revoke all on function "private"."registrar_auditoria"() from public, anon, authenticated;

grant execute on function "private"."registrar_auditoria"() to service_role;

CREATE OR REPLACE FUNCTION private.registrar_mudanca_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if old.status is distinct from new.status then
    insert into public.historico_status
      (denuncia_id, status_anterior, status_novo, alterado_por)
    values
      (new.id, old.status, new.status, (select auth.uid()));
  end if;
  return new;
end;
$function$
;

revoke all on function "private"."registrar_mudanca_status"() from public, anon, authenticated;

grant execute on function "private"."registrar_mudanca_status"() to service_role;

CREATE OR REPLACE FUNCTION private.tem_papel(papeis text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(
    ((select auth.jwt()) -> 'app_metadata' ->> 'papel') = any (papeis),
    false
  );
$function$
;

revoke all on function "private"."tem_papel"(papeis text[]) from public, anon, authenticated;

grant execute on function "private"."tem_papel"(papeis text[]) to authenticated;

grant execute on function "private"."tem_papel"(papeis text[]) to service_role;

CREATE OR REPLACE FUNCTION private.definir_atualizado_em()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.atualizado_em := now();
  return new;
end;
$function$
;

revoke all on function "private"."definir_atualizado_em"() from public, anon, authenticated;

grant execute on function "private"."definir_atualizado_em"() to authenticated;

grant execute on function "private"."definir_atualizado_em"() to service_role;

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$
;

revoke all on function "public"."rls_auto_enable"() from public, anon, authenticated;

grant execute on function "public"."rls_auto_enable"() to service_role;

CREATE OR REPLACE FUNCTION private.criar_perfil_novo_usuario()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.perfis (
    id, nome, telefone, cpf, nascimento, genero, cep, cidade, uf,
    notif_email, telefone_validado, termos_aceitos_em
  )
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'nome'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(coalesce(new.email, 'usuario'), '@', 1)
    ),
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'telefone', ''), '[^0-9]', '', 'g'), ''),
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'cpf', ''), '[^0-9]', '', 'g'), ''),
    nullif(new.raw_user_meta_data ->> 'nascimento', '')::date,
    nullif(new.raw_user_meta_data ->> 'genero', ''),
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'cep', ''), '[^0-9]', '', 'g'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'cidade'), ''),
    nullif(upper(trim(new.raw_user_meta_data ->> 'uf')), ''),
    coalesce((new.raw_user_meta_data ->> 'notif_email')::boolean, true),
    false,
    now()
  )
  on conflict (id) do nothing;
  return new;
end;
$function$
;

revoke all on function "private"."criar_perfil_novo_usuario"() from public, anon, authenticated;

grant execute on function "private"."criar_perfil_novo_usuario"() to service_role;

CREATE TRIGGER perfis_definir_atualizado_em BEFORE UPDATE ON public.perfis FOR EACH ROW EXECUTE FUNCTION private.definir_atualizado_em();

CREATE TRIGGER denuncias_definir_atualizado_em BEFORE UPDATE ON public.denuncias FOR EACH ROW EXECUTE FUNCTION private.definir_atualizado_em();

CREATE TRIGGER validacoes_definir_atualizado_em BEFORE UPDATE ON public.validacoes_denuncia FOR EACH ROW EXECUTE FUNCTION private.definir_atualizado_em();

CREATE TRIGGER criar_perfil_apos_cadastro AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION private.criar_perfil_novo_usuario();

CREATE TRIGGER registrar_mudanca_status_denuncia AFTER UPDATE OF status ON public.denuncias FOR EACH ROW EXECUTE FUNCTION private.registrar_mudanca_status();

CREATE TRIGGER auditar_denuncias AFTER INSERT OR DELETE OR UPDATE ON public.denuncias FOR EACH ROW EXECUTE FUNCTION private.registrar_auditoria();

CREATE TRIGGER auditar_midias_denuncia AFTER INSERT OR DELETE OR UPDATE ON public.midias_denuncia FOR EACH ROW EXECUTE FUNCTION private.registrar_auditoria();

CREATE TRIGGER auditar_validacoes_denuncia AFTER INSERT OR DELETE OR UPDATE ON public.validacoes_denuncia FOR EACH ROW EXECUTE FUNCTION private.registrar_auditoria();

CREATE TRIGGER auditar_atribuicoes_denuncia AFTER INSERT OR DELETE OR UPDATE ON public.atribuicoes_denuncia FOR EACH ROW EXECUTE FUNCTION private.registrar_auditoria();

create policy "perfis_ver_proprio_ou_equipe" on "public"."perfis" as PERMISSIVE for SELECT to "authenticated" using (((( SELECT auth.uid() AS uid) = id) OR ( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel)));

create policy "perfis_atualizar_proprio" on "public"."perfis" as PERMISSIVE for UPDATE to "authenticated" using ((( SELECT auth.uid() AS uid) = id)) with check ((( SELECT auth.uid() AS uid) = id));

create policy "denuncias_inserir_propria" on "public"."denuncias" as PERMISSIVE for INSERT to "authenticated" with check (((( SELECT auth.uid() AS uid) = denunciante_id) AND (status = 'recebida'::text)));

create policy "denuncias_ver_propria_ou_equipe" on "public"."denuncias" as PERMISSIVE for SELECT to "authenticated" using (((( SELECT auth.uid() AS uid) = denunciante_id) OR ( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel)));

create policy "denuncias_admin_excluir" on "public"."denuncias" as PERMISSIVE for DELETE to "authenticated" using (( SELECT private.tem_papel(ARRAY['administrador'::text]) AS tem_papel));

create policy "midias_ver_denuncia_permitida" on "public"."midias_denuncia" as PERMISSIVE for SELECT to "authenticated" using ((EXISTS ( SELECT 1
   FROM denuncias d
  WHERE (d.id = midias_denuncia.denuncia_id))));

create policy "midias_inserir_na_propria_denuncia" on "public"."midias_denuncia" as PERMISSIVE for INSERT to "authenticated" with check (((( SELECT auth.uid() AS uid) = enviado_por) AND (EXISTS ( SELECT 1
   FROM denuncias d
  WHERE ((d.id = midias_denuncia.denuncia_id) AND ((d.denunciante_id = ( SELECT auth.uid() AS uid)) OR ( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel)))))));

create policy "midias_excluir_propria_ou_admin" on "public"."midias_denuncia" as PERMISSIVE for DELETE to "authenticated" using (((enviado_por = ( SELECT auth.uid() AS uid)) OR ( SELECT private.tem_papel(ARRAY['administrador'::text]) AS tem_papel)));

create policy "validacoes_ver_denuncia_permitida" on "public"."validacoes_denuncia" as PERMISSIVE for SELECT to "authenticated" using ((EXISTS ( SELECT 1
   FROM denuncias d
  WHERE (d.id = validacoes_denuncia.denuncia_id))));

create policy "validacoes_equipe_inserir" on "public"."validacoes_denuncia" as PERMISSIVE for INSERT to "authenticated" with check (((( SELECT auth.uid() AS uid) = validador_id) AND ( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel)));

create policy "validacoes_equipe_atualizar" on "public"."validacoes_denuncia" as PERMISSIVE for UPDATE to "authenticated" using ((((validador_id = ( SELECT auth.uid() AS uid)) AND ( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel)) OR ( SELECT private.tem_papel(ARRAY['administrador'::text]) AS tem_papel))) with check (( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel));

create policy "historico_ver_denuncia_permitida" on "public"."historico_status" as PERMISSIVE for SELECT to "authenticated" using ((EXISTS ( SELECT 1
   FROM denuncias d
  WHERE (d.id = historico_status.denuncia_id))));

create policy "atribuicoes_equipe_ver" on "public"."atribuicoes_denuncia" as PERMISSIVE for SELECT to "authenticated" using (( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel));

create policy "atribuicoes_equipe_inserir" on "public"."atribuicoes_denuncia" as PERMISSIVE for INSERT to "authenticated" with check (( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel));

create policy "atribuicoes_equipe_atualizar" on "public"."atribuicoes_denuncia" as PERMISSIVE for UPDATE to "authenticated" using (( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel)) with check (( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel));

create policy "tentativas_inserir_propria" on "public"."tentativas_submissao" as PERMISSIVE for INSERT to "authenticated" with check ((( SELECT auth.uid() AS uid) = usuario_id));

create policy "tentativas_ver_propria_ou_equipe" on "public"."tentativas_submissao" as PERMISSIVE for SELECT to "authenticated" using (((( SELECT auth.uid() AS uid) = usuario_id) OR ( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel)));

create policy "logs_admin_ver" on "public"."logs_auditoria" as PERMISSIVE for SELECT to "authenticated" using (( SELECT private.tem_papel(ARRAY['administrador'::text]) AS tem_papel));

create policy "denuncias_atualizar_autorizada" on "public"."denuncias" as PERMISSIVE for UPDATE to "authenticated" using ((((( SELECT auth.uid() AS uid) = denunciante_id) AND (status = 'recebida'::text)) OR ( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel))) with check ((((( SELECT auth.uid() AS uid) = denunciante_id) AND (status = 'recebida'::text)) OR ( SELECT private.tem_papel(ARRAY['operador'::text, 'administrador'::text]) AS tem_papel)));

revoke all on table "public"."denuncias" from anon, authenticated, service_role;

revoke all on table "public"."midias_denuncia" from anon, authenticated, service_role;

revoke all on table "public"."validacoes_denuncia" from anon, authenticated, service_role;

revoke all on table "public"."historico_status" from anon, authenticated, service_role;

revoke all on table "public"."atribuicoes_denuncia" from anon, authenticated, service_role;

revoke all on table "public"."tentativas_submissao" from anon, authenticated, service_role;

revoke all on table "public"."logs_auditoria" from anon, authenticated, service_role;

revoke all on table "public"."perfis" from anon, authenticated, service_role;

grant INSERT on "public"."denuncias" to "service_role";

grant SELECT on "public"."denuncias" to "service_role";

grant UPDATE on "public"."denuncias" to "service_role";

grant DELETE on "public"."denuncias" to "service_role";

grant TRUNCATE on "public"."denuncias" to "service_role";

grant REFERENCES on "public"."denuncias" to "service_role";

grant TRIGGER on "public"."denuncias" to "service_role";

grant INSERT on "public"."denuncias" to "authenticated";

grant SELECT on "public"."denuncias" to "authenticated";

grant UPDATE on "public"."denuncias" to "authenticated";

grant DELETE on "public"."denuncias" to "authenticated";

grant INSERT on "public"."midias_denuncia" to "service_role";

grant SELECT on "public"."midias_denuncia" to "service_role";

grant UPDATE on "public"."midias_denuncia" to "service_role";

grant DELETE on "public"."midias_denuncia" to "service_role";

grant TRUNCATE on "public"."midias_denuncia" to "service_role";

grant REFERENCES on "public"."midias_denuncia" to "service_role";

grant TRIGGER on "public"."midias_denuncia" to "service_role";

grant INSERT on "public"."midias_denuncia" to "authenticated";

grant SELECT on "public"."midias_denuncia" to "authenticated";

grant DELETE on "public"."midias_denuncia" to "authenticated";

grant INSERT on "public"."validacoes_denuncia" to "service_role";

grant SELECT on "public"."validacoes_denuncia" to "service_role";

grant UPDATE on "public"."validacoes_denuncia" to "service_role";

grant DELETE on "public"."validacoes_denuncia" to "service_role";

grant TRUNCATE on "public"."validacoes_denuncia" to "service_role";

grant REFERENCES on "public"."validacoes_denuncia" to "service_role";

grant TRIGGER on "public"."validacoes_denuncia" to "service_role";

grant INSERT on "public"."validacoes_denuncia" to "authenticated";

grant SELECT on "public"."validacoes_denuncia" to "authenticated";

grant UPDATE on "public"."validacoes_denuncia" to "authenticated";

grant INSERT on "public"."historico_status" to "service_role";

grant SELECT on "public"."historico_status" to "service_role";

grant UPDATE on "public"."historico_status" to "service_role";

grant DELETE on "public"."historico_status" to "service_role";

grant TRUNCATE on "public"."historico_status" to "service_role";

grant REFERENCES on "public"."historico_status" to "service_role";

grant TRIGGER on "public"."historico_status" to "service_role";

grant SELECT on "public"."historico_status" to "authenticated";

grant INSERT on "public"."atribuicoes_denuncia" to "service_role";

grant SELECT on "public"."atribuicoes_denuncia" to "service_role";

grant UPDATE on "public"."atribuicoes_denuncia" to "service_role";

grant DELETE on "public"."atribuicoes_denuncia" to "service_role";

grant TRUNCATE on "public"."atribuicoes_denuncia" to "service_role";

grant REFERENCES on "public"."atribuicoes_denuncia" to "service_role";

grant TRIGGER on "public"."atribuicoes_denuncia" to "service_role";

grant INSERT on "public"."atribuicoes_denuncia" to "authenticated";

grant SELECT on "public"."atribuicoes_denuncia" to "authenticated";

grant UPDATE on "public"."atribuicoes_denuncia" to "authenticated";

grant INSERT on "public"."tentativas_submissao" to "service_role";

grant SELECT on "public"."tentativas_submissao" to "service_role";

grant UPDATE on "public"."tentativas_submissao" to "service_role";

grant DELETE on "public"."tentativas_submissao" to "service_role";

grant TRUNCATE on "public"."tentativas_submissao" to "service_role";

grant REFERENCES on "public"."tentativas_submissao" to "service_role";

grant TRIGGER on "public"."tentativas_submissao" to "service_role";

grant INSERT on "public"."tentativas_submissao" to "authenticated";

grant SELECT on "public"."tentativas_submissao" to "authenticated";

grant INSERT on "public"."logs_auditoria" to "service_role";

grant SELECT on "public"."logs_auditoria" to "service_role";

grant UPDATE on "public"."logs_auditoria" to "service_role";

grant DELETE on "public"."logs_auditoria" to "service_role";

grant TRUNCATE on "public"."logs_auditoria" to "service_role";

grant REFERENCES on "public"."logs_auditoria" to "service_role";

grant TRIGGER on "public"."logs_auditoria" to "service_role";

grant SELECT on "public"."logs_auditoria" to "authenticated";

grant INSERT on "public"."perfis" to "service_role";

grant SELECT on "public"."perfis" to "service_role";

grant UPDATE on "public"."perfis" to "service_role";

grant DELETE on "public"."perfis" to "service_role";

grant TRUNCATE on "public"."perfis" to "service_role";

grant REFERENCES on "public"."perfis" to "service_role";

grant TRIGGER on "public"."perfis" to "service_role";

grant SELECT on "public"."perfis" to "authenticated";

grant UPDATE ("avatar_url") on "public"."perfis" to "authenticated";

grant UPDATE ("nome") on "public"."perfis" to "authenticated";

grant UPDATE ("telefone") on "public"."perfis" to "authenticated";

create event trigger ensure_rls on ddl_command_end when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO') execute function public.rls_auto_enable();

