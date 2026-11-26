-- Compara o DDD e o número independentemente da máscara e do prefixo +55.
-- Campos vazios não participam da restrição. Se houver duplicatas antigas, o
-- índice interrompe a migration para permitir a revisão sem apagar números.
create unique index perfis_telefone_unico
  on public.perfis (nullif(regexp_replace(
    regexp_replace(coalesce(telefone, ''), '[^0-9]', '', 'g'),
    '^55([0-9]{10,11})$', '\1'
  ), ''));
