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
    if (criterio === 'REGIAO') return regiao !== '' && normalizar(c.regiao) === regiao;
    if (criterio === 'VENDEDOR') return vendedor !== '' && normalizar(c.nome) === vendedor;
    return criterio === 'GERAL';
  });
}

/**
 * Monta a lista completa de OS de cada pessoa.
 * Quem está em jaReceberam (e-mails em minúsculas) fica de fora dos envios.
 * @return {{envios: Array<{email: string, ordens: Array}>, pulados: number, pendencias: Array}}
 */
function montarEnvios(ordens, contatos, jaReceberam) {
  const porEmail = {};
  const pendencias = [];

  ordens.forEach((original) => {
    const situacao = situacaoOficial(original.situacao);
    if (!situacao) {
      pendencias.push({ ordem: original, motivo: 'Situação não reconhecida' });
      return;
    }
    const ordem = Object.assign({}, original, { situacao: situacao });
    const chave = chaveDaOrdem(ordem);

    REGRAS_DE_ENVIO[situacao].forEach((funcaoDaRegra) => {
      const funcao = funcaoDestino(ordem, funcaoDaRegra);
      const destinatarios = contatosDaFuncao(ordem, funcao, contatos);
      if (destinatarios.length === 0) {
        pendencias.push({ ordem: ordem, motivo: 'Sem contato ativo para ' + funcao });
      }
      destinatarios.forEach((c) => {
        const email = c.email.toLowerCase();
        if (!porEmail[email]) porEmail[email] = {};
        porEmail[email][chave] = ordem; // a chave evita repetir a OS para quem tem duas funções
      });
    });
  });

  const emails = Object.keys(porEmail);
  const envios = emails.filter((email) => jaReceberam.indexOf(email) === -1).map((email) => ({
    email: email,
    ordens: Object.keys(porEmail[email]).map((k) => porEmail[email][k]),
  }));
  return { envios: envios, pulados: emails.length - envios.length, pendencias: pendencias };
}
