
window.openRouteMapBox = function() {
  var panel = document.getElementById("v_route_map_panel");
  var sumEl = document.getElementById("v_route_summary");
  if (!panel) {
    alert("Riquadro mappa non trovato.");
    return;
  }
  var isHidden = panel.classList.contains("hidden") || panel.style.display === "none";
  if (!isHidden) {
    panel.classList.add("hidden");
    panel.style.display = "none";
    return;
  }
  panel.classList.remove("hidden");
  panel.style.display = "block";

  var origInp = document.getElementById("v_route_origin");
  var destInp = document.getElementById("v_route_dest_query");
  var scuolaVal = (document.getElementById("v_SCUOLA")?.value || "").toUpperCase();
  var mainDestVal = (document.getElementById("v_DESTINAZIONE")?.value || "").replace(/\s+E\s+RITORNO\b/gi, "").trim();

  if (origInp && !origInp.value.trim()) {
    origInp.value = scuolaVal.indexOf("PARITARIA") !== -1
      ? "Via Cavour, 45030 Beverare, San Martino di Venezze RO"
      : "Via Guglielmo Marconi, 45030 San Martino di Venezze RO";
  }
  if (destInp && !destInp.value.trim() && mainDestVal) {
    destInp.value = mainDestVal;
  }

  if (sumEl) {
    sumEl.innerHTML = "Pannello mappa aperto. Inserisci la destinazione (o clicca sulla mappa) e premi <strong>Calcola A/R</strong>, oppure usa il link Google Maps qui sotto.";
  }

  try {
    if (window.L && document.getElementById("v_leaflet_map")) {
      if (!window._vMapInstance) {
        window._vMapInstance = L.map("v_leaflet_map").setView([45.106, 11.869], 11);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap",
          maxZoom: 18
        }).addTo(window._vMapInstance);
        window._vMapInstance.on("click", function(ev) {
          window._vPickedDest = [ev.latlng.lat, ev.latlng.lng];
          if (destInp) destInp.value = ev.latlng.lat.toFixed(5) + ", " + ev.latlng.lng.toFixed(5);
          window.calcRouteKmBox(true);
        });
      }
      setTimeout(function() {
        if (window._vMapInstance) window._vMapInstance.invalidateSize();
      }, 150);
    } else if (sumEl) {
      sumEl.innerHTML = "Libreria mappa esterna non disponibile in questa rete: puoi inserire i <strong>Km A/R</strong> a mano oppure aprire Google Maps qui sotto per leggere la distanza e raddoppiarla.";
    }
  } catch (err) {
    if (sumEl) sumEl.textContent = "Avviso mappa: " + (err && err.message ? err.message : err);
  }

  panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
};

window.calcRouteKmBox = async function(skipDestGeocode) {
  var sumEl = document.getElementById("v_route_summary");
  var oTxt = (document.getElementById("v_route_origin")?.value || "").trim();
  var dTxt = (document.getElementById("v_route_dest_query")?.value || "").trim();
  if (!oTxt) {
    if (sumEl) sumEl.textContent = "Inserisci l'indirizzo di partenza (scuola).";
    return;
  }
  if (!skipDestGeocode && !dTxt) {
    if (sumEl) sumEl.textContent = "Inserisci il punto di arrivo oppure clicca sulla mappa.";
    return;
  }
  if (sumEl) sumEl.textContent = "Ricerca coordinate e calcolo percorso stradale in corso...";

  async function findPt(q) {
    var m = q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (m) return { lat: Number(m[1]), lon: Number(m[2]) };
    var r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=it&q=" + encodeURIComponent(q));
    var arr = await r.json();
    if (!Array.isArray(arr) || !arr.length) return null;
    return { lat: Number(arr[0].lat), lon: Number(arr[0].lon) };
  }

  try {
    var ptO = await findPt(oTxt);
    if (!ptO) {
      if (sumEl) sumEl.textContent = "Partenza non trovata sulla mappa: verifica l'indirizzo.";
      return;
    }
    var ptD = null;
    if (skipDestGeocode && window._vPickedDest) {
      ptD = { lat: window._vPickedDest[0], lon: window._vPickedDest[1] };
    } else {
      ptD = await findPt(dTxt);
    }
    if (!ptD) {
      if (sumEl) sumEl.textContent = "Punto di arrivo non trovato: specifica città/via oppure clicca sulla mappa.";
      return;
    }

    var osrmUrl = "https://router.project-osrm.org/route/v1/driving/" + ptO.lon + "," + ptO.lat + ";" + ptD.lon + "," + ptD.lat + "?overview=full&geometries=geojson";
    var rResp = await fetch(osrmUrl);
    var rData = await rResp.json();
    var rt = rData && rData.routes && rData.routes[0];
    if (!rt) {
      if (sumEl) sumEl.textContent = "Percorso non trovato tra i due punti.";
      return;
    }

    var kmAndata = Number(rt.distance || 0) / 1000;
    var kmAR = Math.round(kmAndata * 2);
    window._vLastKmAR = kmAR;

    if (window.L && window._vMapInstance) {
      if (window._vLayerO) window._vMapInstance.removeLayer(window._vLayerO);
      if (window._vLayerD) window._vMapInstance.removeLayer(window._vLayerD);
      if (window._vLayerL) window._vMapInstance.removeLayer(window._vLayerL);
      window._vLayerO = L.circleMarker([ptO.lat, ptO.lon], { radius: 7, color: "#059669", fillColor: "#10b981", fillOpacity: 0.9 }).addTo(window._vMapInstance).bindPopup("Scuola (Partenza)");
      window._vLayerD = L.circleMarker([ptD.lat, ptD.lon], { radius: 7, color: "#6d28d9", fillColor: "#8b5cf6", fillOpacity: 0.9 }).addTo(window._vMapInstance).bindPopup("Arrivo");
      var latlngs = (rt.geometry?.coordinates || []).map(function(c) { return [c[1], c[0]]; });
      window._vLayerL = L.polyline(latlngs, { color: "#6544e8", weight: 4 }).addTo(window._vMapInstance);
      window._vMapInstance.fitBounds(window._vLayerL.getBounds(), { padding: [20, 20] });
    }

    if (sumEl) {
      sumEl.innerHTML = "Andata: <strong>" + kmAndata.toFixed(1) + " km</strong> · <strong>Andata e Ritorno: " + kmAR + " km</strong>. Premi <strong>✓ Usa Km</strong> per inserirli.";
    }
  } catch (err) {
    if (sumEl) sumEl.textContent = "Impossibile calcolare su mappa (possibile blocco rete/proxy): " + (err && err.message ? err.message : err);
  }
};

window.applyRouteKmBox = function() {
  var km = Number(window._vLastKmAR) || 0;
  if (km <= 0) {
    alert("Calcola prima il percorso sulla mappa.");
    return;
  }
  var kmInp = document.getElementById("v_KM");
  if (kmInp) kmInp.value = km;
  var sumEl = document.getElementById("v_route_summary");
  if (sumEl) sumEl.innerHTML = "Impostati <strong>" + km + " km</strong> (Andata e Ritorno).";
};

window.openExternalGoogleMapsDir = function() {
  var o = encodeURIComponent((document.getElementById("v_route_origin")?.value || "").trim());
  var d = encodeURIComponent((document.getElementById("v_route_dest_query")?.value || document.getElementById("v_DESTINAZIONE")?.value || "").trim());
  window.open("https://www.google.com/maps/dir/?api=1&origin=" + o + "&destination=" + d + "&travelmode=driving", "_blank", "noopener");
};


  window.__visiteRouteMap = {
    map: null,
    oLayer: null,
    dLayer: null,
    lLayer: null,
    oCoords: null,
    dCoords: null,
    kmAR: 0,
    guessOrigin() {
      const p = (document.getElementById("v_SCUOLA")?.value || "").toUpperCase();
      if (p.includes("PARITARIA")) return "Via Cavour, 45030 Beverare, San Martino di Venezze RO";
      return "Via Guglielmo Marconi, 45030 San Martino di Venezze RO";
    },
    cleanDest(txt) {
      return String(txt || "").replace(/\s+E\s+RITORNO\b/gi, "").trim();
    },
    async geocode(q) {
      const s = String(q || "").trim();
      if (!s) return null;
      const cm = s.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
      if (cm) return { lat: Number(cm[1]), lon: Number(cm[2]) };
      const res = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=it&q=" + encodeURIComponent(s));
      const arr = await res.json();
      if (!Array.isArray(arr) || !arr.length) return null;
      return { lat: Number(arr[0].lat), lon: Number(arr[0].lon) };
    },
    ensureMap() {
      const el = document.getElementById("v_leaflet_map");
      if (!el || !window.L) return;
      if (!this.map) {
        this.map = L.map("v_leaflet_map").setView([45.106, 11.869], 11);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "&copy; OpenStreetMap", maxZoom: 18 }).addTo(this.map);
        this.map.on("click", async ev => {
          this.dCoords = [ev.latlng.lat, ev.latlng.lng];
          const dq = document.getElementById("v_route_dest_query");
          if (dq) dq.value = `${ev.latlng.lat.toFixed(5)}, ${ev.latlng.lng.toFixed(5)}`;
          await this.calc(true);
        });
      }
      setTimeout(() => { if (this.map) this.map.invalidateSize(); }, 150);
    },
    async calc(skipDest = false) {
      const sumEl = document.getElementById("v_route_summary");
      try {
        this.ensureMap();
        const oInp = document.getElementById("v_route_origin");
        const dInp = document.getElementById("v_route_dest_query");
        const oTxt = (oInp?.value || "").trim() || this.guessOrigin();
        if (oInp) oInp.value = oTxt;
        const dTxt = (dInp?.value || "").trim();
        if (sumEl) sumEl.textContent = "Calcolo percorso su mappa in corso...";
        const oPl = await this.geocode(oTxt);
        if (!oPl) { if (sumEl) sumEl.textContent = "Partenza non trovata: specifica via e comune."; return; }
        this.oCoords = [oPl.lat, oPl.lon];
        if (!skipDest) {
          if (!dTxt) { if (sumEl) sumEl.textContent = "Inserisci la destinazione o clicca sulla mappa."; return; }
          const dPl = await this.geocode(dTxt);
          if (!dPl) { if (sumEl) sumEl.textContent = "Arrivo non trovato su mappa: prova con un indirizzo o clicca sulla mappa."; return; }
          this.dCoords = [dPl.lat, dPl.lon];
        }
        if (!this.dCoords) return;
        const url = `https://router.project-osrm.org/route/v1/driving/${this.oCoords[1]},${this.oCoords[0]};${this.dCoords[1]},${this.dCoords[0]}?overview=full&geometries=geojson`;
        const resp = await fetch(url);
        const data = await resp.json();
        const rt = data?.routes?.[0];
        if (!rt) { if (sumEl) sumEl.textContent = "Percorso stradale non trovato."; return; }
        const kmSolo = (Number(rt.distance || 0) / 1000);
        const kmAR = Math.round(kmSolo * 2);
        const minSolo = Math.round(Number(rt.duration || 0) / 60);
        this.kmAR = kmAR;
        if (this.map && window.L) {
          if (this.oLayer) this.map.removeLayer(this.oLayer);
          if (this.dLayer) this.map.removeLayer(this.dLayer);
          if (this.lLayer) this.map.removeLayer(this.lLayer);
          this.oLayer = L.circleMarker(this.oCoords, { radius: 7, color: "#059669", fillColor: "#10b981", fillOpacity: 0.9 }).addTo(this.map).bindPopup("Partenza");
          this.dLayer = L.circleMarker(this.dCoords, { radius: 7, color: "#6d28d9", fillColor: "#8b5cf6", fillOpacity: 0.9 }).addTo(this.map).bindPopup("Arrivo");
          const pts = (rt.geometry?.coordinates || []).map(c => [c[1], c[0]]);
          this.lLayer = L.polyline(pts, { color: "#6544e8", weight: 4 }).addTo(this.map);
          this.map.fitBounds(this.lLayer.getBounds(), { padding: [20, 20] });
        }
        if (sumEl) sumEl.innerHTML = `Sola andata: <strong>${kmSolo.toFixed(1)} km</strong> (~${minSolo} min) · <strong>Andata e Ritorno: ${kmAR} km</strong>. Premi <strong>✓ Usa Km</strong>.`;
      } catch (e) {
        if (sumEl) sumEl.textContent = "Errore calcolo mappa: " + (e?.message || e);
      }
    },
    toggle(ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      const panel = document.getElementById("v_route_map_panel");
      const sumEl = document.getElementById("v_route_summary");
      if (!panel) return;
      const show = panel.classList.contains("hidden") || panel.style.display === "none";
      panel.classList.toggle("hidden", !show);
      panel.style.display = show ? "block" : "none";
      if (show) {
        const oInp = document.getElementById("v_route_origin");
        const dInp = document.getElementById("v_route_dest_query");
        if (oInp) oInp.value = this.guessOrigin();
        const cleaned = this.cleanDest(document.getElementById("v_DESTINAZIONE")?.value || "");
        if (dInp && cleaned) dInp.value = cleaned;
        if (!window.L) {
          if (sumEl) sumEl.textContent = "Mappa non caricata dal browser: puoi inserire i Km A/R manualmente nel campo accanto.";
          return;
        }
        this.ensureMap();
        if (dInp && dInp.value.trim()) this.calc(false);
        else if (sumEl) sumEl.textContent = "Partenza impostata sulla scuola. Inserisci l'arrivo o clicca sulla mappa, poi premi 'Calcola A/R'.";
      }
    },
    applyKm() {
      const km = Number(this.kmAR) || 0;
      if (km <= 0) { alert("Calcola prima un percorso sulla mappa."); return; }
      const kmInp = document.getElementById("v_KM");
      if (kmInp) kmInp.value = km;
      const sumEl = document.getElementById("v_route_summary");
      if (sumEl) sumEl.innerHTML = `Impostati <strong>${km} km</strong> (Andata e Ritorno) nel campo Chilometri.`;
    }
  };
  window.VisiteApp = Object.assign(window.VisiteApp || {}, {
    toggleRouteMap: ev => window.__visiteRouteMap.toggle(ev),
    calcRouteKm: () => window.__visiteRouteMap.calc(false),
    applyRouteKm: () => window.__visiteRouteMap.applyKm()
  });

/* VISITE SCUOLE — Gestionale Visite Guidate e Scuolabus (Comune di San Martino di Venezze) */
(() => {
  const STORAGE_KEY = "visite_scuole_db_v1";
  const OPERATOR_KEY = "visite_scuole_operator";
  const FS_DB_NAME = "visite_scuole_fs_handles_v1";
  const FS_STORE_NAME = "handles";
  const SETTINGS_KEY = "visite_scuole_settings_v1";

  let state = {
    currentView: "dashboard",
    filters: {
      search: "",
      year: "ALL",
      school: "ALL",
      status: "ALL",
      calYear: new Date().getFullYear(),
      calMonth: new Date().getMonth(),
      busYear: "ALL"
    },
    db: null
  };

  let fsState = {
    dirHandle: null,
    fileHandle: null,
    hasUnsavedChanges: false
  };

  function loadDatabase() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.Visite)) {
          if (!Array.isArray(parsed.BlocchiScuolabus)) parsed.BlocchiScuolabus = [];
          return parsed;
        }
      } catch (e) {
        console.error("Errore lettura archivio visite:", e);
      }
    }
    return {
      meta: {
        ente: "Comune di San Martino di Venezze",
        app: "VISITE GUIDATE SCUOLE",
        updatedAt: new Date().toISOString(),
        updatedBy: "Sistema"
      },
      Visite: [],
      BlocchiScuolabus: []
    };
  }

  function saveDatabase(reason = "", markDirty = true) {
    const op = document.getElementById("operatorName").value.trim() || "Operatore";
    state.db.meta.updatedAt = new Date().toISOString();
    state.db.meta.updatedBy = op;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.db));
    if (markDirty) fsState.hasUnsavedChanges = true;
    updateSidebarBadges();
    updateArchiveBanner();
    const statusEl = document.getElementById("storageStatusText");
    if (statusEl) {
      const time = new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
      statusEl.textContent = `Salvato alle ${time}${reason ? " · " + reason : ""}`;
    }
  }

  function toIsoDateInput(val) {
    if (!val) return "";
    const s = String(val).trim();
    const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
    const itMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (itMatch) return `${itMatch[3]}-${itMatch[2].padStart(2, "0")}-${itMatch[1].padStart(2, "0")}`;
    return "";
  }

  function fmtDateIt(iso) {
    if (!iso) return "—";
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("it-IT");
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toast(msg) {
    const c = document.getElementById("toastContainer");
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    c.appendChild(t);
    setTimeout(() => t.remove(), 3600);
  }

  function nextId(list, key = "ID") {
    const seqMax = list.reduce((max, item) => Math.max(max, Number(item[key]) || 0), 0);
    const stampId = Number(String(Date.now()).slice(-9));
    return Math.max(seqMax + 1, stampId);
  }

  function bindClick(id, fn) {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", fn);
  }

  function updateSidebarBadges() {
    const activeCount = (state.db.Visite || []).filter(v => !v._deleted).length;
    const badge = document.getElementById("nav-count-visite");
    if (badge) badge.textContent = activeCount;
  }

  function setView(viewName) {
    state.currentView = viewName;
    state.filters.search = "";
    state.filters.status = "ALL";

    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });
    document.getElementById("sidebar").classList.remove("open");

    const titles = {
      dashboard: ["Dashboard & Statistiche", "Quadro sintetico delle visite guidate, degli alunni trasportati e dei chilometri percorsi"],
      calendario: ["Calendario Uscite Didattiche", "Vista mensile delle uscite scolastiche e dell'impegno degli scuolabus"],
      visite: ["Registro Visite Guidate", "Gestione richieste delle scuole, autorizzazioni, partecipanti e scuolabus"],
      scuolabus: ["Riepilogo Scuolabus & Chilometri", "Monitoraggio viaggi effettuati con scuolabus comunale, passeggeri e chilometri per anno scolastico"],
      stampe: ["Stampe & Report Ufficiali", "Stampa registro uscite didattiche e riepilogo scuolabus per anno scolastico"],
      impostazioni: ["Impostazioni Cartella & File Condiviso", "Configura la cartella predefinita e il file unico archivio-visite.json per l'ufficio"]
    };
    const [t, sub] = titles[viewName] || ["Visite Scuole", ""];
    document.getElementById("pageTitle").textContent = t;
    document.getElementById("pageSubtitle").textContent = sub;

    document.body.className = "view-" + viewName;
    const topbar = document.querySelector(".main-area .topbar");
    if (topbar) topbar.className = "topbar theme-" + viewName;

    renderCurrentView();
  }

  function renderCurrentView() {
    const v = state.currentView;
    const container = document.getElementById("viewContainer");
    if (v === "dashboard") return renderDashboard(container);
    if (v === "calendario") return renderCalendarView(container);
    if (v === "visite") return renderVisitsListView(container);
    if (v === "scuolabus") return renderSchoolBusView(container);
    if (v === "stampe") return renderPrintsView(container);
    if (v === "impostazioni") return renderSettingsView(container);
  }

  // --- VISTA 1: DASHBOARD ---
  function renderDashboard(container) {
    updateSidebarBadges();
    const all = (state.db.Visite || []).filter(v => !v._deleted);
    const years = Array.from(new Set(all.map(v => String(v.ANNO || "")).filter(Boolean))).sort((a, b) => b.localeCompare(a));
    const selYear = state.filters.year || "ALL";
    const rows = selYear === "ALL" ? all : all.filter(v => String(v.ANNO) === selYear);

    const active = rows.filter(v => !v.ANNULLATO);
    const cancelled = rows.filter(v => Boolean(v.ANNULLATO));
    const busTrips = active.filter(v => Number(v.SCUOLABUS) > 0);
    const totAlunni = active.reduce((s, v) => s + (Number(v.TOTALEAL) || 0), 0);
    const totPersone = active.reduce((s, v) => s + (Number(v.TOTALE) || 0), 0);
    const totKm = busTrips.reduce((s, v) => s + (Number(v.KM) || 0), 0);

    // Ripartizione per Istituto Richiedente
    const byInstMap = new Map();
    active.forEach(v => {
      const k = v.RICHIEDENTE || "Altro";
      if (!byInstMap.has(k)) byInstMap.set(k, { label: k, count: 0, alunni: 0 });
      const item = byInstMap.get(k);
      item.count += 1;
      item.alunni += Number(v.TOTALEAL) || 0;
    });
    const byInst = Array.from(byInstMap.values()).sort((a, b) => b.count - a.count);
    const maxInst = Math.max(1, ...byInst.map(x => x.count));

    // Ripartizione per Ordine / Plesso
    const byPlessoMap = new Map();
    active.forEach(v => {
      const k = v.SCUOLA || "Non specificato";
      if (!byPlessoMap.has(k)) byPlessoMap.set(k, { label: k, count: 0, alunni: 0 });
      const item = byPlessoMap.get(k);
      item.count += 1;
      item.alunni += Number(v.TOTALEAL) || 0;
    });
    const byPlesso = Array.from(byPlessoMap.values()).sort((a, b) => b.count - a.count);
    const maxPlesso = Math.max(1, ...byPlesso.map(x => x.count));

    container.innerHTML = `
      <div class="filter-bar">
        <select id="dashYearFilter">
          <option value="ALL">Tutti gli anni scolastici in archivio</option>
          ${years.map(y => `<option value="${esc(y)}" ${selYear === y ? "selected" : ""}>A.S. ${esc(y)}</option>`).join("")}
        </select>
        <span class="text-sm text-muted">Visite attive: <strong>${active.length}</strong> · Con scuolabus comunale: <strong>${busTrips.length}</strong></span>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card kpi-emerald dash-clickable" data-go-view="visite">
          <div class="kpi-label">Visite Guidate Attive</div>
          <div class="kpi-value">${active.length}</div>
          <div class="kpi-meta">${cancelled.length} annullate</div>
        </div>
        <div class="kpi-card kpi-amber dash-clickable" data-go-view="scuolabus">
          <div class="kpi-label">Uscite con Scuolabus</div>
          <div class="kpi-value">${busTrips.length}</div>
          <div class="kpi-meta">Percorrenza totale: <strong>${totKm.toLocaleString("it-IT")} km</strong></div>
        </div>
        <div class="kpi-card dash-clickable" data-go-view="visite">
          <div class="kpi-label">Alunni Partecipanti</div>
          <div class="kpi-value">${totAlunni.toLocaleString("it-IT")}</div>
          <div class="kpi-meta">${totPersone.toLocaleString("it-IT")} passeggeri tot. (con docenti/accomp.)</div>
        </div>
        <div class="kpi-card kpi-violet dash-clickable" data-go-view="calendario">
          <div class="kpi-label">Anni Scolastici</div>
          <div class="kpi-value">${years.length}</div>
          <div class="kpi-meta">Clicca per aprire il Calendario Uscite</div>
        </div>
      </div>

      <div class="stats-split">
        <div class="panel-card">
          <div class="panel-header">
            <h3 class="panel-title">Visite per Istituto Richiedente</h3>
          </div>
          ${byInst.map((it, idx) => `
            <div class="bar-row">
              <div class="bar-meta">
                <span>${esc(it.label)}</span>
                <span>${it.count} uscite · ${it.alunni} alunni</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill ${idx === 0 ? "fill-emerald" : idx === 1 ? "fill-amber" : "fill-violet"}" style="width: ${Math.round((it.count / maxInst) * 100)}%"></div>
              </div>
            </div>
          `).join("") || `<p class="text-muted text-sm">Nessuna visita registrata.</p>`}
        </div>

        <div class="panel-card">
          <div class="panel-header">
            <h3 class="panel-title">Ripartizione per Ordine / Plesso Scolastico</h3>
          </div>
          ${byPlesso.map((it, idx) => `
            <div class="bar-row">
              <div class="bar-meta">
                <span>${esc(it.label)}</span>
                <span>${it.count} uscite · ${it.alunni} alunni</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill ${idx % 2 === 0 ? "" : "fill-violet"}" style="width: ${Math.round((it.count / maxPlesso) * 100)}%"></div>
              </div>
            </div>
          `).join("") || `<p class="text-muted text-sm">Nessun dato disponibile.</p>`}
        </div>
      </div>

      <div class="panel-card">
        <div class="panel-header">
          <h3 class="panel-title">Ultime Visite Guidate / Uscite Didattiche</h3>
          <button type="button" class="btn btn-sm btn-secondary" id="dashNewVisitBtn">+ Nuova Visita</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Data Uscita</th>
                <th>A.S.</th>
                <th>Istituto / Plesso</th>
                <th>Destinazione</th>
                <th>Partecipanti</th>
                <th>Scuolabus</th>
                <th>Azioni</th>
              </tr>
            </thead>
            <tbody>
              ${rows.slice().sort((a, b) => String(b.GIORNO || b.DATARICHIESTA || "").localeCompare(String(a.GIORNO || a.DATARICHIESTA || ""))).slice(0, 12).map(v => `
                <tr class="${v.ANNULLATO ? "row-cancelled" : ""}">
                  <td class="mono"><strong>${fmtDateIt(v.GIORNO)}</strong><br><span class="text-xs text-muted">${esc(v.ORARIO || "")}</span></td>
                  <td class="mono">${esc(v.ANNO || "—")}</td>
                  <td><strong>${esc(v.RICHIEDENTE || "—")}</strong><br><span class="text-xs text-muted">${esc(v.SCUOLA || "")} ${v.CLASSI ? "· Cl. " + esc(v.CLASSI) : ""}</span></td>
                  <td>${esc(v.DESTINAZIONE || "—")}</td>
                  <td><strong>${v.TOTALE || 0}</strong> <span class="text-xs text-muted">(${v.TOTALEAL || 0} al.)</span></td>
                  <td>${Number(v.SCUOLABUS) > 0 ? `<span class="badge badge-issued">${v.SCUOLABUS} bus · ${v.KM || 0} km</span>` : `<span class="badge badge-unpaid">No bus</span>`}</td>
                  <td>
                    <div style="display:flex; gap:5px;">
                      <button type="button" class="btn btn-sm btn-ghost" onclick="window.VisiteApp.editVisit(${v.ID})">Modifica</button>
                      <button type="button" class="btn btn-sm btn-secondary" onclick="window.VisiteApp.printVisit(${v.ID})">Stampa</button>
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="7" class="text-muted">Nessuna visita in archivio. Carica archivio-visite.json con "Apri Archivio".</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById("dashYearFilter").addEventListener("change", e => {
      state.filters.year = e.target.value;
      renderDashboard(container);
    });
    container.querySelectorAll("[data-go-view]").forEach(el => {
      el.addEventListener("click", () => setView(el.getAttribute("data-go-view")));
    });
    bindClick("dashNewVisitBtn", () => openVisitModal(null));
  }

  // --- VISTA 2: CALENDARIO USCITE ---
  function getAllDatesForVisit(v) {
    const out = new Set();
    const g = toIsoDateInput(v.GIORNO);
    if (g) out.add(g);
    if (Array.isArray(v.dateSpecifica)) {
      v.dateSpecifica.forEach(d => {
        const iso = toIsoDateInput(d);
        if (iso) out.add(iso);
      });
    }
    return Array.from(out);
  }

  function renderCalendarView(container) {
    updateSidebarBadges();
    const year = Number(state.filters.calYear);
    const month = Number(state.filters.calMonth);
    const monthDate = new Date(year, month, 1);
    const monthLabel = monthDate.toLocaleDateString("it-IT", { month: "long", year: "numeric" });

    const firstDow = (monthDate.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();

    const visits = (state.db.Visite || []).filter(v => !v._deleted && !v.ANNULLATO).map(v => ({
      ...v,
      _dates: getAllDatesForVisit(v)
    }));
    const blocks = (state.db.BlocchiScuolabus || []).filter(b => !b._deleted);

    const todayIso = new Date().toISOString().slice(0, 10);
    const totalCells = Math.ceil((firstDow + daysInMonth) / 7) * 7;
    const cells = [];

    for (let i = 0; i < totalCells; i++) {
      let cellYear = year;
      let cellMonth = month;
      let dayNum = i - firstDow + 1;
      let outside = false;
      if (dayNum < 1) {
        outside = true;
        dayNum = prevMonthDays + dayNum;
        cellMonth = month - 1;
        if (cellMonth < 0) { cellMonth = 11; cellYear--; }
      } else if (dayNum > daysInMonth) {
        outside = true;
        dayNum = dayNum - daysInMonth;
        cellMonth = month + 1;
        if (cellMonth > 11) { cellMonth = 0; cellYear++; }
      }
      const iso = `${cellYear}-${String(cellMonth + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
      const dayVisits = visits.filter(v => v._dates.includes(iso));
      const dayBlocks = blocks.filter(b => {
        const s = toIsoDateInput(b.DAL);
        const e = toIsoDateInput(b.AL || b.DAL);
        return s && iso >= s && iso <= e;
      });
      cells.push({ iso, dayNum, outside, isToday: iso === todayIso, dayVisits, dayBlocks });
    }

    const weekdays = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

    container.innerHTML = `
      <div class="panel-card">
        <div class="cal-toolbar">
          <div class="cal-nav-group">
            <button type="button" class="btn btn-ghost" id="calPrevMonth">◀ Mese prec.</button>
            <div class="cal-month-label">${esc(monthLabel)}</div>
            <button type="button" class="btn btn-ghost" id="calNextMonth">Mese succ. ▶</button>
            <button type="button" class="btn btn-sm btn-secondary" id="calTodayBtn">Oggi</button>
          </div>
          <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap;">
            <div class="cal-legend">
              <span class="cal-legend-item"><span class="cal-swatch swatch-forum"></span> Con Scuolabus</span>
              <span class="cal-legend-item"><span class="cal-swatch swatch-sala"></span> Senza Scuolabus</span>
              <span class="cal-legend-item"><span class="cal-swatch swatch-indisp"></span> Blocco / Manutenzione</span>
            </div>
            <button type="button" class="btn btn-sm btn-primary" id="btnNewBusBlock">+ Segna Blocco Scuolabus</button>
          </div>
        </div>

        <div class="cal-grid">
          ${weekdays.map(w => `<div class="cal-weekday">${w}</div>`).join("")}
          ${cells.map(c => `
            <div class="cal-day-cell ${c.outside ? "cal-outside" : ""} ${c.isToday ? "cal-today" : ""}">
              <div class="cal-day-num">
                <span>${c.dayNum}</span>
                ${(c.dayVisits.length + c.dayBlocks.length) > 0 ? `<span class="text-xs text-muted">${c.dayVisits.length + c.dayBlocks.length}</span>` : ""}
              </div>
              <div class="cal-events-stack">
                ${c.dayBlocks.map(b => `
                  <button type="button" class="cal-event-pill cal-pill-block-indisp" data-bus-block="${b.ID}">
                    🚫 ${esc(b.titolo)}
                  </button>
                `).join("")}
                ${c.dayVisits.map(v => {
                  const hasBus = Number(v.SCUOLABUS) > 0;
                  const cls = hasBus ? "cal-pill-forum" : "cal-pill-sala";
                  const label = `${hasBus ? "🚌 " : ""}${v.SCUOLA || v.RICHIEDENTE || "Visita"} → ${v.DESTINAZIONE || ""}`;
                  return `
                    <button type="button" class="cal-event-pill ${cls}" data-visit-id="${v.ID}" title="${esc(label)}">
                      ${esc(label)}
                    </button>
                  `;
                }).join("")}
              </div>
            </div>
          `).join("")}
        </div>
      </div>
    `;

    bindClick("calPrevMonth", () => {
      let m = state.filters.calMonth - 1, y = state.filters.calYear;
      if (m < 0) { m = 11; y--; }
      state.filters.calMonth = m; state.filters.calYear = y;
      renderCalendarView(container);
    });
    bindClick("calNextMonth", () => {
      let m = state.filters.calMonth + 1, y = state.filters.calYear;
      if (m > 11) { m = 0; y++; }
      state.filters.calMonth = m; state.filters.calYear = y;
      renderCalendarView(container);
    });
    bindClick("calTodayBtn", () => {
      const now = new Date();
      state.filters.calYear = now.getFullYear();
      state.filters.calMonth = now.getMonth();
      renderCalendarView(container);
    });
    bindClick("btnNewBusBlock", () => openBusBlockModal(null));

    container.querySelectorAll("button[data-visit-id]").forEach(btn => {
      btn.addEventListener("click", () => openCalVisitDetail(Number(btn.dataset.visitId)));
    });
    container.querySelectorAll("button[data-bus-block]").forEach(btn => {
      btn.addEventListener("click", () => openBusBlockModal(Number(btn.dataset.busBlock)));
    });
  }

  let activeDetailVisitId = null;

  function openCalVisitDetail(visitId) {
    const v = (state.db.Visite || []).find(x => Number(x.ID) === Number(visitId));
    if (!v) return;
    activeDetailVisitId = Number(v.ID);
    document.getElementById("cvdBadge").textContent = `A.S. ${v.ANNO || "—"} · VISITA #${v.ID}`;
    document.getElementById("cvdTitle").textContent = v.DESTINAZIONE || "Uscita Didattica";
    document.getElementById("cvdBody").innerHTML = `
      <div class="detail-kv-grid">
        <div class="kv-item span-2"><span>Istituto Richiedente</span><strong>${esc(v.RICHIEDENTE || "—")}</strong></div>
        <div class="kv-item"><span>Plesso / Classi</span><strong>${esc(v.SCUOLA || "—")} · ${esc(v.CLASSI || "—")}</strong></div>
        <div class="kv-item"><span>Data Uscita</span><strong>${fmtDateIt(v.GIORNO)}</strong></div>
        <div class="kv-item span-2"><span>Orario</span><strong>${esc(v.ORARIO || "—")}</strong></div>
        <div class="kv-item"><span>Partecipanti</span><strong>${v.TOTALE || 0} (${v.TOTALEAL || 0} alunni, ${v.TOTALEIN || 0} doc., ${v.TOTALEAC || 0} acc.)</strong></div>
        <div class="kv-item"><span>Scuolabus / Km</span><strong>${Number(v.SCUOLABUS) > 0 ? v.SCUOLABUS + " scuolabus · " + (v.KM || 0) + " km" : "Senza scuolabus"}</strong></div>
        <div class="kv-item"><span>Prot. / Data Autorizz.</span><strong>Prot. ${esc(v.PROT || "—")} · ${fmtDateIt(v.DATAAUT)}</strong></div>
        ${v.NOTE ? `<div class="kv-item span-3"><span>Note / Altre Date</span><strong>${esc(v.NOTE)}</strong></div>` : ""}
      </div>
    `;
    document.getElementById("calVisitDetailModal").classList.remove("hidden");
  }

  // --- VISTA 3: REGISTRO VISITE GUIDATE ---
  function renderVisitsListView(container) {
    updateSidebarBadges();
    const all = (state.db.Visite || []).filter(v => !v._deleted);
    const years = Array.from(new Set(all.map(v => String(v.ANNO || "")).filter(Boolean))).sort((a, b) => b.localeCompare(a));
    const schools = Array.from(new Set(all.map(v => String(v.SCUOLA || "")).filter(Boolean))).sort();

    const term = state.filters.search.trim().toLowerCase();
    const filtered = all.filter(v => {
      if (state.filters.year !== "ALL" && String(v.ANNO) !== state.filters.year) return false;
      if (state.filters.school !== "ALL" && String(v.SCUOLA) !== state.filters.school) return false;
      if (state.filters.status === "BUS" && !(Number(v.SCUOLABUS) > 0)) return false;
      if (state.filters.status === "NOBUS" && Number(v.SCUOLABUS) > 0) return false;
      if (state.filters.status === "CANCELLED" && !v.ANNULLATO) return false;
      if (!term) return true;
      return [v.RICHIEDENTE, v.DESTINAZIONE, v.SCUOLA, v.CLASSI, v.PROT, v.NOTE]
        .some(x => String(x || "").toLowerCase().includes(term));
    }).sort((a, b) => String(b.GIORNO || b.DATARICHIESTA || "").localeCompare(String(a.GIORNO || a.DATARICHIESTA || "")));

    container.innerHTML = `
      <div class="panel-card">
        <div class="filter-bar">
          <input type="text" id="visSearch" placeholder="Cerca per destinazione, istituto, plesso, classe o protocollo..." value="${esc(state.filters.search)}" />
          <select id="visYear">
            <option value="ALL">Tutti gli A.S.</option>
            ${years.map(y => `<option value="${esc(y)}" ${state.filters.year === y ? "selected" : ""}>A.S. ${esc(y)}</option>`).join("")}
          </select>
          <select id="visSchool">
            <option value="ALL">Tutti i plessi</option>
            ${schools.map(s => `<option value="${esc(s)}" ${state.filters.school === s ? "selected" : ""}>${esc(s)}</option>`).join("")}
          </select>
          <select id="visStatus">
            <option value="ALL" ${state.filters.status === "ALL" ? "selected" : ""}>Tutte le uscite</option>
            <option value="BUS" ${state.filters.status === "BUS" ? "selected" : ""}>Con scuolabus</option>
            <option value="NOBUS" ${state.filters.status === "NOBUS" ? "selected" : ""}>Senza scuolabus</option>
            <option value="CANCELLED" ${state.filters.status === "CANCELLED" ? "selected" : ""}>Annullate</option>
          </select>
          <button type="button" class="btn btn-primary" id="btnNewInVisits">+ Nuova Visita</button>
        </div>

        <div class="text-sm text-muted" style="margin-bottom:12px;">
          <strong>${filtered.length}</strong> visite visualizzate · Totale alunni: <strong>${filtered.filter(v => !v.ANNULLATO).reduce((s, v) => s + (Number(v.TOTALEAL) || 0), 0)}</strong>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>A.S.</th>
                <th>Istituto / Plesso / Classi</th>
                <th>Destinazione</th>
                <th>Alunni / Tot.</th>
                <th>Scuolabus / Km</th>
                <th>Stato</th>
                <th>Azioni</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.map(v => `
                <tr class="${v.ANNULLATO ? "row-cancelled" : ""}">
                  <td class="mono"><strong>${fmtDateIt(v.GIORNO)}</strong><br><span class="text-xs text-muted">${esc(v.ORARIO || "")}</span></td>
                  <td class="mono">${esc(v.ANNO || "—")}</td>
                  <td><strong>${esc(v.RICHIEDENTE || "—")}</strong><br><span class="text-xs text-muted">${esc(v.SCUOLA || "")} ${v.CLASSI ? "· " + esc(v.CLASSI) : ""}</span></td>
                  <td>${esc(v.DESTINAZIONE || "—")}${v.NOTE ? `<br><span class="text-xs text-muted">${esc(v.NOTE.slice(0, 70))}${v.NOTE.length > 70 ? "..." : ""}</span>` : ""}</td>
                  <td><strong>${v.TOTALEAL || 0}</strong> al. / ${v.TOTALE || 0} tot.</td>
                  <td>${Number(v.SCUOLABUS) > 0 ? `<span class="badge badge-issued">${v.SCUOLABUS} bus · ${v.KM || 0} km</span>` : `<span class="badge badge-unpaid">No bus</span>`}</td>
                  <td>${v.ANNULLATO ? `<span class="badge badge-cancelled">Annullata</span>` : `<span class="badge badge-issued">Attiva</span>`}</td>
                  <td>
                    <div style="display:flex; gap:5px; flex-wrap:wrap;">
                      <button type="button" class="btn btn-sm btn-ghost" onclick="window.VisiteApp.editVisit(${v.ID})">Modifica</button>
                      <button type="button" class="btn btn-sm btn-secondary" onclick="window.VisiteApp.printVisit(${v.ID})">Stampa</button>
                      <button type="button" class="btn btn-sm btn-danger" onclick="window.VisiteApp.deleteVisit(${v.ID})">Elimina</button>
                    </div>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="8" class="text-muted">Nessuna visita trovata.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById("visSearch").addEventListener("input", e => {
      state.filters.search = e.target.value;
      renderVisitsListView(container);
    });
    document.getElementById("visYear").addEventListener("change", e => {
      state.filters.year = e.target.value;
      renderVisitsListView(container);
    });
    document.getElementById("visSchool").addEventListener("change", e => {
      state.filters.school = e.target.value;
      renderVisitsListView(container);
    });
    document.getElementById("visStatus").addEventListener("change", e => {
      state.filters.status = e.target.value;
      renderVisitsListView(container);
    });
    bindClick("btnNewInVisits", () => openVisitModal(null));
  }

  // --- VISTA 4: RIEPILOGO SCUOLABUS & KM ---
  function renderSchoolBusView(container) {
    const allBus = (state.db.Visite || []).filter(v => !v._deleted && !v.ANNULLATO && Number(v.SCUOLABUS) > 0);
    const years = Array.from(new Set(allBus.map(v => String(v.ANNO || "")).filter(Boolean))).sort((a, b) => b.localeCompare(a));
    const selYear = state.filters.busYear || "ALL";
    const filtered = selYear === "ALL" ? allBus : allBus.filter(v => String(v.ANNO) === selYear);
    const totKm = filtered.reduce((s, v) => s + (Number(v.KM) || 0), 0);
    const totPass = filtered.reduce((s, v) => s + (Number(v.TOTALE) || 0), 0);

    container.innerHTML = `
      <div class="panel-card">
        <div class="filter-bar">
          <select id="busYearFilter">
            <option value="ALL">Tutti gli anni scolastici</option>
            ${years.map(y => `<option value="${esc(y)}" ${selYear === y ? "selected" : ""}>A.S. ${esc(y)}</option>`).join("")}
          </select>
          <span class="text-sm text-muted">
            <strong>${filtered.length}</strong> viaggi con scuolabus · Totale chilometri: <strong>${totKm.toLocaleString("it-IT")} km</strong> · Passeggeri trasportati: <strong>${totPass.toLocaleString("it-IT")}</strong>
          </span>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>A.S.</th>
                <th>Plesso / Classi</th>
                <th>Destinazione</th>
                <th>N. Bus</th>
                <th>Passeggeri</th>
                <th>Km</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.slice().sort((a, b) => String(b.GIORNO || "").localeCompare(String(a.GIORNO || ""))).map(v => `
                <tr>
                  <td class="mono">${fmtDateIt(v.GIORNO)}</td>
                  <td class="mono">${esc(v.ANNO || "—")}</td>
                  <td><strong>${esc(v.SCUOLA || "—")}</strong> (${esc(v.CLASSI || "—")})</td>
                  <td>${esc(v.DESTINAZIONE || "—")}</td>
                  <td class="mono"><strong>${v.SCUOLABUS}</strong></td>
                  <td class="mono">${v.TOTALE || 0}</td>
                  <td class="mono"><strong>${v.KM || 0} km</strong></td>
                </tr>
              `).join("") || `<tr><td colspan="7" class="text-muted">Nessun viaggio con scuolabus trovato.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById("busYearFilter").addEventListener("change", e => {
      state.filters.busYear = e.target.value;
      renderSchoolBusView(container);
    });
  }

  // --- VISTA 5: STAMPE & REPORT ---
  function renderPrintsView(container) {
    const all = (state.db.Visite || []).filter(v => !v._deleted);
    const years = Array.from(new Set(all.map(v => String(v.ANNO || "")).filter(Boolean))).sort((a, b) => b.localeCompare(a));

    container.innerHTML = `
      <div class="stats-split">
        <div class="panel-card">
          <h3 class="panel-title">1. Registro Visite Guidate per Anno Scolastico</h3>
          <p class="text-sm text-muted">Stampa il riepilogo ufficiale di tutte le uscite didattiche autorizzate nell'anno scolastico selezionato.</p>
          <div class="grid-2">
            <div class="field">
              <label for="rep_vis_year">Anno Scolastico</label>
              <select id="rep_vis_year">
                <option value="ALL">Tutti gli anni scolastici</option>
                ${years.map(y => `<option value="${esc(y)}">A.S. ${esc(y)}</option>`).join("")}
              </select>
            </div>
            <div style="display:flex; align-items:flex-end;">
              <button type="button" class="btn btn-primary" id="btnPrintVisitsReg" style="width:100%;">🖨 Stampa Registro Visite</button>
            </div>
          </div>
        </div>

        <div class="panel-card">
          <h3 class="panel-title">2. Rendiconto Chilometri &amp; Scuolabus Comunale</h3>
          <p class="text-sm text-muted">Stampa il prospetto dei viaggi effettuati con scuolabus comunale completo di totale chilometri percorsi e passeggeri.</p>
          <div class="grid-2">
            <div class="field">
              <label for="rep_bus_year">Anno Scolastico</label>
              <select id="rep_bus_year">
                <option value="ALL">Tutti gli anni scolastici</option>
                ${years.map(y => `<option value="${esc(y)}">A.S. ${esc(y)}</option>`).join("")}
              </select>
            </div>
            <div style="display:flex; align-items:flex-end;">
              <button type="button" class="btn btn-primary" id="btnPrintBusReport" style="width:100%;">🖨 Stampa Prospetto Scuolabus</button>
            </div>
          </div>
        </div>
      </div>
    `;

    bindClick("btnPrintVisitsReg", () => printVisitsReport(document.getElementById("rep_vis_year").value, false));
    bindClick("btnPrintBusReport", () => printVisitsReport(document.getElementById("rep_bus_year").value, true));
  }

  function printSingleVisit(visitId) {
    const v = (state.db.Visite || []).find(x => Number(x.ID) === Number(visitId));
    if (!v) return;
    const html = `
      <div class="a4-page a4-page-last">
        ${v.ANNULLATO ? `<div class="a4-watermark-cancelled">ANNULLATA</div>` : ""}
        <div class="a4-title">COMUNE DI SAN MARTINO DI VENEZZE (RO)</div>
        <div class="a4-num-line">AUTORIZZAZIONE USCITA DIDATTICA / VISITA GUIDATA N. ${v.ID} — A.S. ${esc(v.ANNO || "—")}</div>

        <div class="a4-boxed-section">
          <div class="a4-section-title">DATI ISTITUTO E CLASSI</div>
          <table class="a4-grid">
            <tr><td class="a4-lbl">Istituto Richiedente</td><td><strong>${esc(v.RICHIEDENTE || "—")}</strong></td></tr>
            <tr><td class="a4-lbl">Ordine / Plesso</td><td>${esc(v.SCUOLA || "—")} · Classi: <strong>${esc(v.CLASSI || "—")}</strong></td></tr>
            <tr><td class="a4-lbl">Richiesta</td><td>Prot. ${esc(v.PROT || "—")} del ${fmtDateIt(v.DATARICHIESTA)}</td></tr>
            <tr><td class="a4-lbl">Partecipanti</td><td>Alunni: <strong>${v.TOTALEAL || 0}</strong> · Insegnanti: <strong>${v.TOTALEIN || 0}</strong> · Accompagnatori: <strong>${v.TOTALEAC || 0}</strong> · Totale: <strong>${v.TOTALE || 0}</strong></td></tr>
          </table>
        </div>

        <div class="a4-boxed-section">
          <div class="a4-section-title">ITINERARIO E TRASPORTO SCUOLABUS</div>
          <table class="a4-grid">
            <tr><td class="a4-lbl">Destinazione</td><td><strong>${esc(v.DESTINAZIONE || "—")}</strong></td></tr>
            <tr><td class="a4-lbl">Data e Orario</td><td><strong>${fmtDateIt(v.GIORNO)}</strong> · ${esc(v.ORARIO || "—")}</td></tr>
            <tr><td class="a4-lbl">Scuolabus Comunale</td><td>${Number(v.SCUOLABUS) > 0 ? `<strong>Concesso (${v.SCUOLABUS} scuolabus · Percorrenza stimata: ${v.KM || 0} km)</strong>` : "Non richiesto / Trasporto autonomo"}</td></tr>
            ${v.NOTE ? `<tr><td class="a4-lbl">Note / Altre date</td><td>${esc(v.NOTE)}</td></tr>` : ""}
          </table>
        </div>

        <div class="a4-sign-row" style="margin-top:32px;">
          <div>San Martino di Venezze, ${fmtDateIt(v.DATAAUT || new Date().toISOString().slice(0, 10))}</div>
          <div style="text-align:center;">
            <strong>Firmato</strong><br/>
            <strong>${esc(v.FIRMA || "Responsabile del Servizio - Dott. Guido Poli")}</strong>
          </div>
        </div>
      </div>
    `;
    document.getElementById("printModalTitle").textContent = "AUTORIZZAZIONE VISITA GUIDATA";
    document.getElementById("printSheetContent").innerHTML = html;
    document.getElementById("printModal").classList.remove("hidden");
  }

  function printVisitsReport(yearFilter = "ALL", onlyBus = false) {
    let rows = (state.db.Visite || []).filter(v => !v._deleted && !v.ANNULLATO);
    if (yearFilter !== "ALL") rows = rows.filter(v => String(v.ANNO) === yearFilter);
    if (onlyBus) rows = rows.filter(v => Number(v.SCUOLABUS) > 0);
    rows.sort((a, b) => String(a.GIORNO || "").localeCompare(String(b.GIORNO || "")));

    const totAl = rows.reduce((s, v) => s + (Number(v.TOTALEAL) || 0), 0);
    const totKm = rows.reduce((s, v) => s + (Number(v.KM) || 0), 0);

    const html = `
      <div class="a4-page a4-page-last">
        <div class="a4-title">COMUNE DI SAN MARTINO DI VENEZZE (RO)</div>
        <div class="a4-num-line">${onlyBus ? "RENDICONTO VIAGGI SCUOLABUS COMUNALE" : "REGISTRO VISITE GUIDATE E USCITE DIDATTICHE"} ${yearFilter !== "ALL" ? "· A.S. " + esc(yearFilter) : ""}</div>

        <table class="a4-cost-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Plesso / Classi</th>
              <th>Destinazione</th>
              <th>Alunni</th>
              <th>Tot.</th>
              <th>Bus</th>
              <th>Km</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(v => `
              <tr>
                <td>${fmtDateIt(v.GIORNO)}</td>
                <td>${esc(v.SCUOLA || "—")} (${esc(v.CLASSI || "—")})</td>
                <td>${esc(v.DESTINAZIONE || "—")}</td>
                <td style="text-align:right;">${v.TOTALEAL || 0}</td>
                <td style="text-align:right;">${v.TOTALE || 0}</td>
                <td style="text-align:center;">${v.SCUOLABUS || 0}</td>
                <td style="text-align:right;">${v.KM || 0}</td>
              </tr>
            `).join("") || `<tr><td colspan="7">Nessun dato trovato.</td></tr>`}
            <tr style="background:#f1f5f9; font-weight:bold;">
              <td colspan="3">TOTALE (${rows.length} uscite)</td>
              <td style="text-align:right;">${totAl}</td>
              <td></td>
              <td></td>
              <td style="text-align:right;">${totKm} km</td>
            </tr>
          </tbody>
        </table>

        <div class="a4-sign-row" style="margin-top:20px;">
          <div>Data stampa: ${new Date().toLocaleDateString("it-IT")}</div>
          <div><strong>Ufficio Segreteria · Comune di San Martino di Venezze</strong></div>
        </div>
      </div>
    `;
    document.getElementById("printModalTitle").textContent = "REPORT VISITE SCUOLE";
    document.getElementById("printSheetContent").innerHTML = html;
    document.getElementById("printModal").classList.remove("hidden");
  }


  // --- CALCOLO CHILOMETRI ANDATA E RITORNO SU MAPPA (Leaflet + Nominatim + OSRM) ---
  const SCHOOL_ORIGINS = {
    "INFANZIA STATALE": "Via Guglielmo Marconi, 45030 San Martino di Venezze RO",
    "INFANZIA PARITARIA": "Via Cavour, 45030 Beverare, San Martino di Venezze RO",
    "PRIMARIA STATALE": "Via Guglielmo Marconi, 45030 San Martino di Venezze RO",
    "SECONDARIA I GRADO": "Via Guglielmo Marconi, 45030 San Martino di Venezze RO"
  };

  let routeMapState = {
    map: null,
    originLayer: null,
    destLayer: null,
    lineLayer: null,
    originCoords: null,
    destCoords: null,
    lastRoundTripKm: 0
  };

  function guessOriginAddress() {
    const plesso = (document.getElementById("v_SCUOLA")?.value || "").toUpperCase();
    for (const [k, addr] of Object.entries(SCHOOL_ORIGINS)) {
      if (plesso.includes(k)) return addr;
    }
    const classi = (document.getElementById("v_CLASSI")?.value || "").toUpperCase();
    if (classi.includes("ORSETTI") || classi.includes("GIRASOLI")) {
      return SCHOOL_ORIGINS["INFANZIA STATALE"];
    }
    return "Piazza Aldo Moro 1, 45030 San Martino di Venezze RO";
  }

  function cleanDestinationForSearch(rawDest) {
    return String(rawDest || "")
      .replace(/\s+E\s+RITORNO\b/gi, "")
      .replace(/\s+ANDATA\s+E\s+RITORNO\b/gi, "")
      .trim();
  }

  function ensureLeafletMap() {
    const mapEl = document.getElementById("v_leaflet_map");
    if (!mapEl || !window.L) return;
    if (!routeMapState.map) {
      const m = L.map("v_leaflet_map").setView([45.106, 11.869], 11);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 18
      }).addTo(m);
      m.on("click", async ev => {
        routeMapState.destCoords = [ev.latlng.lat, ev.latlng.lng];
        document.getElementById("v_route_dest_query").value = `${ev.latlng.lat.toFixed(5)}, ${ev.latlng.lng.toFixed(5)}`;
        await computeOsrmRoute(true);
      });
      routeMapState.map = m;
    }
    setTimeout(() => {
      if (routeMapState.map) routeMapState.map.invalidateSize();
    }, 120);
  }

  async function geocodePlaceIt(query) {
    const q = String(query || "").trim();
    if (!q) return null;
    const coordMatch = q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      return { lat: Number(coordMatch[1]), lon: Number(coordMatch[2]), label: q };
    }
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=it&q=${encodeURIComponent(q)}`;
    const resp = await fetch(url, { headers: { "Accept": "application/json" } });
    if (!resp.ok) throw new Error("Servizio di ricerca indirizzo non disponibile.");
    const data = await resp.json();
    if (!Array.isArray(data) || !data.length) return null;
    return {
      lat: Number(data[0].lat),
      lon: Number(data[0].lon),
      label: data[0].display_name
    };
  }

  async function computeOsrmRoute(skipDestGeocode = false) {
    const sumEl = document.getElementById("v_route_summary");
    try {
      ensureLeafletMap();
      const origQuery = document.getElementById("v_route_origin").value.trim() || guessOriginAddress();
      document.getElementById("v_route_origin").value = origQuery;
      const destQuery = document.getElementById("v_route_dest_query").value.trim();

      if (sumEl) sumEl.textContent = "Calcolo percorso su mappa in corso...";

      const origPlace = await geocodePlaceIt(origQuery);
      if (!origPlace) {
        if (sumEl) sumEl.textContent = "Indirizzo di partenza non trovato: prova a specificare via e comune.";
        return;
      }
      routeMapState.originCoords = [origPlace.lat, origPlace.lon];

      if (!skipDestGeocode) {
        if (!destQuery) {
          if (sumEl) sumEl.textContent = "Inserisci il punto di arrivo oppure clicca sulla mappa.";
          return;
        }
        const destPlace = await geocodePlaceIt(destQuery);
        if (!destPlace) {
          if (sumEl) sumEl.textContent = "Punto di arrivo non trovato su mappa: prova con un indirizzo più preciso o clicca sulla mappa.";
          return;
        }
        routeMapState.destCoords = [destPlace.lat, destPlace.lon];
      }

      if (!routeMapState.destCoords) return;

      const [oLat, oLon] = routeMapState.originCoords;
      const [dLat, dLon] = routeMapState.destCoords;
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${oLon},${oLat};${dLon},${dLat}?overview=full&geometries=geojson`;
      const rResp = await fetch(osrmUrl);
      if (!rResp.ok) throw new Error("Servizio calcolo percorso non disponibile.");
      const rJson = await rResp.json();
      const route = rJson && rJson.routes && rJson.routes[0];
      if (!route) throw new Error("Percorso stradale non trovato tra i due punti.");

      const oneWayKm = Number(route.distance || 0) / 1000;
      const roundTripKm = Math.round(oneWayKm * 2);
      const minsOneWay = Math.round(Number(route.duration || 0) / 60);
      routeMapState.lastRoundTripKm = roundTripKm;

      if (routeMapState.map) {
        if (routeMapState.originLayer) routeMapState.map.removeLayer(routeMapState.originLayer);
        if (routeMapState.destLayer) routeMapState.map.removeLayer(routeMapState.destLayer);
        if (routeMapState.lineLayer) routeMapState.map.removeLayer(routeMapState.lineLayer);

        routeMapState.originLayer = L.circleMarker([oLat, oLon], { radius: 7, color: "#059669", fillColor: "#10b981", fillOpacity: 0.9 })
          .addTo(routeMapState.map).bindPopup("Partenza (Scuola)");
        routeMapState.destLayer = L.circleMarker([dLat, dLon], { radius: 7, color: "#6d28d9", fillColor: "#8b5cf6", fillOpacity: 0.9 })
          .addTo(routeMapState.map).bindPopup("Arrivo");

        const coordsLatLng = (route.geometry?.coordinates || []).map(pt => [pt[1], pt[0]]);
        routeMapState.lineLayer = L.polyline(coordsLatLng, { color: "#6544e8", weight: 4 }).addTo(routeMapState.map);
        routeMapState.map.fitBounds(routeMapState.lineLayer.getBounds(), { padding: [24, 24] });
      }

      if (sumEl) {
        sumEl.innerHTML = `Sola andata: <strong>${oneWayKm.toFixed(1)} km</strong> (~${minsOneWay} min) · <strong>Andata e Ritorno: ${roundTripKm} km</strong>. Premi <strong>✓ Usa Km</strong> per riportarli nel campo.`;
      }
    } catch (err) {
      if (sumEl) sumEl.textContent = "Avviso mappa: " + (err?.message || err);
    }
  }

  function toggleRouteMapPanel(ev) {
    if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
    const panel = document.getElementById("v_route_map_panel");
    const sumEl = document.getElementById("v_route_summary");
    if (!panel) {
      alert("Pannello mappa non trovato nel documento.");
      return;
    }
    const willShow = panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !willShow);
    if (willShow) {
      const origInp = document.getElementById("v_route_origin");
      const destInp = document.getElementById("v_route_dest_query");
      if (origInp) origInp.value = guessOriginAddress();
      if (destInp) {
        const cleaned = cleanDestinationForSearch(document.getElementById("v_DESTINAZIONE")?.value || "");
        if (cleaned) destInp.value = cleaned;
      }
      if (!window.L) {
        if (sumEl) {
          sumEl.textContent = "Libreria mappa non caricata (verifica connessione internet/CDN). Puoi comunque inserire i Km A/R manualmente oppure calcolarli su Google Maps.";
        }
        return;
      }
      ensureLeafletMap();
      if (destInp && destInp.value.trim()) {
        computeOsrmRoute(false);
      } else if (sumEl) {
        sumEl.textContent = "Partenza impostata sulla scuola. Inserisci la destinazione (o clicca sulla mappa) e premi 'Calcola A/R'.";
      }
    }
  }

  // --- MODALE VISITA ---
  let editingVisitExtraDates = [];
  let editingVisitAttachments = [];

  function renderVisitExtraDates() {
    const box = document.getElementById("v_extra_dates_list");
    if (!box) return;
    if (!editingVisitExtraDates.length) {
      box.innerHTML = `<span class="text-xs text-muted">Nessuna data aggiuntiva inserita.</span>`;
      return;
    }
    box.innerHTML = editingVisitExtraDates.map((d, idx) => `
      <div style="display:inline-flex; align-items:center; gap:4px; background:#fff; border:1px solid var(--border); padding:4px 8px; border-radius:6px;">
        <input type="date" data-ed-idx="${idx}" value="${esc(toIsoDateInput(d))}" style="border:none; font-size:12px;" />
        <button type="button" class="btn btn-sm btn-danger" data-ed-del="${idx}" style="padding:2px 6px;">✕</button>
      </div>
    `).join("");

    box.querySelectorAll("input[data-ed-idx]").forEach(inp => {
      inp.addEventListener("change", e => {
        editingVisitExtraDates[Number(e.target.dataset.edIdx)] = e.target.value;
      });
    });
    box.querySelectorAll("button[data-ed-del]").forEach(btn => {
      btn.addEventListener("click", () => {
        editingVisitExtraDates.splice(Number(btn.dataset.edDel), 1);
        renderVisitExtraDates();
      });
    });
  }

  function renderVisitAttachments() {
    const box = document.getElementById("v_attachments_list");
    if (!box) return;
    if (!editingVisitAttachments.length) {
      box.innerHTML = `<div class="text-xs text-muted">Nessun documento allegato.</div>`;
      return;
    }
    box.innerHTML = editingVisitAttachments.map((att, idx) => `
      <div class="attachment-item">
        <div class="attachment-meta">
          <span class="attachment-name">${esc(att.name)}</span>
          <span class="attachment-size">${Math.max(1, Math.round((att.size || 0) / 1024))} KB</span>
        </div>
        <div class="attachment-actions">
          <button type="button" class="btn btn-sm btn-ghost" onclick="window.VisiteApp.openAtt(${idx})">Apri</button>
          <button type="button" class="btn btn-sm btn-danger" onclick="window.VisiteApp.removeAtt(${idx})">✕</button>
        </div>
      </div>
    `).join("");
  }

  function openVisitModal(visitId) {
    const isNew = visitId == null;
    const today = new Date().toISOString().slice(0, 10);
    const row = isNew
      ? {
          ID: 0,
          _version: 1,
          ANNO: "2026-2027",
          RICHIEDENTE: "ISTITUTO COMPRENSIVO DI VILLADOSE",
          DATARICHIESTA: today,
          PROT: "",
          DESTINAZIONE: "",
          SCUOLA: "PRIMARIA STATALE",
          CLASSI: "",
          TOTALEAL: 0,
          TOTALEIN: 0,
          TOTALEAC: 0,
          TOTALE: 0,
          KM: 0,
          GIORNO: today,
          ORARIO: "DALLE ORE 09:00 ALLE ORE 12:30",
          SCUOLABUS: 1,
          NOTE: "",
          DATAAUT: today,
          FIRMA: "Responsabile del Servizio - Dott. Guido Poli",
          ANNULLATO: false,
          DATAANNULLATO: "",
          MOTIVIANNULLATO: "",
          dateSpecifica: [],
          _attachments: []
        }
      : JSON.parse(JSON.stringify((state.db.Visite || []).find(x => Number(x.ID) === Number(visitId)) || {}));

    document.getElementById("v_id").value = row.ID || 0;
    document.getElementById("v_version").value = row._version || 1;
    document.getElementById("visitModalTitle").textContent = row.ID ? `Modifica Visita #${row.ID}` : "Nuova Visita Guidata / Uscita";

    ["ANNO", "RICHIEDENTE", "PROT", "DESTINAZIONE", "SCUOLA", "CLASSI", "TOTALEAL", "TOTALEIN", "TOTALEAC", "TOTALE", "KM", "ORARIO", "SCUOLABUS", "NOTE", "FIRMA", "MOTIVIANNULLATO"].forEach(k => {
      const el = document.getElementById("v_" + k);
      if (el) el.value = row[k] ?? "";
    });
    ["DATARICHIESTA", "GIORNO", "DATAAUT", "DATAANNULLATO"].forEach(k => {
      const el = document.getElementById("v_" + k);
      if (el) el.value = toIsoDateInput(row[k]);
    });
    document.getElementById("v_ANNULLATO").checked = Boolean(row.ANNULLATO);

    editingVisitExtraDates = Array.isArray(row.dateSpecifica) ? row.dateSpecifica.slice() : [];
    editingVisitAttachments = Array.isArray(row._attachments) ? row._attachments.slice() : [];
    renderVisitExtraDates();
    renderVisitAttachments();

    const pBtn = document.getElementById("btnPrintVisitFromModal");
    if (pBtn) pBtn.classList.toggle("hidden", !(Number(row.ID) > 0));

    const tBtn = document.getElementById("btnToggleRouteMap");
    if (tBtn) tBtn.onclick = toggleRouteMapPanel;
    const hBtn = document.getElementById("btnHideRouteMap");
    if (hBtn) hBtn.onclick = () => document.getElementById("v_route_map_panel")?.classList.add("hidden");
    const cBtn = document.getElementById("btnCalcRouteKm");
    if (cBtn) cBtn.onclick = () => computeOsrmRoute(false);
    const aBtn = document.getElementById("btnApplyRouteKm");
    if (aBtn) {
      aBtn.onclick = () => {
        const km = Number(routeMapState.lastRoundTripKm) || 0;
        if (km <= 0) return toast("Calcola prima un percorso sulla mappa.");
        const kmInp = document.getElementById("v_KM");
        if (kmInp) kmInp.value = km;
        toast(`Impostati ${km} km (andata e ritorno).`);
      };
    }

    document.querySelectorAll("#visitTabs .tab-btn").forEach((b, i) => b.classList.toggle("active", i === 0));
    document.querySelectorAll("#visitForm .tab-pane").forEach((p, i) => p.classList.toggle("active", i === 0));
    document.getElementById("visitModal").classList.remove("hidden");
  }

  function saveVisitModal() {
    const id = Number(document.getElementById("v_id").value) || 0;
    const richiedente = document.getElementById("v_RICHIEDENTE").value.trim();
    const destinazione = document.getElementById("v_DESTINAZIONE").value.trim();
    const giorno = document.getElementById("v_GIORNO").value;
    if (!richiedente) return alert("Inserisci l'istituto / ente richiedente.");
    if (!destinazione) return alert("Inserisci la destinazione dell'uscita.");
    if (!giorno) return alert("Inserisci la data principale dell'uscita.");

    const totAl = Number(document.getElementById("v_TOTALEAL").value) || 0;
    const totIn = Number(document.getElementById("v_TOTALEIN").value) || 0;
    const totAc = Number(document.getElementById("v_TOTALEAC").value) || 0;
    const totManual = Number(document.getElementById("v_TOTALE").value) || 0;

    const list = state.db.Visite || [];
    const idx = list.findIndex(x => Number(x.ID) === id && id > 0);
    const rec = {
      ID: idx >= 0 ? id : nextId(list, "ID"),
      _version: idx >= 0 ? (Number(list[idx]._version) || 1) + 1 : 1,
      ANNO: document.getElementById("v_ANNO").value.trim() || "2026-2027",
      RICHIEDENTE: richiedente,
      DATARICHIESTA: document.getElementById("v_DATARICHIESTA").value,
      PROT: document.getElementById("v_PROT").value.trim(),
      DESTINAZIONE: destinazione,
      SCUOLA: document.getElementById("v_SCUOLA").value.trim(),
      CLASSI: document.getElementById("v_CLASSI").value.trim(),
      TOTALEAL: totAl,
      TOTALEIN: totIn,
      TOTALEAC: totAc,
      TOTALE: totManual > 0 ? totManual : (totAl + totIn + totAc),
      KM: Number(document.getElementById("v_KM").value) || 0,
      GIORNO: giorno,
      ORARIO: document.getElementById("v_ORARIO").value.trim(),
      SCUOLABUS: Number(document.getElementById("v_SCUOLABUS").value) || 0,
      NOTE: document.getElementById("v_NOTE").value.trim(),
      DATAAUT: document.getElementById("v_DATAAUT").value,
      FIRMA: document.getElementById("v_FIRMA").value.trim(),
      ANNULLATO: document.getElementById("v_ANNULLATO").checked,
      DATAANNULLATO: document.getElementById("v_DATAANNULLATO").value,
      MOTIVIANNULLATO: document.getElementById("v_MOTIVIANNULLATO").value.trim(),
      dateSpecifica: editingVisitExtraDates.map(toIsoDateInput).filter(Boolean),
      _attachments: editingVisitAttachments
    };

    if (idx >= 0) list[idx] = rec;
    else list.push(rec);

    saveDatabase("Visita salvata");
    document.getElementById("visitModal").classList.add("hidden");
    renderCurrentView();
    toast("Visita guidata salvata correttamente.");
  }

  function openBusBlockModal(blockId) {
    if (!Array.isArray(state.db.BlocchiScuolabus)) state.db.BlocchiScuolabus = [];
    const existing = blockId != null ? state.db.BlocchiScuolabus.find(x => Number(x.ID) === Number(blockId)) : null;
    const today = new Date().toISOString().slice(0, 10);
    document.getElementById("bb_id").value = existing ? existing.ID : "";
    document.getElementById("bb_titolo").value = existing ? existing.titolo : "";
    document.getElementById("bb_dal").value = existing ? toIsoDateInput(existing.DAL) : today;
    document.getElementById("bb_al").value = existing ? toIsoDateInput(existing.AL || existing.DAL) : today;
    document.getElementById("bb_note").value = existing ? (existing.note || "") : "";

    const delBtn = document.getElementById("btnDeleteBusBlock");
    if (delBtn) {
      delBtn.classList.toggle("hidden", !existing);
      delBtn.onclick = () => {
        if (!existing || !confirm("Eliminare questo blocco dal calendario?")) return;
        state.db.BlocchiScuolabus = state.db.BlocchiScuolabus.filter(x => Number(x.ID) !== Number(existing.ID));
        saveDatabase("Blocco rimosso");
        document.getElementById("busBlockModal").classList.add("hidden");
        renderCurrentView();
      };
    }
    document.getElementById("busBlockModal").classList.remove("hidden");
  }

  function saveBusBlockModal() {
    if (!Array.isArray(state.db.BlocchiScuolabus)) state.db.BlocchiScuolabus = [];
    const id = Number(document.getElementById("bb_id").value) || 0;
    const titolo = document.getElementById("bb_titolo").value.trim();
    const dal = document.getElementById("bb_dal").value;
    const al = document.getElementById("bb_al").value || dal;
    const note = document.getElementById("bb_note").value.trim();
    if (!titolo || !dal) return alert("Inserisci descrizione e data iniziale.");
    const idx = state.db.BlocchiScuolabus.findIndex(x => Number(x.ID) === id && id > 0);
    const rec = {
      ID: idx >= 0 ? id : nextId(state.db.BlocchiScuolabus, "ID"),
      _version: idx >= 0 ? (Number(state.db.BlocchiScuolabus[idx]._version) || 1) + 1 : 1,
      titolo,
      DAL: dal,
      AL: al,
      note
    };
    if (idx >= 0) state.db.BlocchiScuolabus[idx] = rec;
    else state.db.BlocchiScuolabus.push(rec);
    saveDatabase("Calendario scuolabus");
    document.getElementById("busBlockModal").classList.add("hidden");
    renderCurrentView();
  }

  // --- SINCRONIZZAZIONE CARTELLA / FILE JSON ---
  function getArchiveSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          fileName: (parsed.fileName || "archivio-visite.json").trim() || "archivio-visite.json",
          folderHint: parsed.folderHint || "",
          folderPath: (parsed.folderPath || "").trim()
        };
      }
    } catch {}
    return { fileName: "archivio-visite.json", folderHint: "", folderPath: "" };
  }

  function saveArchiveSettings(s) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  }

  function openHandleStore() {
    return new Promise(resolve => {
      if (!window.indexedDB) return resolve(null);
      const req = indexedDB.open(FS_DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(FS_STORE_NAME)) {
          req.result.createObjectStore(FS_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  }

  async function idbSetHandle(key, handle) {
    const db = await openHandleStore();
    if (!db) return;
    return new Promise(resolve => {
      const tx = db.transaction(FS_STORE_NAME, "readwrite");
      tx.objectStore(FS_STORE_NAME).put(handle, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  async function idbGetHandle(key) {
    const db = await openHandleStore();
    if (!db) return null;
    return new Promise(resolve => {
      const tx = db.transaction(FS_STORE_NAME, "readonly");
      const req = tx.objectStore(FS_STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  async function verifyPermission(handle) {
    if (!handle) return false;
    const opts = { mode: "readwrite" };
    if ((await handle.queryPermission(opts)) === "granted") return true;
    if ((await handle.requestPermission(opts)) === "granted") return true;
    return false;
  }

  function updateArchiveBanner() {
    const banner = document.getElementById("archiveSyncBanner");
    const titleEl = document.getElementById("archiveBannerTitle");
    const subEl = document.getElementById("archiveBannerSub");
    const dirtyBadge = document.getElementById("unsavedDirtyBadge");
    if (!banner || !titleEl || !subEl) return;

    const settings = getArchiveSettings();
    const pathInfo = settings.folderPath ? ` · Percorso: ${settings.folderPath}` : "";
    if (dirtyBadge) dirtyBadge.classList.toggle("hidden", !fsState.hasUnsavedChanges);

    if (fsState.dirHandle) {
      titleEl.textContent = `Cartella collegata: ${fsState.dirHandle.name} (${settings.fileName})${pathInfo}`;
      subEl.textContent = fsState.hasUnsavedChanges
        ? `Hai apportato modifiche: premi "Salva e Chiudi" per aggiornarle in ${fsState.dirHandle.name}/${settings.fileName}.`
        : `Archivio sincronizzato con la cartella "${fsState.dirHandle.name}".`;
    } else if (fsState.fileHandle) {
      titleEl.textContent = `File condiviso collegato: ${fsState.fileHandle.name}${pathInfo}`;
      subEl.textContent = fsState.hasUnsavedChanges
        ? `Hai apportato modifiche: premi "Salva e Chiudi" per sovrascrivere ${fsState.fileHandle.name}.`
        : `Archivio pronto. Ogni modifica verrà salvata direttamente su ${fsState.fileHandle.name}.`;
    } else {
      titleEl.textContent = `Archivio condiviso (${settings.fileName}) non ancora aperto in questa sessione${pathInfo}`;
      subEl.textContent = `Premi "Apri Archivio" per caricare e collegare ${settings.fileName}.`;
    }
  }

  function mergeIncomingArchive(incoming) {
    if (!incoming || !Array.isArray(incoming.Visite)) {
      throw new Error("Il file selezionato non è un archivio Visite Guidate valido.");
    }
    const map = new Map((state.db.Visite || []).map(x => [Number(x.ID), x]));
    incoming.Visite.forEach(inc => {
      const id = Number(inc.ID);
      const cur = map.get(id);
      if (!cur || (Number(inc._version) || 1) >= (Number(cur._version) || 1)) {
        map.set(id, inc);
      }
    });
    state.db.Visite = Array.from(map.values());

    if (Array.isArray(incoming.BlocchiScuolabus)) {
      const bMap = new Map((state.db.BlocchiScuolabus || []).map(x => [Number(x.ID), x]));
      incoming.BlocchiScuolabus.forEach(inc => bMap.set(Number(inc.ID), inc));
      state.db.BlocchiScuolabus = Array.from(bMap.values());
    }
  }

  async function selectDefaultArchiveFolder() {
    if (!window.showDirectoryPicker) return alert("Usa Chrome o Edge su PC per collegare direttamente una cartella.");
    try {
      const dirHandle = await window.showDirectoryPicker({ mode: "readwrite" });
      fsState.dirHandle = dirHandle;
      fsState.fileHandle = null;
      await idbSetHandle("defaultDirHandle", dirHandle);
      await idbSetHandle("defaultFileHandle", null);
      const s = getArchiveSettings();
      s.folderHint = dirHandle.name;
      saveArchiveSettings(s);
      try {
        const fh = await dirHandle.getFileHandle(s.fileName, { create: false });
        const txt = await (await fh.getFile()).text();
        if (txt.trim()) {
          mergeIncomingArchive(JSON.parse(txt));
          saveDatabase("Allineato", false);
        }
      } catch {}
      updateArchiveBanner();
      renderCurrentView();
      toast(`Cartella "${dirHandle.name}" collegata!`);
    } catch {}
  }

  async function openSharedArchiveFlow() {
    const settings = getArchiveSettings();
    try {
      if (fsState.dirHandle && await verifyPermission(fsState.dirHandle)) {
        try {
          const fh = await fsState.dirHandle.getFileHandle(settings.fileName, { create: false });
          const txt = await (await fh.getFile()).text();
          if (txt.trim()) {
            mergeIncomingArchive(JSON.parse(txt));
            saveDatabase("Archivio aggiornato", false);
            fsState.hasUnsavedChanges = false;
            updateArchiveBanner();
            renderCurrentView();
            toast(`Archivio "${settings.fileName}" caricato!`);
            return;
          }
        } catch {}
      }
      if (fsState.fileHandle && await verifyPermission(fsState.fileHandle)) {
        const txt = await (await fsState.fileHandle.getFile()).text();
        if (txt.trim()) {
          mergeIncomingArchive(JSON.parse(txt));
          saveDatabase("Archivio aggiornato", false);
          fsState.hasUnsavedChanges = false;
          updateArchiveBanner();
          renderCurrentView();
          toast(`Archivio "${fsState.fileHandle.name}" ricaricato!`);
          return;
        }
      }
      if (typeof window.showOpenFilePicker === "function") {
        const [fh] = await window.showOpenFilePicker({
          multiple: false,
          types: [{ description: "Archivio JSON Visite Scuole", accept: { "application/json": [".json"] } }]
        });
        fsState.fileHandle = fh;
        await idbSetHandle("defaultFileHandle", fh);
        const txt = await (await fh.getFile()).text();
        if (txt.trim()) mergeIncomingArchive(JSON.parse(txt));
        saveDatabase("Archivio collegato", false);
        fsState.hasUnsavedChanges = false;
        updateArchiveBanner();
        renderCurrentView();
        toast(`Archivio "${fh.name}" aperto e allineato!`);
      } else {
        const inp = document.createElement("input");
        inp.type = "file";
        inp.accept = ".json,application/json";
        inp.onchange = e => {
          const f = e.target.files[0];
          if (!f) return;
          const r = new FileReader();
          r.onload = ev => {
            try {
              mergeIncomingArchive(JSON.parse(ev.target.result));
              saveDatabase("Importato", false);
              renderCurrentView();
              toast("Archivio importato!");
            } catch (err) { alert(err.message); }
          };
          r.readAsText(f);
        };
        inp.click();
      }
    } catch (err) {
      if (!err || err.name !== "AbortError") alert("Errore apertura file: " + err.message);
    }
  }

  async function saveAndCloseSharedArchive() {
    saveDatabase("Salvataggio archivio", false);
    const settings = getArchiveSettings();
    const payload = JSON.stringify(state.db, null, 2);
    try {
      if (fsState.dirHandle && await verifyPermission(fsState.dirHandle)) {
        const fh = await fsState.dirHandle.getFileHandle(settings.fileName, { create: true });
        const w = await fh.createWritable();
        await w.write(payload);
        await w.close();
        fsState.fileHandle = fh;
        await idbSetHandle("defaultFileHandle", fh);
        fsState.hasUnsavedChanges = false;
        updateArchiveBanner();
        toast(`Salvato direttamente in "${fsState.dirHandle.name}/${settings.fileName}".`);
        return;
      }
      if (fsState.fileHandle && await verifyPermission(fsState.fileHandle)) {
        const w = await fsState.fileHandle.createWritable();
        await w.write(payload);
        await w.close();
        fsState.hasUnsavedChanges = false;
        updateArchiveBanner();
        toast(`Salvato direttamente su "${fsState.fileHandle.name}".`);
        return;
      }
      if (typeof window.showSaveFilePicker === "function") {
        const fh = await window.showSaveFilePicker({
          suggestedName: settings.fileName,
          types: [{ description: "Archivio JSON Visite Scuole", accept: { "application/json": [".json"] } }]
        });
        fsState.fileHandle = fh;
        await idbSetHandle("defaultFileHandle", fh);
        const w = await fh.createWritable();
        await w.write(payload);
        await w.close();
        fsState.hasUnsavedChanges = false;
        updateArchiveBanner();
        toast(`Archivio salvato in "${fh.name}".`);
        return;
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = settings.fileName; a.click();
    URL.revokeObjectURL(url);
    fsState.hasUnsavedChanges = false;
    updateArchiveBanner();
    toast(`File "${settings.fileName}" scaricato.`);
  }

  function renderSettingsView(container) {
    const settings = getArchiveSettings();
    container.innerHTML = `
      <div class="stats-split">
        <div class="panel-card">
          <h3 class="panel-title">1. Cartella Predefinita e File Unico Condiviso</h3>
          <p class="text-sm text-muted">Collega la cartella condivisa dell'ufficio su OneDrive/SharePoint per salvare direttamente su <code>${esc(settings.fileName)}</code>.</p>
          <div class="fieldset-box" style="background: var(--bg-subtle);">
            <div class="field" style="margin-bottom:12px;">
              <label for="set_vis_folder_path">Percorso cartella condivisa (promemoria per entrambi i PC)</label>
              <input type="text" id="set_vis_folder_path" value="${esc(settings.folderPath)}" placeholder="es. C:\\Users\\...\\OneDrive\\VisiteScuole" />
            </div>
            <div class="grid-2" style="align-items:end;">
              <div class="field">
                <label for="set_vis_filename">Nome file unico archivio</label>
                <input type="text" id="set_vis_filename" value="${esc(settings.fileName)}" />
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn btn-primary" id="btnChooseVisFolder">📁 Scegli Cartella</button>
                <button type="button" class="btn btn-secondary" id="btnSaveVisSettings">✓ Salva Impostazioni</button>
              </div>
            </div>
          </div>
          <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:14px;">
            <button type="button" class="btn btn-secondary" id="btnVisOpenNow">📂 Apri e Allinea Archivio</button>
            <button type="button" class="btn btn-primary" id="btnVisSaveNow">💾 Salva Subito su Archivio</button>
          </div>
        </div>

        <div class="panel-card">
          <h3 class="panel-title">2. Esportazione Excel (CSV) &amp; Backup</h3>
          <p class="text-sm text-muted">Puoi scaricare in qualsiasi momento l'elenco completo delle visite in formato CSV apribile con Excel oppure una copia di sicurezza JSON.</p>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-sm btn-ghost" id="btnExportVisCsv">📊 Scarica Tabella Excel (.csv)</button>
            <button type="button" class="btn btn-sm btn-ghost" id="btnExportVisJson">↓ Scarica Copia JSON</button>
          </div>
          <div class="text-xs text-muted mt-12">
            Ultimo aggiornamento locale: <strong>${fmtDateIt(state.db.meta.updatedAt)}</strong> a cura di <strong>${esc(state.db.meta.updatedBy)}</strong>.
          </div>
        </div>
      </div>
    `;

    bindClick("btnChooseVisFolder", selectDefaultArchiveFolder);
    bindClick("btnSaveVisSettings", () => {
      const s = getArchiveSettings();
      const fn = document.getElementById("set_vis_filename").value.trim() || "archivio-visite.json";
      s.fileName = fn.endsWith(".json") ? fn : fn + ".json";
      s.folderPath = document.getElementById("set_vis_folder_path").value.trim();
      saveArchiveSettings(s);
      updateArchiveBanner();
      toast("Impostazioni salvate.");
    });
    bindClick("btnVisOpenNow", openSharedArchiveFlow);
    bindClick("btnVisSaveNow", saveAndCloseSharedArchive);
    bindClick("btnExportVisCsv", () => {
      const headers = ["ID", "AnnoScolastico", "Richiedente", "Plesso", "Classi", "Destinazione", "Data", "Orario", "Alunni", "Insegnanti", "Accompagnatori", "Totale", "Scuolabus", "Km", "DataAutorizzazione", "Annullato"];
      const rows = (state.db.Visite || []).filter(v => !v._deleted).map(v => [
        v.ID, v.ANNO, v.RICHIEDENTE, v.SCUOLA, v.CLASSI, v.DESTINAZIONE, v.GIORNO, v.ORARIO,
        v.TOTALEAL, v.TOTALEIN, v.TOTALEAC, v.TOTALE, v.SCUOLABUS, v.KM, v.DATAAUT, v.ANNULLATO ? "SI" : "NO"
      ]);
      const csv = [headers, ...rows].map(l => l.map(x => `"${String(x ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `Registro-Visite-Scuole-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
      URL.revokeObjectURL(url);
    });
    bindClick("btnExportVisJson", () => {
      const blob = new Blob([JSON.stringify(state.db, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = `archivio-visite-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
      URL.revokeObjectURL(url);
    });
  }

  function bindEvents() {
    document.querySelectorAll(".nav-item").forEach(btn => {
      btn.addEventListener("click", () => setView(btn.dataset.view));
    });
    bindClick("mobileMenuBtn", () => document.getElementById("sidebar").classList.toggle("open"));

    const opInput = document.getElementById("operatorName");
    opInput.value = localStorage.getItem(OPERATOR_KEY) || "";
    opInput.addEventListener("change", () => localStorage.setItem(OPERATOR_KEY, opInput.value.trim()));

    bindClick("btnNewMain", () => openVisitModal(null));
    bindClick("btnOpenSharedArchive", openSharedArchiveFlow);
    bindClick("btnBannerOpenArchive", openSharedArchiveFlow);
    bindClick("btnSaveAndCloseArchive", saveAndCloseSharedArchive);
    bindClick("btnBannerSaveArchive", saveAndCloseSharedArchive);

    document.querySelectorAll("#visitTabs .tab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#visitTabs .tab-btn").forEach(b => b.classList.remove("active"));
        document.querySelectorAll("#visitForm .tab-pane").forEach(p => p.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById(btn.dataset.tab).classList.add("active");
      });
    });

    const autoSumPax = () => {
      const al = Number(document.getElementById("v_TOTALEAL").value) || 0;
      const ins = Number(document.getElementById("v_TOTALEIN").value) || 0;
      const ac = Number(document.getElementById("v_TOTALEAC").value) || 0;
      document.getElementById("v_TOTALE").value = al + ins + ac;
    };
    ["v_TOTALEAL", "v_TOTALEIN", "v_TOTALEAC"].forEach(id => {
      document.getElementById(id).addEventListener("input", autoSumPax);
    });

    bindClick("btnAddVisitExtraDate", () => {
      const base = document.getElementById("v_GIORNO").value || new Date().toISOString().slice(0, 10);
      editingVisitExtraDates.push(base);
      renderVisitExtraDates();
    });

    const attInput = document.getElementById("v_attachments_input");
    if (attInput) {
      attInput.addEventListener("change", e => {
        Array.from(e.target.files || []).forEach(file => {
          const r = new FileReader();
          r.onload = ev => {
            editingVisitAttachments.push({
              name: file.name,
              type: file.type || "application/octet-stream",
              size: file.size,
              dataUrl: ev.target.result
            });
            renderVisitAttachments();
          };
          r.readAsDataURL(file);
        });
        e.target.value = "";
      });
    }

    bindClick("closeVisitModal", () => document.getElementById("visitModal").classList.add("hidden"));
    bindClick("btnCancelVisit", () => document.getElementById("visitModal").classList.add("hidden"));
    bindClick("btnSaveVisit", saveVisitModal);
    bindClick("btnPrintVisitFromModal", () => {
      const id = Number(document.getElementById("v_id").value) || 0;
      if (id > 0) printSingleVisit(id);
    });

    bindClick("closeCvdModal", () => document.getElementById("calVisitDetailModal").classList.add("hidden"));
    bindClick("btnCvdClose", () => document.getElementById("calVisitDetailModal").classList.add("hidden"));
    bindClick("btnCvdEdit", () => {
      if (!activeDetailVisitId) return;
      document.getElementById("calVisitDetailModal").classList.add("hidden");
      openVisitModal(activeDetailVisitId);
    });
    bindClick("btnCvdPrint", () => {
      if (!activeDetailVisitId) return;
      document.getElementById("calVisitDetailModal").classList.add("hidden");
      printSingleVisit(activeDetailVisitId);
    });

    bindClick("closeBusBlockModal", () => document.getElementById("busBlockModal").classList.add("hidden"));
    bindClick("btnCancelBusBlock", () => document.getElementById("busBlockModal").classList.add("hidden"));
    bindClick("btnSaveBusBlock", saveBusBlockModal);

    bindClick("btnToggleRouteMap", toggleRouteMapPanel);
    bindClick("btnHideRouteMap", () => document.getElementById("v_route_map_panel")?.classList.add("hidden"));
    bindClick("btnCalcRouteKm", () => computeOsrmRoute(false));
    bindClick("btnApplyRouteKm", () => {
      const km = Number(routeMapState.lastRoundTripKm) || 0;
      if (km <= 0) return toast("Calcola prima un percorso sulla mappa.");
      const kmInp = document.getElementById("v_KM");
      if (kmInp) kmInp.value = km;
      toast(`Impostati ${km} km (andata e ritorno).`);
    });
    ["v_SCUOLA", "v_CLASSI"].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener("change", () => {
          const origInp = document.getElementById("v_route_origin");
          if (origInp) origInp.value = guessOriginAddress();
        });
      }
    });
    const destMainInp = document.getElementById("v_DESTINAZIONE");
    if (destMainInp) {
      destMainInp.addEventListener("change", () => {
        const qInp = document.getElementById("v_route_dest_query");
        if (qInp) qInp.value = cleanDestinationForSearch(destMainInp.value);
      });
    }

    bindClick("closePrintModal", () => document.getElementById("printModal").classList.add("hidden"));

    document.querySelectorAll(".modal-backdrop").forEach(bd => {
      bd.addEventListener("click", ev => {
        if (ev.target === bd) bd.classList.add("hidden");
      });
    });
  }

  window.VisiteApp = {
    toggleRouteMap: toggleRouteMapPanel,
    calcRouteKm: () => computeOsrmRoute(false),
    applyRouteKm: () => {
      const km = Number(routeMapState.lastRoundTripKm) || 0;
      if (km <= 0) return toast("Calcola prima un percorso sulla mappa.");
      const kmInp = document.getElementById("v_KM");
      if (kmInp) kmInp.value = km;
      toast(`Impostati ${km} km (andata e ritorno).`);
    },
    editVisit: openVisitModal,
    printVisit: printSingleVisit,
    deleteVisit: id => {
      if (!confirm("Eliminare definitivamente questa visita guidata?")) return;
      state.db.Visite = (state.db.Visite || []).filter(x => Number(x.ID) !== Number(id));
      saveDatabase("Visita eliminata");
      renderCurrentView();
      toast("Visita eliminata.");
    },
    openAtt: idx => {
      const att = editingVisitAttachments[idx];
      if (!att || !att.dataUrl) return;
      const w = window.open("", "_blank");
      if (w) w.document.write(`<iframe src="${att.dataUrl}" style="width:100%;height:100vh;border:none;"></iframe>`);
    },
    removeAtt: idx => {
      editingVisitAttachments.splice(idx, 1);
      renderVisitAttachments();
    }
  };

  document.addEventListener("DOMContentLoaded", async () => {
    state.db = loadDatabase();
    bindEvents();
    updateSidebarBadges();
    fsState.dirHandle = await idbGetHandle("defaultDirHandle");
    fsState.fileHandle = await idbGetHandle("defaultFileHandle");
    updateArchiveBanner();
    document.body.className = "view-" + (state.currentView || "dashboard");
    const topbar = document.querySelector(".main-area .topbar");
    if (topbar) topbar.className = "topbar theme-" + (state.currentView || "dashboard");
    renderCurrentView();
  });

  window.addEventListener("beforeunload", e => {
    if (fsState.hasUnsavedChanges) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
})();
