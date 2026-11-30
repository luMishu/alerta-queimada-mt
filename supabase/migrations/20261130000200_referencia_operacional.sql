-- O protocolo existente continua reservado aos fluxos internos que já o usam.
alter table public.denuncias add column numero_operacional bigint;
with numeradas as (
  select id, row_number() over (order by criado_em, id) as numero
  from public.denuncias
)
update public.denuncias d
set numero_operacional = n.numero
from numeradas n
where d.id = n.id;
alter table public.denuncias alter column numero_operacional set not null;
alter table public.denuncias alter column numero_operacional add generated always as identity;
select setval(pg_get_serial_sequence('public.denuncias', 'numero_operacional'),
             coalesce(max(numero_operacional), 1), count(*) > 0)
from public.denuncias;
alter table public.denuncias add unique (numero_operacional);

create or replace function private.listar_ocorrencias(p_offset integer,p_limite integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_admin boolean;
begin
  if (select auth.uid()) is null or not private.tem_papel(array['operador','administrador']) then
    raise exception 'Acesso restrito à equipe autorizada' using errcode='42501'; end if;
  v_admin:=private.tem_papel(array['administrador']);
  return coalesce((select jsonb_agg(r.item order by r.criado_em desc,r.id) from (
    select d.id,d.criado_em,jsonb_build_object('id',d.id,'protocolo',d.protocolo,'numero_operacional',d.numero_operacional,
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
