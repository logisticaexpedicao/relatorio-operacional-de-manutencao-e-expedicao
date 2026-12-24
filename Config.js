/**
 * Configuração central: nomes das abas, colunas, situações e regras de envio.
 * Os e-mails NÃO ficam aqui. Eles ficam na aba CONTATOS da planilha.
 */

const ABAS = {
  ORDENS: 'ORDENS',
  CONTATOS: 'CONTATOS',
  CONFIG: 'CONFIG',
  ENVIOS: 'ENVIOS',
  PREVIA: 'PREVIA',
  PENDENCIAS: 'PENDENCIAS',
};

const COLUNAS = {
  ORDENS: ['Número da OS', 'Cliente', 'Equipamento', 'Situação', 'Região', 'Vendedor',
    'Tipo da OS', 'Contrato', 'Cidade', 'Abertura', 'Encerramento', 'Técnico', 'Atualizado em'],
  CONTATOS: ['Função', 'Região', 'Nome', 'E-mail', 'Ativo'],
  CONFIG: ['Parâmetro', 'Valor'],
  ENVIOS: ['Data/hora', 'Número da OS', 'Equipamento', 'Situação', 'Destinatário', 'Importação'],
  PREVIA: ['Destinatário', 'Número da OS', 'Cliente', 'Equipamento', 'Situação', 'Região'],
  PENDENCIAS: ['Número da OS', 'Cliente', 'Equipamento', 'Situação', 'Região', 'Vendedor', 'Motivo'],
};

const FUNCOES = {
  LIDER: 'LÍDER DE POLO',
  EXPEDICAO: 'EXPEDIÇÃO',
  VENDEDOR: 'VENDEDOR',
  GERENTE: 'GERENTE COMERCIAL',
  FINANCEIRO: 'FINANCEIRO',
  COLETAS: 'COLETAS',
  ESTOQUE: 'ESTOQUE/SISTEMA',
};

/**
 * Como cada função é encontrada na aba CONTATOS:
 *  REGIAO   -> a região do contato tem de ser a da OS (região vazia não recebe nada)
 *  VENDEDOR -> o nome do contato tem de ser o vendedor da OS, em qualquer região
 *  GERAL    -> atende todas as regiões; a coluna Região é ignorada
 */
const CRITERIO_POR_FUNCAO = {
  'LÍDER DE POLO': 'REGIAO',
  'EXPEDIÇÃO': 'REGIAO',
  'VENDEDOR': 'VENDEDOR',
  'GERENTE COMERCIAL': 'GERAL',
  'FINANCEIRO': 'GERAL',
  'COLETAS': 'GERAL',
  'ESTOQUE/SISTEMA': 'GERAL',
};

/** Quem recebe cada situação. */
const REGRAS_DE_ENVIO = {
  'EM ABERTO': [FUNCOES.LIDER, FUNCOES.EXPEDICAO],
  'REALIZADO': [FUNCOES.LIDER, FUNCOES.EXPEDICAO],
  'BAIXAR ESTOQUE': [FUNCOES.LIDER, FUNCOES.EXPEDICAO],
  'GERAR FATURAMENTO': [FUNCOES.LIDER, FUNCOES.EXPEDICAO],
  'ENTREGA NÃO REALIZADA': [FUNCOES.VENDEDOR],
  'RETIRADA NÃO REALIZADA': [FUNCOES.COLETAS],
  'TROCA DE EQUIPAMENTO': [FUNCOES.ESTOQUE],
  'PAGAMENTO EM DINHEIRO': [FUNCOES.FINANCEIRO],
};

/** Representantes que não são uma pessoa: quem recebe no lugar do vendedor. */
const SUBSTITUTO_DO_VENDEDOR = {
  'E-COMMERCE': FUNCOES.GERENTE,
};

const PARAMETROS = {
  MODO_TESTE: 'Modo de teste',
  EMAIL_TESTE: 'E-mail de teste',
  PASTA: 'Pasta dos relatórios (link do Drive)',
  ASSUNTO: 'Assunto do e-mail',
};
