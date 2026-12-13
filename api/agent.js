// ============================================================================
// Salento SimulaMarket & Agri-Hub — Agente IA "Market Intelligence & Business Planner"
// Legge dal vivo il microsistema economico della classe su Supabase, individua
// i vuoti di mercato (Market Gaps) e propone 3 Business Idea con Canvas, SWOT,
// Break-Even Point (BEP) e listino IVA conforme al D.P.R. 633/1972.
// ============================================================================

const CONTASCUOLA_TUTOR_BRIDGE = 'https://contascuola-app.vercel.app/api/tutor';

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

function cleanCode(val, fallback = 'SALENTO40') {
  const s = String(val || '').trim().toUpperCase().replace(/[^A-Z0-9._-]/g, '');
  return s || fallback;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

async function sbFetch(cfg, table, query = '') {
  const url = `${cfg.url}/rest/v1/${table}${query ? '?' + query : ''}`;
  const res = await fetch(url, {
    headers: {
      apikey: cfg.key,
      Authorization: `Bearer ${cfg.key}`,
      Accept: 'application/json'
    }
  });
  const data = await res.json().catch(() => []);
  if (!res.ok) throw new Error((data && data.message) || `Supabase HTTP ${res.status}`);
  return Array.isArray(data) ? data : [];
}

function analyzeEcosystem(aziende, catalogo, documenti, corrispettivi) {
  const bySector = { AGRICOLA: 0, HOTEL: 0, COMMERCIALE: 0, PARTNER_UE: 0 };
  aziende.forEach((a) => {
    const k = bySector[a.settore] !== undefined ? a.settore : 'COMMERCIALE';
    bySector[k] += 1;
  });

  const byCat = { AGROALIMENTARE: 0, OSPITALITA: 0, ESPERIENZE: 0, FORNITURE: 0 };
  catalogo.forEach((p) => {
    const k = byCat[p.categoria] !== undefined ? p.categoria : 'FORNITURE';
    byCat[k] += 1;
  });

  const fattureAttive = documenti.filter((d) => (d.tipo_doc === 'TD01' || d.tipo_doc === 'TD24') && d.stato_sdi !== 'SCARTATA');
  const totFatturatoSdi = round2(fattureAttive.reduce((s, d) => s + Number(d.imponibile_totale || 0), 0));
  const totB2c = round2(corrispettivi.reduce((s, c) => s + Number(c.imponibile || 0), 0));
  const avgOrder = fattureAttive.length ? round2(totFatturatoSdi / fattureAttive.length) : 0;

  // Rilevamento oggettivo dei Vuoti di Mercato (Market Gaps)
  const gaps = [];
  if (byCat.FORNITURE <= 2) {
    gaps.push('Carenza di fornitori di servizi B2B, packaging sostenibile, logistica refrigerata e consulenze digitali per hotel e aziende agricole.');
  }
  if (byCat.ESPERIENZE <= 2) {
    gaps.push('Pochi pacchetti di turismo esperienziale, percorsi sensoriali inclusivi (Soggiorno Quiete) e transfer dedicati tra masserie e strutture ricettive.');
  }
  if (bySector.HOTEL > 0 && byCat.AGROALIMENTARE < bySector.HOTEL * 3) {
    gaps.push('Forte domanda Horeca da parte degli hotel/agriturismi della classe rispetto all’offerta di materie prime Km 0 trasformate (conserve, legumi antichi, farine Senatore Cappelli).');
  }
  if (bySector.PARTNER_UE <= 1) {
    gaps.push('Mercato Intra-UE (Art. 41 D.L. 331/93, IVA 0%) ancora poco presidiato: grande opportunità di export agroalimentare salentino verso partner europei Erasmus+.');
  }
  if (!gaps.length) {
    gaps.push('Mercato competitivo: servono proposte ad alto valore aggiunto su cultivar storiche certificate (Agri-Hub), filiera corta tracciata e servizi di accoglienza personalizzata.');
  }

  // Verifica cultivar storiche Agri-Hub ancora poco presenti nel catalogo
  const allTitles = catalogo.map((p) => String(p.titolo || '').toLowerCase()).join(' ');
  const agriHubCultivars = [
    { key: 'cappelli', label: 'Grano antico Senatore Cappelli (farine e pasta artigianale, IVA 4%)' },
    { key: 'fiaschetto', label: 'Pomodoro Fiaschetto di Torre Guaceto (conserve e salse, IVA 10%)' },
    { key: 'zollino', label: 'Cece nero / Pisello nano di Zollino (legumi secchi, IVA 4%)' },
    { key: 'miele', label: 'Miele di timo salentino e apicoltura didattica (IVA 10%)' },
    { key: 'fico', label: 'Fico Dottato essiccato e confetture tipiche (IVA 10%)' },
    { key: 'cellina', label: 'Olio EVO monovarietale Cellina di Nardò / Ogliarola (IVA 4%)' }
  ];
  const underusedCultivars = agriHubCultivars.filter((c) => !allTitles.includes(c.key)).map((c) => c.label);

  return {
    tot_aziende: aziende.length,
    tot_prodotti: catalogo.length,
    tot_fatture_sdi: fattureAttive.length,
    fatturato_sdi_netto: totFatturatoSdi,
    corrispettivi_b2c_netto: totB2c,
    ordine_medio_sdi: avgOrder,
    settori: bySector,
    categorie_catalogo: byCat,
    market_gaps: gaps,
    cultivar_libere: underusedCultivars.slice(0, 4)
  };
}

function buildFallbackIdeas(stats, focus, budget) {
  const cap = Math.max(10000, Math.min(200000, Number(budget) || 25000));
  const forma = cap >= 50000 ? 'S.p.A.' : 'S.r.l.';
  const pool = [
    {
      focusTags: ['all', 'agrihub', 'agro'],
      titolo: 'Trasformazione Cultivar Storiche Km 0 per Horeca',
      ragione_sociale: `Salento Antichi Grani & Conserve ${forma}`,
      settore: 'AGRICOLA',
      paese: 'IT',
      forma_giuridica: forma,
      capitale_suggerito: cap,
      perche_vince: `Copre la domanda degli hotel/ristoranti della classe (${stats.settori.HOTEL} strutture ricettive presenti) valorizzando le cultivar storiche di Agri-Hub non ancora presidiate (${stats.cultivar_libere[0] || 'Grano Senatore Cappelli e Pomodoro Fiaschetto'}).`,
      canvas: {
        target: 'Agriturismi, Boutique Hotel del PMS, ristoranti tipici e gastronomie B2B',
        valore: 'Materie prime tracciate Km 0 con scheda nutrizionale, Food Cost prevedibile e consegna in 24h',
        canali: 'Salento SimulaMarket B2B (ordini SDI + SDD mensili) e partnership dirette con gli Economati PMS',
        ricavi: 'Forniture ricorrenti B2B con contratti stagionali + box degustazione B2C per gli ospiti in partenza'
      },
      swot: {
        s: 'Filiera cortissima, identità territoriale forte (Agri-Hub), IVA agevolata 4%–10%',
        w: 'Stagionalità dei raccolti e necessità di stoccaggio a temperatura controllata',
        o: 'Forte richiesta di menu autentici Km 0 da parte degli hotel e turisti Erasmus+',
        t: 'Oscillazioni climatiche e concorrenza della grande distribuzione industriale'
      },
      bep: {
        costi_fissi_annui: 18000,
        prezzo_medio: 30,
        costo_variabile: 15,
        margine_contribuzione: 15,
        qta_pareggio: 1200,
        fatturato_pareggio: 36000
      },
      prodotti_pronti: [
        { titolo: 'Farina Grano Antico Senatore Cappelli (sacco 10 kg)', categoria: 'AGROALIMENTARE', prezzo_netto: 28, aliquota_iva: 4, unita_misura: 'sacco 10kg' },
        { titolo: 'Passata Pomodoro Fiaschetto Km 0 (cassa 12 vasi)', categoria: 'AGROALIMENTARE', prezzo_netto: 42, aliquota_iva: 10, unita_misura: 'cassa 12pz' }
      ]
    },
    {
      focusTags: ['all', 'turismo', 'agrihub'],
      titolo: 'Hub Esperienze Sensoriali, Soggiorno Quiete & Transfer Slow',
      ragione_sociale: `Salento Slow & Quiet Experiences ${forma}`,
      settore: 'HOTEL',
      paese: 'IT',
      forma_giuridica: forma,
      capitale_suggerito: cap,
      perche_vince: `Nel catalogo della classe ci sono solo ${stats.categorie_catalogo.ESPERIENZE} servizi esperienziali: offrire percorsi sensoriali nella natura, laboratori contadini Agri-Hub e transfer dedicati aumenta lo scontrino medio degli hotel (Maincourante).`,
      canvas: {
        target: 'Hotel e agriturismi (Concierge Anticipato), famiglie che cercano comfort e quiete, gruppi scolastici/Erasmus',
        valore: 'Itinerari certificati a bassi stimoli e alto valore culturale, prenotabili dal Concierge prima dell’arrivo',
        canali: 'Convenzioni B2B con HotelScuola PMS + portale Agri-Hub Esperienze & Inclusione',
        ricavi: 'Commissioni B2B su pacchetti esperienziali + noleggio navetta/transfer dedicato'
      },
      swot: {
        s: 'Bassi costi fissi iniziali, alta differenziazione inclusiva (nessun competitor diretto)',
        w: 'Forte dipendenza dalla qualità delle guide e dal coordinamento con gli hotel',
        o: 'Crescita del turismo accessibile, familiare e destagionalizzato in primavera/autunno',
        t: 'Meteo sfavorevole per le escursioni all’aperto senza piano B indoor'
      },
      bep: {
        costi_fissi_annui: 14400,
        prezzo_medio: 90,
        costo_variabile: 30,
        margine_contribuzione: 60,
        qta_pareggio: 240,
        fatturato_pareggio: 21600
      },
      prodotti_pronti: [
        { titolo: 'Esperienza Sensoriale Uliveto & Degustazione Quiete (famiglia)', categoria: 'ESPERIENZE', prezzo_netto: 85, aliquota_iva: 22, unita_misura: 'pacchetto' },
        { titolo: 'Transfer Dedicato NCC Hotel ↔ Masserie Agri-Hub (A/R)', categoria: 'ESPERIENZE', prezzo_netto: 65, aliquota_iva: 10, unita_misura: 'corsa A/R' }
      ]
    },
    {
      focusTags: ['all', 'servizi', 'export'],
      titolo: 'Logistica Green, Packaging Compostabile & Export UE Horeca',
      ragione_sociale: `Salento GreenPack & Export ${forma}`,
      settore: focus === 'export' ? 'PARTNER_UE' : 'COMMERCIALE',
      paese: focus === 'export' ? 'ES' : 'IT',
      forma_giuridica: forma,
      capitale_suggerito: cap,
      perche_vince: `Colma il vuoto nei servizi B2B/forniture (${stats.categorie_catalogo.FORNITURE} articoli presenti in classe) e apre l’export Intra-UE (IVA 0% Art. 41 D.L. 331/93) verso i partner Erasmus+ europei.`,
      canvas: {
        target: 'Aziende agricole esportatrici di Agri-Hub, hotel eco-sostenibili e importatori europei (ES, PT, IE, FI)',
        valore: 'Packaging compostabile personalizzato + spedizioni consolidate refrigerate con gestione documentale UE',
        canali: 'Marketplace SimulaMarket (pagamenti Ri.Ba. 30/60 gg e Bonifici SEPA internazionali)',
        ricavi: 'Vendita kit imballaggi eco + fee logistica per spedizione consolidata'
      },
      swot: {
        s: 'Domanda trasversale da tutte le aziende della classe (sia Hotel che Agricole)',
        w: 'Esigenza di anticipare liquidità ai fornitori (gestibile con Castelletto SBF BancaScuola)',
        o: 'Normative UE anti-plastica e fondi europei per la transizione verde delle PMI',
        t: 'Aumento costi energetici e carburanti per il trasporto refrigerato'
      },
      bep: {
        costi_fissi_annui: 21000,
        prezzo_medio: 110,
        costo_variabile: 50,
        margine_contribuzione: 60,
        qta_pareggio: 350,
        fatturato_pareggio: 38500
      },
      prodotti_pronti: [
        { titolo: 'Kit 100 Box Compostabili Km 0 per Ristorazione & Take-Away', categoria: 'FORNITURE', prezzo_netto: 75, aliquota_iva: 22, unita_misura: 'kit 100pz' },
        { titolo: 'Spedizione Consolidata Refrigerata Salento → Partner UE', categoria: 'FORNITURE', prezzo_netto: 140, aliquota_iva: 22, unita_misura: 'pallet' }
      ]
    }
  ];

  // Ordina mettendo prima le idee più affini al focus richiesto
  const scored = [...pool].sort((a, b) => {
    const am = a.focusTags.includes(focus) ? 0 : 1;
    const bm = b.focusTags.includes(focus) ? 0 : 1;
    return am - bm;
  });
  return scored;
}

function extractJsonObject(text) {
  const raw = String(text || '').trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch (_) {
    return null;
  }
}

function sanitizeIdeas(ideas, budget) {
  if (!Array.isArray(ideas) || !ideas.length) return null;
  const validSectors = ['AGRICOLA', 'HOTEL', 'COMMERCIALE', 'PARTNER_UE'];
  const validCats = ['AGROALIMENTARE', 'OSPITALITA', 'ESPERIENZE', 'FORNITURE'];
  const validIva = [0, 4, 10, 22];
  return ideas.slice(0, 3).map((it) => {
    const cf = Math.max(1000, Number(it?.bep?.costi_fissi_annui) || 15000);
    const pr = Math.max(1, Number(it?.bep?.prezzo_medio) || 50);
    const cv = Math.max(0, Math.min(pr - 1, Number(it?.bep?.costo_variabile) || Math.round(pr * 0.45)));
    const mdc = round2(pr - cv);
    const qBep = Math.ceil(cf / mdc);
    const cap = Math.max(10000, Number(it.capitale_suggerito) || Number(budget) || 25000);
    const prods = Array.isArray(it.prodotti_pronti) ? it.prodotti_pronti.slice(0, 2).map((p) => ({
      titolo: String(p.titolo || 'Prodotto Km 0').slice(0, 90),
      categoria: validCats.includes(p.categoria) ? p.categoria : 'AGROALIMENTARE',
      prezzo_netto: Math.max(1, round2(Number(p.prezzo_netto) || 25)),
      aliquota_iva: validIva.includes(Number(p.aliquota_iva)) ? Number(p.aliquota_iva) : 10,
      unita_misura: String(p.unita_misura || 'pz').slice(0, 24)
    })) : [];
    return {
      titolo: String(it.titolo || 'Nuova Impresa Salentina').slice(0, 100),
      ragione_sociale: String(it.ragione_sociale || 'Salento Innovazione S.r.l.').slice(0, 90),
      settore: validSectors.includes(it.settore) ? it.settore : 'AGRICOLA',
      paese: String(it.paese || 'IT').toUpperCase().slice(0, 2),
      forma_giuridica: cap >= 50000 ? 'S.p.A.' : 'S.r.l.',
      capitale_suggerito: cap,
      perche_vince: String(it.perche_vince || '').slice(0, 350),
      canvas: {
        target: String(it?.canvas?.target || 'Clienti B2B/B2C della filiera').slice(0, 220),
        valore: String(it?.canvas?.valore || 'Qualità territoriale certificata').slice(0, 220),
        canali: String(it?.canvas?.canali || 'Salento SimulaMarket & PMS').slice(0, 220),
        ricavi: String(it?.canvas?.ricavi || 'Vendite ricorrenti B2B e pacchetti B2C').slice(0, 220)
      },
      swot: {
        s: String(it?.swot?.s || 'Filiera corta e qualità').slice(0, 200),
        w: String(it?.swot?.w || 'Capitale iniziale contenuto').slice(0, 200),
        o: String(it?.swot?.o || 'Crescita turismo sostenibile').slice(0, 200),
        t: String(it?.swot?.t || 'Stagionalità e concorrenza').slice(0, 200)
      },
      bep: {
        costi_fissi_annui: cf,
        prezzo_medio: pr,
        costo_variabile: cv,
        margine_contribuzione: mdc,
        qta_pareggio: qBep,
        fatturato_pareggio: round2(qBep * pr)
      },
      prodotti_pronti: prods
    };
  });
}

async function callGeminiBusinessPlanner(stats, focus, budget, noteStudente) {
  const prompt = [
    'Sei l’Agente IA "Market Intelligence & Business Planner" di Salento SimulaMarket & Agri-Hub (I.T.E. Casarano — Erasmus+ VET).',
    'Analizza i DATI REALI del microsistema economico della classe e proponi ESATTAMENTE 3 Business Idea vincenti, concrete e differenziate, coerenti con il Salento, le cultivar storiche di Agri-Hub, l’hotellerie e il mercato UE.',
    `DATI REALI DELLA CLASSE: ${JSON.stringify(stats)}`,
    `PREFERENZE STUDENTE: area_focus="${focus}", budget_iniziale_eur=${budget}, nota="${noteStudente || 'nessuna'}"`,
    'REGOLE FISCALI ITALIANE INDEROGABILI (D.P.R. 633/1972): aliquota_iva DEVE essere 4 (olio, farine, legumi, ortaggi, pane), 10 (conserve, miele, ristorazione, hotel, transfer passeggeri), 22 (vino, servizi, packaging, esperienze, consulenze), oppure 0 (solo cessioni Intra-UE Art. 41).',
    'Rispondi ESCLUSIVAMENTE con un oggetto JSON valido (nessun testo fuori dal JSON) con questa struttura esatta:',
    '{"sintesi_mercato":"2 frasi chiare sui vuoti reali trovati nella classe","idee":[{"titolo":"...","ragione_sociale":"...","settore":"AGRICOLA|HOTEL|COMMERCIALE|PARTNER_UE","paese":"IT","capitale_suggerito":25000,"perche_vince":"...","canvas":{"target":"...","valore":"...","canali":"...","ricavi":"..."},"swot":{"s":"...","w":"...","o":"...","t":"..."},"bep":{"costi_fissi_annui":18000,"prezzo_medio":40,"costo_variabile":18},"prodotti_pronti":[{"titolo":"...","categoria":"AGROALIMENTARE|OSPITALITA|ESPERIENZE|FORNITURE","prezzo_netto":25,"aliquota_iva":4,"unita_misura":"kg"}]}]}'
  ].join('\n');

  // 1) Gemini diretto se GEMINI_API_KEY è configurata su questo progetto Vercel
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (apiKey) {
    const models = Array.from(new Set([process.env.GEMINI_MODEL || '', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'].filter(Boolean)));
    for (const mdl of models) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(mdl)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: 1800, responseMimeType: 'application/json' }
          })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          const txt = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('\n');
          const parsed = extractJsonObject(txt);
          if (parsed && Array.isArray(parsed.idee) && parsed.idee.length) {
            return { parsed, engine: `gemini-direct:${mdl}` };
          }
        }
      } catch (_) {}
    }
  }

  // 2) Bridge automatico verso /api/tutor di ContaScuola (dove GEMINI_API_KEY è già attiva)
  try {
    const res = await fetch(CONTASCUOLA_TUTOR_BRIDGE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        stile: 'semplice',
        contesto: 'Modalità JSON Business Planner: restituisci solo JSON valido senza markdown extra.',
        messages: [{ role: 'user', content: prompt }]
      })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.risposta) {
      const parsed = extractJsonObject(data.risposta);
      if (parsed && Array.isArray(parsed.idee) && parsed.idee.length) {
        return { parsed, engine: `gemini-bridge:${data.model || 'contascuola'}` };
      }
    }
  } catch (_) {}

  return { parsed: null, engine: 'local-market-engine' };
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET') {
    const cfg = getConfig();
    return res.status(200).json({ ok: true, supabase_configured: cfg.configured, gemini_direct: Boolean(process.env.GEMINI_API_KEY) });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo non consentito' });

  const cfg = getConfig();
  if (!cfg.configured) return res.status(503).json({ error: 'Supabase non configurato.' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const codiceClasse = cleanCode(body.codice_classe, 'SALENTO40');
    const focus = String(body.focus || 'all').toLowerCase().slice(0, 30);
    const budget = Math.max(5000, Math.min(500000, Number(body.budget) || 25000));
    const noteStudente = String(body.note_studente || '').trim().slice(0, 300);

    // Legge dal vivo il microsistema economico della classe su Supabase
    const [aziende, catalogo, documenti, corrispettivi] = await Promise.all([
      sbFetch(cfg, 'sim_aziende', `codice_classe=eq.${encodeURIComponent(codiceClasse)}&select=id,ragione_sociale,settore,paese,saldo_contabile`),
      sbFetch(cfg, 'sim_catalogo', `codice_classe=eq.${encodeURIComponent(codiceClasse)}&select=id,azienda_id,titolo,categoria,prezzo_netto,aliquota_iva`),
      sbFetch(cfg, 'sim_sdi_documenti', `codice_classe=eq.${encodeURIComponent(codiceClasse)}&select=id,tipo_doc,stato_sdi,imponibile_totale,totale_documento`),
      sbFetch(cfg, 'sim_corrispettivi', `codice_classe=eq.${encodeURIComponent(codiceClasse)}&select=id,imponibile,totale_lordo`)
    ]);

    const stats = analyzeEcosystem(aziende, catalogo, documenti, corrispettivi);
    const aiRes = await callGeminiBusinessPlanner(stats, focus, budget, noteStudente);

    const idee = (aiRes.parsed && sanitizeIdeas(aiRes.parsed.idee, budget)) || buildFallbackIdeas(stats, focus, budget);
    const sintesi = (aiRes.parsed && String(aiRes.parsed.sintesi_mercato || '').trim())
      || `Nella classe ${codiceClasse} operano ${stats.tot_aziende} aziende con ${stats.tot_prodotti} prodotti/servizi e € ${stats.fatturato_sdi_netto.toLocaleString('it-IT', { minimumFractionDigits: 2 })} di scambi SDI B2B. I margini migliori oggi sono nei vuoti di mercato individuati qui sotto.`;

    return res.status(200).json({
      ok: true,
      codice_classe: codiceClasse,
      engine: aiRes.engine,
      stats,
      sintesi_mercato: sintesi,
      idee
    });
  } catch (err) {
    return res.status(500).json({ error: 'Errore Agente Business Planner: ' + (err?.message || String(err)) });
  }
};
