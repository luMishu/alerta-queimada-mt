# Formulário rápido e dados para o futuro backend

O banco armazena também dados opcionais quando informados. Tornar opcional não significa descartar o dado: significa permitir que a pessoa envie a ocorrência sem conhecê-lo.

## O que o cidadão precisa informar

| Informação | Regra |
| --- | --- |
| Tipo da ocorrência | Obrigatório, com escolha explícita: queimada, fumaça ou fogo controlado. |
| Descrição da ocorrência | Obrigatória, uma frase curta não vazia, até 300 caracteres. RF01 do TCC. |
| Risco a pessoas ou animais | Obrigatório, com as opções sim, não e não sei. Sem resposta previamente selecionada. |
| Localização da ocorrência | Um ponto válido de latitude/longitude OU município acompanhado de via/rodovia ou ponto de referência. Não exigir endereço completo quando houver ponto no mapa. |
| Termos e privacidade | Aceite obrigatório no fluxo atual, com versão e instante registrados. Não confundir aceite dos termos com a definição da base legal de tratamento dos dados. |

A localização do dispositivo é solicitada ao abrir a página inicial ou o formulário, mediante permissão do navegador. A posição fica temporariamente na aba por até 5 minutos para facilitar o preenchimento. Ela só vira a localização da denúncia quando a pessoa clica para usá-la, pois quem relata pode estar longe do fogo. A recusa não bloqueia o registro nem gera outro pedido automático na mesma aba. Município e referência fornecidos manualmente não equivalem a coordenadas precisas.

## Dados opcionais que vale guardar quando informados

Gravidade estimada pelo cidadão, situação observada do fogo, proximidade de casas/mata/estrada etc., condição de acesso, presença de equipe, tipo de via, número/km, bairro, referência, contato e anexos. Todos os campos ficam visíveis e os opcionais são identificados. Não exigir CPF, RG ou endereço residencial. O autor confirmou a manutenção da denúncia anônima e atualizará o RF05 no TCC: cadastro não é obrigatório para registrar.

Gravidade informada pelo cidadão é uma estimativa, separada da classificação posterior da equipe. Ausência de gravidade não deve virar “média”. Risco desconhecido deve continuar “não sei”, nunca “não”.

## Modelo sugerido

- **Denúncias:** ID interno, protocolo único, tipo, risco (enum `sim`, `nao`, `nao-sei`), status, criação/atualização e campos complementares opcionais.
- **Localização:** coordenadas opcionais, município e partes do endereço opcionais conforme a regra alternativa acima. O backend deve validar faixas numéricas e a abrangência territorial; não confiar apenas na restrição das sugestões do Google.
- **Vínculo com conta:** usuário opcional por ID, obtido da sessão autenticada, sem copiar o e-mail como identificador da denúncia. Para anônima, não associar a conta mesmo que o cidadão esteja logado.
- **Contato:** dado opcional com acesso administrativo. Informar contato pode identificar quem denuncia; a interface avisa isso. O modo anônimo não deve prometer ausência de identificação se a pessoa incluir dados pessoais no texto ou nos anexos.
- **Histórico:** denúncia, alteração de status, autor interno, data e observação. Criado pelo servidor para cada ação, com acesso conforme o perfil.
- **Anexos:** arquivo em armazenamento de objetos; no banco, identificação, denúncia, tipo, tamanho e chave do armazenamento. Validar tipo/tamanho no servidor. A contagem é calculada pelos anexos, não substitui os arquivos. O front atual guarda apenas a quantidade, sem upload persistente.
- **Termos:** versão publicada e instante do aceite. O identificador `frontend-v1` é técnico desta versão de demonstração e deve ser substituído pela versão efetivamente publicada no backend.
- **Contas e permissões:** tabelas próprias; senhas como hashes seguros, nunca texto puro. Usuários e auditoria ficam no domínio administrativo.

## O que o servidor gera ou determina

ID, protocolo, datas, status inicial, identidade do usuário autenticado e autoria do histórico. Esses dados precisam estar no banco, mas o cidadão não preenche e o servidor não deve aceitar os valores enviados pelo navegador como autoridade. Na demonstração ainda são gerados no front.

## O que não precisa ser coluna da denúncia

Texto temporário da busca de endereço, classes CSS, opções selecionadas visualmente, contador de caracteres, estado dos painéis e rascunho de navegação. Evitar duplicar risco como enum e booleano: o front ainda mantém `riscoAVida` por compatibilidade com os painéis, mas o backend pode derivar essa representação a partir de um único enum. Relatórios, percentuais e totais são calculados a partir dos registros.

## Atualização dos requisitos do TCC

O autor confirmou que o fluxo anônimo deve permanecer e que atualizará o TCC. O RF05 deve permitir registrar sem cadastro. RF06 e RF07 precisam distinguir consulta anônima por protocolo de acompanhamento vinculado à conta e definir onde a validação por SMS se aplica. Não foi alterado o mecanismo de verificação da conta nesta revisão. O texto atual do PDF não descreve integralmente esse fluxo.

## Perfis

Bombeiro: campos operacionais e localização. Administrador: também contato e identificação de denúncias vinculadas à conta, gestão de usuários e auditoria. O front limita a seleção dos relatórios; no backend, as APIs devem aplicar essas permissões em toda consulta, inclusive exportação. Textos livres e anexos também podem conter dados pessoais e precisam entrar nessa definição de acesso.
