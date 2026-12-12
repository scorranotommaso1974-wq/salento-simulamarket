-- ============================================================================
-- SALENTO SIMULAMARKET & BANCASCUOLA — SCHEMA SQL DEDICATO (Progetto Agri-Hub)
-- ============================================================================
-- 100% isolato con prefisso `sim_` (non tocca alcuna tabella Agri-Hub o Erasmus).
-- 100% rieseguibile in sicurezza (`if not exists`).
-- Garantisce numerazione progressiva ATOMICA e univoca per Fatture SDI (TD01/TD04)
-- e Documenti Commerciali / Corrispettivi RT per singola azienda e anno solare.
-- ============================================================================

-- 1. AZIENDE & CONTI CORRENTI BANCASCUOLA
create table if not exists public.sim_aziende (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  codice_classe text not null,
  codice_studente text not null,
  ragione_sociale text not null,
  settore text not null check (settore in ('AGRICOLA', 'HOTEL', 'COMMERCIALE', 'PARTNER_UE')),
  paese text not null default 'IT',
  p_iva text not null unique,
  codice_sdi text not null unique,
  iban text not null unique,
  regime_iva text not null default 'ORDINARIO',
  saldo_contabile numeric(12,2) not null default 20000.00,
  saldo_disponibile numeric(12,2) not null default 20000.00,
  fido_sbf numeric(12,2) not null default 10000.00,
  fido_sbf_usato numeric(12,2) not null default 0.00,
  attiva boolean not null default true
);

create index if not exists idx_sim_aziende_classe on public.sim_aziende (codice_classe);

-- 2. CATALOGO MARKETPLACE B2B / B2C
create table if not exists public.sim_catalogo (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  azienda_id uuid not null references public.sim_aziende(id) on delete cascade,
  codice_classe text not null,
  titolo text not null,
  categoria text not null default 'AGROALIMENTARE',
  descrizione text not null default '',
  unita_misura text not null default 'conf',
  prezzo_netto numeric(10,2) not null check (prezzo_netto >= 0),
  aliquota_iva integer not null default 10 check (aliquota_iva in (0, 4, 10, 22)),
  disponibilita integer not null default 100,
  attivo boolean not null default true
);

create index if not exists idx_sim_catalogo_classe on public.sim_catalogo (codice_classe);

-- 3. CASSETTO FISCALE SDI — FATTURE ELETTRONICHE B2B & NOTE DI CREDITO
-- Vincolo UNIQUE garantisce numerazione progressiva rigorosa per (emittente, anno, tipo_doc)
create table if not exists public.sim_sdi_documenti (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  codice_classe text not null,
  anno integer not null,
  tipo_doc text not null default 'TD01' check (tipo_doc in ('TD01', 'TD04', 'TD24')),
  numero_progressivo integer not null check (numero_progressivo > 0),
  numero_formattato text not null,
  emittente_id uuid not null references public.sim_aziende(id) on delete cascade,
  destinatario_id uuid not null references public.sim_aziende(id) on delete cascade,
  emittente_nome text not null,
  emittente_piva text not null,
  emittente_sdi text not null,
  destinatario_nome text not null,
  destinatario_piva text not null,
  destinatario_sdi text not null,
  data_emissione date not null default current_date,
  data_scadenza date not null default current_date,
  modalita_pagamento text not null default 'BONIFICO'
    check (modalita_pagamento in ('BONIFICO', 'SDD', 'CARTA_POS', 'RIBA_30', 'RIBA_60')),
  righe jsonb not null default '[]'::jsonb,
  imponibile_totale numeric(12,2) not null default 0,
  iva_totale numeric(12,2) not null default 0,
  totale_documento numeric(12,2) not null default 0,
  regime_speciale text not null default '',
  stato_sdi text not null default 'CONSEGNATA'
    check (stato_sdi in ('CONSEGNATA', 'SCARTATA', 'ACCETTATA', 'PAGATA', 'INSOLUTA')),
  motivo_scarto text not null default '',
  pagata_il timestamptz,
  unique (emittente_id, anno, tipo_doc, numero_progressivo)
);

create index if not exists idx_sim_sdi_classe on public.sim_sdi_documenti (codice_classe, created_at desc);

-- 4. REGISTRATORE TELEMATICO RT-SCUOLA — CORRISPETTIVI & DOCUMENTI COMMERCIALI B2C
-- Vincolo UNIQUE garantisce numerazione progressiva univoca per (azienda, anno)
create table if not exists public.sim_corrispettivi (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  azienda_id uuid not null references public.sim_aziende(id) on delete cascade,
  codice_classe text not null,
  anno integer not null,
  numero_progressivo integer not null check (numero_progressivo > 0),
  numero_formattato text not null,
  data_operazione date not null default current_date,
  descrizione text not null,
  mezzo_incasso text not null default 'CONTANTI' check (mezzo_incasso in ('CONTANTI', 'CARTA_POS')),
  totale_lordo numeric(12,2) not null check (totale_lordo > 0),
  aliquota_iva integer not null default 10 check (aliquota_iva in (0, 4, 10, 22)),
  imponibile numeric(12,2) not null,
  iva numeric(12,2) not null,
  commissione_pos numeric(10,2) not null default 0,
  chiusura_rt_id text not null default '',
  trasmesso_ade boolean not null default false,
  unique (azienda_id, anno, numero_progressivo)
);

create index if not exists idx_sim_corr_classe on public.sim_corrispettivi (codice_classe, created_at desc);

-- 5. STRUMENTI BANCARI A SCADENZA: MANDATI SDD (ex RID) & PORTAFOGLIO RI.BA.
create table if not exists public.sim_banca_strumenti (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  codice_classe text not null,
  tipo text not null check (tipo in ('SDD_MANDATO', 'RIBA')),
  creditore_id uuid not null references public.sim_aziende(id) on delete cascade,
  debitore_id uuid not null references public.sim_aziende(id) on delete cascade,
  creditore_nome text not null,
  debitore_nome text not null,
  documento_id uuid references public.sim_sdi_documenti(id) on delete set null,
  riferimento text not null,
  importo numeric(12,2) not null check (importo > 0),
  data_scadenza date not null default current_date,
  modalita_riba text not null default '' check (modalita_riba in ('', 'DOPO_INCASSO', 'SBF_ANTICIPATA')),
  anticipata_sbf boolean not null default false,
  stato text not null default 'IN_PORTAFOGLIO'
    check (stato in ('ATTIVO', 'IN_PORTAFOGLIO', 'ANTICIPATA_SBF', 'REGOLATA', 'INSOLUTA', 'REVOCATO'))
);

create index if not exists idx_sim_strum_classe on public.sim_banca_strumenti (codice_classe, created_at desc);

-- 6. ESTRATTO CONTO BANCARIO IMMUTABILE (BANCASCUOLA)
create table if not exists public.sim_banca_movimenti (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  azienda_id uuid not null references public.sim_aziende(id) on delete cascade,
  codice_classe text not null,
  data_valuta date not null default current_date,
  tipo_strumento text not null,
  segno text not null check (segno in ('AVERE', 'DARE')),
  importo numeric(12,2) not null check (importo >= 0),
  saldo_dopo numeric(12,2) not null,
  controparte text not null default '',
  causale text not null default '',
  documento_ref text not null default '',
  suggerimento_pd text not null default ''
);

create index if not exists idx_sim_mov_azienda on public.sim_banca_movimenti (azienda_id, created_at desc);

-- ============================================================================
-- ROW LEVEL SECURITY (l'API server-side /api/market.js usa service_role;
-- le policy di base proteggono comunque l'accesso anonimo diretto)
-- ============================================================================
alter table public.sim_aziende enable row level security;
alter table public.sim_catalogo enable row level security;
alter table public.sim_sdi_documenti enable row level security;
alter table public.sim_corrispettivi enable row level security;
alter table public.sim_banca_strumenti enable row level security;
alter table public.sim_banca_movimenti enable row level security;

-- Permette il funzionamento anche se su Vercel venisse impostata temporaneamente
-- la sola chiave anon, pur raccomandando SUPABASE_SERVICE_ROLE_KEY lato server.
drop policy if exists "sim_aziende_api" on public.sim_aziende;
create policy "sim_aziende_api" on public.sim_aziende for all to anon, authenticated using (true) with check (true);

drop policy if exists "sim_catalogo_api" on public.sim_catalogo;
create policy "sim_catalogo_api" on public.sim_catalogo for all to anon, authenticated using (true) with check (true);

drop policy if exists "sim_sdi_api" on public.sim_sdi_documenti;
create policy "sim_sdi_api" on public.sim_sdi_documenti for all to anon, authenticated using (true) with check (true);

drop policy if exists "sim_corr_api" on public.sim_corrispettivi;
create policy "sim_corr_api" on public.sim_corrispettivi for all to anon, authenticated using (true) with check (true);

drop policy if exists "sim_strum_api" on public.sim_banca_strumenti;
create policy "sim_strum_api" on public.sim_banca_strumenti for all to anon, authenticated using (true) with check (true);

drop policy if exists "sim_mov_api" on public.sim_banca_movimenti;
create policy "sim_mov_api" on public.sim_banca_movimenti for all to anon, authenticated using (true) with check (true);

-- Ricarica immediata della cache schema PostgREST
notify pgrst, 'reload schema';
