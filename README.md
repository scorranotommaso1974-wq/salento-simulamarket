# Salento SimulaMarket & BancaScuola

Portale didattico autonomo di **Mercato Virtuale B2B/B2C**, **Sistema di Interscambio SDI**, **Registratore Telematico Corrispettivi** e **Home Banking Parallelo (Bonifico SEPA, SDD ex RID, Carta/POS, Ri.Ba. 30/60 gg e Anticipo SBF)** progettato per:
- **I.T.E. "A. De Viti De Marco" — Casarano (LE)** (3ª Turismo, 4ª/5ª AFM)
- **Corso di preparazione Erasmus+ KA122-VET "S.A.L.E.N.T.O. 4.0"** & futuri partenariati **KA210**
- **Ecosistema integrato** con **Agri-Hub**, **HotelScuola PMS** e **ContaScuola**

## Caratteristiche chiave
1. **Numerazione Progressiva Rigorosa su Postgres (`UNIQUE`)**:
   - Fatture elettroniche B2B (`FT-2026/0001`), Note di Credito (`NC-2026/0001`), Documenti Commerciali B2C (`DC-2026/0001`) e Chiusure RT (`RT-2026/0001`) per singola azienda e anno solare.
2. **Sistema Pagamenti Parallelo (`BancaScuola`) sullo stesso DB**:
   - Ogni azienda riceve P.IVA didattica, Codice Destinatario SDI (7 caratteri), IBAN simulato e Fido SBF.
   - Supporta **Bonifico SEPA**, **Mandato SDD (ex RID)**, **Carta/POS (con commissione 1,2%)** e **Ri.Ba. 30/60 gg** (al Dopo Incasso o con **Anticipo SBF** + gestione insoluti).
   - Ogni movimento genera la **Traccia Partita Doppia** pronta per **ContaScuola**.
3. **Multilingua (IT / EN / ES)** + **Fatturazione Intracomunitaria UE (Art. 41 D.L. 331/93)** per scambi con partner europei.
4. **100% GDPR Privacy-by-Design**: solo Codice Classe e Codice Studente anonimo.

## Installazione rapida (5 minuti)
1. Apri il progetto Supabase di **Agri-Hub** → **SQL Editor** → incolla ed esegui `supabase_simulamarket.sql`.
2. Carica la cartella su un nuovo repository GitHub (es. `salento-simulamarket`) e importala su **Vercel**.
3. Su **Vercel → Settings → Environment Variables** imposta:
   - `SUPABASE_URL` = URL del progetto Supabase di Agri-Hub
   - `SUPABASE_SERVICE_ROLE_KEY` = chiave `service_role` del progetto Supabase di Agri-Hub *(oppure `SUPABASE_ANON_KEY`)*
   - `TEACHER_PIN` *(opzionale, predefinito `2026`)* = PIN Console Docente
4. Fai **Deploy** e clicca su **🎓 Docente → 🌱 Popola 4 Aziende Demo Salento + UE** per provare subito l'intero ciclo!
