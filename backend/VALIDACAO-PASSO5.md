# Passo 5 — anexos, painéis e relatórios

Conferência de 27/10/2026, seguindo a numeração de `PLANO.md`.

## Integração e correções

- Anexos continuam no bucket privado `denuncias`. Cidadão acessa os próprios;
  equipe autorizada acessa os registros operacionais por RLS.
- Interface compartilhada de anexos permite renovar o link sem fechar o modal.
  Assinatura do Storage vale 60 segundos; a interface remove o link em 55 segundos
  e também verifica a expiração antes de navegar. Erros removem o link anterior.
- Painéis consultam o Supabase para ocorrências, anexos, usuários e auditoria.
  Gráficos e contadores usam esses registros. Não há geração de denúncias de demo.
- Mapas dos painéis usam somente coordenadas numéricas existentes no registro.
  Removido o deslocamento simulado a partir do município. Registros sem ponto
  continuam na lista e são contados como sem coordenadas.
- Exportação CSV consulta novamente o servidor antes de baixar. Filtros por
  período, município e status e seleção de campos são aplicados ao resultado.
- Falha ao abrir ou baixar limpa a prévia anterior e mantém o download bloqueado.
  Botão de exportação aguarda o carregamento da sessão e de seu controlador.
- Relatório operacional limita a seleção a 16 campos, sem contato, e-mail,
  anonimato ou descrição livre. Seleção forjada no DOM não acrescenta esses campos.
- CSV mantém BOM UTF-8, separador ponto e vírgula, aspas escapadas e neutralização
  de fórmulas. Acesso e situação do fogo são mostrados em português.

## Verificação realizada

- `npm test` passou após as correções de anexos, relatórios e mapas.
- `npm run test:operations` passou após os ajustes finais de carregamento e rótulos.
- Testes incluem exportação dos dois painéis, filtros sem resultados, bloqueio de
  campos privados, fórmulas no CSV, sessão revogada, falha com prévia já carregada,
  renovação/expiração de anexo e ausência de pontos simulados no mapa.
- Navegador: conta técnica administradora carregou quatro ocorrências reais do
  banco, usuários, auditoria, gráficos e o contador de dois registros com ponto
  e dois sem coordenadas.
- Foto da denúncia técnica `QMD-2026-BB92EDF022364EAB9A555206EAD2BDF6`
  carregou no navegador como JPEG de 3216 × 2136. Renovação do link conferida.
- CSV administrativo baixado pela interface e inspecionado: quatro registros,
  seis campos padrão, BOM UTF-8 e ausência de contatos nessa seleção.
- Tela operacional aberta pela mesma conta administradora, que tem acesso
  autorizado às duas telas. Conferidos seus 16 campos permitidos e filtro Em análise
  exibindo somente a denúncia técnica do João. Interface confirmou a exportação
  desse único registro. A inspeção do arquivo salvo foi realizada no CSV administrativo.
- Teste completo de login e uso de uma conta exclusiva de bombeiro permanece no
  passo 6. Testes simulados e abertura da tela como administrador não o substituem.

Nenhuma denúncia foi criada, nenhum status ou papel foi alterado nesta conferência.
Configuração de e-mails para outras pessoas e demais ajustes reservados para o
final continuam separados desta etapa. As alterações de código permanecem locais.
