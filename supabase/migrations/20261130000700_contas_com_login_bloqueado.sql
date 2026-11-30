-- Associa somente bloqueios de e-mails confirmados a uma conta.
alter table private.protecao_login add column conta uuid references auth.users(id) on delete set null;
create index on private.protecao_login (bloqueado_ate) where conta is not null;

create or replace function public.concluir_login_com_tentativas(p_chave text,p_reserva uuid,p_email text,p_resultado text)
returns integer language plpgsql security definer set search_path='' as $$
begin
  if public.concluir_login_com_estado(p_chave,p_reserva,p_email,p_resultado) then
    update private.protecao_login
    set conta = (
      select id from auth.users where lower(email)=p_email and email_confirmed_at is not null limit 1
    )
    where chave=p_chave;
    return 0;
  end if;
  if p_resultado is distinct from 'falha' then return null; end if;
  return (
    select (case when etapa=0 then 5 else 3 end)-falhas
    from private.protecao_login where chave=p_chave
  );
end $$;

create or replace function public.resumo_seguranca()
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
    'contas_com_login_recente',(
      select count(*) from auth.users where last_sign_in_at >= now() - interval '24 hours'
    ),
    'falhas_senha',coalesce((select sum(falhas_dia) from acessos),0),
    'verificacoes_validas',coalesce((select sum(sucessos_dia) from acessos),0),
    'verificacoes_validas_madrugada',coalesce((select sum(madrugada) from acessos),0),
    'contas_em_atencao',coalesce((select jsonb_agg(to_jsonb(a) order by a.falhas_recentes desc,a.conta) from alertas a),'[]'::jsonb),
    'contas_com_login_bloqueado',(
      select count(distinct conta) from private.protecao_login
      where bloqueado_ate > now() and conta is not null
    ),
    'janelas_rajada_atingidas',(
      select count(*) from private.limites_denuncias
      where janela >= now()-interval '24 hours' and chave like 'envio-rajada:%' and quantidade >= 4
    )
  ) into resultado;
  return resultado;
end $$;
