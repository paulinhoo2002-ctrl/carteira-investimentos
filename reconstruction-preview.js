// Central de reconstrução — pré-visualização pura (sem efeitos colaterais, sem persistência).
// Recebe a carteira atual e uma carteira candidata (ex.: arquivo de backup já validado). Não grava nada.
(function (root) {
  'use strict';
  const CandidateContract = root.ReconstructionCandidateContract ||
    (typeof require === 'function' ? require('./reconstruction-candidate-contract.js') : null);
  const CandidateProjection = root.ReconstructionCandidateProjection ||
    (typeof require === 'function' ? require('./reconstruction-candidate-projection.js') : null);
  function identity(a) {
    return [String(a.ticker || '').trim().toUpperCase(), String(a.type || '').trim(), String(a.broker || a.institution || '').trim()].join('|');
  }
  function knownQuantity(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'string' || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  function summarize(assets) {
    const by = {};
    (assets || []).forEach(a => {
      if (!a || typeof a !== 'object' || Array.isArray(a)) return;
      const k = String(a.ticker || '').trim().toUpperCase();
      if (!k) return;
      by[k] = by[k] || { qty: 0, qtyKnown: true, pendencias: [] };
      const q = knownQuantity(a.qty);
      if (q !== null) by[k].qty += q;
      else { by[k].qtyKnown = false; by[k].pendencias.push('quantidade_ausente'); }
    });
    for (const row of Object.values(by)) if (!row.qtyKnown) row.qty = null;
    return by;
  }
  function preview(current, candidate) {
    const cand = Array.isArray(candidate) ? candidate : [];
    const cur = Array.isArray(current) ? current : [];
    const seen = new Map(); const conflitos = [];
    cand.forEach((a, i) => {
      if (!a || typeof a !== 'object' || Array.isArray(a)) return;
      const id = identity(a);
      if (seen.has(id)) conflitos.push({ tipo: 'IDENTIDADE_REPETIDA', chave: id, linhas: [seen.get(id), i] });
      else seen.set(id, i);
    });
    const pendencias = [];
    cand.forEach((a, i) => {
      if (!a || typeof a !== 'object' || Array.isArray(a)) {
        pendencias.push({ linha: i, motivo: 'registro_invalido' });
        return;
      }
      if (!String(a.ticker || '').trim()) pendencias.push({ linha: i, motivo: 'ticker_ausente' });
      if (!String(a.type || '').trim()) pendencias.push({ linha: i, motivo: 'tipo_ausente' });
      if (knownQuantity(a.qty) === null) pendencias.push({ linha: i, motivo: 'quantidade_invalida' });
    });
    const sc = summarize(cand), sa = summarize(cur);
    const comparacao = [];
    // ticker com identidade repetida no arquivo: a quantidade candidata não é somada (seria invenção)
    const tickersConflito = new Set(conflitos.map(c => String(c.chave).split('|')[0]));
    new Set([...Object.keys(sa), ...Object.keys(sc)]).forEach(k => {
      const hasCurrent = Object.prototype.hasOwnProperty.call(sa, k);
      const hasCandidate = Object.prototype.hasOwnProperty.call(sc, k);
      const qa = hasCurrent ? sa[k].qty : null;
      let qc = hasCandidate ? sc[k].qty : null;
      let status = 'igual';
      if (tickersConflito.has(k)) { qc = null; status = 'conflito_identidade'; }
      else if ((hasCurrent && qa === null) || (hasCandidate && qc === null)) status = 'quantidade_desconhecida';
      else if (!hasCurrent) status = 'somente_candidata';
      else if (!hasCandidate) status = 'somente_atual';
      else if (Math.abs(qa - qc) > 1e-9) status = 'quantidade_diferente';
      // ausência em uma das bases NÃO é tratada como quantidade zero
      comparacao.push({ ticker: k, atual: qa, candidata: qc, status });
    });
    // Contagens por LINHA (não por motivo): uma linha com dois problemas conta uma vez em pendentes.
    const linhasPendentes = new Set(pendencias.map(p => p.linha));
    const linhasConflito = new Set(conflitos.flatMap(c => c.linhas));
    const unidas = new Set([...linhasPendentes, ...linhasConflito]);
    const sobreposicao = [...linhasPendentes].filter(i => linhasConflito.has(i)).length;
    return {
      atual: { registros: cur.length },
      candidata: { registros: cand.length },
      // aceitos = linhas sem pendência e sem conflito; soma com pendentes + só-conflito = total de linhas
      aceitos: cand.length - unidas.size,
      pendentes: linhasPendentes.size,
      linhasEmConflito: linhasConflito.size,
      sobreposicao,
      conflitos,
      pendencias,
      comparacao,
      // quantidades são unidades (não moeda); valores de mercado/custo não são comparados aqui
      unidadeQuantidade: 'unidades',
      bloqueiaConfirmacao: conflitos.length > 0 || linhasPendentes.size > 0,
      motivoBloqueio: conflitos.length ? 'CONFLICTS' : linhasPendentes.size ? 'PENDING_REVIEW' : null,
      gravou: false
    };
  }
  function extractLegacyAssets(data) {
    if (data && typeof data === 'object' && Object.prototype.hasOwnProperty.call(data, 'candidateFormat')) {
      if (data.candidateFormat === 'carteira-investimentos-reconstruction-candidate') {
        throw new Error('Envelope SM189 reconhecido, mas a Central ainda não valida o schema completo nem mapeia seus registros para posições atuais. Nenhum dado foi comparado.');
      }
      throw new Error('Formato candidato versionado não reconhecido. Nenhum dado foi comparado.');
    }
    const assets = Array.isArray(data?.assets) ? data.assets :
      (Array.isArray(data?.data?.assets) ? data.data.assets : null);
    if (!assets) throw new Error('Arquivo sem lista de ativos reconhecida.');
    return assets;
  }
  async function previewEnvelope(current, candidate, schemaValidator, options = {}) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) throw new Error('Envelope deve ser um objeto JSON.');
    if (!schemaValidator || typeof schemaValidator !== 'function') throw new Error('Validador de schema indisponível.');
    const envelope = candidate;
    const schemaValid = schemaValidator(envelope);
    const schemaErrors = schemaValid ? [] : Array.isArray(schemaValidator.errors) ? schemaValidator.errors.slice() : [];
    const semantic = CandidateContract.validateCandidate(envelope, { allowCandidateDataset: true });
    const validationMetadata = JSON.stringify({
      keys: Object.keys(envelope).sort(),
      candidateFormat: envelope.candidateFormat,
      candidateVersion: envelope.candidateVersion,
      datasetStatus: envelope.datasetStatus,
      integrity: envelope.integrity,
    });
    let digestValid = false;
    let digest = null;
    let integrityError = null;
    if (schemaValid && envelope.source && envelope.content) {
      const cryptoProvider = options.cryptoProvider || root.crypto;
      const TextEncoderClass = options.TextEncoderClass || root.TextEncoder;
      if (!cryptoProvider?.subtle?.digest || typeof TextEncoderClass !== 'function') {
        integrityError = 'Web Crypto indisponível neste contexto.';
      } else {
        try {
          const material = CandidateContract.canonicalJson({ source: envelope.source, content: envelope.content });
          const hash = await cryptoProvider.subtle.digest('SHA-256', new TextEncoderClass().encode(material));
          digest = [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('');
          const unchanged = material === CandidateContract.canonicalJson({ source: envelope.source, content: envelope.content }) &&
            validationMetadata === JSON.stringify({
              keys: Object.keys(envelope).sort(),
              candidateFormat: envelope.candidateFormat,
              candidateVersion: envelope.candidateVersion,
              datasetStatus: envelope.datasetStatus,
              integrity: envelope.integrity,
            });
          digestValid = unchanged && digest === envelope.integrity.digest;
          if (!unchanged) integrityError = 'Envelope alterado durante a validação.';
        } catch (error) {
          integrityError = String(error?.message || 'Falha ao calcular integridade.');
        }
      }
    }
    const errors = [...semantic.errors];
    if (!schemaValid) errors.push('JSON Schema 2020-12 inválido.');
    if (!digestValid) errors.push(integrityError || 'Checksum SHA-256 divergente.');
    const content = envelope.content || {};
    if (!CandidateProjection?.projectCandidate) throw new Error('Projeção financeira candidate indisponível.');
    const projection = CandidateProjection.projectCandidate(envelope, {
      schemaValid,
      semanticValid: semantic.valid,
      digestValid,
    });
    const domains = CandidateContract.REQUIRED_DOMAINS.map(name => {
      const domain = content[name];
      return {
        name,
        completeness: domain?.completeness || 'UNKNOWN',
        records: CandidateContract.RECORD_DOMAINS.has(name) && Number.isSafeInteger(domain?.recordCount)
          ? domain.recordCount : null,
      };
    });
    const currentPositions = content.currentPositions;
    return {
      kind: 'candidate-envelope',
      valid: schemaValid && semantic.valid && digestValid,
      eligible: schemaValid && semantic.eligible && digestValid,
      // Schema 1.1.0 does not define a canonical projection into runtime assets.
      applicable: false,
      mappingStatus: 'NOT_DEFINED_BY_CONTRACT',
      version: envelope.candidateVersion || 'UNKNOWN',
      datasetStatus: envelope.datasetStatus || 'UNKNOWN',
      schemaValid,
      schemaErrorCount: schemaErrors.length,
      semanticErrorCount: semantic.errors.length,
      digestValid,
      digest,
      pendingCount: semantic.pending.length,
      transferCount: semantic.transferCount || 0,
      currentPositionCount: Array.isArray(current) ? current.length : null,
      candidatePositionCount: Number.isSafeInteger(currentPositions?.recordCount) ? currentPositions.recordCount : null,
      domains,
      projection,
      errors,
      pending: semantic.pending,
      candidate: envelope,
      bloqueiaConfirmacao: true,
      motivoBloqueio: 'POSITION_MAPPING_UNDEFINED',
      gravou: false,
    };
  }
  root.ReconstructionPreview = { preview, identity, knownQuantity, extractLegacyAssets, previewEnvelope };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ReconstructionPreview;
})(typeof globalThis !== 'undefined' ? globalThis : this);
