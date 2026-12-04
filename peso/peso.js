/* Mr. 9 Training · sezione Peso e calorie
 * Ingresso: window.Mr9Peso.mount(el) e unmount(). Rotta: #/peso
 * - Pesate: le inserisce Gabriele qui (una per giorno), salvate in localStorage "mr9.peso.misure"
 *   e nel repository dati privato in corpo/peso.json (formato mr9-peso-v1).
 * - Calorie e macro: stime giornaliere di Kate in nutrizionista/andamento.json (mr9-andamento-v1).
 * - Resoconto settimanale di Kate: nutrizionista/resoconti/<lunedì>.md, elencati in andamento.resoconti.
 * Nessun dato personale in questo file: tutto arriva dal repository privato.
 */
(function () {
  'use strict';

  var K = { misure: 'mr9.peso.misure', andamento: 'mr9.peso.andamento', resoconti: 'mr9.peso.resoconti', periodo: 'mr9.peso.periodo' };
  var P_PESO = 'corpo/peso.json', P_ANDAMENTO = 'nutrizionista/andamento.json';
  var GIORNI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
  var MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
  var PERIODI = [[14, '2 settimane'], [30, '1 mese'], [90, '3 mesi']];
  var st = { root: null, sel: null, aperto: null, caricato: false };

  /* ---------- utilità ---------- */
  function leggi(k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function scrivi(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function z(n) { return String(n).padStart(2, '0'); }
  function chiave(d) { return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
  function oggi() { return chiave(new Date()); }
  function dataDa(k) { return new Date(k + 'T12:00:00'); }
  function piu(k, n) { var d = dataDa(k); d.setDate(d.getDate() + n); return chiave(d); }
  function giorniTra(a, b) { return Math.round((dataDa(b) - dataDa(a)) / 864e5); }
  function etichetta(k, conGiorno) { var d = dataDa(k); return (conGiorno ? GIORNI[d.getDay()] + ' ' : '') + d.getDate() + ' ' + MESI[d.getMonth()]; }
  function kg(v) { return v == null ? '—' : v.toFixed(1).replace('.', ','); }
  function num(v) { return v == null ? '—' : Math.round(v).toLocaleString('it-IT'); }
  function segno(v, dec) { var s = (dec ? Math.abs(v).toFixed(dec).replace('.', ',') : Math.round(Math.abs(v)).toLocaleString('it-IT')); return (v > 0 ? '+' : v < 0 ? '−' : '±') + s; }
  function avvisa(m) { if (typeof window.toast === 'function') window.toast(m); }
  function D() { return window.Mr9Dati && window.Mr9Dati.collegato && window.Mr9Dati.collegato() ? window.Mr9Dati : null; }

  /* ---------- pesate ---------- */
  function misure() { return leggi(K.misure, []); }
  function valide() { return misure().filter(function (m) { return !m.cancellato && typeof m.kg === 'number'; }).sort(function (a, b) { return a.data < b.data ? -1 : 1; }); }
  // Unione per giorno: vince la voce registrata per ultima (anche una cancellazione).
  function unisci(a, b) {
    var per = {};
    a.concat(b).forEach(function (m) {
      if (!m || !m.data) return;
      var c = per[m.data];
      if (!c || String(m.registrato || '') > String(c.registrato || '')) per[m.data] = m;
    });
    return Object.keys(per).sort().map(function (k) { return per[k]; });
  }
  var timerInvio = null;
  function inviaPeso() {
    var d = D(); if (!d) return;
    clearTimeout(timerInvio);
    timerInvio = setTimeout(function () {
      Promise.resolve(d.leggi(P_PESO)).then(function (t) {
        var rem = []; try { rem = (JSON.parse(t || '{}').misure) || []; } catch (e) {}
        var tutte = unisci(rem, misure()); scrivi(K.misure, tutte);
        var corpo = { formato: 'mr9-peso-v1', aggiornato: new Date().toISOString(), misure: tutte };
        return d.scrivi(P_PESO, JSON.stringify(corpo, null, 1) + '\n', 'Peso aggiornato dall\'app');
      }).then(function () { ridisegna(); }).catch(function () { avvisa('Peso salvato sul telefono: lo invio appena c\'è connessione'); });
    }, 800);
  }
  function salvaPesata(data, valore) {
    var m = misure().filter(function (x) { return x.data !== data; });
    m.push({ data: data, kg: valore, registrato: new Date().toISOString() });
    scrivi(K.misure, unisci(m, [])); inviaPeso();
  }
  function cancellaPesata(data) {
    var m = misure().filter(function (x) { return x.data !== data; });
    m.push({ data: data, cancellato: true, registrato: new Date().toISOString() });
    scrivi(K.misure, unisci(m, [])); inviaPeso();
  }

  /* ---------- dati dal repository ---------- */
  function carica() {
    var d = D(); if (!d) return;
    Promise.resolve(d.leggi(P_PESO)).then(function (t) {
      if (!t) { if (valide().length) inviaPeso(); return; }
      var rem = (JSON.parse(t).misure) || [];
      var loc = misure(), tutte = unisci(rem, loc);
      scrivi(K.misure, tutte);
      if (JSON.stringify(unisci(rem, [])) !== JSON.stringify(tutte)) inviaPeso(); // ho pesate che il database non ha
      ridisegna();
    }).catch(function () {});
    Promise.resolve(d.leggi(P_ANDAMENTO)).then(function (t) {
      if (!t) return;
      var a = JSON.parse(t); if (!a || !a.giorni) return;
      scrivi(K.andamento, a); ridisegna();
      var r = (a.resoconti || []).slice().sort(function (x, y) { return x.settimana < y.settimana ? 1 : -1; })[0];
      if (r) caricaResoconto(r);
    }).catch(function () {});
  }
  function caricaResoconto(r) {
    var d = D(), cache = leggi(K.resoconti, {});
    if (!d || !r || !r.file) return;
    Promise.resolve(d.leggi(r.file)).then(function (t) {
      if (!t || cache[r.settimana] === t) return;
      cache[r.settimana] = t;
      var chiavi = Object.keys(cache).sort().reverse(); chiavi.slice(12).forEach(function (k) { delete cache[k]; }); // ultime 12 settimane
      scrivi(K.resoconti, cache); ridisegna();
    }).catch(function () {});
  }
  function andamento() { return leggi(K.andamento, null) || { giorni: {}, resoconti: [] }; }

  /* ---------- calcoli ---------- */
  function ultimaPesata() { var v = valide(); return v[v.length - 1] || null; }
  function pesataPrima(data, giorni) { // l'ultima pesata almeno "giorni" giorni prima di data
    var v = valide().filter(function (m) { return giorniTra(m.data, data) >= giorni; });
    return v[v.length - 1] || null;
  }
  function mediaKcal(fine, n) {
    var g = andamento().giorni, s = { kcal: 0, prot: 0, carb: 0, obi: 0, n: 0, nObi: 0 };
    for (var i = 0; i < n; i++) {
      var x = g[piu(fine, -i)]; if (!x || x.parziale || typeof x.kcal !== 'number') continue;
      s.kcal += x.kcal; s.prot += x.prot || 0; s.carb += x.carb || 0; s.n++;
      if (x.obiettivo_kcal) { s.obi += x.obiettivo_kcal; s.nObi++; }
    }
    if (!s.n) return null;
    return { kcal: s.kcal / s.n, prot: s.prot / s.n, carb: s.carb / s.n, obi: s.nObi ? s.obi / s.nObi : null, n: s.n };
  }
  function ultimoGiornoDati() {
    var ks = Object.keys(andamento().giorni).filter(function (k) { return !andamento().giorni[k].parziale; }).sort();
    return ks[ks.length - 1] || null;
  }

  /* ---------- vista ---------- */
  function vKpi() {
    var u = ultimaPesata(), html = '';
    var var7 = '', varTot = '';
    if (u) {
      var p = pesataPrima(u.data, 6), primo = valide()[0];
      if (p) { var dif = u.kg - p.kg, gg = giorniTra(p.data, u.data); var7 = segno(dif, 1) + ' kg in ' + gg + ' gg' + (gg > 8 ? ' · ' + segno(dif / gg * 7, 1) + ' kg/sett.' : ''); }
      if (primo && primo.data !== u.data) varTot = segno(u.kg - primo.kg, 1) + ' kg dal ' + etichetta(primo.data);
    }
    var fine = ultimoGiornoDati(), m = fine ? mediaKcal(fine, 7) : null;
    html += '<div class="ps-kpi">';
    html += '<div class="ps-k"><span>Ultimo peso</span><b>' + (u ? kg(u.kg) + '<small> kg</small>' : '—') + '</b><em>' + (u ? esc(etichetta(u.data, true)) + (giorniTra(u.data, oggi()) > 7 ? ' · <i class="ps-warn">pesati!</i>' : '') : 'nessuna pesata') + '</em></div>';
    html += '<div class="ps-k"><span>Andamento</span><b class="ps-sm">' + (var7 || '—') + '</b><em>' + esc(varTot || 'serve una seconda pesata') + '</em></div>';
    html += '<div class="ps-k"><span>Media kcal 7 gg</span><b>' + (m ? num(m.kcal) : '—') + '</b><em>' + (m && m.obi ? 'piano ≈ ' + num(m.obi) + ' (' + Math.round(m.kcal / m.obi * 100) + '%)' : 'in attesa di Kate') + '</em></div>';
    html += '<div class="ps-k"><span>Proteine 7 gg</span><b>' + (m ? num(m.prot) + '<small> g</small>' : '—') + '</b><em>' + (m && u ? (m.prot / u.kg).toFixed(1).replace('.', ',') + ' g/kg · carbo ' + num(m.carb) + ' g' : '') + '</em></div>';
    html += '</div>';
    if (fine) html += '<p class="small muted ps-c">Medie su ' + m.n + ' giorni con dati fino a ' + esc(etichetta(fine, true)) + '.</p>';
    return html;
  }

  function vForm() {
    var u = ultimaPesata();
    return '<div class="card ps-form">' +
      '<div class="ps-row"><label>Peso (kg)<input id="ps-kg" class="input" type="text" inputmode="decimal" placeholder="' + (u ? kg(u.kg) : '75,0') + '" autocomplete="off"></label>' +
      '<label>Giorno<input id="ps-data" class="input" type="date" value="' + oggi() + '" max="' + oggi() + '"></label></div>' +
      '<button class="btn primary" id="ps-salva">Salva la pesata</button>' +
      '<p class="small muted" style="margin:10px 0 0">Meglio sempre alla stessa ora: al mattino, a digiuno, dopo il bagno.</p></div>';
  }

  function vGrafico() {
    var n = leggi(K.periodo, 30), fine = oggi(), inizio = piu(fine, -(n - 1));
    var giorni = []; for (var i = 0; i < n; i++) giorni.push(piu(inizio, i));
    var g = andamento().giorni, pes = valide().filter(function (m) { return m.data >= inizio && m.data <= fine; });
    var prima = valide().filter(function (m) { return m.data < inizio; }).pop();
    var W = 340, L = 34, R = 8, H1 = 110, H2 = 130, GAP = 26, T = 12, cw = (W - L - R) / n;
    var cx = function (k) { return L + giorniTra(inizio, k) * cw + cw / 2; };
    var svg = '';
    // pannello peso
    var vals = pes.map(function (m) { return m.kg; }); if (prima) vals.push(prima.kg);
    if (vals.length) {
      var mn = Math.floor(Math.min.apply(null, vals) - 0.5), mx = Math.ceil(Math.max.apply(null, vals) + 0.5);
      var y1 = function (v) { return T + H1 - (v - mn) / (mx - mn) * H1; };
      var passo = mx - mn > 6 ? 2 : 1;
      for (var v = mn; v <= mx; v += passo) svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y1(v) + '" y2="' + y1(v) + '" class="ps-gr"/><text x="' + (L - 5) + '" y="' + (y1(v) + 3.5) + '" text-anchor="end">' + v + '</text>';
      var pts = pes.map(function (m) { return [cx(m.data), y1(m.kg), m]; });
      if (prima && pts.length) svg += '<line x1="' + L + '" y1="' + y1(prima.kg) + '" x2="' + pts[0][0] + '" y2="' + pts[0][1] + '" class="ps-lp" stroke-dasharray="3 4"/>';
      if (pts.length > 1) svg += '<polyline points="' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '" class="ps-lp"/>';
      pts.forEach(function (p, i) {
        svg += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4" class="ps-pt"/>';
        if (i === pts.length - 1 || pts.length <= 8) svg += '<text x="' + p[0] + '" y="' + (p[1] - 8) + '" text-anchor="middle" class="ps-tv">' + kg(p[2].kg) + '</text>';
      });
      if (!pts.length) svg += '<text x="' + (W / 2) + '" y="' + (T + H1 / 2) + '" text-anchor="middle">nessuna pesata in questo periodo (ultima ' + kg(prima.kg) + ' kg il ' + etichetta(prima.data) + ')</text>';
    } else svg += '<text x="' + (W / 2) + '" y="' + (T + H1 / 2) + '" text-anchor="middle">inserisci la prima pesata</text>';
    svg += '<text x="' + L + '" y="' + (T - 2) + '" class="ps-tt">kg</text>';
    // pannello calorie
    var t2 = T + H1 + GAP, ks = giorni.filter(function (k) { return g[k] && typeof g[k].kcal === 'number'; });
    var mx2 = 3000; ks.forEach(function (k) { mx2 = Math.max(mx2, g[k].kcal, g[k].obiettivo_kcal || 0); }); mx2 = Math.ceil(mx2 / 500) * 500;
    var y2 = function (v) { return t2 + H2 - v / mx2 * H2; };
    for (var q = 0; q <= mx2; q += 1000) svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y2(q) + '" y2="' + y2(q) + '" class="ps-gr"/><text x="' + (L - 5) + '" y="' + (y2(q) + 3.5) + '" text-anchor="end">' + (q ? q / 1000 + 'k' : '0') + '</text>';
    svg += '<text x="' + L + '" y="' + (t2 - 4) + '" class="ps-tt">kcal al giorno</text>';
    var media = [];
    giorni.forEach(function (k) {
      var x = g[k], x0 = L + giorniTra(inizio, k) * cw;
      if (x && typeof x.kcal === 'number') {
        var r = x.obiettivo_kcal ? x.kcal / x.obiettivo_kcal : 1;
        var cls = x.parziale ? 'ps-b ps-bp' : r < 0.8 ? 'ps-b ps-bl' : r > 1.1 ? 'ps-b ps-bh' : 'ps-b';
        svg += '<rect x="' + (x0 + cw * 0.15).toFixed(1) + '" y="' + y2(x.kcal).toFixed(1) + '" width="' + (cw * 0.7).toFixed(1) + '" height="' + (y2(0) - y2(x.kcal)).toFixed(1) + '" rx="1.5" class="' + cls + (st.sel === k ? ' ps-bs' : '') + '"/>';
        if (x.obiettivo_kcal) svg += '<line x1="' + x0.toFixed(1) + '" x2="' + (x0 + cw).toFixed(1) + '" y1="' + y2(x.obiettivo_kcal).toFixed(1) + '" y2="' + y2(x.obiettivo_kcal).toFixed(1) + '" class="ps-obi"/>';
      }
      var m7 = mediaKcal(k, 7); if (m7 && g[k] && m7.n >= 3) media.push([cx(k), y2(m7.kcal)]);
      svg += '<rect x="' + x0.toFixed(1) + '" y="' + T + '" width="' + cw.toFixed(1) + '" height="' + (t2 + H2 - T) + '" fill="transparent" data-g="' + k + '"/>';
    });
    if (media.length > 1) svg += '<polyline points="' + media.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '" class="ps-lm"/>';
    if (!ks.length) svg += '<text x="' + (W / 2) + '" y="' + (t2 + H2 / 2) + '" text-anchor="middle">nessuna stima di Kate in questo periodo</text>';
    // asse x
    var passoX = n <= 14 ? 2 : n <= 30 ? 7 : 14, yx = t2 + H2 + 14;
    giorni.forEach(function (k, i) { if ((n - 1 - i) % passoX === 0) svg += '<text x="' + cx(k) + '" y="' + yx + '" text-anchor="middle">' + etichetta(k) + '</text>'; });
    var Htot = yx + 6;
    var bott = PERIODI.map(function (p) { return '<button class="chip' + (p[0] === n ? ' on' : '') + '" data-periodo="' + p[0] + '">' + p[1] + '</button>'; }).join('');
    return '<div class="card ps-graf"><div class="ps-seg">' + bott + '</div>' +
      '<svg viewBox="0 0 ' + W + ' ' + Htot + '" id="ps-svg" role="img" aria-label="Peso e calorie">' + svg + '</svg>' +
      '<div class="ps-leg"><span><i class="l-p"></i>peso</span><span><i class="l-b"></i>kcal</span><span><i class="l-o"></i>piano (bozza)</span><span><i class="l-m"></i>media 7 gg</span></div>' +
      '<div class="ps-leg"><span><i class="l-bl"></i>sotto 80% del piano</span><span><i class="l-bh"></i>sopra 110%</span></div>' +
      '<div id="ps-det">' + vDettaglio() + '</div></div>';
  }

  function vDettaglio() {
    var k = st.sel; if (!k) return '<p class="small muted" style="margin:8px 0 0">Tocca un giorno per i dettagli.</p>';
    var x = andamento().giorni[k], p = valide().filter(function (m) { return m.data === k; })[0];
    var h = '<div class="ps-det"><b>' + esc(etichetta(k, true)) + '</b>' + (p ? ' · <b>' + kg(p.kg) + ' kg</b>' : '');
    if (x) {
      h += '<div>' + num(x.kcal) + ' kcal' + (x.obiettivo_kcal ? ' su ≈ ' + num(x.obiettivo_kcal) + ' del piano' : '') + ' · P ' + num(x.prot) + ' g · C ' + num(x.carb) + ' g' + (x.parziale ? ' · <i>giornata incompleta</i>' : '') + '</div>';
      if (x.attivita && x.attivita.length) h += '<div class="muted">Attività: ' + esc(x.attivita.join(', ')) + (x.kcal_attivita ? ' (≈ ' + num(x.kcal_attivita) + ' kcal)' : '') + '</div>';
      if (x.nota) h += '<div class="muted">' + esc(x.nota) + '</div>';
    } else h += '<div class="muted">Nessuna stima delle calorie per questo giorno.</div>';
    return h + '</div>';
  }

  // Markdown essenziale: titoli, elenchi, grassetto, corsivo, paragrafi.
  function md(t) {
    var out = [], lista = null;
    function chiudi() { if (lista) { out.push('</' + lista + '>'); lista = null; } }
    function inl(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<i>$2</i>'); }
    String(t || '').split(/\r?\n/).forEach(function (r) {
      var m;
      if ((m = r.match(/^(#{1,4})\s+(.*)/))) { chiudi(); var l = Math.min(4, m[1].length + 2); out.push('<h' + l + '>' + inl(m[2]) + '</h' + l + '>'); }
      else if ((m = r.match(/^\s*[-*]\s+(.*)/))) { if (lista !== 'ul') { chiudi(); out.push('<ul>'); lista = 'ul'; } out.push('<li>' + inl(m[1]) + '</li>'); }
      else if ((m = r.match(/^\s*\d+[.)]\s+(.*)/))) { if (lista !== 'ol') { chiudi(); out.push('<ol>'); lista = 'ol'; } out.push('<li>' + inl(m[1]) + '</li>'); }
      else if (!r.trim()) chiudi();
      else { chiudi(); out.push('<p>' + inl(r) + '</p>'); }
    });
    chiudi(); return out.join('');
  }

  function vResoconti() {
    var a = andamento(), lista = (a.resoconti || []).slice().sort(function (x, y) { return x.settimana < y.settimana ? 1 : -1; });
    var cache = leggi(K.resoconti, {});
    var h = '<div class="eyebrow" style="margin-top:22px">Resoconto settimanale di Kate</div>';
    if (!lista.length) return h + '<div class="card"><p class="muted" style="margin:0">Kate scrive il resoconto ogni lunedì sera, sulla settimana appena chiusa.</p></div>';
    if (!st.aperto) st.aperto = lista[0].settimana;
    lista.forEach(function (r) {
      var aperto = st.aperto === r.settimana, testo = cache[r.settimana];
      h += '<div class="card ps-res' + (aperto ? ' on' : '') + '"><button class="ps-rt" data-res="' + esc(r.settimana) + '"><b>Settimana dal ' + esc(etichetta(r.settimana)) + ' al ' + esc(etichetta(piu(r.settimana, 6))) + '</b>' +
        (r.sintesi ? '<span class="small muted">' + esc(r.sintesi) + '</span>' : '') + '</button>' +
        (aperto ? '<div class="ps-md">' + (testo ? md(testo) : '<p class="muted">Caricamento…</p>') + '</div>' : '') + '</div>';
    });
    return h;
  }

  function vPesate() {
    var v = valide().slice().reverse().slice(0, 12);
    if (!v.length) return '';
    return '<div class="eyebrow" style="margin-top:22px">Pesate</div><div class="card ps-list">' + v.map(function (m, i) {
      var prec = v[i + 1], d = prec ? m.kg - prec.kg : null;
      return '<div class="ps-li"><span>' + esc(etichetta(m.data, true)) + '</span><b>' + kg(m.kg) + ' kg</b><span class="small muted">' + (d != null ? segno(d, 1) : '') + '</span><button class="ps-x" data-canc="' + m.data + '" aria-label="Cancella">✕</button></div>';
    }).join('') + '</div>';
  }

  function vista() {
    var collegato = !!D();
    return '<div class="eyebrow">Corpo</div><h1>Peso e calorie</h1>' +
      (collegato ? '' : '<div class="note">L\'app non è collegata al database: le pesate restano sul telefono e le stime di Kate non arrivano. Collega da Fisico → Collega.</div>') +
      vKpi() + vForm() + vGrafico() + vResoconti() + vPesate() +
      '<p class="small muted ps-c" style="margin-top:16px">Calorie stimate da Kate ogni sera dal diario dei pasti: un pasto non registrato conta come saltato. I valori del piano vengono dalla bozza, non ancora approvata da Marina.</p>';
  }

  function ridisegna() {
    if (!st.root || !st.root.isConnected) return;
    var f = document.activeElement && document.activeElement.id === 'ps-kg' ? document.getElementById('ps-kg').value : null;
    st.root.innerHTML = vista();
    if (f != null) { var i = document.getElementById('ps-kg'); i.value = f; }
  }

  function clic(ev) {
    var t = ev.target.closest('button, rect[data-g]'); if (!t) return;
    if (t.id === 'ps-salva') {
      var v = parseFloat(String(document.getElementById('ps-kg').value).replace(',', '.'));
      var d = document.getElementById('ps-data').value || oggi();
      if (!(v >= 30 && v <= 200)) { avvisa('Scrivi il peso in kg, es. 74,8'); document.getElementById('ps-kg').focus(); return; }
      if (d > oggi()) { avvisa('Il giorno non può essere nel futuro'); return; }
      salvaPesata(d, Math.round(v * 10) / 10); st.sel = d; avvisa('Pesata salvata: ' + kg(v) + ' kg'); ridisegna(); return;
    }
    if (t.dataset.periodo) { scrivi(K.periodo, +t.dataset.periodo); ridisegna(); return; }
    if (t.dataset.canc) { if (confirm('Cancello la pesata del ' + etichetta(t.dataset.canc, true) + '?')) { cancellaPesata(t.dataset.canc); ridisegna(); } return; }
    if (t.dataset.res) {
      st.aperto = st.aperto === t.dataset.res ? '-' : t.dataset.res;
      var r = (andamento().resoconti || []).filter(function (x) { return x.settimana === t.dataset.res; })[0];
      if (r && !leggi(K.resoconti, {})[r.settimana]) caricaResoconto(r);
      ridisegna(); return;
    }
    if (t.dataset.g) {
      st.sel = st.sel === t.dataset.g ? null : t.dataset.g;
      ridisegna(); return;
    }
  }

  window.Mr9Peso = {
    mount: function (el) {
      st.root = el; el.addEventListener('click', clic);
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'ps-kg') { e.preventDefault(); document.getElementById('ps-salva').click(); } });
      ridisegna(); carica();
    },
    unmount: function () { st.root = null; },
    ultima: ultimaPesata
  };
  // Al primo avvio scarica pesate e andamento, così la Home mostra subito l'ultimo peso.
  window.addEventListener('load', function () { setTimeout(function () { if (!st.root) { carica(); setTimeout(function () { if ((location.hash || '#/') === '#/' && typeof window.render === 'function') window.render(); }, 2500); } }, 2000); });
})();
