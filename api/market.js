// Salento SimulaMarket & BancaScuola — Vercel Serverless API
// Unico motore atomico per Marketplace B2B, Cassetto SDI, Corrispettivi RT e Home Banking Parallelo

const DEFAULT_TEACHER_PIN = '2026';

function getConfig() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  return { url, key, configured: Boolean(url && key) };
}

function getTeacherPin() {
  return String(process.env.TEACHER_PIN || DEFAULT_TEACHER_PIN).trim();
}

function cleanCode(val, fallback = '') {
  const s = String(val || '').trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '');
  return s || fallback;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function todayIso(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

function randDigits(len) {
  let out = '';
  for (let i = 0; i < len; i++) out += Math.floor(Math.random() * 10);
  return out;
}

function buildIban(paese) {
  const cc = (paese || 'IT').toUpperCase().slice(0, 2);
  if (cc === 'IT') {
    return `IT${randDigits(2)}S40000000000${randDigits(12)}`;
  }
  return `${cc}${randDigits(2)}EU400000${randDigits(12)}`;
}

function buildPiva(paese) {
  const cc = (paese || 'IT').toUpperCase().slice(0, 2);
  return `${cc}0${randDigits(10)}`;
}

function buildSdiCode(settore, paese) {
  if ((paese || 'IT').toUpperCase() !== 'IT') return `X${paese.toUpperCase().slice(0, 2)}${randDigits(4)}`;
  const pfx = settore === 'HOTEL' ? 'HTL' : settore === 'AGRICOLA' ? 'AGR' : 'COM';
  return `${pfx}${randDigits(4)}`;
}

async function sbFetch(cfg, table, method = 'GET', query = '', payload = null) {
  const qs = query ? `?${query}` : '';
  const url = `${cfg.url}/rest/v1/${table}${qs}`;
  const headers = {
    apikey: cfg.key,
    Authorization: `Bearer ${cfg.key}`,
    Accept: 'application/json'
  };
  if (method !== 'GET' && method !== 'HEAD') {
    headers['Content-Type'] = 'application/json';
    headers.Prefer = 'return=representation';
  }
  const res = await fetch(url, {
    method,
    headers,
    body: payload !== null ? JSON.stringify(payload) : undefined
  });
  const txt = await res.text();
  let data = null;
  try {
    data = txt ? JSON.parse(txt) : null;
  } catch (_) {
    data = txt;
  }
  if (!res.ok) {
    const msg = (data && (data.message || data.error || data.hint)) || `HTTP ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    err.code = data && data.code;
    throw err;
  }
  return data;
}

async function nextSdiNumber(cfg, emittenteId, anno, tipoDoc) {
  const rows = await sbFetch(
    cfg,
    'sim_sdi_documenti',
    'GET',
    `select=numero_progressivo&emittente_id=eq.${emittenteId}&anno=eq.${anno}&tipo_doc=eq.${tipoDoc}&order=numero_progressivo.desc&limit=1`
  );
  const last = rows && rows.length ? Number(rows[0].numero_progressivo) || 0 : 0;
  return last + 1;
}

async function nextCorrNumber(cfg, aziendaId, anno) {
  const rows = await sbFetch(
    cfg,
    'sim_corrispettivi',
    'GET',
    `select=numero_progressivo&azienda_id=eq.${aziendaId}&anno=eq.${anno}&order=numero_progressivo.desc&limit=1`
  );
  const last = rows && rows.length ? Number(rows[0].numero_progressivo) || 0 : 0;
  return last + 1;
}

async function getCompanyById(cfg, id) {
  const rows = await sbFetch(cfg, 'sim_aziende', 'GET', `id=eq.${encodeURIComponent(id)}&limit=1`);
  return rows && rows.length ? rows[0] : null;
}

async function postBankMovement(cfg, azienda, { tipo_strumento, segno, importo, controparte, causale, documento_ref = '', suggerimento_pd = '', updateFidoDelta = 0 }) {
  const amt = round2(Math.abs(importo));
  const delta = segno === 'AVERE' ? amt : -amt;
  const nuovoContabile = round2(Number(azienda.saldo_contabile) + delta);
  const nuovoDisponibile = round2(Number(azienda.saldo_disponibile) + delta);
  const nuovoFidoUsato = Math.max(0, round2(Number(azienda.fido_sbf_usato || 0) + Number(updateFidoDelta || 0)));

  const updated = await sbFetch(cfg, 'sim_aziende', 'PATCH', `id=eq.${azienda.id}`, {
    saldo_contabile: nuovoContabile,
    saldo_disponibile: nuovoDisponibile,
    fido_sbf_usato: nuovoFidoUsato
  });
  const fresh = (updated && updated[0]) || { ...azienda, saldo_contabile: nuovoContabile, saldo_disponibile: nuovoDisponibile, fido_sbf_usato: nuovoFidoUsato };

  await sbFetch(cfg, 'sim_banca_movimenti', 'POST', '', {
    azienda_id: azienda.id,
    codice_classe: azienda.codice_classe,
    data_valuta: todayIso(),
    tipo_strumento,
    segno,
    importo: amt,
    saldo_dopo: nuovoContabile,
    controparte: String(controparte || '').slice(0, 120),
    causale: String(causale || '').slice(0, 240),
    documento_ref: String(documento_ref || '').slice(0, 80),
    suggerimento_pd: String(suggerimento_pd || '').slice(0, 320)
  });

  return fresh;
}

function buildInvoicePdHint(doc, side) {
  const imp = Number(doc.imponibile_totale).toFixed(2);
  const iva = Number(doc.iva_totale).toFixed(2);
  const tot = Number(doc.totale_documento).toFixed(2);
  if (doc.tipo_doc === 'TD04') {
    return side === 'seller'
      ? `Resi su vendite € ${imp} (D) + IVA ns/debito € ${iva} (D) | Crediti v/clienti € ${tot} (A)`
      : `Debiti v/fornitori € ${tot} (D) | Resi su acquisti € ${imp} (A) + IVA ns/credito € ${iva} (A)`;
  }
  if (doc.regime_speciale === 'ART41_UE') {
    return side === 'seller'
      ? `Crediti v/clienti esteri € ${tot} (D) | Ricavi vendite UE Art.41 € ${imp} (A)`
      : `Acquisti UE € ${imp} (D) + IVA ns/credito (Reverse Charge) | Debiti v/fornitori UE € ${tot} (A) + IVA ns/debito`;
  }
  return side === 'seller'
    ? `Crediti v/clienti € ${tot} (D) | Ricavi vendite € ${imp} (A) + IVA ns/debito € ${iva} (A)`
    : `Merci/Servizi c/acquisti € ${imp} (D) + IVA ns/credito € ${iva} (D) | Debiti v/fornitori € ${tot} (A)`;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const cfg = getConfig();

  if (req.method === 'GET') {
    if (!cfg.configured) {
      return res.status(200).json({ ok: true, configured: false, tables_ready: false });
    }
    try {
      await sbFetch(cfg, 'sim_aziende', 'GET', 'select=id&limit=1');
      return res.status(200).json({ ok: true, configured: true, tables_ready: true });
    } catch (err) {
      return res.status(200).json({ ok: true, configured: true, tables_ready: false, error: err.message });
    }
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!cfg.configured) {
    return res.status(503).json({
      error: 'Variabili SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY non ancora configurate su Vercel.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const action = String(body.action || '').trim();
    const codiceClasse = cleanCode(body.codice_classe, 'SALENTO40');
    const codiceStudente = cleanCode(body.codice_studente, 'TEAM-01');
    const teacherPin = String(body.teacher_pin || '').trim();
    const isTeacher = teacherPin === getTeacherPin();

    // ------------------------------------------------------------------
    // 1. CARICA WORKSPACE COMPLETO DI CLASSE
    // ------------------------------------------------------------------
    if (action === 'load_workspace') {
      const qCls = `codice_classe=eq.${encodeURIComponent(codiceClasse)}`;
      const [aziende, catalogo, documenti, corrispettivi, strumenti, movimenti] = await Promise.all([
        sbFetch(cfg, 'sim_aziende', 'GET', `${qCls}&order=created_at.asc`),
        sbFetch(cfg, 'sim_catalogo', 'GET', `${qCls}&attivo=eq.true&order=created_at.desc`),
        sbFetch(cfg, 'sim_sdi_documenti', 'GET', `${qCls}&order=created_at.desc&limit=200`),
        sbFetch(cfg, 'sim_corrispettivi', 'GET', `${qCls}&order=created_at.desc&limit=200`),
        sbFetch(cfg, 'sim_banca_strumenti', 'GET', `${qCls}&order=created_at.desc&limit=200`),
        sbFetch(cfg, 'sim_banca_movimenti', 'GET', `${qCls}&order=created_at.desc&limit=300`)
      ]);
      return res.status(200).json({
        ok: true,
        codice_classe: codiceClasse,
        aziende: aziende || [],
        catalogo: catalogo || [],
        documenti: documenti || [],
        corrispettivi: corrispettivi || [],
        strumenti: strumenti || [],
        movimenti: movimenti || []
      });
    }

    // ------------------------------------------------------------------
    // 2. CREA NUOVA AZIENDA + CONTO CORRENTE BANCASCUOLA
    // ------------------------------------------------------------------
    if (action === 'create_company') {
      const ragione = String(body.ragione_sociale || '').trim().slice(0, 100);
      if (ragione.length < 2) return res.status(400).json({ error: 'Inserisci una Ragione Sociale valida.' });
      const settore = ['AGRICOLA', 'HOTEL', 'COMMERCIALE', 'PARTNER_UE'].includes(body.settore) ? body.settore : 'AGRICOLA';
      const paese = String(body.paese || (settore === 'PARTNER_UE' ? 'ES' : 'IT')).toUpperCase().slice(0, 2);
      const saldoIniziale = Math.max(0, Math.min(250000, round2(body.saldo_iniziale ?? (settore === 'HOTEL' ? 25000 : 15000))));
      const fidoSbf = Math.max(0, Math.min(100000, round2(body.fido_sbf ?? 10000)));
      const regime = paese !== 'IT' ? 'UE' : (settore === 'AGRICOLA' ? 'AGRICOLO' : 'ORDINARIO');

      const p_iva = buildPiva(paese);
      const codice_sdi = buildSdiCode(settore, paese);
      const iban = buildIban(paese);

      const created = await sbFetch(cfg, 'sim_aziende', 'POST', '', {
        codice_classe: codiceClasse,
        codice_studente: codiceStudente,
        ragione_sociale: ragione,
        settore,
        paese,
        p_iva,
        codice_sdi,
        iban,
        regime_iva: regime,
        saldo_contabile: saldoIniziale,
        saldo_disponibile: saldoIniziale,
        fido_sbf: fidoSbf,
        fido_sbf_usato: 0
      });
      const az = created && created[0];
      if (az) {
        await sbFetch(cfg, 'sim_banca_movimenti', 'POST', '', {
          azienda_id: az.id,
          codice_classe: codiceClasse,
          data_valuta: todayIso(),
          tipo_strumento: 'APERTURA_CONTO',
          segno: 'AVERE',
          importo: saldoIniziale,
          saldo_dopo: saldoIniziale,
          controparte: 'BancaScuola Salento',
          causale: `Apertura c/c aziendale (${iban}) e conferimento capitale iniziale`,
          documento_ref: codice_sdi,
          suggerimento_pd: `Banca c/c € ${saldoIniziale.toFixed(2)} (D) | Capitale sociale / Patrimonio netto € ${saldoIniziale.toFixed(2)} (A)`
        });
      }
      return res.status(200).json({ ok: true, azienda: az });
    }

    // ------------------------------------------------------------------
    // 3. AGGIUNGI / RIMUOVI PRODOTTO NEL MARKETPLACE
    // ------------------------------------------------------------------
    if (action === 'add_product') {
      const az = await getCompanyById(cfg, body.azienda_id);
      if (!az) return res.status(404).json({ error: 'Azienda venditrice non trovata.' });
      const titolo = String(body.titolo || '').trim().slice(0, 120);
      if (!titolo) return res.status(400).json({ error: 'Inserisci il nome del prodotto o servizio.' });
      const prezzo = round2(body.prezzo_netto);
      if (prezzo <= 0) return res.status(400).json({ error: 'Il prezzo netto deve essere maggiore di 0.' });
      const iva = [0, 4, 10, 22].includes(Number(body.aliquota_iva)) ? Number(body.aliquota_iva) : 10;

      const created = await sbFetch(cfg, 'sim_catalogo', 'POST', '', {
        azienda_id: az.id,
        codice_classe: az.codice_classe,
        titolo,
        categoria: String(body.categoria || 'AGROALIMENTARE').slice(0, 40),
        descrizione: String(body.descrizione || '').trim().slice(0, 300),
        unita_misura: String(body.unita_misura || 'conf').slice(0, 20),
        prezzo_netto: prezzo,
        aliquota_iva: iva,
        disponibilita: Math.max(1, Number(body.disponibilita) || 100)
      });
      return res.status(200).json({ ok: true, prodotto: created && created[0] });
    }

    if (action === 'delete_product') {
      if (!body.product_id) return res.status(400).json({ error: 'ID prodotto mancante.' });
      await sbFetch(cfg, 'sim_catalogo', 'PATCH', `id=eq.${encodeURIComponent(body.product_id)}`, { attivo: false });
      return res.status(200).json({ ok: true });
    }

    // ------------------------------------------------------------------
    // 4. ORDINE MARKETPLACE -> EMISSIONE FATTURA ELETTRONICA SDI PROGRESSIVA
    // ------------------------------------------------------------------
    if (action === 'create_order_and_invoice') {
      const emittente = await getCompanyById(cfg, body.emittente_id);
      const destinatario = await getCompanyById(cfg, body.destinatario_id);
      if (!emittente || !destinatario) return res.status(404).json({ error: 'Emittente o destinatario non trovato.' });
      if (emittente.id === destinatario.id) return res.status(400).json({ error: 'Non puoi emettere una fattura verso la tua stessa azienda.' });

      const rawRighe = Array.isArray(body.righe) ? body.righe : [];
      if (!rawRighe.length) return res.status(400).json({ error: 'Aggiungi almeno una riga prodotto/servizio.' });

      const isIntraUe = emittente.paese !== destinatario.paese;
      const regimeSpeciale = isIntraUe ? 'ART41_UE' : '';

      let impTot = 0;
      let ivaTot = 0;
      const righe = rawRighe.map((r) => {
        const qta = Math.max(1, Number(r.qta) || 1);
        const prezzo = Math.max(0.01, round2(r.prezzo_netto));
        const aliq = isIntraUe ? 0 : ([0, 4, 10, 22].includes(Number(r.aliquota_iva)) ? Number(r.aliquota_iva) : 10);
        const imp = round2(qta * prezzo);
        const iva = round2(imp * (aliq / 100));
        impTot = round2(impTot + imp);
        ivaTot = round2(ivaTot + iva);
        return {
          descrizione: String(r.descrizione || 'Prodotto/Servizio').slice(0, 140),
          qta,
          prezzo_netto: prezzo,
          aliquota_iva: aliq,
          imponibile: imp,
          iva
        };
      });
      const totDoc = round2(impTot + ivaTot);

      const modalita = ['BONIFICO', 'SDD', 'CARTA_POS', 'RIBA_30', 'RIBA_60'].includes(body.modalita_pagamento)
        ? body.modalita_pagamento
        : 'BONIFICO';
      const giorniScad = modalita === 'RIBA_60' ? 60 : modalita === 'RIBA_30' ? 30 : modalita === 'BONIFICO' ? 15 : 0;
      const anno = new Date().getFullYear();
      const simulateScarto = Boolean(body.simulate_sdi_error);

      let savedDoc = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const nextNum = await nextSdiNumber(cfg, emittente.id, anno, 'TD01');
        const numFmt = `FT-${anno}/${String(nextNum).padStart(4, '0')}`;
        try {
          const rows = await sbFetch(cfg, 'sim_sdi_documenti', 'POST', '', {
            codice_classe: emittente.codice_classe,
            anno,
            tipo_doc: 'TD01',
            numero_progressivo: nextNum,
            numero_formattato: numFmt,
            emittente_id: emittente.id,
            destinatario_id: destinatario.id,
            emittente_nome: emittente.ragione_sociale,
            emittente_piva: emittente.p_iva,
            emittente_sdi: emittente.codice_sdi,
            destinatario_nome: destinatario.ragione_sociale,
            destinatario_piva: destinatario.p_iva,
            destinatario_sdi: destinatario.codice_sdi,
            data_emissione: todayIso(),
            data_scadenza: todayIso(giorniScad),
            modalita_pagamento: modalita,
            righe,
            imponibile_totale: impTot,
            iva_totale: ivaTot,
            totale_documento: totDoc,
            regime_speciale: regimeSpeciale,
            stato_sdi: simulateScarto ? 'SCARTATA' : 'CONSEGNATA',
            motivo_scarto: simulateScarto
              ? 'Codice 00404 (Simulazione SDI): errore formale di controllo — verificare aliquota IVA / Codice Destinatario e riemettere documento.'
              : ''
          });
          savedDoc = rows && rows[0];
          break;
        } catch (err) {
          if (err.code === '23505' && attempt < 2) continue;
          throw err;
        }
      }

      if (!savedDoc) return res.status(500).json({ error: 'Impossibile generare il documento SDI.' });

      // Se non scartata: gestisci strumenti automatici (Ri.Ba. in portafoglio o pagamento immediato Carta/POS)
      if (!simulateScarto) {
        if (modalita === 'RIBA_30' || modalita === 'RIBA_60') {
          await sbFetch(cfg, 'sim_banca_strumenti', 'POST', '', {
            codice_classe: emittente.codice_classe,
            tipo: 'RIBA',
            creditore_id: emittente.id,
            debitore_id: destinatario.id,
            creditore_nome: emittente.ragione_sociale,
            debitore_nome: destinatario.ragione_sociale,
            documento_id: savedDoc.id,
            riferimento: `RIBA-${savedDoc.numero_formattato}`,
            importo: totDoc,
            data_scadenza: savedDoc.data_scadenza,
            modalita_riba: 'DOPO_INCASSO',
            anticipata_sbf: false,
            stato: 'IN_PORTAFOGLIO'
          });
        } else if (modalita === 'CARTA_POS') {
          if (Number(destinatario.saldo_disponibile) >= totDoc) {
            const commPos = round2(totDoc * 0.012);
            await postBankMovement(cfg, destinatario, {
              tipo_strumento: 'CARTA_POS',
              segno: 'DARE',
              importo: totDoc,
              controparte: emittente.ragione_sociale,
              causale: `Pagamento con Carta Aziendale fattura ${savedDoc.numero_formattato}`,
              documento_ref: savedDoc.numero_formattato,
              suggerimento_pd: `Debiti v/fornitori € ${totDoc.toFixed(2)} (D) | Banca c/c € ${totDoc.toFixed(2)} (A)`
            });
            const freshSeller = await postBankMovement(cfg, emittente, {
              tipo_strumento: 'CARTA_POS',
              segno: 'AVERE',
              importo: totDoc,
              controparte: destinatario.ragione_sociale,
              causale: `Incasso POS fattura ${savedDoc.numero_formattato}`,
              documento_ref: savedDoc.numero_formattato,
              suggerimento_pd: `Banca c/c € ${round2(totDoc - commPos).toFixed(2)} (D) + Commissioni POS € ${commPos.toFixed(2)} (D) | Crediti v/clienti € ${totDoc.toFixed(2)} (A)`
            });
            if (commPos > 0) {
              await postBankMovement(cfg, freshSeller, {
                tipo_strumento: 'COMMISSIONE_BANCA',
                segno: 'DARE',
                importo: commPos,
                controparte: 'BancaScuola POS (1,2%)',
                causale: `Commissione POS 1,2% su incasso ${savedDoc.numero_formattato}`,
                documento_ref: savedDoc.numero_formattato,
                suggerimento_pd: `Commissioni bancarie/POS € ${commPos.toFixed(2)} (D) | Banca c/c € ${commPos.toFixed(2)} (A)`
              });
            }
            const upd = await sbFetch(cfg, 'sim_sdi_documenti', 'PATCH', `id=eq.${savedDoc.id}`, {
              stato_sdi: 'PAGATA',
              pagata_il: new Date().toISOString()
            });
            if (upd && upd[0]) savedDoc = upd[0];
          }
        }
      }

      return res.status(200).json({
        ok: true,
        documento: savedDoc,
        pd_emittente: buildInvoicePdHint(savedDoc, 'seller'),
        pd_destinatario: buildInvoicePdHint(savedDoc, 'buyer')
      });
    }

    // ------------------------------------------------------------------
    // 5. NOTA DI CREDITO PROGRESSIVA (TD04)
    // ------------------------------------------------------------------
    if (action === 'create_credit_note') {
      const origRows = await sbFetch(cfg, 'sim_sdi_documenti', 'GET', `id=eq.${encodeURIComponent(body.documento_id)}&limit=1`);
      const orig = origRows && origRows[0];
      if (!orig) return res.status(404).json({ error: 'Fattura originale non trovata.' });

      const anno = new Date().getFullYear();
      const nextNum = await nextSdiNumber(cfg, orig.emittente_id, anno, 'TD04');
      const numFmt = `NC-${anno}/${String(nextNum).padStart(4, '0')}`;
      const motivo = String(body.motivo || `Storno / reso relativo a ${orig.numero_formattato}`).slice(0, 140);

      const rows = await sbFetch(cfg, 'sim_sdi_documenti', 'POST', '', {
        codice_classe: orig.codice_classe,
        anno,
        tipo_doc: 'TD04',
        numero_progressivo: nextNum,
        numero_formattato: numFmt,
        emittente_id: orig.emittente_id,
        destinatario_id: orig.destinatario_id,
        emittente_nome: orig.emittente_nome,
        emittente_piva: orig.emittente_piva,
        emittente_sdi: orig.emittente_sdi,
        destinatario_nome: orig.destinatario_nome,
        destinatario_piva: orig.destinatario_piva,
        destinatario_sdi: orig.destinatario_sdi,
        data_emissione: todayIso(),
        data_scadenza: todayIso(),
        modalita_pagamento: orig.modalita_pagamento,
        righe: [{ descrizione: motivo, qta: 1, prezzo_netto: orig.imponibile_totale, aliquota_iva: orig.iva_totale > 0 ? Math.round((orig.iva_totale / orig.imponibile_totale) * 100) : 0, imponibile: orig.imponibile_totale, iva: orig.iva_totale }],
        imponibile_totale: orig.imponibile_totale,
        iva_totale: orig.iva_totale,
        totale_documento: orig.totale_documento,
        regime_speciale: orig.regime_speciale,
        stato_sdi: 'CONSEGNATA'
      });
      return res.status(200).json({ ok: true, documento: rows && rows[0] });
    }

    // ------------------------------------------------------------------
    // 6. REGISTRATORE TELEMATICO RT — EMETTI DOCUMENTO COMMERCIALE (B2C)
    // ------------------------------------------------------------------
    if (action === 'emit_corrispettivo') {
      const az = await getCompanyById(cfg, body.azienda_id);
      if (!az) return res.status(404).json({ error: 'Azienda non trovata.' });
      const lordo = round2(body.totale_lordo);
      if (lordo <= 0) return res.status(400).json({ error: 'Importo corrispettivo non valido.' });
      const aliq = [0, 4, 10, 22].includes(Number(body.aliquota_iva)) ? Number(body.aliquota_iva) : 10;
      const mezzo = body.mezzo_incasso === 'CARTA_POS' ? 'CARTA_POS' : 'CONTANTI';
      const imp = round2(lordo / (1 + aliq / 100));
      const iva = round2(lordo - imp);
      const commPos = mezzo === 'CARTA_POS' ? round2(lordo * 0.012) : 0;
      const anno = new Date().getFullYear();

      let saved = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const nextNum = await nextCorrNumber(cfg, az.id, anno);
        const numFmt = `DC-${anno}/${String(nextNum).padStart(4, '0')}`;
        try {
          const rows = await sbFetch(cfg, 'sim_corrispettivi', 'POST', '', {
            azienda_id: az.id,
            codice_classe: az.codice_classe,
            anno,
            numero_progressivo: nextNum,
            numero_formattato: numFmt,
            data_operazione: todayIso(),
            descrizione: String(body.descrizione || 'Vendita al dettaglio / Ristorazione').slice(0, 160),
            mezzo_incasso: mezzo,
            totale_lordo: lordo,
            aliquota_iva: aliq,
            imponibile: imp,
            iva,
            commissione_pos: commPos,
            trasmesso_ade: false
          });
          saved = rows && rows[0];
          break;
        } catch (err) {
          if (err.code === '23505' && attempt < 2) continue;
          throw err;
        }
      }
      return res.status(200).json({ ok: true, corrispettivo: saved });
    }

    // ------------------------------------------------------------------
    // 7. CHIUSURA GIORNALIERA RT & TRASMISSIONE CORRISPETTIVI + ACCREDITO POS
    // ------------------------------------------------------------------
    if (action === 'close_daily_rt') {
      const az = await getCompanyById(cfg, body.azienda_id);
      if (!az) return res.status(404).json({ error: 'Azienda non trovata.' });
      const openRows = await sbFetch(
        cfg,
        'sim_corrispettivi',
        'GET',
        `azienda_id=eq.${az.id}&trasmesso_ade=eq.false&order=numero_progressivo.asc`
      );
      if (!openRows || !openRows.length) {
        return res.status(400).json({ error: 'Nessun Documento Commerciale aperto da trasmettere.' });
      }
      const rtId = `RT-${new Date().getFullYear()}-${randDigits(4)}`;
      let totContanti = 0, totPos = 0, totCommPos = 0, totImp = 0, totIva = 0;
      openRows.forEach((r) => {
        const l = Number(r.totale_lordo) || 0;
        if (r.mezzo_incasso === 'CARTA_POS') {
          totPos = round2(totPos + l);
          totCommPos = round2(totCommPos + (Number(r.commissione_pos) || 0));
        } else {
          totContanti = round2(totContanti + l);
        }
        totImp = round2(totImp + (Number(r.imponibile) || 0));
        totIva = round2(totIva + (Number(r.iva) || 0));
      });

      await sbFetch(cfg, 'sim_corrispettivi', 'PATCH', `azienda_id=eq.${az.id}&trasmesso_ade=eq.false`, {
        trasmesso_ade: true,
        chiusura_rt_id: rtId
      });

      if (totPos > 0) {
        const fresh = await postBankMovement(cfg, az, {
          tipo_strumento: 'CARTA_POS',
          segno: 'AVERE',
          importo: totPos,
          controparte: `Incassi POS Chiusura ${rtId}`,
          causale: `Accredito corrispettivi POS (${openRows.filter((x) => x.mezzo_incasso === 'CARTA_POS').length} scontrini · ${rtId})`,
          documento_ref: rtId,
          suggerimento_pd: `Banca c/c € ${round2(totPos - totCommPos).toFixed(2)} (D) + Denaro in cassa € ${totContanti.toFixed(2)} (D) + Comm. POS € ${totCommPos.toFixed(2)} (D) | Corrispettivi vendite € ${totImp.toFixed(2)} (A) + IVA ns/debito € ${totIva.toFixed(2)} (A)`
        });
        if (totCommPos > 0) {
          await postBankMovement(cfg, fresh, {
            tipo_strumento: 'COMMISSIONE_BANCA',
            segno: 'DARE',
            importo: totCommPos,
            controparte: 'BancaScuola POS (1,2%)',
            causale: `Commissioni POS 1,2% su chiusura ${rtId}`,
            documento_ref: rtId,
            suggerimento_pd: `Commissioni bancarie/POS € ${totCommPos.toFixed(2)} (D) | Banca c/c € ${totCommPos.toFixed(2)} (A)`
          });
        }
      }

      return res.status(200).json({
        ok: true,
        chiusura_rt_id: rtId,
        count: openRows.length,
        tot_contanti: totContanti,
        tot_pos: totPos,
        tot_commissioni_pos: totCommPos,
        imponibile: totImp,
        iva: totIva,
        suggerimento_pd: `Denaro in cassa € ${totContanti.toFixed(2)} (D) + Banca c/c € ${round2(totPos - totCommPos).toFixed(2)} (D) + Comm. POS € ${totCommPos.toFixed(2)} (D) | Corrispettivi € ${totImp.toFixed(2)} (A) + IVA ns/debito € ${totIva.toFixed(2)} (A)`
      });
    }

    // ------------------------------------------------------------------
    // 8. BANCASCUOLA — BONIFICO SEPA (PAGAMENTO FATTURA O LIBERO, ANTI-DOPPIO PAGAMENTO)
    // ------------------------------------------------------------------
    if (action === 'bank_bonifico') {
      const ordinante = await getCompanyById(cfg, body.ordinante_id);
      if (!ordinante) return res.status(404).json({ error: 'Conto ordinante non trovato.' });

      let beneficiario = null;
      let doc = null;
      let importo = round2(body.importo);
      let causale = String(body.causale || '').trim();

      if (body.documento_id) {
        const dRows = await sbFetch(cfg, 'sim_sdi_documenti', 'GET', `id=eq.${encodeURIComponent(body.documento_id)}&limit=1`);
        doc = dRows && dRows[0];
        if (!doc) return res.status(404).json({ error: 'Fattura non trovata.' });
        if (doc.destinatario_id !== ordinante.id) {
          return res.status(403).json({ error: 'Solo il destinatario della fattura può disporne il saldo.' });
        }
        if (doc.stato_sdi === 'PAGATA') return res.status(409).json({ error: '🔒 Blocco anti-doppio pagamento: questa fattura risulta già pagata.' });
        if (doc.stato_sdi === 'SCARTATA') return res.status(400).json({ error: 'Impossibile pagare una fattura scartata dallo SDI.' });
        beneficiario = await getCompanyById(cfg, doc.emittente_id);
        importo = round2(doc.totale_documento);
        causale = causale || `Saldo fattura ${doc.numero_formattato}`;
      } else if (body.beneficiario_id) {
        beneficiario = await getCompanyById(cfg, body.beneficiario_id);
        // Controllo anti-doppio pagamento anche su bonifico libero che cita una fattura (es. FT-2026/0001)
        const mRef = causale.match(/\b(FT-\d{4}\/\d{4})\b/i);
        if (mRef && beneficiario) {
          const refNum = mRef[1].toUpperCase();
          const matchDocs = await sbFetch(
            cfg,
            'sim_sdi_documenti',
            'GET',
            `emittente_id=eq.${beneficiario.id}&destinatario_id=eq.${ordinante.id}&numero_formattato=eq.${encodeURIComponent(refNum)}&limit=1`
          );
          if (matchDocs && matchDocs[0]) {
            doc = matchDocs[0];
            if (doc.stato_sdi === 'PAGATA') {
              return res.status(409).json({ error: `🔒 Blocco anti-doppio pagamento: la fattura ${refNum} risulta già saldata!` });
            }
          }
        }
      }

      if (!beneficiario) return res.status(404).json({ error: 'Azienda beneficiaria non trovata.' });
      if (beneficiario.id === ordinante.id) return res.status(400).json({ error: 'Non puoi fare un bonifico a te stesso.' });
      if (importo <= 0) return res.status(400).json({ error: 'Importo bonifico non valido.' });

      // Se la fattura ha già una Ri.Ba. attiva/regolata, impedisce il doppio pagamento via SEPA
      if (doc) {
        const ribas = await sbFetch(
          cfg,
          'sim_banca_strumenti',
          'GET',
          `documento_id=eq.${doc.id}&tipo=eq.RIBA&stato=in.(IN_PORTAFOGLIO,ANTICIPATA_SBF,REGOLATA)&limit=1`
        );
        if (ribas && ribas.length) {
          return res.status(409).json({
            error: `🔒 Questa fattura (${doc.numero_formattato}) è già gestita tramite Ri.Ba. (${ribas[0].stato}): usa la scheda Portafoglio Ri.Ba. per evitarne il doppio pagamento.`
          });
        }
      }

      const comm = 1.50;
      if (Number(ordinante.saldo_disponibile) < round2(importo + comm)) {
        return res.status(400).json({ error: `Saldo disponibile insufficiente (€ ${Number(ordinante.saldo_disponibile).toFixed(2)}). Servono € ${(importo + comm).toFixed(2)}.` });
      }

      // LOCK ATOMICO PRIMA DI MUOVERE I SOLDI: blocca matematicamente qualsiasi doppio clic simultaneo
      if (doc) {
        const locked = await sbFetch(
          cfg,
          'sim_sdi_documenti',
          'PATCH',
          `id=eq.${doc.id}&stato_sdi=in.(CONSEGNATA,ACCETTATA,INSOLUTA)`,
          { stato_sdi: 'PAGATA', pagata_il: new Date().toISOString() }
        );
        if (!locked || !locked.length) {
          return res.status(409).json({ error: `🔒 Blocco anti-doppio pagamento: la fattura ${doc.numero_formattato} è già stata saldata!` });
        }
      }

      const freshOrd = await postBankMovement(cfg, ordinante, {
        tipo_strumento: 'BONIFICO_SEPA',
        segno: 'DARE',
        importo,
        controparte: `${beneficiario.ragione_sociale} (${beneficiario.iban})`,
        causale: causale || 'Bonifico SEPA',
        documento_ref: doc ? doc.numero_formattato : 'SEPA',
        suggerimento_pd: `Debiti v/fornitori € ${importo.toFixed(2)} (D) + Commissioni bancarie € ${comm.toFixed(2)} (D) | Banca c/c € ${(importo + comm).toFixed(2)} (A)`
      });
      await postBankMovement(cfg, freshOrd, {
        tipo_strumento: 'COMMISSIONE_BANCA',
        segno: 'DARE',
        importo: comm,
        controparte: 'BancaScuola SEPA',
        causale: `Commissione bonifico SEPA verso ${beneficiario.ragione_sociale}`,
        documento_ref: doc ? doc.numero_formattato : 'SEPA',
        suggerimento_pd: `Commissioni bancarie € ${comm.toFixed(2)} (D) | Banca c/c € ${comm.toFixed(2)} (A)`
      });
      await postBankMovement(cfg, beneficiario, {
        tipo_strumento: 'BONIFICO_SEPA',
        segno: 'AVERE',
        importo,
        controparte: `${ordinante.ragione_sociale} (${ordinante.iban})`,
        causale: causale || 'Bonifico SEPA ricevuto',
        documento_ref: doc ? doc.numero_formattato : 'SEPA',
        suggerimento_pd: `Banca c/c € ${importo.toFixed(2)} (D) | Crediti v/clienti € ${importo.toFixed(2)} (A)`
      });

      return res.status(200).json({ ok: true, importo, commissione: comm, numero_formattato: doc ? doc.numero_formattato : null });
    }

    // ------------------------------------------------------------------
    // 9. BANCASCUOLA — MANDATO SDD (ex RID) & ESECUZIONE
    // ------------------------------------------------------------------
    if (action === 'bank_create_sdd') {
      const creditore = await getCompanyById(cfg, body.creditore_id);
      const debitore = await getCompanyById(cfg, body.debitore_id);
      if (!creditore || !debitore) return res.status(404).json({ error: 'Creditore o debitore non trovato.' });
      if (creditore.id === debitore.id) return res.status(400).json({ error: 'Creditore e debitore devono essere diversi.' });
      const importo = round2(body.importo);
      if (importo <= 0) return res.status(400).json({ error: 'Inserisci un importo mensile/periodico valido.' });
      const rif = String(body.riferimento || `SDD-${new Date().getFullYear()}-${randDigits(4)}`).slice(0, 80);

      const rows = await sbFetch(cfg, 'sim_banca_strumenti', 'POST', '', {
        codice_classe: debitore.codice_classe,
        tipo: 'SDD_MANDATO',
        creditore_id: creditore.id,
        debitore_id: debitore.id,
        creditore_nome: creditore.ragione_sociale,
        debitore_nome: debitore.ragione_sociale,
        documento_id: body.documento_id || null,
        riferimento: rif,
        importo,
        data_scadenza: todayIso(30),
        modalita_riba: '',
        anticipata_sbf: false,
        stato: 'ATTIVO'
      });
      return res.status(200).json({ ok: true, mandato: rows && rows[0] });
    }

    if (action === 'bank_execute_sdd') {
      const sRows = await sbFetch(cfg, 'sim_banca_strumenti', 'GET', `id=eq.${encodeURIComponent(body.strumento_id)}&limit=1`);
      const s = sRows && sRows[0];
      if (!s || s.tipo !== 'SDD_MANDATO') return res.status(404).json({ error: 'Mandato SDD non trovato.' });
      const cred = await getCompanyById(cfg, s.creditore_id);
      const deb = await getCompanyById(cfg, s.debitore_id);
      const imp = round2(s.importo);
      if (Number(deb.saldo_disponibile) < imp) {
        return res.status(400).json({ error: `Saldo insufficiente su ${deb.ragione_sociale} per l'addebito SDD (€ ${imp.toFixed(2)}).` });
      }
      await postBankMovement(cfg, deb, {
        tipo_strumento: 'SDD_EX_RID',
        segno: 'DARE',
        importo: imp,
        controparte: cred.ragione_sociale,
        causale: `Addebito diretto SDD (ex RID) — ${s.riferimento}`,
        documento_ref: s.riferimento,
        suggerimento_pd: `Debiti v/fornitori (o Costi per servizi) € ${imp.toFixed(2)} (D) | Banca c/c € ${imp.toFixed(2)} (A)`
      });
      await postBankMovement(cfg, cred, {
        tipo_strumento: 'SDD_EX_RID',
        segno: 'AVERE',
        importo: imp,
        controparte: deb.ragione_sociale,
        causale: `Incasso SDD (ex RID) — ${s.riferimento}`,
        documento_ref: s.riferimento,
        suggerimento_pd: `Banca c/c € ${imp.toFixed(2)} (D) | Crediti v/clienti € ${imp.toFixed(2)} (A)`
      });
      await sbFetch(cfg, 'sim_banca_strumenti', 'PATCH', `id=eq.${s.id}`, { data_scadenza: todayIso(30) });
      if (s.documento_id) {
        await sbFetch(cfg, 'sim_sdi_documenti', 'PATCH', `id=eq.${s.documento_id}`, { stato_sdi: 'PAGATA', pagata_il: new Date().toISOString() });
      }
      return res.status(200).json({ ok: true, importo: imp });
    }

    // ------------------------------------------------------------------
    // 10. BANCASCUOLA — PORTAFOGLIO RI.BA. (ANTICIPO SBF / REGOLAMENTO / INSOLUTO)
    // ------------------------------------------------------------------
    if (action === 'bank_riba_action') {
      const sRows = await sbFetch(cfg, 'sim_banca_strumenti', 'GET', `id=eq.${encodeURIComponent(body.strumento_id)}&limit=1`);
      const s = sRows && sRows[0];
      if (!s || s.tipo !== 'RIBA') return res.status(404).json({ error: 'Ri.Ba. non trovata.' });
      const op = String(body.riba_op || '');
      const cred = await getCompanyById(cfg, s.creditore_id);
      const deb = await getCompanyById(cfg, s.debitore_id);
      const imp = round2(s.importo);

      if (op === 'anticipate_sbf') {
        if (s.stato !== 'IN_PORTAFOGLIO') return res.status(409).json({ error: 'Solo una Ri.Ba. in portafoglio può essere anticipata SBF.' });
        const fidoResiduo = round2(Number(cred.fido_sbf) - Number(cred.fido_sbf_usato));
        if (fidoResiduo < imp) {
          return res.status(400).json({ error: `Castelletto/Fido SBF insufficiente (disponibile € ${fidoResiduo.toFixed(2)}).` });
        }
        // LOCK ATOMICO PRIMA DELL'ACCREDITO SBF
        const lockedSbf = await sbFetch(
          cfg,
          'sim_banca_strumenti',
          'PATCH',
          `id=eq.${s.id}&stato=eq.IN_PORTAFOGLIO`,
          { modalita_riba: 'SBF_ANTICIPATA', anticipata_sbf: true, stato: 'ANTICIPATA_SBF' }
        );
        if (!lockedSbf || !lockedSbf.length) {
          return res.status(409).json({ error: '🔒 Questa Ri.Ba. risulta già anticipata o chiusa.' });
        }
        const commIncasso = 4.50;
        const interessi = round2(imp * 0.008); // ~0,8% forfait didattico 30/60gg
        const fresh = await postBankMovement(cfg, cred, {
          tipo_strumento: 'RIBA_ANTICIPO_SBF',
          segno: 'AVERE',
          importo: imp,
          controparte: `BancaScuola — Anticipo SBF (${deb.ragione_sociale})`,
          causale: `Anticipo Ri.Ba. Salvo Buon Fine — ${s.riferimento}`,
          documento_ref: s.riferimento,
          updateFidoDelta: imp,
          suggerimento_pd: `Banca c/c € ${imp.toFixed(2)} (D) | Banca c/Ri.Ba. SBF € ${imp.toFixed(2)} (A)`
        });
        await postBankMovement(cfg, fresh, {
          tipo_strumento: 'COMMISSIONE_BANCA',
          segno: 'DARE',
          importo: round2(commIncasso + interessi),
          controparte: 'BancaScuola SBF',
          causale: `Commissioni incasso (€ ${commIncasso.toFixed(2)}) + Interessi SBF (€ ${interessi.toFixed(2)}) su ${s.riferimento}`,
          documento_ref: s.riferimento,
          suggerimento_pd: `Commissioni bancarie € ${commIncasso.toFixed(2)} (D) + Interessi passivi bancari € ${interessi.toFixed(2)} (D) | Banca c/c € ${round2(commIncasso + interessi).toFixed(2)} (A)`
        });
        return res.status(200).json({ ok: true, stato: 'ANTICIPATA_SBF', commissioni: commIncasso, interessi });
      }

      if (op === 'settle_riba') {
        if (!['IN_PORTAFOGLIO', 'ANTICIPATA_SBF'].includes(s.stato)) {
          return res.status(409).json({ error: '🔒 Questa Ri.Ba. è già stata chiusa.' });
        }
        const forceInsoluto = Boolean(body.force_insoluto);
        const canPay = !forceInsoluto && Number(deb.saldo_disponibile) >= imp;

        // LOCK ATOMICO PRIMA DEL REGOLAMENTO/INSOLUTO
        const lockedRiba = await sbFetch(
          cfg,
          'sim_banca_strumenti',
          'PATCH',
          `id=eq.${s.id}&stato=in.(IN_PORTAFOGLIO,ANTICIPATA_SBF)`,
          { stato: canPay ? 'REGOLATA' : 'INSOLUTA' }
        );
        if (!lockedRiba || !lockedRiba.length) {
          return res.status(409).json({ error: '🔒 Blocco anti-doppio regolamento: questa Ri.Ba. è già stata chiusa.' });
        }

        if (canPay) {
          await postBankMovement(cfg, deb, {
            tipo_strumento: 'RIBA_ADDEBITO',
            segno: 'DARE',
            importo: imp,
            controparte: cred.ragione_sociale,
            causale: `Pagamento Ri.Ba. a scadenza — ${s.riferimento}`,
            documento_ref: s.riferimento,
            suggerimento_pd: `Debiti v/fornitori € ${imp.toFixed(2)} (D) | Banca c/c € ${imp.toFixed(2)} (A)`
          });
          if (s.anticipata_sbf) {
            await sbFetch(cfg, 'sim_aziende', 'PATCH', `id=eq.${cred.id}`, {
              fido_sbf_usato: Math.max(0, round2(Number(cred.fido_sbf_usato) - imp))
            });
            await sbFetch(cfg, 'sim_banca_movimenti', 'POST', '', {
              azienda_id: cred.id,
              codice_classe: cred.codice_classe,
              data_valuta: todayIso(),
              tipo_strumento: 'RIBA_INCASSO',
              segno: 'AVERE',
              importo: 0,
              saldo_dopo: Number(cred.saldo_contabile),
              controparte: deb.ragione_sociale,
              causale: `Buon fine Ri.Ba. SBF ${s.riferimento} (€ ${imp.toFixed(2)} — liberato fido SBF)`,
              documento_ref: s.riferimento,
              suggerimento_pd: `Banca c/Ri.Ba. SBF € ${imp.toFixed(2)} (D) | Crediti v/clienti € ${imp.toFixed(2)} (A)`
            });
          } else {
            const comm = 4.50;
            const fresh = await postBankMovement(cfg, cred, {
              tipo_strumento: 'RIBA_INCASSO',
              segno: 'AVERE',
              importo: imp,
              controparte: deb.ragione_sociale,
              causale: `Incasso Ri.Ba. al Dopo Incasso — ${s.riferimento}`,
              documento_ref: s.riferimento,
              suggerimento_pd: `Banca c/c € ${round2(imp - comm).toFixed(2)} (D) + Commissioni incasso € ${comm.toFixed(2)} (D) | Crediti v/clienti € ${imp.toFixed(2)} (A)`
            });
            await postBankMovement(cfg, fresh, {
              tipo_strumento: 'COMMISSIONE_BANCA',
              segno: 'DARE',
              importo: comm,
              controparte: 'BancaScuola Ri.Ba.',
              causale: `Commissione incasso Ri.Ba. — ${s.riferimento}`,
              documento_ref: s.riferimento,
              suggerimento_pd: `Commissioni bancarie € ${comm.toFixed(2)} (D) | Banca c/c € ${comm.toFixed(2)} (A)`
            });
          }
          if (s.documento_id) {
            await sbFetch(cfg, 'sim_sdi_documenti', 'PATCH', `id=eq.${s.documento_id}`, { stato_sdi: 'PAGATA', pagata_il: new Date().toISOString() });
          }
          return res.status(200).json({ ok: true, esito: 'REGOLATA' });
        } else {
          // INSOLUTO RI.BA.!
          const speseInsoluto = 8.50;
          if (s.anticipata_sbf) {
            const fresh = await postBankMovement(cfg, cred, {
              tipo_strumento: 'RIBA_INSOLUTO',
              segno: 'DARE',
              importo: imp,
              controparte: `Insoluto ${deb.ragione_sociale}`,
              causale: `RIADDEBITO RI.BA. INSOLUTA SBF — ${s.riferimento}`,
              documento_ref: s.riferimento,
              updateFidoDelta: -imp,
              suggerimento_pd: `Crediti insoluti € ${imp.toFixed(2)} (D) + Spese insoluto € ${speseInsoluto.toFixed(2)} (D) | Banca c/c € ${round2(imp + speseInsoluto).toFixed(2)} (A)`
            });
            await postBankMovement(cfg, fresh, {
              tipo_strumento: 'COMMISSIONE_BANCA',
              segno: 'DARE',
              importo: speseInsoluto,
              controparte: 'BancaScuola Insoluti',
              causale: `Spese bancarie di insoluto su ${s.riferimento}`,
              documento_ref: s.riferimento,
              suggerimento_pd: `Commissioni/Spese bancarie € ${speseInsoluto.toFixed(2)} (D) | Banca c/c € ${speseInsoluto.toFixed(2)} (A)`
            });
          } else {
            await postBankMovement(cfg, cred, {
              tipo_strumento: 'RIBA_INSOLUTO',
              segno: 'DARE',
              importo: speseInsoluto,
              controparte: `Insoluto ${deb.ragione_sociale}`,
              causale: `Spese ritorno Ri.Ba. insoluta — ${s.riferimento}`,
              documento_ref: s.riferimento,
              suggerimento_pd: `Crediti insoluti € ${imp.toFixed(2)} (D) | Crediti v/clienti € ${imp.toFixed(2)} (A) ; Spese bancarie € ${speseInsoluto.toFixed(2)} (D) | Banca c/c € ${speseInsoluto.toFixed(2)} (A)`
            });
          }
          await sbFetch(cfg, 'sim_banca_strumenti', 'PATCH', `id=eq.${s.id}`, { stato: 'INSOLUTA' });
          if (s.documento_id) {
            await sbFetch(cfg, 'sim_sdi_documenti', 'PATCH', `id=eq.${s.documento_id}`, { stato_sdi: 'INSOLUTA' });
          }
          return res.status(200).json({ ok: true, esito: 'INSOLUTA', spese_insoluto: speseInsoluto });
        }
      }

      return res.status(400).json({ error: 'Operazione Ri.Ba. non riconosciuta.' });
    }

    // ------------------------------------------------------------------
    // 11. VERSAMENTO CONTANTI DA CASSA CORRISPETTIVI A BANCA
    // ------------------------------------------------------------------
    if (action === 'bank_cash_deposit') {
      const az = await getCompanyById(cfg, body.azienda_id);
      if (!az) return res.status(404).json({ error: 'Azienda non trovata.' });
      const imp = round2(body.importo);
      if (imp <= 0) return res.status(400).json({ error: 'Importo versamento non valido.' });
      await postBankMovement(cfg, az, {
        tipo_strumento: 'VERSAMENTO_CONTANTI',
        segno: 'AVERE',
        importo: imp,
        controparte: 'Cassa Aziendale',
        causale: String(body.causale || 'Versamento incassi contanti da corrispettivi').slice(0, 180),
        documento_ref: 'CASSA',
        suggerimento_pd: `Banca c/c € ${imp.toFixed(2)} (D) | Denaro in cassa € ${imp.toFixed(2)} (A)`
      });
      return res.status(200).json({ ok: true });
    }

    // ------------------------------------------------------------------
    // 12. DOCENTE — POPOLA 8 AZIENDE DEMO SALENTO + PARTNER UE ERASMUS
    // ------------------------------------------------------------------
    if (action === 'teacher_seed_demo') {
      if (!isTeacher) return res.status(401).json({ error: 'PIN Docente non valido (predefinito: 2026).' });
      const existing = await sbFetch(cfg, 'sim_aziende', 'GET', `codice_classe=eq.${encodeURIComponent(codiceClasse)}`) || [];
      const existingNames = new Set(existing.map((a) => String(a.ragione_sociale || '').toLowerCase()));

      const defs = [
        {
          ragione_sociale: 'Az. Agricola Radici di Taviano S.r.l.',
          settore: 'AGRICOLA', paese: 'IT', saldo: 18000, stud: 'AGR-01',
          prodotti: [
            { titolo: 'Olio EVO DOP Terre d’Otranto (Lattina 5 lt)', categoria: 'AGROALIMENTARE', unita: 'lat', prezzo: 58.00, iva: 4 },
            { titolo: 'Patata Sieglinde di Taviano (Cassetta 10 kg)', categoria: 'AGROALIMENTARE', unita: 'cass', prezzo: 14.00, iva: 4 },
            { titolo: 'Confettura Fico d’India Agropia (Box 12 vasetti)', categoria: 'AGROALIMENTARE', unita: 'box', prezzo: 42.00, iva: 10 },
            { titolo: 'Esperienza Guidata Raccolta & Degustazione (Gruppo)', categoria: 'ESPERIENZE', unita: 'gruppo', prezzo: 180.00, iva: 22 }
          ]
        },
        {
          ragione_sociale: 'Frantoio & Cantina Cooperativa Terre d’Otranto',
          settore: 'AGRICOLA', paese: 'IT', saldo: 22000, stud: 'AGR-02',
          prodotti: [
            { titolo: 'Olio EVO Novello Molito a Freddo (Box 6 bottiglie 0,75 lt)', categoria: 'AGROALIMENTARE', unita: 'box', prezzo: 72.00, iva: 4 },
            { titolo: 'Negramaro IGP Salento (Cartone 6 bottiglie)', categoria: 'AGROALIMENTARE', unita: 'cart', prezzo: 54.00, iva: 22 },
            { titolo: 'Rosato del Salento IGP (Cartone 6 bottiglie)', categoria: 'AGROALIMENTARE', unita: 'cart', prezzo: 48.00, iva: 22 }
          ]
        },
        {
          ragione_sociale: 'Forno & Caseificio Contadino del Salento',
          settore: 'AGRICOLA', paese: 'IT', saldo: 16000, stud: 'AGR-03',
          prodotti: [
            { titolo: 'Friselle di Grano Senatore Cappelli (Confezione 10 kg)', categoria: 'AGROALIMENTARE', unita: 'conf', prezzo: 34.00, iva: 4 },
            { titolo: 'Taralli Artigianali all’Olio EVO (Box 20 buste)', categoria: 'AGROALIMENTARE', unita: 'box', prezzo: 46.00, iva: 10 },
            { titolo: 'Caciocavallo & Ricotta Forte Salentina (Fornitura Hotel)', categoria: 'AGROALIMENTARE', unita: 'lotto', prezzo: 85.00, iva: 4 }
          ]
        },
        {
          ragione_sociale: 'Agriturismo Tenuta Mezzana (Cutrofiano)',
          settore: 'HOTEL', paese: 'IT', saldo: 25000, stud: 'HTL-01',
          prodotti: [
            { titolo: 'Pacchetto Soggiorno + Cena Contadina Km 0 (2 pax)', categoria: 'OSPITALITA', unita: 'notte', prezzo: 165.00, iva: 10 },
            { titolo: 'Menu Degustazione Tria, Fave & Cicorie (per 10 ospiti)', categoria: 'OSPITALITA', unita: 'servizio', prezzo: 240.00, iva: 10 }
          ]
        },
        {
          ragione_sociale: 'Resort Costa Ionica — Vivosa Lab (Ugento)',
          settore: 'HOTEL', paese: 'IT', saldo: 35000, stud: 'HTL-02',
          prodotti: [
            { titolo: 'Soggiorno Family Suite — Formula Quiete (3 notti)', categoria: 'OSPITALITA', unita: 'pacch', prezzo: 690.00, iva: 10 },
            { titolo: 'Sala Meeting Aziendale + Coffee Break Km 0', categoria: 'OSPITALITA', unita: 'giorno', prezzo: 310.00, iva: 10 }
          ]
        },
        {
          ragione_sociale: 'Salento Slow Travel & NCC S.r.l.',
          settore: 'COMMERCIALE', paese: 'IT', saldo: 20000, stud: 'COM-01',
          prodotti: [
            { titolo: 'Transfer NCC Privato Concierge (Giornata Tour Salento)', categoria: 'ESPERIENZE', unita: 'giorno', prezzo: 95.00, iva: 10 },
            { titolo: 'Noleggio SUV Familiare Rent-a-Car (Consegna in Hotel)', categoria: 'ESPERIENZE', unita: 'giorno', prezzo: 68.00, iva: 22 },
            { titolo: 'Noleggio 4 E-Bike Assistite per Via dei Sensi', categoria: 'ESPERIENZE', unita: 'giorno', prezzo: 96.00, iva: 22 }
          ]
        },
        {
          ragione_sociale: 'Mediterranean Gourmet & Travel S.L. (Valencia)',
          settore: 'PARTNER_UE', paese: 'ES', saldo: 28000, stud: 'EU-ES01',
          prodotti: [
            { titolo: 'Cessione Intra-UE Box Agrumi & Mandorle di Valencia (Art. 41)', categoria: 'AGROALIMENTARE', unita: 'pallet', prezzo: 320.00, iva: 0 },
            { titolo: 'Consulenza Marketing Turistico Internazionale (UE)', categoria: 'FORNITURE', unita: 'servizio', prezzo: 450.00, iva: 0 }
          ]
        },
        {
          ragione_sociale: 'Valletta Med Hospitality & Tours Ltd (Malta)',
          settore: 'PARTNER_UE', paese: 'MT', saldo: 26000, stud: 'EU-MT01',
          prodotti: [
            { titolo: 'Pacchetto Incoming Scambio Erasmus VET Malta (Art. 41 UE)', categoria: 'OSPITALITA', unita: 'gruppo', prezzo: 540.00, iva: 0 },
            { titolo: 'Servizi Promozione Turismo Sostenibile Mediterraneo (UE)', categoria: 'FORNITURE', unita: 'servizio', prezzo: 380.00, iva: 0 }
          ]
        }
      ];

      const createdAll = [];
      for (const d of defs) {
        if (existingNames.has(d.ragione_sociale.toLowerCase())) continue;
        const p_iva = buildPiva(d.paese);
        const codice_sdi = buildSdiCode(d.settore, d.paese);
        const iban = buildIban(d.paese);
        const rows = await sbFetch(cfg, 'sim_aziende', 'POST', '', {
          codice_classe: codiceClasse,
          codice_studente: d.stud,
          ragione_sociale: d.ragione_sociale,
          settore: d.settore,
          paese: d.paese,
          p_iva,
          codice_sdi,
          iban,
          regime_iva: d.paese !== 'IT' ? 'UE' : (d.settore === 'AGRICOLA' ? 'AGRICOLO' : 'ORDINARIO'),
          saldo_contabile: d.saldo,
          saldo_disponibile: d.saldo,
          fido_sbf: 12000,
          fido_sbf_usato: 0
        });
        const az = rows && rows[0];
        if (!az) continue;
        createdAll.push(az);
        await sbFetch(cfg, 'sim_banca_movimenti', 'POST', '', {
          azienda_id: az.id,
          codice_classe: codiceClasse,
          data_valuta: todayIso(),
          tipo_strumento: 'APERTURA_CONTO',
          segno: 'AVERE',
          importo: d.saldo,
          saldo_dopo: d.saldo,
          controparte: 'BancaScuola Salento',
          causale: `Dotazione iniziale c/c ${iban}`,
          documento_ref: codice_sdi,
          suggerimento_pd: `Banca c/c € ${d.saldo.toFixed(2)} (D) | Capitale sociale € ${d.saldo.toFixed(2)} (A)`
        });
        for (const p of d.prodotti) {
          await sbFetch(cfg, 'sim_catalogo', 'POST', '', {
            azienda_id: az.id,
            codice_classe: codiceClasse,
            titolo: p.titolo,
            categoria: p.categoria,
            unita_misura: p.unita,
            prezzo_netto: p.prezzo,
            aliquota_iva: p.iva,
            disponibilita: 100
          });
        }
      }

      return res.status(200).json({
        ok: true,
        created: createdAll.length,
        message: createdAll.length
          ? `🌱 Aggiunte ${createdAll.length} nuove aziende fac-simile Salento + UE con i relativi prodotti!`
          : 'Tutte le 8 aziende demo Salento + UE sono già presenti in questa classe.'
      });
    }

    // ------------------------------------------------------------------
    // 13. DOCENTE — AVANZA DI 30 GIORNI (REGOLA TUTTI GLI SDD E RI.BA. APERTI)
    // ------------------------------------------------------------------
    if (action === 'teacher_advance_30_days') {
      if (!isTeacher) return res.status(401).json({ error: 'PIN Docente non valido.' });
      const strum = await sbFetch(
        cfg,
        'sim_banca_strumenti',
        'GET',
        `codice_classe=eq.${encodeURIComponent(codiceClasse)}&stato=in.(ATTIVO,IN_PORTAFOGLIO,ANTICIPATA_SBF)`
      );
      let regolate = 0, insolute = 0, sddEseguiti = 0;
      for (const s of (strum || [])) {
        const cred = await getCompanyById(cfg, s.creditore_id);
        const deb = await getCompanyById(cfg, s.debitore_id);
        if (!cred || !deb) continue;
        const imp = round2(s.importo);

        if (s.tipo === 'SDD_MANDATO') {
          if (Number(deb.saldo_disponibile) >= imp) {
            await postBankMovement(cfg, deb, {
              tipo_strumento: 'SDD_EX_RID', segno: 'DARE', importo: imp,
              controparte: cred.ragione_sociale, causale: `Scadenza mensile SDD — ${s.riferimento}`, documento_ref: s.riferimento,
              suggerimento_pd: `Debiti v/fornitori € ${imp.toFixed(2)} (D) | Banca c/c € ${imp.toFixed(2)} (A)`
            });
            await postBankMovement(cfg, cred, {
              tipo_strumento: 'SDD_EX_RID', segno: 'AVERE', importo: imp,
              controparte: deb.ragione_sociale, causale: `Incasso mensile SDD — ${s.riferimento}`, documento_ref: s.riferimento,
              suggerimento_pd: `Banca c/c € ${imp.toFixed(2)} (D) | Crediti v/clienti € ${imp.toFixed(2)} (A)`
            });
            sddEseguiti++;
          }
        } else if (s.tipo === 'RIBA') {
          if (Number(deb.saldo_disponibile) >= imp) {
            await postBankMovement(cfg, deb, {
              tipo_strumento: 'RIBA_ADDEBITO', segno: 'DARE', importo: imp,
              controparte: cred.ragione_sociale, causale: `Regolamento Ri.Ba. a scadenza — ${s.riferimento}`, documento_ref: s.riferimento,
              suggerimento_pd: `Debiti v/fornitori € ${imp.toFixed(2)} (D) | Banca c/c € ${imp.toFixed(2)} (A)`
            });
            if (s.anticipata_sbf) {
              await sbFetch(cfg, 'sim_aziende', 'PATCH', `id=eq.${cred.id}`, {
                fido_sbf_usato: Math.max(0, round2(Number(cred.fido_sbf_usato) - imp))
              });
            } else {
              await postBankMovement(cfg, cred, {
                tipo_strumento: 'RIBA_INCASSO', segno: 'AVERE', importo: imp,
                controparte: deb.ragione_sociale, causale: `Incasso Ri.Ba. a scadenza — ${s.riferimento}`, documento_ref: s.riferimento,
                suggerimento_pd: `Banca c/c € ${imp.toFixed(2)} (D) | Crediti v/clienti € ${imp.toFixed(2)} (A)`
              });
            }
            await sbFetch(cfg, 'sim_banca_strumenti', 'PATCH', `id=eq.${s.id}`, { stato: 'REGOLATA' });
            if (s.documento_id) await sbFetch(cfg, 'sim_sdi_documenti', 'PATCH', `id=eq.${s.documento_id}`, { stato_sdi: 'PAGATA', pagata_il: new Date().toISOString() });
            regolate++;
          } else {
            const spese = 8.50;
            if (s.anticipata_sbf) {
              await postBankMovement(cfg, cred, {
                tipo_strumento: 'RIBA_INSOLUTO', segno: 'DARE', importo: round2(imp + spese),
                controparte: `Insoluto ${deb.ragione_sociale}`, causale: `Riaddebito Ri.Ba. SBF insoluta (+ spese € 8,50) — ${s.riferimento}`,
                documento_ref: s.riferimento, updateFidoDelta: -imp,
                suggerimento_pd: `Crediti insoluti € ${imp.toFixed(2)} (D) + Spese € ${spese.toFixed(2)} (D) | Banca c/c € ${round2(imp + spese).toFixed(2)} (A)`
              });
            }
            await sbFetch(cfg, 'sim_banca_strumenti', 'PATCH', `id=eq.${s.id}`, { stato: 'INSOLUTA' });
            if (s.documento_id) await sbFetch(cfg, 'sim_sdi_documenti', 'PATCH', `id=eq.${s.documento_id}`, { stato_sdi: 'INSOLUTA' });
            insolute++;
          }
        }
      }
      return res.status(200).json({ ok: true, sdd_eseguiti: sddEseguiti, riba_regolate: regolate, riba_insolute: insolute });
    }

    // ------------------------------------------------------------------
    // 14. DOCENTE — RETTIFICA SALDO / FIDO SBF
    // ------------------------------------------------------------------
    if (action === 'teacher_adjust_balance') {
      if (!isTeacher) return res.status(401).json({ error: 'PIN Docente non valido.' });
      const az = await getCompanyById(cfg, body.azienda_id);
      if (!az) return res.status(404).json({ error: 'Azienda non trovata.' });
      const delta = round2(body.delta_saldo || 0);
      if (delta !== 0) {
        await postBankMovement(cfg, az, {
          tipo_strumento: 'APERTURA_CONTO',
          segno: delta > 0 ? 'AVERE' : 'DARE',
          importo: Math.abs(delta),
          controparte: 'Docente — Rettifica Tesoreria',
          causale: String(body.causale || 'Rettifica saldo c/c da Console Docente').slice(0, 160),
          documento_ref: 'DOCENTE',
          suggerimento_pd: delta > 0 ? `Banca c/c € ${delta.toFixed(2)} (D) | Finanziamento soci / Capitale € ${delta.toFixed(2)} (A)` : ''
        });
      }
      return res.status(200).json({ ok: true });
    }

    // ------------------------------------------------------------------
    // 15. PONTE DIRETTO VERSO CODA PRIMA NOTA DI CONTASCUOLA
    // ------------------------------------------------------------------
    if (action === 'push_to_contascuola') {
      const csClasse = cleanCode(body.cs_classe);
      const csStudente = cleanCode(body.cs_studente);
      if (!csClasse || !csStudente) {
        return res.status(400).json({ error: 'Inserisci Codice Classe e Codice Studente di ContaScuola (es. DEVITI-3A e 3A-07).' });
      }
      const sourceType = String(body.source_type || 'SDI').toUpperCase();
      const sourceId = String(body.source_id || '').trim();
      const activeAz = body.azienda_id ? await getCompanyById(cfg, body.azienda_id) : null;
      const csUrl = (process.env.CONTASCUOLA_API_URL || 'https://contascuola-app.vercel.app/api/db').trim();

      let documento = null;

      if (sourceType === 'SDI') {
        const rows = await sbFetch(cfg, 'sim_sdi_documenti', 'GET', `id=eq.${encodeURIComponent(sourceId)}&limit=1`);
        const d = rows && rows[0];
        if (!d) return res.status(404).json({ error: 'Documento SDI non trovato.' });
        if (d.stato_sdi === 'SCARTATA') return res.status(400).json({ error: 'Una fattura scartata dallo SDI non può essere inviata in Prima Nota.' });

        const isSeller = activeAz ? d.emittente_id === activeAz.id : true;
        const firstRow = Array.isArray(d.righe) && d.righe[0] ? d.righe[0] : {};
        const aliq = d.regime_speciale === 'ART41_UE'
          ? 0
          : (firstRow.aliquota_iva !== undefined ? Number(firstRow.aliquota_iva) : (Number(d.imponibile_totale) > 0 ? Math.round((Number(d.iva_totale) / Number(d.imponibile_totale)) * 100) : 10));

        documento = {
          nome_resort: activeAz ? activeAz.ragione_sociale : (isSeller ? d.emittente_nome : d.destinatario_nome),
          direzione: isSeller ? 'ATTIVO' : 'PASSIVO',
          reparto: d.regime_speciale === 'ART41_UE' ? 'SimulaMarket UE' : 'SimulaMarket SDI',
          tipo_documento: d.tipo_doc === 'TD04' ? 'Nota di Credito SDI' : (isSeller ? 'Fattura Emessa SDI' : 'Fattura Acquisto SDI'),
          numero_documento: d.numero_formattato,
          data_documento: d.data_emissione,
          controparte: isSeller ? d.destinatario_nome : d.emittente_nome,
          descrizione: `[${d.modalita_pagamento}${d.regime_speciale ? ' · ' + d.regime_speciale : ''}] ${firstRow.descrizione || 'Fornitura SimulaMarket'}`,
          aliquota_iva: aliq,
          imponibile: round2(d.imponibile_totale),
          iva: round2(d.iva_totale),
          escluso_art15: 0,
          totale_documento: round2(d.totale_documento)
        };
      } else if (sourceType === 'RT') {
        const rows = await sbFetch(cfg, 'sim_corrispettivi', 'GET', `id=eq.${encodeURIComponent(sourceId)}&limit=1`);
        const c = rows && rows[0];
        if (!c) return res.status(404).json({ error: 'Corrispettivo non trovato.' });
        documento = {
          nome_resort: activeAz ? activeAz.ragione_sociale : 'Azienda SimulaMarket',
          direzione: 'ATTIVO',
          reparto: 'Corrispettivi RT',
          tipo_documento: 'Corrispettivi B2C (RT)',
          numero_documento: c.chiusura_rt_id || c.numero_formattato,
          data_documento: c.data_operazione,
          controparte: 'Clienti Corrispettivi B2C',
          descrizione: `[${c.mezzo_incasso}] ${c.descrizione} (${c.numero_formattato})`,
          aliquota_iva: Number(c.aliquota_iva) || 10,
          imponibile: round2(c.imponibile),
          iva: round2(c.iva),
          escluso_art15: 0,
          totale_documento: round2(c.totale_lordo)
        };
      } else if (sourceType === 'MOVIMENTO') {
        const rows = await sbFetch(cfg, 'sim_banca_movimenti', 'GET', `id=eq.${encodeURIComponent(sourceId)}&limit=1`);
        const m = rows && rows[0];
        if (!m) return res.status(404).json({ error: 'Movimento bancario non trovato.' });
        documento = {
          nome_resort: activeAz ? activeAz.ragione_sociale : 'BancaScuola',
          direzione: m.segno === 'AVERE' ? 'ATTIVO' : 'PASSIVO',
          reparto: 'BancaScuola',
          tipo_documento: `Banca: ${m.tipo_strumento}`,
          numero_documento: m.documento_ref || `BNK-${String(m.id).slice(0, 6).toUpperCase()}`,
          data_documento: m.data_valuta,
          controparte: m.controparte || 'BancaScuola',
          descrizione: `${m.causale}${m.suggerimento_pd ? ' | PD: ' + m.suggerimento_pd : ''}`.slice(0, 300),
          aliquota_iva: 0,
          imponibile: round2(m.importo),
          iva: 0,
          escluso_art15: 0,
          totale_documento: round2(m.importo)
        };
      } else {
        return res.status(400).json({ error: 'Tipo documento non supportato.' });
      }

      const csRes = await fetch(csUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'pms_push_documento',
          codice_classe: csClasse,
          codice_studente: csStudente,
          documento
        })
      });
      const csData = await csRes.json().catch(() => ({}));
      if (!csRes.ok) {
        return res.status(502).json({ error: 'Errore invio a ContaScuola: ' + (csData.error || `HTTP ${csRes.status}`) });
      }
      return res.status(200).json({
        ok: true,
        cs_classe: csClasse,
        cs_studente: csStudente,
        numero_documento: documento.numero_documento
      });
    }

    return res.status(400).json({ error: `Azione non riconosciuta: ${action}` });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Errore interno SimulaMarket' });
  }
};
