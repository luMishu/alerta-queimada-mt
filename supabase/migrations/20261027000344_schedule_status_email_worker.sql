-- Somente a plataforma hospedada possui estas extensões. PGlite pula o agendamento.
do $$ begin
  if not exists(select 1 from pg_available_extensions where name='pg_cron')
    or not exists(select 1 from pg_available_extensions where name='pg_net') then return; end if;
  execute 'create extension if not exists pg_cron with schema pg_catalog';
  execute 'create extension if not exists pg_net with schema extensions';
  if not exists(select 1 from vault.decrypted_secrets where name='ff_status_email_worker') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'ff_status_email_worker','Chave exclusiva do processamento de avisos de status');
  end if;
  -- JWT anon público só satisfaz o gateway. Não autoriza enviar e-mails: isso
  -- exige, adicionalmente, o segredo acima, que nunca é entregue ao navegador.
  if not exists(select 1 from vault.decrypted_secrets where name='ff_status_email_gateway') then
    perform vault.create_secret('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd6dmtmeGpydnhpb2NsZ3hybGRxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg3MDQyMTcsImV4cCI6MjEwNDI4MDIxN30.xEqUCRPzvNx4-JUIRq7xuJtYj9Ts0KhJEj-N1fiNf9M','ff_status_email_gateway','JWT anon público para verificação do gateway');
  end if;
  insert into private.config_avisos_email(id,chave_hash,habilitado)
    select true,encode(sha256(convert_to(decrypted_secret,'UTF8')),'hex'),true from vault.decrypted_secrets where name='ff_status_email_worker'
    on conflict(id) do update set chave_hash=excluded.chave_hash,habilitado=true;
  if not exists(select 1 from cron.job where jobname='fire-force-status-emails') then
    perform cron.schedule('fire-force-status-emails','* * * * *',$job$
      select net.http_post(
        url:='https://gzvkfxjrvxioclgxrldq.supabase.co/functions/v1/status-emails',
        headers:=jsonb_build_object('Content-Type','application/json',
          'Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='ff_status_email_gateway'),
          'x-notification-key',(select decrypted_secret from vault.decrypted_secrets where name='ff_status_email_worker')),
        body:='{}'::jsonb,timeout_milliseconds:=120000);
    $job$);
  end if;
end $$;
