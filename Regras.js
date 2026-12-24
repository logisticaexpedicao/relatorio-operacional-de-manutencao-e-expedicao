/**
 * Regras puras: recebem listas e devolvem listas, sem acessar a planilha.
 */

/** Maiúsculas, sem acentos e sem espaços repetidos, para comparar textos. */
function normalizar(texto) {
  return String(texto === null || texto === undefined ? '' : texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

/** Devolve a situação com a grafia oficial, ou '' se não for reconhecida. */
function situacaoOficial(texto) {
  const alvo = normalizar(texto);
  return Object.keys(REGRAS_DE_ENVIO).find((s) => normalizar(s) === alvo) || '';
}

function emailValido(email) {
  return /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email);
}

/** Uma OS pode ter vários equipamentos; cada par é acompanhado separadamente. */
function chaveDaOrdem(ordem) {
  return normalizar(ordem.numero) + '|' + normalizar(ordem.equipamento);
}

/** Troca a função VENDEDOR pela substituta quando o representante não é uma pessoa. */
function funcaoDestino(ordem, funcao) {
  if (funcao !== FUNCOES.VENDEDOR) return funcao;
  return SUBSTITUTO_DO_VENDEDOR[normalizar(ordem.vendedor)] || funcao;
}

/** Contatos ativos de uma função que devem receber a OS. */
function contatosDaFuncao(ordem, funcao, contatos) {
  const criterio = CRITERIO_POR_FUNCAO[funcao];
  const regiao = normalizar(ordem.regiao);
  const vendedor = normalizar(ordem.vendedor);

  return contatos.filter((c) => {
    if (!c.ativo || !emailValido(c.email) || normalizar(c.funcao) !== normalizar(funcao)) return false;
    const regiaoContato = normalizar(c.regiao);
    if (criterio === 'REGIAO') return regiao !== '' && regiaoContato === regiao;
    if (criterio === 'VENDEDOR') return vendedor !== '' && normalizar(c.nome) === vendedor;
    return regiaoContato === '' || regiaoContato === regiao;
  });
}

/**
 * Lê o histórico em ordem cronológica e guarda, por OS, a última situação
 * avisada e quem já foi avisado dela. Se a OS muda e depois volta para uma
 * situação antiga, o aviso é enviado de novo.
 */
function resumirHistorico(envios) {
  const resumo = {};
  envios.forEach((e) => {
    const chave = chaveDaOrdem(e);
    const situacao = normalizar(e.situacao);
    if (!resumo[chave] || resumo[chave].situacao !== situacao) {
      resumo[chave] = { situacao: situacao, emails: {} };
    }
    resumo[chave].emails[e.destinatario.toLowerCase()] = true;
  });
  return resumo;
}

/**
 * Decide o que enviar.
 * @return {{envios: Array<{email: string, ordens: Array}>, pendencias: Array}}
 */
function montarEnvios(ordens, contatos, historico) {
  const resumo = resumirHistorico(historico);
  const porEmail = {};
  const pendencias = [];

  const semAviso = SITUACOES_SEM_AVISO.map(normalizar);

  ordens.forEach((original) => {
    if (semAviso.indexOf(normalizar(original.situacao)) !== -1) return;
    const situacao = situacaoOficial(original.situacao);
    if (!situacao) {
      pendencias.push({ ordem: original, motivo: 'Situação não reconhecida' });
      return;
    }
    const ordem = Object.assign({}, original, { situacao: situacao });
    const chave = chaveDaOrdem(ordem);
    const avisados = resumo[chave] && resumo[chave].situacao === normalizar(situacao)
      ? resumo[chave].emails
      : {};

    REGRAS_DE_ENVIO[situacao].forEach((funcaoDaRegra) => {
      const funcao = funcaoDestino(ordem, funcaoDaRegra);
      const destinatarios = contatosDaFuncao(ordem, funcao, contatos);
      if (destinatarios.length === 0) {
        pendencias.push({ ordem: ordem, motivo: 'Sem contato ativo para ' + funcao });
      }
      destinatarios.forEach((c) => {
        const email = c.email.toLowerCase();
        if (avisados[email]) return;
        if (!porEmail[email]) porEmail[email] = {};
        porEmail[email][chave] = ordem; // a chave evita repetir a OS para quem tem duas funções
      });
    });
  });

  const envios = Object.keys(porEmail).map((email) => ({
    email: email,
    ordens: Object.keys(porEmail[email]).map((k) => porEmail[email][k]),
  }));
  return { envios: envios, pendencias: pendencias };
}
