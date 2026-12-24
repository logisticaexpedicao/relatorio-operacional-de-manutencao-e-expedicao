/** Menu, prévia e envio dos e-mails. */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Ordens de Serviço')
    .addItem('Configurar banco', 'configurarBanco')
    .addSeparator()
    .addItem('Importar relatórios do ERP', 'importarRelatorios')
    .addItem('Ver prévia dos envios', 'gerarPrevia')
    .addItem('Enviar e-mails', 'enviarEmails')
    .addToUi();
}

/** Mostra na aba PREVIA quem receberia o quê, sem enviar nada. */
function gerarPrevia() {
  const resultado = calcularEnvios_(emModoDeTeste_(lerConfig_()));
  SpreadsheetApp.getActive().toast(
    resultado.envios.length + ' e-mail(s) na PREVIA e ' +
    resultado.pendencias.length + ' item(ns) em PENDENCIAS.' + textoPulados_(resultado.pulados)
  );
}

/** Só um "NÃO" explícito desliga o teste: célula vazia ou apagada não envia de verdade. */
function emModoDeTeste_(config) {
  return normalizar(config[PARAMETROS.MODO_TESTE]) !== 'NAO';
}

function textoPulados_(pulados) {
  return pulados
    ? ' ' + pulados + ' pessoa(s) já receberam esta importação. Para reenviar, importe os relatórios de novo.'
    : '';
}

/**
 * Envia a cada pessoa a lista completa das suas OS, uma vez por importação.
 * Se o envio parar no meio ou no limite diário, rodar de novo alcança só quem falta.
 * Em modo de teste tudo vai para o e-mail de teste e nada entra no histórico.
 */
function enviarEmails() {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(10000)) throw new Error('Já existe um envio em andamento.');

  try {
    const config = lerConfig_();
    const teste = emModoDeTeste_(config);
    const emailTeste = config[PARAMETROS.EMAIL_TESTE] || '';
    if (teste && !emailValido(emailTeste)) {
      throw new Error('Preencha um "' + PARAMETROS.EMAIL_TESTE + '" válido na aba CONFIG.');
    }

    const resultado = calcularEnvios_(teste);
    const envios = resultado.envios;
    const assunto = config[PARAMETROS.ASSUNTO] || 'Situação das ordens de serviço';
    let enviados = 0;
    let falhas = 0;

    for (const envio of envios) {
      if (MailApp.getRemainingDailyQuota() < 1) break;
      try {
        MailApp.sendEmail({
          to: teste ? emailTeste : envio.email,
          subject: (teste ? '[TESTE para ' + envio.email + '] ' : '') + assunto,
          body: montarTexto_(envio.ordens),
          htmlBody: montarHtml_(envio.ordens),
        });
      } catch (erro) {
        falhas++;
        console.error('Falha ao enviar para ' + envio.email + ': ' + erro.message);
        continue;
      }
      enviados++;
      // Grava na hora: se o script parar, a próxima rodada sabe quem já recebeu.
      if (!teste) registrarEnvio_(envio, resultado.importacao);
    }

    const naoEnviados = envios.length - enviados - falhas;
    SpreadsheetApp.getActive().toast(
      enviados + ' e-mail(s) enviado(s)' + (teste ? ' em modo de teste' : '') +
      (falhas ? ', ' + falhas + ' falha(s), veja o registro de execução' : '') +
      (naoEnviados ? ', ' + naoEnviados + ' adiado(s) pelo limite diário' : '') + '.' +
      textoPulados_(resultado.pulados)
    );
  } finally {
    trava.releaseLock();
  }
}

function calcularEnvios_(teste) {
  const ordens = lerOrdens_();
  // Todas as linhas de uma importação têm o mesmo horário, que serve para identificá-la.
  const importacao = (ordens.find((o) => o.importacao) || {}).importacao || '';
  if (!teste && !importacao) throw new Error('Importe os relatórios do ERP antes de enviar.');
  // O teste não consulta o histórico, para poder ser repetido à vontade.
  const jaReceberam = teste ? [] : lerQuemJaRecebeu_(importacao);

  const resultado = montarEnvios(ordens, lerContatos_(), jaReceberam);
  resultado.importacao = importacao;

  const previa = [];
  resultado.envios.forEach((e) => e.ordens.forEach((o) => {
    previa.push([e.email, o.numero, o.cliente, o.equipamento, o.situacao, o.regiao]);
  }));
  substituirLinhas_('PREVIA', previa);
  substituirLinhas_('PENDENCIAS', resultado.pendencias.map((p) => [
    p.ordem.numero, p.ordem.cliente, p.ordem.equipamento, p.ordem.situacao,
    p.ordem.regiao, p.ordem.vendedor, p.motivo,
  ]));
  return resultado;
}

function registrarEnvio_(envio, importacao) {
  const agora = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm:ss');
  acrescentarLinhas_('ENVIOS', envio.ordens.map((o) => [
    agora, o.numero, o.equipamento, o.situacao, envio.email, importacao,
  ]));
  SpreadsheetApp.flush();
}

function agruparPorSituacao_(ordens) {
  return Object.keys(REGRAS_DE_ENVIO)
    .map((s) => ({ situacao: s, ordens: ordens.filter((o) => o.situacao === s) }))
    .filter((g) => g.ordens.length > 0);
}

function montarTexto_(ordens) {
  return agruparPorSituacao_(ordens).map((g) =>
    g.situacao + ' (' + g.ordens.length + ')\n' +
    g.ordens.map((o) => 'OS ' + o.numero + ' | ' + o.cliente + ' | ' + o.equipamento + ' | ' + o.situacao).join('\n')
  ).join('\n\n');
}

function escaparHtml_(texto) {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function montarHtml_(ordens) {
  const estilo = 'border:1px solid #ccc;padding:6px 10px;text-align:left';
  const linha = (tag, valores) => '<tr>' +
    valores.map((v) => '<' + tag + ' style="' + estilo + '">' + escaparHtml_(v) + '</' + tag + '>').join('') +
    '</tr>';

  return '<div style="font-family:Arial,sans-serif;font-size:14px">' +
    agruparPorSituacao_(ordens).map((g) =>
      '<h3>' + escaparHtml_(g.situacao) + ' (' + g.ordens.length + ')</h3>' +
      '<table style="border-collapse:collapse">' +
      linha('th', ['Número da OS', 'Cliente', 'Equipamento', 'Situação']) +
      g.ordens.map((o) => linha('td', [o.numero, o.cliente, o.equipamento, o.situacao])).join('') +
      '</table>'
    ).join('') + '</div>';
}
