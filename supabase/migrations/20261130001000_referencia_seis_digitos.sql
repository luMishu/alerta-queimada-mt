-- O protocolo interno continua disponível para localizar os registros antigos.
create function private.formatar_referencia_operacional(numero bigint)
returns text language sql immutable strict set search_path='' as $$
  select 'QMD-' || lpad(numero::text, greatest(6,length(numero::text)), '0')
$$;
revoke all on function private.formatar_referencia_operacional(bigint) from public,anon,authenticated;

create or replace function public.listar_relacoes_operacionais(p_relato uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare alvo public.denuncias; principal_id uuid;
begin
  if not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501';
  end if;
  select * into alvo from public.denuncias where id=p_relato;
  if not found then return null; end if;

  principal_id := private.principal_operacional(p_relato);
  return (
    with vinculados as materialized (
      select case when v.relato_a=p_relato then v.relato_b else v.relato_a end as outro,
             v.justificativa, v.criado_em
      from private.vinculos_operacionais v
      where v.relato_a=p_relato or v.relato_b=p_relato
    ), sugestoes as (
      select d.id, d.protocolo, d.numero_operacional, d.municipio, d.criado_em, d.status
      from public.denuncias d
      where principal_id=p_relato and d.id <> p_relato and d.status not in ('rejeitada','arquivada')
        and d.criado_em between alvo.criado_em - interval '30 minutes' and alvo.criado_em + interval '30 minutes'
        and d.latitude between alvo.latitude - 0.02 and alvo.latitude + 0.02
        and d.longitude between alvo.longitude - 0.02 and alvo.longitude + 0.02
        and power((d.latitude-alvo.latitude)*111.2,2)
          + power((d.longitude-alvo.longitude)*111.2*cos(radians(alvo.latitude)),2) <= 4
        and not exists (select 1 from private.vinculos_operacionais v where v.relato_a=d.id or v.relato_b=d.id)
      order by abs(extract(epoch from (d.criado_em-alvo.criado_em))), d.id
      limit 10
    )
    select jsonb_build_object(
      'principal', (select jsonb_build_object('protocolo',d.protocolo,'numero_operacional',d.numero_operacional)
        from public.denuncias d where d.id=principal_id and d.id<>p_relato),
      'vinculados', coalesce((select jsonb_agg(jsonb_build_object(
        'id',d.id,'protocolo',d.protocolo,'numero_operacional',d.numero_operacional,'municipio',d.municipio,'criado_em',d.criado_em,
        'justificativa',v.justificativa,'vinculado_em',v.criado_em
      ) order by v.criado_em desc,d.id) from vinculados v join public.denuncias d on d.id=v.outro),'[]'::jsonb),
      'sugestoes', coalesce((select jsonb_agg(to_jsonb(s)) from sugestoes s),'[]'::jsonb)
    )
  );
end $$;

create or replace function private.destinatario_aviso_email(p_usuario uuid,p_denuncia uuid)
returns table(email text,protocolo text) language sql stable security definer set search_path='' as $$
  select u.email::text,private.formatar_referencia_operacional(d.numero_operacional) from public.denuncias d
  join public.perfis p on p.id=d.denunciante_id join auth.users u on u.id=p.id
  where d.id=p_denuncia and p.id=p_usuario and p.ativo and p.notif_email
    and u.email_confirmed_at is not null and u.email is not null
    and coalesce(d.detalhes->>'canal','email')='email'
$$;

create or replace function private.destinatario_aviso_telegram(p_usuario uuid,p_denuncia uuid)
returns table(chat_id bigint,protocolo text) language sql stable security definer set search_path='' as $$
  select v.chat_id,private.formatar_referencia_operacional(d.numero_operacional) from public.denuncias d
  join public.perfis p on p.id=d.denunciante_id join auth.users u on u.id=p.id
  join private.vinculos_telegram v on v.usuario_id=p.id
  where d.id=p_denuncia and p.id=p_usuario and p.ativo
    and u.email_confirmed_at is not null and d.detalhes->>'canal'='telegram'
$$;

