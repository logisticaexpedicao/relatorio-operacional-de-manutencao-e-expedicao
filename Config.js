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
  ENVIOS: ['Data/hora', 'Número da OS', 'Equipamento', 'Situação', 'Destinatário'],
  PREVIA: ['Destinatário', 'Número da OS', 'Cliente', 'Equipamento', 'Situação', 'Região'],
  PENDENCIAS: ['Número da OS', 'Cliente', 'Equipamento', 'Situação', 'Região', 'Vendedor', 'Motivo'],
};

const FUNCOES = {
  LIDER: 'LÍDER DE POLO',
  EXPEDICAO: 'EXPEDIÇÃO',
  VENDEDOR: 'VENDEDOR',
  GERENTE: 'GERENTE COMERCIAL',
  COLETAS: 'COLETAS',
  ESTOQUE: 'ESTOQUE/SISTEMA',
};

/**
 * Como cada função é encontrada na aba CONTATOS:
 *  REGIAO   -> a região do contato tem de ser a da OS (região vazia não recebe nada)
 *  VENDEDOR -> o nome do contato tem de ser o vendedor da OS
 *  GERAL    -> região vazia recebe tudo; região preenchida recebe só a sua
 */
const CRITERIO_POR_FUNCAO = {
  'LÍDER DE POLO': 'REGIAO',
  'EXPEDIÇÃO': 'REGIAO',
  'VENDEDOR': 'VENDEDOR',
  'GERENTE COMERCIAL': 'GERAL',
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
};

/** Representantes que não são uma pessoa: quem recebe no lugar do vendedor. */
const SUBSTITUTO_DO_VENDEDOR = {
  'E-COMMERCE': FUNCOES.GERENTE,
};

/** Situações do ERP que ficam no banco, mas não geram e-mail nem pendência. */
const SITUACOES_SEM_AVISO = ['PAGAMENTO EM DINHEIRO'];

const PARAMETROS = {
  MODO_TESTE: 'Modo de teste',
  EMAIL_TESTE: 'E-mail de teste',
  PASTA: 'Pasta dos relatórios (link do Drive)',
  ASSUNTO: 'Assunto do e-mail',
};
