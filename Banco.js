/**
 * Leitura e escrita na planilha. O script precisa estar vinculado a ela.
 */

/**
 * Cria o que falta: abas, parâmetros, funções da lista e linhas de contato.
 * Pode rodar de novo depois de atualizar o código: não apaga dados existentes.
 */
function configurarBanco() {
  const planilha = SpreadsheetApp.getActive();

  Object.keys(ABAS).forEach((id) => {
    const nome = ABAS[id];
    if (planilha.getSheetByName(nome)) return;
    const aba = planilha.insertSheet(nome);
    const colunas = COLUNAS[id];
    // Texto puro preserva zeros à esquerda e impede que um valor vire fórmula.
    aba.getRange(1, 1, aba.getMaxRows(), colunas.length).setNumberFormat('@');
    aba.getRange(1, 1, 1, colunas.length).setValues([colunas]).setFontWeight('bold');
    aba.setFrozenRows(1);

    if (id === 'CONFIG') {
      aba.getRange(2, 1, 1, 2).setValues([[PARAMETROS.MODO_TESTE, 'SIM']]);
      aba.getRange(2, 2).setDataValidation(listaSuspensa_(['SIM', 'NÃO']));
    }
  });

  // Acrescenta só os parâmetros que faltam, para não perder o que já foi preenchido.
  const config = lerConfig_();
  acrescentarLinhas_('CONFIG', [
    [PARAMETROS.EMAIL_TESTE, ''],
    [PARAMETROS.PASTA, ''],
    [PARAMETROS.ASSUNTO, 'Situação das ordens de serviço'],
  ].filter((p) => !(p[0] in config)));
  completarContatos_([]); // sem OS, cria só as funções que não dependem dos relatórios
  planilha.toast('Abas prontas. Preencha o e-mail de teste e a pasta dos relatórios em CONFIG.');
}

function aplicarListasDeContatos_(aba) {
  const linhas = aba.getMaxRows() - 1;
  aba.getRange(2, 1, linhas, 1).setDataValidation(listaSuspensa_(Object.values(FUNCOES)));
  aba.getRange(2, 5, linhas, 1).setDataValidation(listaSuspensa_(['SIM', 'NÃO']));
}

function listaSuspensa_(valores) {
  return SpreadsheetApp.newDataValidation()
    .requireValueInList(valores, true)
    .setAllowInvalid(false)
    .build();
}

function obterAba_(id) {
  const aba = SpreadsheetApp.getActive().getSheetByName(ABAS[id]);
  if (!aba) throw new Error('A aba ' + ABAS[id] + ' não existe. Rode "Configurar banco".');
  return aba;
}

/** Lê uma aba como lista de objetos {cabeçalho: texto}, ignorando linhas vazias. */
function lerAba_(id) {
  const dados = obterAba_(id).getDataRange().getDisplayValues();
  const cabecalho = dados[0].map((c) => c.trim());
  const faltando = COLUNAS[id].filter((c) => cabecalho.indexOf(c) === -1);
  if (faltando.length) {
    throw new Error('Faltam colunas na aba ' + ABAS[id] + ': ' + faltando.join(', '));
  }
  return dados.slice(1)
    .filter((linha) => linha.some((v) => v.trim() !== ''))
    .map((linha) => {
      const registro = {};
      cabecalho.forEach((c, i) => { registro[c] = linha[i].trim(); });
      return registro;
    });
}

function lerOrdens_() {
  return lerAba_('ORDENS').map((r) => ({
    numero: r['Número da OS'],
    cliente: r['Cliente'],
    equipamento: r['Equipamento'],
    situacao: r['Situação'],
    regiao: r['Região'],
    vendedor: r['Vendedor'],
    importacao: r['Atualizado em'],
  }));
}

function lerContatos_() {
  return lerAba_('CONTATOS').map((r) => ({
    funcao: r['Função'],
    regiao: r['Região'],
    nome: r['Nome'],
    email: r['E-mail'],
    ativo: normalizar(r['Ativo']) === 'SIM',
  }));
}

/** E-mails que já receberam a lista desta importação. */
function lerQuemJaRecebeu_(importacao) {
  completarCabecalho_('ENVIOS');
  const emails = lerAba_('ENVIOS')
    .filter((r) => r['Importação'] === importacao)
    .map((r) => r['Destinatário'].toLowerCase());
  return Array.from(new Set(emails));
}

/** Acrescenta no fim as colunas que faltam em uma aba criada por versão anterior. */
function completarCabecalho_(id) {
  const aba = obterAba_(id);
  const colunas = COLUNAS[id];
  const atual = aba.getRange(1, 1, 1, colunas.length).getDisplayValues()[0];
  colunas.forEach((nome, i) => {
    if (atual[i].trim() === '') aba.getRange(1, i + 1).setValue(nome).setFontWeight('bold');
  });
}

function lerConfig_() {
  const config = {};
  lerAba_('CONFIG').forEach((r) => { config[r['Parâmetro']] = r['Valor']; });
  return config;
}

/**
 * Troca o conteúdo de ORDENS pelo retrato atual do ERP. Refaz também o
 * cabeçalho, para atualizar uma aba criada por uma versão anterior.
 */
function gravarOrdens_(ordens) {
  const aba = obterAba_('ORDENS');
  const agora = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm:ss');
  const linhas = ordens.map((o) => [
    o.numero, o.cliente, o.equipamento, o.situacao, o.regiao, o.vendedor,
    o.tipo, o.contrato, o.cidade, o.abertura, o.encerramento, o.tecnico, agora,
  ]);
  const antes = aba.getLastRow();
  const colunaAbertura = COLUNAS.ORDENS.indexOf('Abertura') + 1;

  gravarLinhas_(aba, 1, [COLUNAS.ORDENS].concat(linhas));
  aba.getRange(1, 1, 1, COLUNAS.ORDENS.length).setFontWeight('bold');
  // Datas de verdade, para o dashboard poder filtrar por período.
  const datas = aba.getRange(2, colunaAbertura, linhas.length, 2);
  datas.setNumberFormat('dd/MM/yyyy').setValues(linhas.map((l) => [l[colunaAbertura - 1], l[colunaAbertura]]));

  const sobra = antes - (linhas.length + 1);
  if (sobra > 0) aba.getRange(linhas.length + 2, 1, sobra, COLUNAS.ORDENS.length).clearContent();
}

/**
 * Cria em CONTATOS as linhas que faltam (região, vendedor, gerente comercial, financeiro, coletas e estoque),
 * com o e-mail em branco. Nunca altera nem apaga linhas existentes.
 */
function completarContatos_(ordens) {
  const contatos = lerContatos_();
  const existe = (funcao, campo, valor) => contatos.some((c) =>
    normalizar(c.funcao) === normalizar(funcao) && (!campo || normalizar(c[campo]) === normalizar(valor)));
  const unicos = (campo) => Array.from(new Set(ordens.map((o) => o[campo]).filter(String))).sort();
  const novas = [];

  [FUNCOES.LIDER, FUNCOES.EXPEDICAO].forEach((funcao) => unicos('regiao').forEach((regiao) => {
    if (!existe(funcao, 'regiao', regiao)) novas.push([funcao, regiao, '', '', 'SIM']);
  }));
  unicos('vendedor').forEach((nome) => {
    if (SUBSTITUTO_DO_VENDEDOR[normalizar(nome)]) return;
    if (!existe(FUNCOES.VENDEDOR, 'nome', nome)) novas.push([FUNCOES.VENDEDOR, '', nome, '', 'SIM']);
  });
  [FUNCOES.GERENTE, FUNCOES.FINANCEIRO, FUNCOES.COLETAS, FUNCOES.ESTOQUE].forEach((funcao) => {
    if (!existe(funcao)) novas.push([funcao, '', '', '', 'SIM']);
  });
  // Atualiza as listas antes: uma aba antiga recusaria funções criadas depois dela.
  aplicarListasDeContatos_(obterAba_('CONTATOS'));
  acrescentarLinhas_('CONTATOS', novas);
  return novas.length;
}

/**
 * Lê o ID da pasta na aba CONFIG. O Sheets costuma trocar o endereço colado
 * pelo nome da pasta, então procura também no link e na fórmula da célula.
 */
function lerIdDaPasta_() {
  const aba = obterAba_('CONFIG');
  const linha = lerColunaA_(aba).indexOf(PARAMETROS.PASTA) + 1;
  if (!linha) return '';

  const celula = aba.getRange(linha, 2);
  const texto = celula.getDisplayValue().trim();
  const rico = celula.getRichTextValue();
  const links = rico
    ? [rico.getLinkUrl()].concat(rico.getRuns().map((trecho) => trecho.getLinkUrl()))
    : [];
  return idDaPasta([texto, celula.getFormula()].concat(links));
}

function lerColunaA_(aba) {
  return aba.getRange(1, 1, aba.getLastRow(), 1).getDisplayValues().map((l) => l[0].trim());
}

/** Troca todo o conteúdo de uma aba de resultado (PREVIA ou PENDENCIAS). */
function substituirLinhas_(id, linhas) {
  const aba = obterAba_(id);
  if (aba.getLastRow() > 1) {
    aba.getRange(2, 1, aba.getLastRow() - 1, COLUNAS[id].length).clearContent();
  }
  gravarLinhas_(aba, 2, linhas);
}

function acrescentarLinhas_(id, linhas) {
  const aba = obterAba_(id);
  gravarLinhas_(aba, aba.getLastRow() + 1, linhas);
}

function gravarLinhas_(aba, linhaInicial, linhas) {
  if (!linhas.length) return;
  const faltam = linhaInicial + linhas.length - 1 - aba.getMaxRows();
  if (faltam > 0) aba.insertRowsAfter(aba.getMaxRows(), faltam);
  aba.getRange(linhaInicial, 1, linhas.length, linhas[0].length)
    .setNumberFormat('@')
    .setValues(linhas);
}
