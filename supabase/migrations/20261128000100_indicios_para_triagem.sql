create index denuncias_triagem_data_idx on public.denuncias (criado_em)
  where latitude is not null and longitude is not null;
create index denuncias_triagem_conta_data_idx on public.denuncias (denunciante_id, criado_em)
  where denunciante_id is not null;

-- A equipe recebe sinais agregados. Os comprovantes continuam no esquema privado.
create function public.consultar_indicios_triagem(p_denuncia uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  alvo public.denuncias;
  repeticao boolean := false;
  proximas integer := 0;
  risco text := 'revisar';
begin
  if not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501';
  end if;

  select * into alvo from public.denuncias where id = p_denuncia;
  if not found then return null; end if;

  if alvo.detalhes->>'riscoAVidaResposta' = 'sim'
    or (alvo.detalhes->>'situacao' = 'ativo'
        and alvo.detalhes->>'gravidade' in ('grande','muito-grande')) then
    risco := 'atencao_prioritaria';
  end if;

  if alvo.denunciante_id is not null
     and not exists (select 1 from private.comprovantes_denuncia where denuncia_id = alvo.id) then
    select count(*) >= 4 into repeticao from (
      select 1 from public.denuncias d
      where d.denunciante_id = alvo.denunciante_id
        and d.criado_em between alvo.criado_em - interval '1 hour' and alvo.criado_em
        and not exists (select 1 from private.comprovantes_denuncia c where c.denuncia_id = d.id)
      limit 4
    ) recentes;
  end if;

  if alvo.latitude is not null and alvo.longitude is not null then
    select count(*) into proximas from (
      select 1 from public.denuncias d
      where d.id <> alvo.id and d.status not in ('rejeitada','arquivada')
        and d.criado_em between alvo.criado_em - interval '30 minutes' and alvo.criado_em + interval '30 minutes'
        and d.latitude between alvo.latitude - 0.02 and alvo.latitude + 0.02
        and d.longitude between alvo.longitude - 0.02 and alvo.longitude + 0.02
        -- Aproximação em quilômetros para pontos a até 2 km em Mato Grosso.
        and power((d.latitude - alvo.latitude) * 111.2, 2)
          + power((d.longitude - alvo.longitude) * 111.2 * cos(radians(alvo.latitude)), 2) <= 4
      limit 10
    ) candidatas;
  end if;

  return jsonb_build_object('risco', risco, 'volume_repetido', repeticao,
    'proximas', proximas, 'tem_coordenadas', alvo.latitude is not null and alvo.longitude is not null);
end $$;

revoke all on function public.consultar_indicios_triagem(uuid) from public, anon;
grant execute on function public.consultar_indicios_triagem(uuid) to authenticated;
