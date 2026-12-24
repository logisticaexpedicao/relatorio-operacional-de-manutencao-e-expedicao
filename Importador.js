/**
 * Importação dos relatórios .xlsx do ERP, a partir de uma pasta do Google Drive.
 *
 * O .xlsx é lido direto do XML interno, sem converter para Google Sheets,
 * porque o ERP grava estilos inválidos que quebram alguns leitores.
 */

/** Cabeçalhos do ERP usados pelo importador. */
const COLUNAS_ERP = {
  regiao: 'Local',
  codigo: 'Equipamento-Interno',
  produto: 'Produto',
  endereco: 'Endereço Instalação OS',
  contrato: 'Contrato',
  cliente: 'Nome Fantasia do Cliente',
  vendedor: 'Representante',
  numero: 'NúmeroOS',
  tipo: 'TipoOS',
  situacao: 'SituaçãoOS',
  abertura: 'Data AberturaOS',
  encerramento: 'Data Encerramento',
  tecnico: 'Técnico',
};

/** Item do menu: atualiza a aba ORDENS com os dois relatórios mais recentes. */
function importarRelatorios() {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(10000)) throw new Error('Já existe uma importação ou um envio em andamento.');

  try {
    const arquivos = localizarRelatorios_();
    const ordens = juntarOrdens(arquivos.map((a) => {
      const lidas = converterRelatorio(lerXlsx_(a), a.getName());
      if (!lidas.length) throw new Error('O relatório "' + a.getName() + '" está vazio. Nada foi alterado.');
      return lidas;
    }));
    gravarOrdens_(ordens);
    const novos = completarContatos_(ordens);
    SpreadsheetApp.getActive().toast(
      ordens.length + ' equipamento(s) em OS importado(s)' +
      (novos ? ', ' + novos + ' linha(s) nova(s) em CONTATOS para preencher' : '') + '.'
    );
  } finally {
    trava.releaseLock();
  }
}

/**
 * Acha a versão mais recente de cada relatório e devolve do mais antigo para o
 * mais novo. Exige os dois: com um só, parte das OS sumiria do banco.
 */
function localizarRelatorios_() {
  const id = lerIdDaPasta_();
  if (!id) {
    throw new Error('Não achei o link da pasta em "' + PARAMETROS.PASTA + '", na aba CONFIG. ' +
      'Abra a pasta no Drive, copie o endereço do navegador e cole com Ctrl+Shift+V.');
  }

  const recentes = {};
  const arquivos = DriveApp.getFolderById(id).getFiles();
  while (arquivos.hasNext()) {
    const arquivo = arquivos.next();
    const tipo = tipoDeRelatorio(arquivo.getName());
    if (tipo && (!recentes[tipo] || arquivo.getLastUpdated() > recentes[tipo].getLastUpdated())) {
      recentes[tipo] = arquivo;
    }
  }
  if (!recentes.geral) throw new Error('Não achei o relatório ordens.xlsx na pasta.');
  if (!recentes.faturamento) throw new Error('Não achei o relatório ordens-gerar-faturamento.xlsx na pasta.');
  return [recentes.geral, recentes.faturamento].sort((a, b) => a.getLastUpdated() - b.getLastUpdated());
}

/** Acha o ID em um link de pasta do Drive ou em um ID colado sozinho. */
function idDaPasta(candidatos) {
  for (const candidato of candidatos) {
    const valor = candidato || '';
    const achado = valor.match(/\/folders\/([-\w]+)/) || valor.match(/[?&]id=([-\w]+)/) ||
      valor.match(/^([-\w]{25,})$/);
    if (achado) return achado[1];
  }
  return '';
}

/** Aceita também cópias do navegador, como "ordens (1).xlsx". */
function tipoDeRelatorio(nome) {
  const n = normalizar(nome);
  if (!/\.XLSX$/.test(n)) return '';
  if (/^ORDENS[-_ ]GERAR[-_ ]FATURAMENTO/.test(n)) return 'faturamento';
  return /^ORDENS( ?\(\d+\))?\.XLSX$/.test(n) ? 'geral' : '';
}

/** Devolve a primeira planilha do .xlsx como matriz de textos. */
function lerXlsx_(arquivo) {
  const partes = {};
  Utilities.unzip(arquivo.getBlob().setContentType('application/zip')).forEach((b) => {
    partes[b.getName()] = b;
  });
  const planilha = partes['xl/worksheets/sheet1.xml'];
  if (!planilha) throw new Error('"' + arquivo.getName() + '" não parece ser um relatório do ERP.');
  const textos = partes['xl/sharedStrings.xml'];
  return lerXmlDaPlanilha(
    planilha.getDataAsString('UTF-8'),
    textos ? textos.getDataAsString('UTF-8') : ''
  );
}

/** Aceita o formato do ERP (inlineStr) e o do Excel, se o arquivo for salvo por ele. */
function lerXmlDaPlanilha(xml, xmlTextos) {
  const textos = (xmlTextos.match(/<si\b[^>]*?(?:\/>|>[\s\S]*?<\/si>)/g) || []).map(textoXml_);
  const linhas = xml.match(/<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g) || [];
  return linhas.map((linha) => {
    const valores = [];
    (linha.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach((celula) => {
      const abertura = celula.match(/^<c\b[^>]*>/)[0];
      const letras = abertura.match(/\br="([A-Z]+)\d+"/)[1];
      const tipo = (abertura.match(/\bt="(\w+)"/) || [])[1];
      const bruto = (celula.match(/<v\b[^>]*>([\s\S]*?)<\/v>/) || [])[1] || '';
      let valor = decodificarXml_(bruto);
      if (tipo === 'inlineStr') valor = textoXml_(celula);
      if (tipo === 's') valor = textos[Number(bruto)] || '';
      valores[indiceDaColuna_(letras)] = valor;
    });
    return Array.from(valores, (v) => v || '');
  });
}

function textoXml_(xml) {
  return (xml.match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || [])
    .map((t) => decodificarXml_(t.replace(/<[^>]*>/g, '')))
    .join('');
}

function decodificarXml_(texto) {
  return texto
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function indiceDaColuna_(letras) {
  return letras.split('').reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;
}

/** Converte a matriz do ERP em ordens. Procura as colunas pelo nome, não pela posição. */
function converterRelatorio(matriz, nomeArquivo) {
  const cabecalho = (matriz[0] || []).map(normalizar);
  const posicao = {};
  Object.keys(COLUNAS_ERP).forEach((campo) => {
    posicao[campo] = cabecalho.indexOf(normalizar(COLUNAS_ERP[campo]));
    if (posicao[campo] === -1) {
      throw new Error('Falta a coluna "' + COLUNAS_ERP[campo] + '" em "' + nomeArquivo + '". Nada foi alterado.');
    }
  });

  return matriz.slice(1)
    .map((linha) => {
      const v = {};
      Object.keys(posicao).forEach((campo) => { v[campo] = limparTexto(linha[posicao[campo]]); });
      const produto = semCodigo(v.produto);
      return {
        numero: v.numero,
        cliente: semCodigo(v.cliente),
        // O número do equipamento se repete entre produtos, por isso vai junto do nome.
        equipamento: v.codigo ? produto + ' (nº ' + v.codigo + ')' : produto,
        situacao: v.situacao,
        regiao: v.regiao,
        vendedor: semCodigo(v.vendedor),
        tipo: v.tipo,
        contrato: v.contrato,
        cidade: (v.endereco.match(/ - ([^-]+\/[A-Z]{2})$/) || [])[1] || '',
        abertura: dataIso(v.abertura),
        encerramento: dataIso(v.encerramento),
        tecnico: v.tecnico,
      };
    })
    .filter((o) => o.numero !== '');
}

/** Remove os caracteres invisíveis que o ERP põe antes do código do equipamento. */
function limparTexto(texto) {
  return String(texto || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
}

/** "RAFAEL [ 9 ]" -> "RAFAEL". O ERP às vezes corta o texto antes do "]". */
function semCodigo(texto) {
  return texto.replace(/\s*\[[^\]]*\]?$/, '').trim();
}

/** "09/12/2026" -> "2026-12-09", que o Sheets entende em qualquer idioma. */
function dataIso(texto) {
  const p = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return p ? p[3] + '-' + p[2] + '-' + p[1] : '';
}

/** Junta as listas sem duplicar. Em conflito, vale a última lista (a mais nova). */
function juntarOrdens(listas) {
  const porChave = {};
  listas.forEach((lista) => lista.forEach((o) => { porChave[chaveDaOrdem(o)] = o; }));
  return Object.keys(porChave).map((k) => porChave[k]);
}
