// Salento SimulaMarket & BancaScuola — Frontend Controller

const state = {
  lang: 'IT',
  codiceClasse: localStorage.getItem('sim_classe') || 'SALENTO40',
  codiceStudente: localStorage.getItem('sim_studente') || 'TEAM-01',
  activeAziendaId: localStorage.getItem('sim_azienda_id') || '',
  aziende: [],
  catalogo: [],
  documenti: [],
  corrispettivi: [],
  strumenti: [],
  movimenti: []
};

const I18N = {
  IT: {
    app_title: 'Salento SimulaMarket & BancaScuola',
    app_sub: 'Marketplace B2B/UE · SDI-Scuola · Corrispettivi RT · Home Banking Parallelo',
    lbl_classe: '🏫 Codice Classe / Corso Erasmus',
    lbl_studente: '👤 Codice Studente / Team (GDPR)',
    lbl_azienda_attiva: '🏢 Azienda Attiva (Operi come)',
    btn_connect: '🔌 Carica Classe',
    lbl_saldo: 'SALDO CONTO CORRENTE BANCASCUOLA',
    tab_market: '🏪 1. Marketplace B2B & UE',
    tab_sdi: '📡 2. Cassetto SDI & Corrispettivi RT',
    tab_bank: '🏦 3. BancaScuola (Home Banking)',
    tab_teacher: '🎓 4. Console Docente',
    mk_title: '🏪 Marketplace Filiera Salento & Partner UE',
    mk_sub: 'Acquista prodotti/servizi dalle altre aziende della classe (Agri-Hub, Hotel, Partner UE): ogni ordine genera una Fattura Elettronica SDI con numerazione progressiva univoca.'
  },
  EN: {
    app_title: 'Salento SimulaMarket & BancaScuola',
    app_sub: 'B2B/EU Marketplace · E-Invoicing SDI · RT Receipts · Parallel Home Banking',
    lbl_classe: '🏫 Class / Erasmus Course Code',
    lbl_studente: '👤 Student / Team Code (GDPR)',
    lbl_azienda_attiva: '🏢 Active Company (Operating as)',
    btn_connect: '🔌 Load Class',
    lbl_saldo: 'BANCASCUOLA CURRENT ACCOUNT BALANCE',
    tab_market: '🏪 1. B2B & EU Marketplace',
    tab_sdi: '📡 2. E-Invoice SDI & B2C Receipts',
    tab_bank: '🏦 3. BancaScuola (Home Banking)',
    tab_teacher: '🎓 4. Teacher Console',
    mk_title: '🏪 Salento Supply Chain & EU Partner Marketplace',
    mk_sub: 'Order products/services from classmate companies (Agri-Hub farms, Hotels, EU partners): each order issues a progressive E-Invoice via SDI.'
  },
  ES: {
    app_title: 'Salento SimulaMarket & BancaScuola',
    app_sub: 'Marketplace B2B/UE · Factura Electrónica SDI · Caja RT · Banca Online Paralela',
    lbl_classe: '🏫 Código Clase / Curso Erasmus',
    lbl_studente: '👤 Código Estudiante / Equipo (RGPD)',
    lbl_azienda_attiva: '🏢 Empresa Activa (Operas como)',
    btn_connect: '🔌 Cargar Clase',
    lbl_saldo: 'SALDO CUENTA CORRIENTE BANCASCUOLA',
    tab_market: '🏪 1. Marketplace B2B y UE',
    tab_sdi: '📡 2. Buzón SDI y Caja B2C',
    tab_bank: '🏦 3. BancaScuola (Banca Online)',
    tab_teacher: '🎓 4. Consola Docente',
    mk_title: '🏪 Marketplace Cadena Salento y Socios UE',
    mk_sub: 'Compra productos/servicios a las empresas de la clase (Agri-Hub, Hoteles, Socios UE): cada pedido emite una Factura Electrónica progresiva vía SDI.'
  }
};

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function eur(n) {
  return '€ ' + (Number(n) || 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window.__toastT);
  window.__toastT = setTimeout(() => el.classList.add('hidden'), 3600);
}

async function api(action, payload = {}) {
  const res = await fetch('/api/market', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action,
      codice_classe: state.codiceClasse,
      codice_studente: state.codiceStudente,
      ...payload
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function getActiveCompany() {
  return state.aziende.find((a) => a.id === state.activeAziendaId) || state.aziende[0] || null;
}

function openModal(html) {
  document.getElementById('modal-box').innerHTML = html;
  document.getElementById('modal-backdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.add('hidden');
}

document.getElementById('modal-backdrop').addEventListener('click', (e) => {
  if (e.target.id === 'modal-backdrop') closeModal();
});

function applyI18n() {
  const tr = I18N[state.lang] || I18N.IT;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.getAttribute('data-i18n');
    if (tr[k]) el.textContent = tr[k];
  });
}

async function checkHealth() {
  const banner = document.getElementById('status-banner');
  try {
    const res = await fetch('/api/market');
    const data = await res.json();
    if (!data.configured) {
      banner.className = 'banner banner-warn';
      banner.textContent = '⚠️ Configura SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (progetto Agri-Hub) nelle Environment Variables di Vercel.';
      banner.classList.remove('hidden');
      return false;
    }
    if (!data.tables_ready) {
      banner.className = 'banner banner-warn';
      banner.textContent = '⚠️ Tabelle sim_* non ancora create: esegui supabase_simulamarket.sql nell’SQL Editor del progetto Supabase di Agri-Hub.';
      banner.classList.remove('hidden');
      return false;
    }
    banner.classList.add('hidden');
    return true;
  } catch (err) {
    banner.className = 'banner banner-err';
    banner.textContent = '❌ Connessione API non riuscita: ' + err.message;
    banner.classList.remove('hidden');
    return false;
  }
}

async function loadWorkspace() {
  state.codiceClasse = (document.getElementById('inp-classe').value || 'SALENTO40').trim().toUpperCase();
  state.codiceStudente = (document.getElementById('inp-studente').value || 'TEAM-01').trim().toUpperCase();
  localStorage.setItem('sim_classe', state.codiceClasse);
  localStorage.setItem('sim_studente', state.codiceStudente);

  try {
    const data = await api('load_workspace');
    state.aziende = data.aziende || [];
    state.catalogo = data.catalogo || [];
    state.documenti = data.documenti || [];
    state.corrispettivi = data.corrispettivi || [];
    state.strumenti = data.strumenti || [];
    state.movimenti = data.movimenti || [];

    if (!state.aziende.some((a) => a.id === state.activeAziendaId)) {
      state.activeAziendaId = state.aziende[0] ? state.aziende[0].id : '';
    }
    localStorage.setItem('sim_azienda_id', state.activeAziendaId);
    renderAll();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
}

function renderAll() {
  applyI18n();
  renderCompanySelector();
  renderCompanyBar();
  renderMarketplace();
  renderSdiTable();
  renderRtTable();
  renderIvaSummary();
  renderBankEc();
  renderBankSepaForm();
  renderBankSdd();
  renderBankRiba();
  renderTeacherConsole();
}

function renderCompanySelector() {
  const sel = document.getElementById('sel-azienda');
  if (!state.aziende.length) {
    sel.innerHTML = '<option value="">— Nessuna azienda (creala o usa Seed Docente) —</option>';
    return;
  }
  sel.innerHTML = state.aziende
    .map((a) => `<option value="${a.id}" ${a.id === state.activeAziendaId ? 'selected' : ''}>${esc(a.ragione_sociale)} [${a.paese} · ${a.settore}]</option>`)
    .join('');
}

function renderCompanyBar() {
  const bar = document.getElementById('company-bar');
  const az = getActiveCompany();
  if (!az) {
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');
  document.getElementById('cb-sector-badge').textContent = `${az.settore} · ${az.paese}`;
  document.getElementById('cb-name').textContent = az.ragione_sociale;
  document.getElementById('cb-piva').textContent = az.p_iva;
  document.getElementById('cb-sdi').textContent = az.codice_sdi;
  document.getElementById('cb-iban').textContent = az.iban;
  document.getElementById('cb-sbf').textContent = eur(az.fido_sbf);
  document.getElementById('cb-saldo').textContent = eur(az.saldo_disponibile);
  document.getElementById('cb-sbf-used').textContent = `Fido SBF utilizzato: ${eur(az.fido_sbf_usato)} / ${eur(az.fido_sbf)}`;
}

// ---- TAB 1: MARKETPLACE ----
function renderMarketplace() {
  const wrap = document.getElementById('market-catalog');
  const az = getActiveCompany();
  if (!state.aziende.length) {
    wrap.innerHTML = `
      <div class="banner banner-warn" style="grid-column:1/-1;">
        🌱 Questa classe (<strong>${esc(state.codiceClasse)}</strong>) non ha ancora aziende. Clicca <strong>➕ Azienda</strong> qui in alto oppure vai in <strong>🎓 4. Console Docente → 🌱 Crea 8 Aziende Demo Salento + UE</strong> per iniziare subito!
      </div>`;
    return;
  }
  if (!state.catalogo.length) {
    wrap.innerHTML = '<div style="color:var(--muted);">Nessun prodotto/servizio nel catalogo. Clicca <strong>➕ Pubblica un tuo Prodotto / Servizio</strong>!</div>';
    return;
  }

  const azMap = Object.fromEntries(state.aziende.map((a) => [a.id, a]));
  wrap.innerHTML = state.catalogo.map((p) => {
    const seller = azMap[p.azienda_id];
    const isMine = az && p.azienda_id === az.id;
    const isUe = seller && az && seller.paese !== az.paese;
    return `
      <div class="prod-card">
        <div>
          <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            <span class="badge b-info">${esc(p.categoria)}</span>
            <span class="badge ${isUe ? 'b-warn' : 'b-gray'}">${isUe ? '🇪🇺 Art. 41 UE (0%)' : `IVA ${p.aliquota_iva}%`}</span>
          </div>
          <div style="font-weight:800;font-size:0.96rem;color:var(--navy);">${esc(p.titolo)}</div>
          <div style="font-size:0.78rem;color:var(--muted);margin-top:3px;">
            Venditore: <strong>${esc(seller ? seller.ragione_sociale : '—')}</strong> (${seller ? seller.paese : 'IT'})
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid #eef2f6;">
          <div>
            <div class="prod-price">${eur(p.prezzo_netto)}</div>
            <div style="font-size:0.72rem;color:var(--muted);">+ IVA / ${esc(p.unita_misura)}</div>
          </div>
          ${isMine
            ? `<button class="btn btn-outline btn-sm" onclick="deleteProduct('${p.id}')">🗑️ Rimuovi</button>`
            : `<button class="btn btn-primary btn-sm" onclick="openOrderModal('${p.id}')">🛒 Ordina &amp; SDI</button>`}
        </div>
      </div>
    `;
  }).join('');
}

window.deleteProduct = async function (id) {
  try {
    await api('delete_product', { product_id: id });
    showToast('🗑️ Articolo rimosso dal listino');
    loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
};

window.openOrderModal = function (prodId) {
  const buyer = getActiveCompany();
  if (!buyer) return showToast('Seleziona prima la tua azienda attiva.');
  const prod = state.catalogo.find((p) => p.id === prodId);
  const seller = state.aziende.find((a) => a.id === prod.azienda_id);
  if (!prod || !seller) return;
  const isUe = seller.paese !== buyer.paese;
  const aliq = isUe ? 0 : prod.aliquota_iva;

  openModal(`
    <h2 style="margin:0 0 6px;">🛒 Nuovo Ordine B2B &amp; Emissione Fattura SDI</h2>
    <p class="card-sub" style="margin-bottom:14px;">
      Venditore: <strong>${esc(seller.ragione_sociale)}</strong> (SDI: <span class="mono">${seller.codice_sdi}</span>) → Acquirente: <strong>${esc(buyer.ragione_sociale)}</strong> (SDI: <span class="mono">${buyer.codice_sdi}</span>)
    </p>
    <div style="background:var(--soft);padding:12px;border-radius:10px;border:1px solid var(--border);margin-bottom:12px;">
      <strong>${esc(prod.titolo)}</strong> · Prezzo netto: <strong>${eur(prod.prezzo_netto)}</strong> · ${isUe ? '🇪🇺 Cessione Intra-UE Non Imponibile Art. 41 (IVA 0%)' : `IVA ${aliq}%`}
    </div>
    <div class="grid-2">
      <div class="field">
        <label>Quantità (${esc(prod.unita_misura)})</label>
        <input id="ord-qta" type="number" min="1" value="5" />
      </div>
      <div class="field">
        <label>Modalità di Pagamento concordata</label>
        <select id="ord-pag">
          <option value="BONIFICO">💸 Bonifico SEPA (15 gg — da disporre in BancaScuola)</option>
          <option value="RIBA_30">📄 Ri.Ba. 30 gg (genera effetto in Portafoglio Ri.Ba.)</option>
          <option value="RIBA_60">📄 Ri.Ba. 60 gg (genera effetto in Portafoglio Ri.Ba.)</option>
          <option value="CARTA_POS">💳 Carta Aziendale / POS (regolamento immediato + comm. 1,2%)</option>
          <option value="SDD">🔁 SDD ex RID (addebito diretto in BancaScuola)</option>
        </select>
      </div>
    </div>
    <label style="display:flex;align-items:center;gap:8px;font-size:0.82rem;background:#fef2f2;border:1px solid #fecaca;padding:9px 11px;border-radius:9px;margin-bottom:12px;cursor:pointer;">
      <input id="ord-scarto" type="checkbox" />
      <span>🧪 <strong>Modalità Didattica:</strong> simula una <em>Notifica di Scarto SDI (Codice 00404)</em> per vedere come risponde l'Agenzia delle Entrate in caso di errore formale.</span>
    </label>
    <div style="display:flex;gap:8px;justify-content:flex-end;">
      <button class="btn btn-outline" onclick="closeModal()">Annulla</button>
      <button class="btn btn-primary" id="btn-confirm-order">📡 Conferma Ordine &amp; Trasmetti allo SDI</button>
    </div>
  `);

  document.getElementById('btn-confirm-order').addEventListener('click', async () => {
    const qta = Math.max(1, Number(document.getElementById('ord-qta').value) || 1);
    const modalita = document.getElementById('ord-pag').value;
    const scarto = document.getElementById('ord-scarto').checked;
    try {
      const data = await api('create_order_and_invoice', {
        emittente_id: seller.id,
        destinatario_id: buyer.id,
        modalita_pagamento: modalita,
        simulate_sdi_error: scarto,
        righe: [{ descrizione: prod.titolo, qta, prezzo_netto: prod.prezzo_netto, aliquota_iva: aliq }]
      });
      closeModal();
      showToast(scarto
        ? `⚠️ Scarto SDI simulato per ${data.documento.numero_formattato}`
        : `✅ Fattura ${data.documento.numero_formattato} consegnata via SDI (${eur(data.documento.totale_documento)})!`);
      loadWorkspace();
    } catch (err) {
      showToast('❌ ' + err.message);
    }
  });
};

// ---- TAB 2A: CASSETTO SDI ----
function sdiBadge(stato) {
  if (stato === 'PAGATA') return '<span class="badge b-ok">✅ PAGATA</span>';
  if (stato === 'CONSEGNATA' || stato === 'ACCETTATA') return '<span class="badge b-info">📨 CONSEGNATA SDI</span>';
  if (stato === 'SCARTATA') return '<span class="badge b-err">❌ SCARTATA SDI</span>';
  if (stato === 'INSOLUTA') return '<span class="badge b-err">🚨 INSOLUTA</span>';
  return `<span class="badge b-gray">${esc(stato)}</span>`;
}

function renderSdiTable() {
  const tb = document.getElementById('sdi-tbody');
  const az = getActiveCompany();
  if (!az) {
    tb.innerHTML = '<tr><td colspan="7" style="color:var(--muted);">Seleziona un’azienda attiva.</td></tr>';
    return;
  }
  const mine = state.documenti.filter((d) => d.emittente_id === az.id || d.destinatario_id === az.id);
  if (!mine.length) {
    tb.innerHTML = '<tr><td colspan="7" style="color:var(--muted);">Nessuna fattura SDI ancora emessa o ricevuta per questa azienda. Fai un ordine nel Marketplace!</td></tr>';
    return;
  }

  tb.innerHTML = mine.map((d) => {
    const isSeller = d.emittente_id === az.id;
    const roleBadge = isSeller
      ? '<span class="badge b-ok">↗ EMESSA (Attiva)</span>'
      : '<span class="badge b-warn">↙ RICEVUTA (Passiva)</span>';
    const counterName = isSeller ? d.destinatario_nome : d.emittente_nome;
    const counterSdi = isSeller ? d.destinatario_sdi : d.emittente_sdi;
    const counterPiva = isSeller ? d.destinatario_piva : d.emittente_piva;
    const hasActiveRiba = state.strumenti.some(
      (s) => s.tipo === 'RIBA' && s.documento_id === d.id && ['IN_PORTAFOGLIO', 'ANTICIPATA_SBF', 'REGOLATA'].includes(s.stato)
    );
    const canPaySepa = !isSeller && !hasActiveRiba && d.stato_sdi === 'CONSEGNATA' && d.tipo_doc === 'TD01';
    const canCreditNote = isSeller && d.tipo_doc === 'TD01' && d.stato_sdi !== 'SCARTATA';

    return `
      <tr>
        <td>
          <strong class="mono">${esc(d.numero_formattato)}</strong>
          <div style="font-size:0.73rem;color:var(--muted);">${esc(d.tipo_doc)} · ${esc(d.data_emissione)}</div>
          ${d.regime_speciale ? `<span class="badge b-warn">${esc(d.regime_speciale)}</span>` : ''}
        </td>
        <td>${roleBadge}</td>
        <td>
          <strong>${esc(counterName)}</strong>
          <div class="mono" style="font-size:0.72rem;color:var(--muted);">SDI: ${esc(counterSdi)} · ${esc(counterPiva)}</div>
        </td>
        <td>
          <div>Imp: ${eur(d.imponibile_totale)} · IVA: ${eur(d.iva_totale)}</div>
          <strong>Tot: ${eur(d.totale_documento)}</strong>
        </td>
        <td>
          <span class="badge b-gray">${esc(d.modalita_pagamento)}</span>
          <div style="font-size:0.73rem;color:var(--muted);">Scad: ${esc(d.data_scadenza)}</div>
        </td>
        <td>
          ${sdiBadge(d.stato_sdi)}
          ${hasActiveRiba && d.stato_sdi !== 'PAGATA' ? '<div style="font-size:0.72rem;color:var(--info);margin-top:3px;">📄 Gestita via Portafoglio Ri.Ba.</div>' : ''}
          ${d.motivo_scarto ? `<div style="font-size:0.72rem;color:var(--err);margin-top:3px;">${esc(d.motivo_scarto)}</div>` : ''}
        </td>
        <td style="white-space:nowrap;">
          <button class="btn btn-outline btn-sm" onclick="viewXmlModal('${d.id}')">📄 XML &amp; PD</button>
          ${d.stato_sdi !== 'SCARTATA' ? `<button class="btn btn-navy btn-sm" onclick="openPushContaScuolaModal('SDI','${d.id}','${esc(d.numero_formattato)}')">📤 ContaScuola</button>` : ''}
          ${canPaySepa ? `<button class="btn btn-primary btn-sm" onclick="quickPaySepa('${d.id}', this)">💸 Paga SEPA</button>` : ''}
          ${canCreditNote ? `<button class="btn btn-outline btn-sm" onclick="issueCreditNote('${d.id}')">↩️ NC</button>` : ''}
        </td>
      </tr>
    `;
  }).join('');
}

window.openPushContaScuolaModal = function (sourceType, sourceId, docLabel) {
  const az = getActiveCompany();
  if (!az) return showToast('Seleziona prima la tua azienda attiva.');
  const savedCls = localStorage.getItem('sim_cs_classe') || 'DEVITI-3A';
  const savedStud = localStorage.getItem('sim_cs_studente') || (state.codiceStudente !== 'TEAM-01' ? state.codiceStudente : '3A-07');

  openModal(`
    <h2 style="margin:0 0 6px;">📤 Invia nella Coda Prima Nota di ContaScuola</h2>
    <p class="card-sub" style="margin-bottom:12px;">
      Documento: <strong>${esc(docLabel)}</strong> · Azienda: <strong>${esc(az.ragione_sociale)}</strong>.<br/>
      Apparirà subito nella sezione <strong>🏨🏦 Documenti dal PMS &amp; SimulaMarket</strong> in Prima Nota su ContaScuola!
    </p>
    <div class="grid-2">
      <div class="field">
        <label>Codice Classe ContaScuola</label>
        <input id="cs-push-cls" type="text" value="${esc(savedCls)}" placeholder="Es. DEVITI-3A" />
      </div>
      <div class="field">
        <label>Codice Studente ContaScuola</label>
        <input id="cs-push-stud" type="text" value="${esc(savedStud)}" placeholder="Es. 3A-07" />
      </div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
      <button class="btn btn-outline" onclick="closeModal()">Annulla</button>
      <button class="btn btn-primary" id="btn-confirm-cs-push">📤 Invia in Coda ContaScuola</button>
    </div>
  `);

  document.getElementById('btn-confirm-cs-push').addEventListener('click', async () => {
    const btn = document.getElementById('btn-confirm-cs-push');
    const csClasse = (document.getElementById('cs-push-cls').value || '').trim().toUpperCase();
    const csStudente = (document.getElementById('cs-push-stud').value || '').trim().toUpperCase();
    if (!csClasse || !csStudente) return showToast('⚠️ Inserisci Codice Classe e Codice Studente ContaScuola.');
    localStorage.setItem('sim_cs_classe', csClasse);
    localStorage.setItem('sim_cs_studente', csStudente);
    btn.disabled = true;
    btn.textContent = '⏳ Invio...';
    try {
      const res = await api('push_to_contascuola', {
        cs_classe: csClasse,
        cs_studente: csStudente,
        source_type: sourceType,
        source_id: sourceId,
        azienda_id: az.id
      });
      closeModal();
      showToast(`✅ ${res.numero_documento} inviato in Coda Prima Nota di ContaScuola (${csStudente} · ${csClasse})!`);
    } catch (err) {
      showToast('❌ ' + err.message);
      btn.disabled = false;
      btn.textContent = '📤 Invia in Coda ContaScuola';
    }
  });
};

window.viewXmlModal = function (docId) {
  const d = state.documenti.find((x) => x.id === docId);
  if (!d) return;
  const az = getActiveCompany();
  const isSeller = az && d.emittente_id === az.id;
  const imp = Number(d.imponibile_totale).toFixed(2);
  const iva = Number(d.iva_totale).toFixed(2);
  const tot = Number(d.totale_documento).toFixed(2);
  const pd = isSeller
    ? `Crediti v/clienti € ${tot} (D)  |  Ricavi vendite € ${imp} (A) + IVA ns/debito € ${iva} (A)`
    : `Merci/Servizi c/acquisti € ${imp} (D) + IVA ns/credito € ${iva} (D)  |  Debiti v/fornitori € ${tot} (A)`;

  const righeXml = (d.righe || []).map((r, i) => `    <DettaglioLinee>
      <NumeroLinea>${i + 1}</NumeroLinea>
      <Descrizione>${esc(r.descrizione)}</Descrizione>
      <Quantita>${Number(r.qta).toFixed(2)}</Quantita>
      <PrezzoUnitario>${Number(r.prezzo_netto).toFixed(2)}</PrezzoUnitario>
      <PrezzoTotale>${Number(r.imponibile).toFixed(2)}</PrezzoTotale>
      <AliquotaIVA>${Number(r.aliquota_iva).toFixed(2)}</AliquotaIVA>
    </DettaglioLinee>`).join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<FatturaElettronica versione="FPR12">
  <FatturaElettronicaHeader>
    <DatiTrasmissione>
      <CodiceDestinatario>${esc(d.destinatario_sdi)}</CodiceDestinatario>
    </DatiTrasmissione>
    <CedentePrestatore>
      <Denominazione>${esc(d.emittente_nome)}</Denominazione>
      <IdFiscaleIVA>${esc(d.emittente_piva)}</IdFiscaleIVA>
    </CedentePrestatore>
    <CessionarioCommittente>
      <Denominazione>${esc(d.destinatario_nome)}</Denominazione>
      <IdFiscaleIVA>${esc(d.destinatario_piva)}</IdFiscaleIVA>
    </CessionarioCommittente>
  </FatturaElettronicaHeader>
  <FatturaElettronicaBody>
    <DatiGeneraliDocumento>
      <TipoDocumento>${esc(d.tipo_doc)}</TipoDocumento>
      <Divisa>EUR</Divisa>
      <Data>${esc(d.data_emissione)}</Data>
      <Numero>${esc(d.numero_formattato)}</Numero>
      <ImportoTotaleDocumento>${tot}</ImportoTotaleDocumento>
    </DatiGeneraliDocumento>
${righeXml}
    <DatiRiepilogo>
      <ImponibileImporto>${imp}</ImponibileImporto>
      <Imposta>${iva}</Imposta>
    </DatiRiepilogo>
  </FatturaElettronicaBody>
</FatturaElettronica>`;

  openModal(`
    <h2 style="margin:0 0 6px;">📄 Anteprima XML FatturaPA — ${esc(d.numero_formattato)}</h2>
    <div class="pd-hint" style="margin-bottom:12px;font-size:0.84rem;padding:10px;">
      <strong>📊 Traccia Partita Doppia per ContaScuola (${isSeller ? 'Venditore' : 'Acquirente'}):</strong><br/>
      <span class="mono">${esc(pd)}</span>
    </div>
    <pre class="xml-box">${esc(xml)}</pre>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
      ${d.stato_sdi !== 'SCARTATA' ? `<button class="btn btn-navy btn-sm" onclick="openPushContaScuolaModal('SDI','${d.id}','${esc(d.numero_formattato)}')">📤 Invia in Coda ContaScuola</button>` : ''}
      <a href="https://contascuola-app.vercel.app/" target="_blank" rel="noopener" class="btn btn-primary btn-sm">📊 Apri ContaScuola ↗</a>
      <button class="btn btn-outline btn-sm" onclick="closeModal()">Chiudi</button>
    </div>
  `);
};

let __payBusy = false;
window.quickPaySepa = async function (docId, btnEl) {
  if (__payBusy) return;
  const az = getActiveCompany();
  if (!az) return;
  __payBusy = true;
  if (btnEl) { btnEl.disabled = true; btnEl.textContent = '⏳ Pagamento...'; }
  try {
    await api('bank_bonifico', { ordinante_id: az.id, documento_id: docId });
    showToast('✅ Bonifico SEPA eseguito! Fattura saldata e registrata su Estratto Conto.');
    await loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
    if (btnEl) { btnEl.disabled = false; btnEl.textContent = '💸 Paga SEPA'; }
  } finally {
    __payBusy = false;
  }
};

window.issueCreditNote = async function (docId) {
  const motivo = prompt('Motivo della Nota di Credito (TD04):', 'Reso merce non conforme / abbuono');
  if (!motivo) return;
  try {
    const res = await api('create_credit_note', { documento_id: docId, motivo });
    showToast(`✅ Nota di Credito ${res.documento.numero_formattato} emessa via SDI!`);
    loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
};

// ---- TAB 2B: REGISTRATORE TELEMATICO CORRISPETTIVI ----
function renderRtTable() {
  const tb = document.getElementById('rt-tbody');
  const az = getActiveCompany();
  if (!az) {
    tb.innerHTML = '<tr><td colspan="7" style="color:var(--muted);">Seleziona un’azienda attiva.</td></tr>';
    return;
  }
  const rows = state.corrispettivi.filter((c) => c.azienda_id === az.id);
  if (!rows.length) {
    tb.innerHTML = '<tr><td colspan="7" style="color:var(--muted);">Nessun Documento Commerciale (B2C) emesso. Usa il registratore qui sopra!</td></tr>';
    return;
  }
  tb.innerHTML = rows.map((c) => `
    <tr>
      <td class="mono"><strong>${esc(c.numero_formattato)}</strong></td>
      <td>${esc(c.data_operazione)}</td>
      <td>${esc(c.descrizione)}</td>
      <td><span class="badge ${c.mezzo_incasso === 'CARTA_POS' ? 'b-info' : 'b-ok'}">${c.mezzo_incasso === 'CARTA_POS' ? '💳 POS' : '💵 Contanti'}</span></td>
      <td><strong>${eur(c.totale_lordo)}</strong></td>
      <td>Imp: ${eur(c.imponibile)} · IVA ${c.aliquota_iva}%: ${eur(c.iva)}</td>
      <td>
        ${c.trasmesso_ade ? `<span class="badge b-ok">✅ Trasmesso (${esc(c.chiusura_rt_id)})</span>` : '<span class="badge b-warn">⏳ In cassa (aperto)</span>'}
        <div style="margin-top:4px;"><button class="btn btn-outline btn-sm" onclick="openPushContaScuolaModal('RT','${c.id}','${esc(c.numero_formattato)}')">📤 ContaScuola</button></div>
      </td>
    </tr>
  `).join('');
}

// ---- TAB 2C: LIQUIDAZIONE IVA ----
function renderIvaSummary() {
  const grid = document.getElementById('iva-summary-grid');
  const az = getActiveCompany();
  if (!az) { grid.innerHTML = ''; return; }
  let ivaDebitoFatt = 0, ivaCreditoAcq = 0, ivaCorrisp = 0;
  state.documenti.forEach((d) => {
    if (d.stato_sdi === 'SCARTATA') return;
    const sign = d.tipo_doc === 'TD04' ? -1 : 1;
    if (d.emittente_id === az.id) ivaDebitoFatt += sign * (Number(d.iva_totale) || 0);
    if (d.destinatario_id === az.id) ivaCreditoAcq += sign * (Number(d.iva_totale) || 0);
  });
  state.corrispettivi.forEach((c) => {
    if (c.azienda_id === az.id) ivaCorrisp += Number(c.iva) || 0;
  });
  const saldo = ivaDebitoFatt + ivaCorrisp - ivaCreditoAcq;
  grid.innerHTML = `
    <div class="kpi-card"><div class="kpi-lbl">IVA a Debito (Fatture Emesse)</div><div class="kpi-val">${eur(ivaDebitoFatt)}</div></div>
    <div class="kpi-card"><div class="kpi-lbl">IVA a Debito (Corrispettivi RT)</div><div class="kpi-val">${eur(ivaCorrisp)}</div></div>
    <div class="kpi-card"><div class="kpi-lbl">IVA a Credito (Fatture Acquisto)</div><div class="kpi-val">${eur(ivaCreditoAcq)}</div></div>
    <div class="kpi-card" style="background:${saldo > 0 ? '#fef3c7' : '#dcfce7'};">
      <div class="kpi-lbl">${saldo >= 0 ? 'IVA da Versare (F24)' : 'Credito IVA a Riporto'}</div>
      <div class="kpi-val">${eur(Math.abs(saldo))}</div>
    </div>
  `;
}

// ---- TAB 3: BANCASCUOLA ----
function renderBankEc() {
  const tb = document.getElementById('bank-ec-tbody');
  const az = getActiveCompany();
  if (!az) { tb.innerHTML = ''; return; }
  const rows = state.movimenti.filter((m) => m.azienda_id === az.id);
  if (!rows.length) {
    tb.innerHTML = '<tr><td colspan="6" style="color:var(--muted);">Nessun movimento bancario.</td></tr>';
    return;
  }
  tb.innerHTML = rows.map((m) => `
    <tr>
      <td class="mono">${esc(m.data_valuta)}</td>
      <td><span class="badge b-gray">${esc(m.tipo_strumento)}</span></td>
      <td>
        <strong>${esc(m.controparte)}</strong>
        <div style="font-size:0.78rem;color:var(--muted);">${esc(m.causale)}</div>
        ${m.suggerimento_pd ? `<div class="pd-hint">📊 PD: ${esc(m.suggerimento_pd)}</div>` : ''}
        <div class="no-print" style="margin-top:5px;">
          <button class="btn btn-outline btn-sm" onclick="openPushContaScuolaModal('MOVIMENTO','${m.id}','${esc(m.tipo_strumento + ' ' + (m.documento_ref || ''))}')">📤 Invia in Coda ContaScuola</button>
        </div>
      </td>
      <td style="color:var(--err);font-weight:700;white-space:nowrap;">${m.segno === 'DARE' ? '- ' + eur(m.importo) : ''}</td>
      <td style="color:var(--ok);font-weight:700;white-space:nowrap;">${m.segno === 'AVERE' ? '+ ' + eur(m.importo) : ''}</td>
      <td style="font-weight:800;white-space:nowrap;">${eur(m.saldo_dopo)}</td>
    </tr>
  `).join('');
}

function renderBankSepaForm() {
  const az = getActiveCompany();
  const docSel = document.getElementById('sepa-doc');
  const benSel = document.getElementById('sepa-ben');
  const sddCred = document.getElementById('sdd-cred');
  if (!az) return;

  const openPassive = state.documenti.filter((d) => {
    if (d.destinatario_id !== az.id || d.stato_sdi !== 'CONSEGNATA' || d.tipo_doc !== 'TD01') return false;
    const hasRiba = state.strumenti.some(
      (s) => s.tipo === 'RIBA' && s.documento_id === d.id && ['IN_PORTAFOGLIO', 'ANTICIPATA_SBF', 'REGOLATA'].includes(s.stato)
    );
    return !hasRiba;
  });
  docSel.innerHTML = '<option value="">— Bonifico libero su IBAN —</option>' + openPassive
    .map((d) => `<option value="${d.id}" data-ben="${d.emittente_id}" data-imp="${d.totale_documento}" data-num="${esc(d.numero_formattato)}">${esc(d.numero_formattato)} · ${esc(d.emittente_nome)} (${eur(d.totale_documento)})</option>`)
    .join('');

  const others = state.aziende.filter((a) => a.id !== az.id);
  const opts = others.map((a) => `<option value="${a.id}">${esc(a.ragione_sociale)} — ${a.iban}</option>`).join('');
  benSel.innerHTML = opts || '<option value="">Nessun’altra azienda nella classe</option>';
  sddCred.innerHTML = opts || '<option value="">Nessun’altra azienda nella classe</option>';
}

function renderBankSdd() {
  const tb = document.getElementById('sdd-tbody');
  const az = getActiveCompany();
  if (!az) return;
  const rows = state.strumenti.filter((s) => s.tipo === 'SDD_MANDATO' && (s.creditore_id === az.id || s.debitore_id === az.id));
  if (!rows.length) {
    tb.innerHTML = '<tr><td colspan="7" style="color:var(--muted);">Nessun mandato SDD (ex RID) attivo per questa azienda.</td></tr>';
    return;
  }
  tb.innerHTML = rows.map((s) => `
    <tr>
      <td class="mono"><strong>${esc(s.riferimento)}</strong></td>
      <td>${esc(s.creditore_nome)}</td>
      <td>${esc(s.debitore_nome)}</td>
      <td><strong>${eur(s.importo)}</strong></td>
      <td>${esc(s.data_scadenza)}</td>
      <td><span class="badge b-ok">${esc(s.stato)}</span></td>
      <td><button class="btn btn-primary btn-sm" onclick="execSdd('${s.id}')">⚡ Esegui Addebito Ora</button></td>
    </tr>
  `).join('');
}

window.execSdd = async function (id) {
  try {
    await api('bank_execute_sdd', { strumento_id: id });
    showToast('✅ Addebito diretto SDD eseguito con successo!');
    loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
};

function renderBankRiba() {
  const tb = document.getElementById('riba-tbody');
  const az = getActiveCompany();
  if (!az) return;
  const rows = state.strumenti.filter((s) => s.tipo === 'RIBA' && (s.creditore_id === az.id || s.debitore_id === az.id));
  if (!rows.length) {
    tb.innerHTML = '<tr><td colspan="7" style="color:var(--muted);">Nessuna Ri.Ba. in portafoglio. Emetti un ordine con pagamento <strong>Ri.Ba. 30 o 60 gg</strong> nel Marketplace!</td></tr>';
    return;
  }
  tb.innerHTML = rows.map((s) => {
    const isCred = s.creditore_id === az.id;
    const isOpen = ['IN_PORTAFOGLIO', 'ANTICIPATA_SBF'].includes(s.stato);
    return `
      <tr>
        <td class="mono"><strong>${esc(s.riferimento)}</strong></td>
        <td>${esc(s.creditore_nome)}</td>
        <td>${esc(s.debitore_nome)}</td>
        <td><strong>${eur(s.importo)}</strong></td>
        <td>${esc(s.data_scadenza)}</td>
        <td>
          <span class="badge ${s.stato === 'REGOLATA' ? 'b-ok' : s.stato === 'INSOLUTA' ? 'b-err' : s.stato === 'ANTICIPATA_SBF' ? 'b-warn' : 'b-info'}">${esc(s.stato)}</span>
        </td>
        <td style="white-space:nowrap;">
          ${isCred && s.stato === 'IN_PORTAFOGLIO' ? `<button class="btn btn-warn btn-sm" onclick="ribaAction('${s.id}','anticipate_sbf')">💰 Anticipa SBF</button>` : ''}
          ${isOpen ? `<button class="btn btn-primary btn-sm" onclick="ribaAction('${s.id}','settle_riba',false)">✅ Regola Scadenza</button>` : ''}
          ${isOpen ? `<button class="btn btn-danger btn-sm" onclick="ribaAction('${s.id}','settle_riba',true)">🚨 Simula Insoluto</button>` : ''}
        </td>
      </tr>
    `;
  }).join('');
}

window.ribaAction = async function (id, op, forceInsoluto = false) {
  try {
    const data = await api('bank_riba_action', { strumento_id: id, riba_op: op, force_insoluto: forceInsoluto });
    if (op === 'anticipate_sbf') {
      showToast(`💰 Anticipo Ri.Ba. SBF accreditato! (Comm. € ${data.commissioni.toFixed(2)} + Int. € ${data.interessi.toFixed(2)})`);
    } else if (data.esito === 'INSOLUTA') {
      showToast('🚨 Ri.Ba. INSOLUTA! Riaddebito + € 8,50 spese bancarie registrate.');
    } else {
      showToast('✅ Ri.Ba. regolata a buon fine!');
    }
    loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
};

// ---- TAB 4: CONSOLE DOCENTE ----
function renderTeacherConsole() {
  const kpis = document.getElementById('doc-kpis');
  const tb = document.getElementById('doc-companies-tbody');
  const totSaldo = state.aziende.reduce((s, a) => s + (Number(a.saldo_disponibile) || 0), 0);
  const totFatt = state.documenti.filter((d) => d.stato_sdi !== 'SCARTATA' && d.tipo_doc === 'TD01').reduce((s, d) => s + (Number(d.totale_documento) || 0), 0);
  const totCorr = state.corrispettivi.reduce((s, c) => s + (Number(c.totale_lordo) || 0), 0);

  kpis.innerHTML = `
    <div class="kpi-card"><div class="kpi-lbl">Aziende &amp; Conti Attivi</div><div class="kpi-val">${state.aziende.length}</div></div>
    <div class="kpi-card"><div class="kpi-lbl">Volume Fatture SDI B2B</div><div class="kpi-val">${eur(totFatt)}</div></div>
    <div class="kpi-card"><div class="kpi-lbl">Volume Corrispettivi RT</div><div class="kpi-val">${eur(totCorr)}</div></div>
    <div class="kpi-card"><div class="kpi-lbl">Liquidità Totale BancaScuola</div><div class="kpi-val">${eur(totSaldo)}</div></div>
  `;

  if (!state.aziende.length) {
    tb.innerHTML = '<tr><td colspan="7" style="color:var(--muted);">Nessuna azienda nella classe. Clicca <strong>🌱 Crea 4 Aziende Demo Salento + UE</strong>!</td></tr>';
    return;
  }
  tb.innerHTML = state.aziende.map((a) => `
    <tr>
      <td><strong>${esc(a.ragione_sociale)}</strong><div style="font-size:0.74rem;color:var(--muted);">${esc(a.settore)} · ${esc(a.paese)}</div></td>
      <td class="mono">${esc(a.codice_studente)}</td>
      <td class="mono">${esc(a.p_iva)}<br/>SDI: <strong>${esc(a.codice_sdi)}</strong></td>
      <td class="mono">${esc(a.iban)}</td>
      <td><strong>${eur(a.saldo_disponibile)}</strong></td>
      <td>${eur(a.fido_sbf_usato)} / ${eur(a.fido_sbf)}</td>
      <td><button class="btn btn-outline btn-sm" onclick="teacherTopUp('${a.id}')">+ € 5.000</button></td>
    </tr>
  `).join('');
}

window.teacherTopUp = async function (azId) {
  try {
    await api('teacher_adjust_balance', {
      azienda_id: azId,
      delta_saldo: 5000,
      teacher_pin: document.getElementById('doc-pin').value
    });
    showToast('✅ Finanziamento / rettifica +€ 5.000 registrato sul c/c!');
    loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
};

// ---- EVENT LISTENERS ----
document.querySelectorAll('.lang-btn').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.lang-btn').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    state.lang = b.dataset.lang;
    applyI18n();
  });
});

function activateMainTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((x) => x.classList.toggle('active', x.dataset.tab === tabName));
  ['market', 'sdi', 'bank', 'teacher', 'agent'].forEach((t) => {
    const el = document.getElementById('tab-' + t);
    if (el) el.classList.toggle('hidden', t !== tabName);
  });
}

document.querySelectorAll('.tab-btn').forEach((b) => {
  b.addEventListener('click', () => activateMainTab(b.dataset.tab));
});

document.querySelectorAll('[data-sub]').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-sub]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    ['sdi-fatture', 'sdi-rt', 'sdi-iva'].forEach((s) => {
      document.getElementById('sub-' + s).classList.toggle('hidden', s !== b.dataset.sub);
    });
  });
});

document.querySelectorAll('[data-bsub]').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-bsub]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    ['bank-ec', 'bank-sepa', 'bank-sdd', 'bank-riba'].forEach((s) => {
      document.getElementById('bsub-' + s).classList.toggle('hidden', s !== b.dataset.bsub);
    });
  });
});

document.getElementById('btn-load-class').addEventListener('click', loadWorkspace);
document.getElementById('btn-refresh').addEventListener('click', loadWorkspace);
document.getElementById('sel-azienda').addEventListener('change', (e) => {
  state.activeAziendaId = e.target.value;
  localStorage.setItem('sim_azienda_id', state.activeAziendaId);
  renderAll();
});

document.getElementById('btn-open-new-company').addEventListener('click', () => {
  openModal(`
    <h2 style="margin:0 0 8px;">🏢 Registra Nuova Azienda &amp; Conto BancaScuola</h2>
    <p class="card-sub" style="margin-bottom:12px;">Genera automaticamente P.IVA didattica, Codice Destinatario SDI (7 cifre) e IBAN BancaScuola.</p>
    <div class="field"><label>Ragione Sociale</label><input id="nc-nome" type="text" placeholder="Es. Masseria Ulivi del Salento S.r.l." /></div>
    <div class="grid-3">
      <div class="field">
        <label>Settore</label>
        <select id="nc-sett">
          <option value="AGRICOLA">🌾 Azienda Agricola (Agri-Hub)</option>
          <option value="HOTEL">🏨 Hotel / Agriturismo (PMS)</option>
          <option value="COMMERCIALE">🏪 Impresa Commerciale (AFM)</option>
          <option value="PARTNER_UE">🇪🇺 Partner Europeo Erasmus</option>
        </select>
      </div>
      <div class="field">
        <label>Paese</label>
        <select id="nc-paese">
          <option value="IT">🇮🇹 Italia (IT)</option>
          <option value="ES">🇪🇸 Spagna (ES)</option>
          <option value="PT">🇵🇹 Portogallo (PT)</option>
          <option value="IE">🇮🇪 Irlanda (IE)</option>
          <option value="MT">🇲🇹 Malta (MT)</option>
          <option value="FI">🇫🇮 Finlandia (FI)</option>
          <option value="LT">🇱🇹 Lituania (LT)</option>
          <option value="GR">🇬🇷 Grecia (GR)</option>
        </select>
      </div>
      <div class="field"><label>Saldo Iniziale c/c (€)</label><input id="nc-saldo" type="number" value="20000" min="0" /></div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
      <button class="btn btn-outline" onclick="closeModal()">Annulla</button>
      <button class="btn btn-primary" id="btn-create-company-go">🚀 Crea Azienda &amp; Apri c/c</button>
    </div>
  `);
  document.getElementById('btn-create-company-go').addEventListener('click', async () => {
    try {
      const data = await api('create_company', {
        ragione_sociale: document.getElementById('nc-nome').value,
        settore: document.getElementById('nc-sett').value,
        paese: document.getElementById('nc-paese').value,
        saldo_iniziale: Number(document.getElementById('nc-saldo').value) || 20000
      });
      state.activeAziendaId = data.azienda.id;
      closeModal();
      showToast(`✅ ${data.azienda.ragione_sociale} creata (SDI ${data.azienda.codice_sdi})!`);
      loadWorkspace();
    } catch (err) {
      showToast('❌ ' + err.message);
    }
  });
});

document.getElementById('btn-toggle-add-prod').addEventListener('click', () => {
  document.getElementById('add-prod-box').classList.toggle('hidden');
});

document.getElementById('btn-save-prod').addEventListener('click', async () => {
  const az = getActiveCompany();
  if (!az) return showToast('Seleziona prima un’azienda attiva.');
  try {
    await api('add_product', {
      azienda_id: az.id,
      titolo: document.getElementById('p-titolo').value,
      categoria: document.getElementById('p-cat').value,
      prezzo_netto: Number(document.getElementById('p-prezzo').value),
      aliquota_iva: Number(document.getElementById('p-iva').value)
    });
    document.getElementById('p-titolo').value = '';
    document.getElementById('p-prezzo').value = '';
    document.getElementById('add-prod-box').classList.add('hidden');
    showToast('✅ Prodotto pubblicato nel Marketplace!');
    loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
});

document.getElementById('btn-emit-corr').addEventListener('click', async () => {
  const az = getActiveCompany();
  if (!az) return showToast('Seleziona prima un’azienda attiva.');
  try {
    const res = await api('emit_corrispettivo', {
      azienda_id: az.id,
      descrizione: document.getElementById('rt-desc').value || 'Vendita al dettaglio B2C',
      totale_lordo: Number(document.getElementById('rt-lordo').value),
      aliquota_iva: Number(document.getElementById('rt-iva').value),
      mezzo_incasso: document.getElementById('rt-mezzo').value
    });
    document.getElementById('rt-lordo').value = '';
    showToast(`🧾 Documento Commerciale ${res.corrispettivo.numero_formattato} emesso!`);
    loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
});

document.getElementById('btn-close-rt').addEventListener('click', async () => {
  const az = getActiveCompany();
  if (!az) return;
  try {
    const res = await api('close_daily_rt', { azienda_id: az.id });
    const box = document.getElementById('rt-last-pd');
    box.innerHTML = `✅ <strong>Chiusura ${esc(res.chiusura_rt_id)} trasmessa!</strong> (${res.count} documenti · Contanti ${eur(res.tot_contanti)} · POS ${eur(res.tot_pos)} · Comm. POS ${eur(res.tot_commissioni_pos)})<br/><strong>📊 Scrittura Partita Doppia ContaScuola:</strong> <span class="mono">${esc(res.suggerimento_pd)}</span>`;
    box.classList.remove('hidden');
    showToast(`🌙 Chiusura ${res.chiusura_rt_id} completata!`);
    loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
});

document.getElementById('sepa-doc').addEventListener('change', (e) => {
  const opt = e.target.selectedOptions[0];
  if (opt && opt.value) {
    document.getElementById('sepa-ben').value = opt.dataset.ben;
    document.getElementById('sepa-imp').value = opt.dataset.imp;
    document.getElementById('sepa-caus').value = `Saldo fattura ${opt.dataset.num}`;
  }
});

document.getElementById('btn-send-sepa').addEventListener('click', async () => {
  if (__payBusy) return;
  const az = getActiveCompany();
  if (!az) return;
  const btn = document.getElementById('btn-send-sepa');
  __payBusy = true;
  btn.disabled = true;
  btn.textContent = '⏳ Invio bonifico...';
  try {
    await api('bank_bonifico', {
      ordinante_id: az.id,
      documento_id: document.getElementById('sepa-doc').value || null,
      beneficiario_id: document.getElementById('sepa-ben').value,
      importo: Number(document.getElementById('sepa-imp').value),
      causale: document.getElementById('sepa-caus').value
    });
    document.getElementById('sepa-doc').value = '';
    document.getElementById('sepa-imp').value = '';
    document.getElementById('sepa-caus').value = '';
    showToast('✅ Bonifico SEPA eseguito!');
    await loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  } finally {
    __payBusy = false;
    btn.disabled = false;
    btn.textContent = '💸 Invia Bonifico SEPA';
  }
});

document.getElementById('btn-cash-dep').addEventListener('click', async () => {
  const az = getActiveCompany();
  if (!az) return;
  try {
    await api('bank_cash_deposit', {
      azienda_id: az.id,
      importo: Number(document.getElementById('cash-imp').value),
      causale: document.getElementById('cash-caus').value
    });
    document.getElementById('cash-imp').value = '';
    showToast('🏦 Versamento contanti accreditato sul conto!');
    loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
});

document.getElementById('btn-add-sdd').addEventListener('click', async () => {
  const az = getActiveCompany();
  if (!az) return;
  try {
    await api('bank_create_sdd', {
      debitore_id: az.id,
      creditore_id: document.getElementById('sdd-cred').value,
      riferimento: document.getElementById('sdd-rif').value || 'Mandato SDD Fornitura',
      importo: Number(document.getElementById('sdd-imp').value)
    });
    document.getElementById('sdd-imp').value = '';
    showToast('🔁 Mandato SDD (ex RID) attivato!');
    loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
});

document.getElementById('btn-seed-demo').addEventListener('click', async () => {
  try {
    const res = await api('teacher_seed_demo', { teacher_pin: document.getElementById('doc-pin').value });
    showToast(res.message || `🌱 Create ${res.created} aziende demo Salento + Partner UE!`);
    loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
});

document.getElementById('btn-adv-30').addEventListener('click', async () => {
  try {
    const res = await api('teacher_advance_30_days', { teacher_pin: document.getElementById('doc-pin').value });
    showToast(`⏩ +30gg: ${res.sdd_eseguiti} SDD · ${res.riba_regolate} Ri.Ba. regolate · ${res.riba_insolute} insolute!`);
    loadWorkspace();
  } catch (err) {
    showToast('❌ ' + err.message);
  }
});

// ============================================================================
// AGENTE IA: MARKET INTELLIGENCE & BUSINESS PLANNER (HUMAN-IN-THE-LOOP)
// ============================================================================
const fmtEur = eur;
let lastAgentReport = null;

async function runBusinessPlannerAgent() {
  const btn = document.getElementById('btn-run-agent');
  const st = document.getElementById('agent-status');
  const cls = (document.getElementById('inp-classe').value || state.codiceClasse || 'SALENTO40').trim().toUpperCase();
  const focus = document.getElementById('ag-focus').value || 'all';
  const budget = Number(document.getElementById('ag-budget').value) || 25000;
  const note = (document.getElementById('ag-note').value || '').trim();

  btn.disabled = true;
  btn.textContent = '⏳ Analisi mercato live...';
  st.className = 'banner banner-warn';
  st.textContent = `🤖 L'Agente IA sta leggendo le aziende, i listini, le fatture SDI e i corrispettivi reali della classe ${cls} per individuare i vuoti di mercato...`;
  st.classList.remove('hidden');

  try {
    const res = await fetch('/api/agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codice_classe: cls, focus, budget, note_studente: note })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Errore Agente IA');
    lastAgentReport = data;
    renderAgentReport(data);
    st.className = 'banner banner-ok';
    st.innerHTML = `✅ <strong>Analisi completata su ${esc(cls)}</strong> (${esc(data.engine || 'AI')}) · ${esc(data.sintesi_mercato)}`;
  } catch (err) {
    st.className = 'banner banner-err';
    st.textContent = '❌ ' + err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = '🚀 Analizza Mercato & Genera 3 Idee';
  }
}

function renderAgentReport(data) {
  const s = data.stats || {};
  const radar = document.getElementById('agent-radar');
  radar.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
      <strong style="color:#1e3a8a;">📡 Radar Microsistema Economico — Classe ${esc(data.codice_classe)}</strong>
      <span class="badge b-ok">${s.tot_aziende || 0} Aziende · ${s.tot_prodotti || 0} Prodotti · ${s.tot_fatture_sdi || 0} Fatture SDI</span>
    </div>
    <div class="grid-4" style="margin-bottom:10px;">
      <div style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:9px;text-align:center;">
        <div style="font-size:0.75rem;color:var(--muted);">Aziende per Settore</div>
        <div style="font-size:0.84rem;font-weight:800;margin-top:3px;">🌾 ${s.settori?.AGRICOLA || 0} · 🏨 ${s.settori?.HOTEL || 0} · 🏪 ${s.settori?.COMMERCIALE || 0} · 🇪🇺 ${s.settori?.PARTNER_UE || 0}</div>
      </div>
      <div style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:9px;text-align:center;">
        <div style="font-size:0.75rem;color:var(--muted);">Fatturato B2B (SDI)</div>
        <div style="font-size:0.95rem;font-weight:800;color:#15803d;margin-top:3px;">${fmtEur(s.fatturato_sdi_netto || 0)}</div>
      </div>
      <div style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:9px;text-align:center;">
        <div style="font-size:0.75rem;color:var(--muted);">Corrispettivi B2C (RT)</div>
        <div style="font-size:0.95rem;font-weight:800;color:#1d4ed8;margin-top:3px;">${fmtEur(s.corrispettivi_b2c_netto || 0)}</div>
      </div>
      <div style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:9px;text-align:center;">
        <div style="font-size:0.75rem;color:var(--muted);">Ordine Medio SDI</div>
        <div style="font-size:0.95rem;font-weight:800;color:#b45309;margin-top:3px;">${fmtEur(s.ordine_medio_sdi || 0)}</div>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;font-size:0.82rem;">
      <div style="background:#fffbeb;border:1px solid #fcd34d;border-radius:10px;padding:9px 11px;">
        <strong style="color:#92400e;">🎯 Vuoti di Mercato rilevati (Market Gaps):</strong>
        <ul style="margin:5px 0 0;padding-left:18px;">${(s.market_gaps || []).map((g) => `<li>${esc(g)}</li>`).join('')}</ul>
      </div>
      <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:9px 11px;">
        <strong style="color:#166534;">🌿 Cultivar Storiche Agri-Hub ancora valorizzabili:</strong>
        <ul style="margin:5px 0 0;padding-left:18px;">${(s.cultivar_libere || []).map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      </div>
    </div>
  `;

  const resEl = document.getElementById('agent-results');
  resEl.innerHTML = (data.idee || []).map((idea, idx) => `
    <div class="card" style="border:1.5px solid #c7d2fe;margin-bottom:14px;background:#ffffff;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <div>
          <span class="badge b-ok">PROPOSTA #${idx + 1} · ${esc(idea.settore)} (${esc(idea.paese)})</span>
          <span class="badge b-warn">${esc(idea.forma_giuridica)} · Capitale ${fmtEur(idea.capitale_suggerito)}</span>
          <h3 style="margin:6px 0 2px;color:#1e3a8a;">${esc(idea.titolo)}</h3>
          <div style="font-size:0.86rem;font-weight:700;color:#0f766e;">🏢 ${esc(idea.ragione_sociale)}</div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" style="background:#4f46e5;" onclick="openAdoptIdeaModal(${idx})">✨ Adotta &amp; Crea su SimulaMarket</button>
          <button class="btn btn-outline btn-sm" onclick="downloadBusinessPlanDoc(${idx})">📄 Scarica Business Plan (.doc)</button>
          <a href="https://contascuola-app.vercel.app/lab_atto_dividendi.html" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🏛️ Atto Costitutivo ↗</a>
        </div>
      </div>

      <p style="background:#eef2ff;border-radius:9px;padding:9px 11px;font-size:0.85rem;margin:0 0 10px;color:#312e81;">
        <strong>💡 Perché vince nel mercato della tua classe:</strong> ${esc(idea.perche_vince)}
      </p>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;font-size:0.82rem;margin-bottom:10px;">
        <div style="background:var(--soft);border:1px solid var(--border);border-radius:10px;padding:10px;">
          <strong style="color:#1e3a8a;">🧩 Mini Business Model Canvas</strong>
          <div style="margin-top:5px;"><strong>Target:</strong> ${esc(idea.canvas.target)}</div>
          <div><strong>Valore:</strong> ${esc(idea.canvas.valore)}</div>
          <div><strong>Canali:</strong> ${esc(idea.canvas.canali)}</div>
          <div><strong>Ricavi:</strong> ${esc(idea.canvas.ricavi)}</div>
        </div>
        <div style="background:var(--soft);border:1px solid var(--border);border-radius:10px;padding:10px;">
          <strong style="color:#0f766e;">⚖️ Analisi SWOT</strong>
          <div style="margin-top:5px;"><strong>S (Forza):</strong> ${esc(idea.swot.s)}</div>
          <div><strong>W (Debolezza):</strong> ${esc(idea.swot.w)}</div>
          <div><strong>O (Opportunità):</strong> ${esc(idea.swot.o)}</div>
          <div><strong>T (Minacce):</strong> ${esc(idea.swot.t)}</div>
        </div>
        <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:10px;">
          <strong style="color:#166534;">📐 Stima Break-Even Point (BEP)</strong>
          <div style="margin-top:5px;">Costi Fissi annui: <strong>${fmtEur(idea.bep.costi_fissi_annui)}</strong></div>
          <div>Prezzo medio: <strong>${fmtEur(idea.bep.prezzo_medio)}</strong> · Costo var.: <strong>${fmtEur(idea.bep.costo_variabile)}</strong></div>
          <div>Margine Contribuzione: <strong>${fmtEur(idea.bep.margine_contribuzione)} / unità</strong></div>
          <div style="margin-top:4px;color:#14532d;font-weight:800;">🎯 Pareggio: ${Number(idea.bep.qta_pareggio).toLocaleString('it-IT')} unità (${fmtEur(idea.bep.fatturato_pareggio)})</div>
        </div>
      </div>

      <div style="background:#f8fafc;border:1px dashed var(--border);border-radius:9px;padding:8px 11px;font-size:0.82rem;">
        <strong>📦 Prodotti/Servizi pronti da pubblicare (aliquote IVA D.P.R. 633/1972):</strong>
        ${(idea.prodotti_pronti || []).map((p) => `<span class="meta-pill" style="display:inline-block;margin:4px 6px 0 0;background:#fff;border:1px solid #cbd5e1;color:#0f172a;">${esc(p.titolo)} — <strong>${fmtEur(p.prezzo_netto)}</strong> + IVA <strong>${p.aliquota_iva}%</strong> / ${esc(p.unita_misura)}</span>`).join('')}
      </div>
    </div>
  `).join('');
}

window.openAdoptIdeaModal = function openAdoptIdeaModal(idx) {
  const idea = lastAgentReport?.idee?.[idx];
  if (!idea) return;
  const p1 = idea.prodotti_pronti?.[0] || { titolo: 'Prodotto 1', categoria: 'AGROALIMENTARE', prezzo_netto: 25, aliquota_iva: 4, unita_misura: 'pz' };
  const p2 = idea.prodotti_pronti?.[1] || { titolo: 'Prodotto 2', categoria: 'AGROALIMENTARE', prezzo_netto: 40, aliquota_iva: 10, unita_misura: 'pz' };
  openModal(`
    <h2 style="margin:0 0 6px;">✨ Approva &amp; Crea Azienda da Business Idea (Human-in-the-Loop)</h2>
    <p class="card-sub" style="margin-bottom:10px;">L'Agente IA ha precompilato i dati: controlla, personalizza se vuoi la ragione sociale, il capitale e i 2 prodotti con relative aliquote IVA di legge, poi conferma!</p>
    <div class="field"><label>Ragione Sociale</label><input id="ad-nome" type="text" value="${esc(idea.ragione_sociale)}" /></div>
    <div class="grid-3">
      <div class="field">
        <label>Settore</label>
        <select id="ad-sett">
          <option value="AGRICOLA" ${idea.settore === 'AGRICOLA' ? 'selected' : ''}>🌾 Azienda Agricola</option>
          <option value="HOTEL" ${idea.settore === 'HOTEL' ? 'selected' : ''}>🏨 Hotel / Agriturismo</option>
          <option value="COMMERCIALE" ${idea.settore === 'COMMERCIALE' ? 'selected' : ''}>🏪 Commerciale / Servizi</option>
          <option value="PARTNER_UE" ${idea.settore === 'PARTNER_UE' ? 'selected' : ''}>🇪🇺 Partner UE Erasmus</option>
        </select>
      </div>
      <div class="field"><label>Paese (2 lettere)</label><input id="ad-paese" type="text" maxlength="2" value="${esc(idea.paese || 'IT')}" /></div>
      <div class="field"><label>Capitale / Saldo Iniziale (€)</label><input id="ad-saldo" type="number" min="1000" value="${idea.capitale_suggerito || 25000}" /></div>
    </div>
    <div style="background:var(--soft);border:1px solid var(--border);border-radius:10px;padding:10px;margin:8px 0;">
      <strong style="font-size:0.84rem;">📦 Primi 2 Prodotti da pubblicare nel Marketplace:</strong>
      <div class="grid-3" style="margin-top:6px;">
        <div class="field" style="margin:0;"><label>Prodotto 1</label><input id="ad-p1-t" type="text" value="${esc(p1.titolo)}" /></div>
        <div class="field" style="margin:0;"><label>Prezzo Netto (€)</label><input id="ad-p1-p" type="number" step="0.01" value="${p1.prezzo_netto}" /></div>
        <div class="field" style="margin:0;"><label>IVA % (Legge)</label><input id="ad-p1-i" type="number" value="${p1.aliquota_iva}" /></div>
      </div>
      <div class="grid-3" style="margin-top:6px;">
        <div class="field" style="margin:0;"><label>Prodotto 2</label><input id="ad-p2-t" type="text" value="${esc(p2.titolo)}" /></div>
        <div class="field" style="margin:0;"><label>Prezzo Netto (€)</label><input id="ad-p2-p" type="number" step="0.01" value="${p2.prezzo_netto}" /></div>
        <div class="field" style="margin:0;"><label>IVA % (Legge)</label><input id="ad-p2-i" type="number" value="${p2.aliquota_iva}" /></div>
      </div>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
      <button class="btn btn-outline" onclick="closeModal()">Annulla</button>
      <button class="btn btn-primary" id="btn-adopt-confirm">✅ Approva, Crea Azienda &amp; Pubblica Listino</button>
    </div>
  `);
  document.getElementById('btn-adopt-confirm').addEventListener('click', async () => {
    const b = document.getElementById('btn-adopt-confirm');
    b.disabled = true; b.textContent = '⏳ Creazione su Supabase...';
    try {
      const created = await api('create_company', {
        ragione_sociale: document.getElementById('ad-nome').value,
        settore: document.getElementById('ad-sett').value,
        paese: (document.getElementById('ad-paese').value || 'IT').toUpperCase(),
        saldo_iniziale: Number(document.getElementById('ad-saldo').value) || 25000
      });
      const azId = created.azienda.id;
      const items = [
        { titolo: document.getElementById('ad-p1-t').value, prezzo: Number(document.getElementById('ad-p1-p').value), iva: Number(document.getElementById('ad-p1-i').value), cat: p1.categoria, um: p1.unita_misura },
        { titolo: document.getElementById('ad-p2-t').value, prezzo: Number(document.getElementById('ad-p2-p').value), iva: Number(document.getElementById('ad-p2-i').value), cat: p2.categoria, um: p2.unita_misura }
      ];
      for (const it of items) {
        if (it.titolo && it.prezzo > 0) {
          await api('add_product', {
            azienda_id: azId,
            titolo: it.titolo,
            categoria: it.cat || 'AGROALIMENTARE',
            prezzo_netto: it.prezzo,
            aliquota_iva: [0, 4, 10, 22].includes(it.iva) ? it.iva : 10,
            unita_misura: it.um || 'pz'
          });
        }
      }
      state.activeAziendaId = azId;
      closeModal();
      showToast(`🚀 ${created.azienda.ragione_sociale} creata con 2 prodotti nel Marketplace (SDI ${created.azienda.codice_sdi})!`);
      await loadWorkspace();
      activateMainTab('market');
    } catch (err) {
      showToast('❌ ' + err.message);
      b.disabled = false; b.textContent = '✅ Approva, Crea Azienda & Pubblica Listino';
    }
  });
};

window.downloadBusinessPlanDoc = function downloadBusinessPlanDoc(idx) {
  const idea = lastAgentReport?.idee?.[idx];
  if (!idea) return;
  const s = lastAgentReport.stats || {};
  const today = new Date().toLocaleDateString('it-IT');
  const safe = String(idea.ragione_sociale || 'BusinessPlan').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 45);
  const html = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="it"><head><meta charset="UTF-8" /><style>body{font-family:Georgia,serif;color:#111827;line-height:1.55;margin:24px;}h1{color:#1e3a8a;border-bottom:2px solid #1e3a8a;padding-bottom:6px;}h2{color:#0f766e;margin-top:16px;}table{width:100%;border-collapse:collapse;margin:8px 0;}th,td{border:1px solid #333;padding:6px 9px;text-align:left;}th{background:#e2e8f0;}</style></head><body>
    <h1>BUSINESS PLAN SIMULATO — ${esc(idea.ragione_sociale)}</h1>
    <p><strong>Classe:</strong> ${esc(lastAgentReport.codice_classe)} · <strong>Team/Studente:</strong> ${esc(state.codiceStudente)} · <strong>Data:</strong> ${today}<br/>
    <strong>Idea Imprenditoriale:</strong> ${esc(idea.titolo)} · <strong>Forma Giuridica:</strong> ${esc(idea.forma_giuridica)} · <strong>Capitale Iniziale:</strong> ${fmtEur(idea.capitale_suggerito)}</p>
    <h2>1. Analisi di Mercato (Dati Reali Salento SimulaMarket)</h2>
    <p>${esc(lastAgentReport.sintesi_mercato)}<br/><strong>Perché questa idea è vincente:</strong> ${esc(idea.perche_vince)}</p>
    <ul>${(s.market_gaps || []).map((g) => `<li>${esc(g)}</li>`).join('')}</ul>
    <h2>2. Mini Business Model Canvas</h2>
    <table><tr><th>Segmenti Clientela</th><td>${esc(idea.canvas.target)}</td></tr><tr><th>Proposta di Valore</th><td>${esc(idea.canvas.valore)}</td></tr><tr><th>Canali</th><td>${esc(idea.canvas.canali)}</td></tr><tr><th>Flussi di Ricavo</th><td>${esc(idea.canvas.ricavi)}</td></tr></table>
    <h2>3. Analisi SWOT</h2>
    <table><tr><th>Punti di Forza (S)</th><td>${esc(idea.swot.s)}</td></tr><tr><th>Debolezze (W)</th><td>${esc(idea.swot.w)}</td></tr><tr><th>Opportunità (O)</th><td>${esc(idea.swot.o)}</td></tr><tr><th>Minacce (T)</th><td>${esc(idea.swot.t)}</td></tr></table>
    <h2>4. Break-Even Point (Punto di Pareggio)</h2>
    <p>Costi Fissi Annui: <strong>${fmtEur(idea.bep.costi_fissi_annui)}</strong> · Prezzo Medio Unitario: <strong>${fmtEur(idea.bep.prezzo_medio)}</strong> · Costo Variabile Unitario: <strong>${fmtEur(idea.bep.costo_variabile)}</strong> · Margine di Contribuzione: <strong>${fmtEur(idea.bep.margine_contribuzione)}</strong><br/>
    <strong>Quantità di Pareggio (BEP): ${idea.bep.qta_pareggio} unità · Fatturato di Pareggio: ${fmtEur(idea.bep.fatturato_pareggio)}</strong></p>
    <h2>5. Listino Iniziale (Aliquote IVA D.P.R. 633/1972)</h2>
    <table><thead><tr><th>Prodotto / Servizio</th><th>Categoria</th><th>Prezzo Netto</th><th>IVA %</th></tr></thead><tbody>${(idea.prodotti_pronti || []).map((p) => `<tr><td>${esc(p.titolo)}</td><td>${esc(p.categoria)}</td><td>${fmtEur(p.prezzo_netto)}</td><td>${p.aliquota_iva}%</td></tr>`).join('')}</tbody></table>
  </body></html>`;
  const blob = new Blob(['\ufeff' + html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `BusinessPlan_${safe}.doc`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
};

document.getElementById('btn-run-agent')?.addEventListener('click', runBusinessPlannerAgent);

// INIT
document.getElementById('inp-classe').value = state.codiceClasse;
document.getElementById('inp-studente').value = state.codiceStudente;
(async () => {
  const params = new URLSearchParams(window.location.search);
  const focusParam = params.get('focus');
  if (focusParam && document.getElementById('ag-focus')) {
    const valid = ['all', 'agrihub', 'turismo', 'servizi', 'export'];
    if (valid.includes(focusParam.toLowerCase())) document.getElementById('ag-focus').value = focusParam.toLowerCase();
  }
  const ok = await checkHealth();
  if (ok) await loadWorkspace();
  if (params.get('tab') === 'agent') {
    activateMainTab('agent');
    if (ok) runBusinessPlannerAgent();
  }
})();
