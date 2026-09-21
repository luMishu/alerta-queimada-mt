# Fire Force

Aplicacao web para consulta, registro e acompanhamento de denuncias.

## Estrutura

- `frontend/`: paginas HTML, estilos, scripts e imagens executados no navegador.
- `backend/`: documentacao e futuro codigo do backend Supabase, como migracoes,
  funcoes e politicas de acesso.

O backend usado atualmente esta hospedado no Supabase. A configuracao publica do
cliente permanece em `frontend/supabase-config.js` porque ela e carregada pelo
navegador. Nunca coloque uma chave `service_role` ou outra chave secreta nesse
arquivo.

## Executar o frontend

Na raiz do repositorio, inicie um servidor HTTP apontando para a pasta do
frontend. Por exemplo:

```bash
python -m http.server 5500 --directory frontend
```

Depois abra `http://localhost:5500` no navegador. Abrir os arquivos diretamente
tambem e possivel, mas um servidor local representa melhor o ambiente publicado.

## Colaboracao

1. Clone o repositorio.
2. Crie uma branch para sua alteracao: `git switch -c nome-da-alteracao`.
3. Faca commits pequenos e descritivos.
4. Envie a branch ao GitHub: `git push -u origin nome-da-alteracao`.
5. Abra um Pull Request para revisao antes de integrar a alteracao na branch `main`.

Nunca adicione senhas, chaves secretas ou arquivos `.env` ao repositorio.
