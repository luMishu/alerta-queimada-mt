# Backend

O backend do Fire Force e fornecido pelo Supabase e, neste momento, nao ha um
servidor local separado neste repositorio.

Use esta pasta para versionar componentes do backend quando forem adicionados:

- migracoes do banco de dados;
- politicas de Row Level Security (RLS);
- Edge Functions;
- configuracoes locais do Supabase.

Chaves `service_role`, chaves secretas e arquivos `.env` nunca devem ser
versionados. O cliente web deve utilizar apenas a chave publicavel presente em
`frontend/supabase-config.js`.
