create table private.protecao_login (
  chave text primary key,
  falhas int not null default 0,
  etapa int not null default 0 check (etapa between 0 and 4),
  falhas_iniciais timestamptz[] not null default array[]::timestamptz[],
  bloqueado_ate timestamptz,
  reserva uuid,
  reserva_ate timestamptz,
  atualizado_em timestamptz not null default now()
);
create index on private.protecao_login (atualizado_em);
create table private.alertas_login (
  id bigint generated always as identity primary key,
  conta uuid not null references auth.users(id) on delete cascade,
  falhas int not null,
  criado_em timestamptz not null default now(),
  lido_em timestamptz
);
create index on private.alertas_login (conta, criado_em desc);
create index on private.alertas_login (criado_em);
alter table private.protecao_login enable row level security;
alter table private.alertas_login enable row level security;

create function public.reservar_login_protegido(p_chave text, p_reserva uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if pg_try_advisory_xact_lock(193300004) then
    delete from private.protecao_login where atualizado_em < now()-interval '2 days';
    delete from private.alertas_login where criado_em < now()-interval '30 days';
  end if;
  insert into private.protecao_login (chave,reserva,reserva_ate)
  values (p_chave,p_reserva,now()+interval '20 seconds')
  on conflict (chave) do update
    set reserva=excluded.reserva, reserva_ate=excluded.reserva_ate
    where coalesce(private.protecao_login.bloqueado_ate,'-infinity') <= now()
      and coalesce(private.protecao_login.reserva_ate,'-infinity') <= now();
  return found;
end $$;

create function public.concluir_login_protegido(p_chave text,p_reserva uuid,p_email text,p_resultado text)
returns void language plpgsql security definer set search_path='' as $$
declare
  estado private.protecao_login;
  conta_id uuid;
  total integer;
begin
  select * into estado from private.protecao_login
    where chave=p_chave and reserva=p_reserva for update;
  if not found then return; end if;

  if p_resultado='sucesso' then
    delete from private.protecao_login where chave=p_chave;
  elsif p_resultado='falha' then
    if estado.atualizado_em < now()-interval '24 hours' then
      estado.etapa := 0;
      estado.falhas := 0;
    end if;
    if estado.etapa=0 then
      estado.falhas_iniciais := array(
        select t from unnest(estado.falhas_iniciais) t where t > now()-interval '15 minutes'
      ) || array[now()];
      estado.falhas := cardinality(estado.falhas_iniciais);
    else
      estado.falhas := estado.falhas+1;
    end if;
    if estado.falhas >= (case when estado.etapa=0 then 5 else 3 end) then
      estado.etapa := least(estado.etapa+1,4);
      estado.bloqueado_ate := now() + make_interval(mins => (array[30,60,120,240])[estado.etapa]);
      estado.falhas := 0;
      estado.falhas_iniciais := array[]::timestamptz[];
    end if;
    update private.protecao_login
      set falhas=estado.falhas, etapa=estado.etapa, falhas_iniciais=estado.falhas_iniciais,
          bloqueado_ate=estado.bloqueado_ate, atualizado_em=now(), reserva=null,reserva_ate=null
      where chave=p_chave;
  else
    update private.protecao_login set reserva=null,reserva_ate=null where chave=p_chave;
  end if;

  if p_resultado not in ('sucesso','falha') then return; end if;
  select id into conta_id from auth.users where lower(email)=p_email and email_confirmed_at is not null limit 1;
  if conta_id is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(conta_id::text,193));
  perform public.registrar_verificacao_senha(jsonb_build_object('user_id',conta_id,'valid',p_resultado='sucesso'));
  if p_resultado='falha' then
    select coalesce(sum(falhas),0) into total from private.tentativas_senha
      where conta=conta_id and minuto > now()-interval '15 minutes';
    if total >= 5 and not exists (
      select 1 from private.alertas_login where conta=conta_id and criado_em > now()-interval '1 hour'
    ) then
      insert into private.alertas_login(conta,falhas) values(conta_id,total);
    end if;
  end if;
end $$;

revoke all on function public.reservar_login_protegido(text,uuid),
  public.concluir_login_protegido(text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.reservar_login_protegido(text,uuid),
  public.concluir_login_protegido(text,uuid,text,text) to service_role;

create function public.meu_alerta_login(p_lido bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare conta_id uuid := (select auth.uid());
begin
  if conta_id is null or not private.sessao_ativa() then
    raise exception 'Sessão inválida' using errcode='42501';
  end if;
  if p_lido is not null then
    update private.alertas_login set lido_em=now() where id=p_lido and conta=conta_id and lido_em is null;
  end if;
  return (select jsonb_build_object('id',id,'falhas',falhas,'criado_em',criado_em)
    from private.alertas_login
    where conta=conta_id and lido_em is null and criado_em > now()-interval '30 days'
    order by criado_em desc,id desc limit 1);
end $$;
revoke all on function public.meu_alerta_login(bigint) from public, anon;
grant execute on function public.meu_alerta_login(bigint) to authenticated;

create function public.alertas_login_administracao()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not private.tem_papel(array['administrador']) then
    raise exception 'Acesso restrito à administração' using errcode='42501';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(evento) order by evento.criado_em desc)
    from (
      select a.falhas,a.criado_em,p.nome
      from private.alertas_login a join public.perfis p on p.id=a.conta
      where a.criado_em > now()-interval '24 hours'
      order by a.criado_em desc,a.id desc limit 30
    ) evento),'[]'::jsonb);
end $$;
revoke all on function public.alertas_login_administracao() from public, anon;
grant execute on function public.alertas_login_administracao() to authenticated;
