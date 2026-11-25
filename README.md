# Alerta Queimada

Aplicacao web para consulta, registro e acompanhamento de denuncias.

## Estrutura

- `frontend/`: paginas HTML, estilos, scripts e imagens executados no navegador.
- `backend/`: documentacao operacional do backend e dos ambientes.
- `supabase/`: configuracao local, migrations, seeds, testes e Edge Functions.

O backend usado atualmente esta hospedado no Supabase. A configuracao publica do
cliente permanece em `frontend/supabase-config.js` porque ela e carregada pelo
navegador. Nunca coloque uma chave `service_role` ou outra chave secreta nesse
arquivo.

Consulte [`backend/README.md`](backend/README.md) para preparar o ambiente local,
sincronizar o schema remoto e trabalhar com migrations.

## Executar o frontend

Na raiz do repositorio, instale as dependencias e inicie o servidor local:

```bash
npm ci
npm start
```

Depois abra `http://localhost:5500` no navegador. Use HTTP para que autenticacao
e chamadas ao backend funcionem no ambiente esperado. A configuracao atual
conecta ao projeto Supabase remoto.

Execute `npm test` para validar schema, autenticacao, denuncias, paineis e avisos
em ambiente local/simulado, sem enviar e-mails. Veja a situacao da integracao em
[`backend/PLANO.md`](backend/PLANO.md).

## Colaboracao

1. Clone o repositorio.
2. Crie uma branch para sua alteracao: `git switch -c nome-da-alteracao`.
3. Faca commits pequenos e descritivos.
4. Envie a branch ao GitHub: `git push -u origin nome-da-alteracao`.
5. Abra um Pull Request para revisao antes de integrar a alteracao na branch `main`.

Nunca adicione senhas, chaves secretas ou arquivos `.env` ao repositorio.
