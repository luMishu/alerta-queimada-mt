-- A mesma chave de origem é serializada para que envios simultâneos compartilhem a cota.
create function public.consumir_rajada_denuncias(p_origem text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  chave_movel text;
  instante timestamptz;
  total bigint;
begin
  if p_origem is null or p_origem !~ '^[a-f0-9]{64}$' then
    raise exception 'Origem inválida';
  end if;
  chave_movel := 'envio-movel:' || p_origem;
  perform pg_advisory_xact_lock(hashtextextended(chave_movel,0));
  instante := clock_timestamp();
  select coalesce(sum(quantidade),0) into total
    from private.limites_denuncias
    where chave=chave_movel and janela > instante - interval '60 seconds';

  if total >= 3 then
    insert into private.limites_denuncias(chave,janela,quantidade)
    values ('envio-rajada:' || p_origem, date_trunc('minute',instante),4)
    on conflict (chave,janela) do nothing;
    return false;
  end if;

  insert into private.limites_denuncias as l(chave,janela)
  values (chave_movel,instante)
  on conflict (chave,janela) do update set quantidade=l.quantidade+1;
  return true;
end $$;

revoke all on function public.consumir_rajada_denuncias(text) from public, anon, authenticated;
grant execute on function public.consumir_rajada_denuncias(text) to service_role;

create function public.verificar_relato_parecido(p_relato jsonb)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare
  conta uuid := auth.uid();
  ponto jsonb := p_relato#>'{endereco,coordenadas}';
  lat numeric;
  lon numeric;
  bairro text := lower(btrim(coalesce(p_relato#>>'{endereco,bairro}','')));
  via text := lower(btrim(coalesce(p_relato#>>'{endereco,nomeVia}','')));
  numero text := lower(btrim(coalesce(p_relato#>>'{endereco,numeroOuKm}','')));
begin
  if not private.tem_papel(array['cidadao']) then
    raise exception 'Acesso restrito ao cidadão' using errcode='42501';
  end if;
  if jsonb_typeof(ponto->'latitude') = 'number' and jsonb_typeof(ponto->'longitude') = 'number' then
    lat := (ponto->>'latitude')::numeric;
    lon := (ponto->>'longitude')::numeric;
    if lat not between -18.1 and -7.3 or lon not between -61.7 and -50.2 then
      return false;
    end if;
  end if;

  return exists (
    select 1 from public.denuncias d
    where d.denunciante_id = conta
      and d.criado_em >= now() - interval '30 minutes'
      and d.status not in ('rejeitada','arquivada','resolvida')
      and d.municipio = p_relato#>>'{endereco,municipio}'
      and d.detalhes->>'tipo' = p_relato->>'tipo'
      and not exists (select 1 from private.comprovantes_denuncia c where c.denuncia_id=d.id)
      and (
        (lat is not null and
          power((d.latitude-lat)*111.2,2) + power((d.longitude-lon)*111.2*cos(radians(lat)),2) <= 0.25)
        or ((lat is null or d.latitude is null) and via <> '' and (numero <> '' or bairro <> '')
          and lower(btrim(d.detalhes#>>'{endereco,nomeVia}')) = via
          and lower(btrim(coalesce(d.detalhes#>>'{endereco,bairro}',''))) = bairro
          and lower(btrim(coalesce(d.detalhes#>>'{endereco,numeroOuKm}',''))) = numero)
      )
  );
end $$;

revoke all on function public.verificar_relato_parecido(jsonb) from public, anon;
grant execute on function public.verificar_relato_parecido(jsonb) to authenticated;
