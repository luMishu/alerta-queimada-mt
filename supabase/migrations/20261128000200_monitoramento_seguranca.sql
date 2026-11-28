-- Contadores sem senha, e-mail, endereço IP ou identificador do dispositivo.
create table private.tentativas_senha (
  conta uuid not null references auth.users(id) on delete cascade,
  minuto timestamptz not null,
  falhas integer not null default 0,
  sucessos integer not null default 0,
  primary key (conta, minuto)
);
alter table private.tentativas_senha enable row level security;
revoke all on private.tentativas_senha from public, anon, authenticated;
create index tentativas_senha_minuto_idx on private.tentativas_senha (minuto);

-- Supabase Auth chama esta função somente quando o hook está configurado.
-- Uma senha correta continua válida mesmo após várias tentativas incorretas.
create function public.registrar_verificacao_senha(evento jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  conta_alvo uuid;
  senha_valida boolean;
begin
  if jsonb_typeof(evento->'valid') is distinct from 'boolean'
    or coalesce(evento->>'user_id','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    return jsonb_build_object('decision','continue');
  end if;

  conta_alvo := (evento->>'user_id')::uuid;
  senha_valida := (evento->>'valid')::boolean;
  insert into private.tentativas_senha as t(conta,minuto,falhas,sucessos)
  select id, date_trunc('minute', now()), (not senha_valida)::int, senha_valida::int
    from auth.users where id = conta_alvo
  on conflict (conta,minuto) do update
    set falhas = least(t.falhas + excluded.falhas, 65535),
        sucessos = least(t.sucessos + excluded.sucessos, 65535);
  -- Se houver atividade, remove os dados antigos sem exigir um serviço externo.
  if pg_try_advisory_xact_lock(41857214) then
    delete from private.tentativas_senha where minuto < now() - interval '7 days';
  end if;
  return jsonb_build_object('decision','continue');
end $$;
revoke all on function public.registrar_verificacao_senha(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.registrar_verificacao_senha(jsonb) to supabase_auth_admin;

create function public.resumo_seguranca()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare resultado jsonb;
begin
  if not private.tem_papel(array['administrador']) then
    raise exception 'Acesso restrito à administração' using errcode='42501';
  end if;

  with acessos as (
    select conta,
           coalesce(sum(falhas) filter (where minuto >= now() - interval '15 minutes'),0) falhas_recentes,
           sum(falhas) falhas_dia,
           sum(sucessos) sucessos_dia,
           coalesce(sum(sucessos) filter (where extract(hour from minuto at time zone 'America/Cuiaba') < 5),0) madrugada
    from private.tentativas_senha where minuto >= now() - interval '24 hours' group by conta
  ), alertas as (
    select a.conta, p.nome, a.falhas_recentes
    from acessos a join public.perfis p on p.id=a.conta
    where a.falhas_recentes >= 5
    order by a.falhas_recentes desc, a.conta limit 10
  )
  select jsonb_build_object(
    'falhas_senha',coalesce((select sum(falhas_dia) from acessos),0),
    'verificacoes_validas',coalesce((select sum(sucessos_dia) from acessos),0),
    'verificacoes_validas_madrugada',coalesce((select sum(madrugada) from acessos),0),
    'contas_em_atencao',coalesce((select jsonb_agg(to_jsonb(a) order by a.falhas_recentes desc,a.conta) from alertas a),'[]'::jsonb),
    'janelas_rajada_atingidas',(
      select count(*) from private.limites_denuncias
      where janela >= now()-interval '24 hours' and chave like 'envio-rajada:%' and quantidade >= 4
    )
  ) into resultado;
  return resultado;
end $$;
revoke all on function public.resumo_seguranca() from public, anon;
grant execute on function public.resumo_seguranca() to authenticated;
