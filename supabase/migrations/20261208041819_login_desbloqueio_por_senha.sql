-- Bloqueio de login: redefinir a senha desbloqueia, e o servidor sabe dizer quanto falta.
--
-- O bloqueio é guardado por uma chave HMAC do e-mail (calculada na função Edge), que o
-- banco não consegue recalcular. Por isso a conta passa a ser anotada no próprio bloqueio
-- quando a tentativa falha para um e-mail cadastrado. Assim, ao trocar a senha (por
-- "Esqueci minha senha"), o bloqueio daquela conta é apagado: quem foi bloqueado por
-- engano, ou por outra pessoa digitando o seu e-mail, volta a entrar na hora.

alter table private.protecao_login
  add column if not exists conta uuid references auth.users(id) on delete cascade;
create index if not exists protecao_login_conta_idx on private.protecao_login (conta);

create or replace function public.concluir_login_com_estado(p_chave text,p_reserva uuid,p_email text,p_resultado text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_conta uuid;
begin
  perform public.concluir_login_protegido(p_chave,p_reserva,p_email,p_resultado);
  if p_resultado='falha' then
    select id into v_conta from auth.users where lower(email)=lower(p_email) limit 1;
    if v_conta is not null then
      update private.protecao_login set conta=v_conta
        where chave=p_chave and conta is distinct from v_conta;
    end if;
  end if;
  return p_resultado='falha' and exists (
    select 1 from private.protecao_login where chave=p_chave and bloqueado_ate>now()
  );
end $$;
revoke all on function public.concluir_login_com_estado(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.concluir_login_com_estado(text,uuid,text,text) to service_role;

-- Situação de uma chave que não pôde ser reservada: bloqueio (com horário) ou só uma
-- tentativa ainda em andamento (duplo toque, duas abas, rede lenta).
create function public.situacao_login_protegido(p_chave text)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'bloqueado_ate', case when bloqueado_ate > now() then bloqueado_ate end,
    'em_andamento', coalesce(bloqueado_ate, '-infinity') <= now() and coalesce(reserva_ate, '-infinity') > now()
  )
  from private.protecao_login where chave=p_chave
$$;
revoke all on function public.situacao_login_protegido(text) from public,anon,authenticated;
grant execute on function public.situacao_login_protegido(text) to service_role;

create function private.desbloquear_login_ao_trocar_senha()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    delete from private.protecao_login where conta=new.id;
  end if;
  return new;
end $$;
revoke all on function private.desbloquear_login_ao_trocar_senha() from public,anon,authenticated;
create trigger desbloquear_login_ao_trocar_senha
  after update of encrypted_password on auth.users
  for each row execute function private.desbloquear_login_ao_trocar_senha();
