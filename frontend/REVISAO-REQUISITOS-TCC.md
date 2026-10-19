# Revisão do formulário com base no TCC I

Fonte: seção 3.1 do PDF fornecido pelo autor. O PDF é referência de requisitos; as decisões explícitas do autor na conversa prevalecem quando há conflito. Esta revisão não implementa backend. Após a leitura, o autor confirmou que deseja manter a denúncia anônima e atualizar o TCC.

| Campo ou comportamento | O que consta no TCC | Decisão desta revisão |
| --- | --- | --- |
| Descrição | RF01 prevê descrição no cadastro da denúncia | Obrigatória, visível no fluxo principal, sem mínimo de 15 caracteres. Máximo de 300. Espaços em branco não bastam. |
| Data e hora de registro | RF01 | Obrigatórias no registro, automáticas; no backend, geradas pelo servidor. Não adicionar preenchimento manual. |
| Localização | RF01 e RF02: localização via mapa e geolocalização do dispositivo | Localização obrigatória. GPS, sugestão selecionada e ponto no mapa preservados. A alternativa manual de município com via ou referência continua disponível para acessibilidade; deve constar no detalhamento do requisito se fizer parte da versão final do TCC. |
| Fotos | RF03 permite upload e exige validação de formato e tamanho | Anexo opcional. O requisito não diz que toda denúncia deve conter foto. |
| Protocolo | RF04: único e automático após envio | Não é preenchido pelo cidadão. A geração atual no front é de demonstração; unicidade precisa ser garantida no servidor/banco. |
| Nome, e-mail e telefone | RF05 exige cadastro para registrar denúncia | O autor confirmou que manterá a denúncia anônima e atualizará o RF05. Cadastro continua opcional para registrar. |
| Telefone validado por SMS para acompanhar | RF06 e RF07 | O acesso por protocolo e o cadastro com verificação por e-mail não equivalem a esses requisitos. Com a manutenção do anonimato, o TCC deve distinguir a consulta anônima por protocolo do acompanhamento vinculado à conta e definir onde o SMS será aplicado. A verificação de conta não foi alterada nesta revisão; SMS real depende do backend. |
| Tipo de ocorrência | Útil ao registro e à operação, sem obrigatoriedade nominal no trecho de RF | Obrigatório por decisão de produto; escolha explícita. |
| Risco a pessoas/animais | Útil à triagem, sem obrigatoriedade nominal no trecho de RF | Obrigatório por decisão de produto, aceitando “Não sei”. Não confundir desconhecido com “Não”. |
| Gravidade estimada, situação observada, acesso e equipe no local | O trecho de RF não determina obrigatoriedade desses campos | Opcionais. São informações operacionais úteis, mas não há base no documento para exigir que o cidadão saiba respondê-las. A equipe pode classificar a gravidade posteriormente. |
| Número/km, bairro e tipo de via | O trecho de RF não exige endereço postal completo | Opcionais. Não bloquear uma ocorrência rural ou já localizada no mapa por falta de número ou bairro. |
| Contato livre da denúncia | Diferente do telefone do cadastro mencionado no RF05 | Opcional no fluxo atual. Se o cadastro for obrigatório, avaliar eliminar esse campo duplicado e usar o contato cadastrado, respeitando as permissões. |

## Resultado entregue

Descrição voltou a ser obrigatória e visível no fluxo principal. Todos os campos, complementos e o mapa agora aparecem abertos, sem seções recolhidas. Tipo, risco, localização e aceite continuam exigidos. Data/hora e protocolo continuam automáticos. Conforme a confirmação do autor, nenhum novo dado pessoal é exigido para registrar denúncia anônima. O RF05 será atualizado no TCC.

## Verificações

Testes simulados para descrição vazia, texto curto, limite de tamanho, localização manual e por coordenadas, ausência de escolhas obrigatórias, rascunho após login, preenchimento pelo GPS, sugestões de endereço e restrições dos relatórios. Sintaxe dos scripts e estrutura/referências HTML verificadas. Integrações reais com Maps e SMS e avaliação com leitores de tela não foram validadas nesta entrega.

## Localização inicial — sugestão do professor

A página inicial e o formulário solicitam a localização do dispositivo ao abrir, com permissão do navegador. A posição é reutilizada temporariamente na mesma aba e não substitui rascunhos ou endereços já informados. O cidadão precisa indicar que deseja usar essa posição na ocorrência. Se recusar, continua por endereço ou mapa; a aplicação não repete o pedido automático na mesma aba. Requer HTTPS ou localhost.
