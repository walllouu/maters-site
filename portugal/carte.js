// Affiche un tracé GPX sur une carte, avec son profil d'altitude. Rien n'est chargé avant le premier toucher.
(() => {
  let lib;
  const leaflet = () => lib ||= new Promise((ok, ko) => {
    const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'leaflet/leaflet.css'; document.head.append(c);
    const s = document.createElement('script'); s.src = 'leaflet/leaflet.js'; s.onload = ok;
    s.onerror = () => { lib = null; s.remove(); ko(); }; document.head.append(s);
  });
  const rad = Math.PI / 180;
  const dist = (a, b) => 111.195 * Math.hypot(b[0] - a[0], (b[1] - a[1]) * Math.cos(a[0] * rad));
  async function lire(url) {
    const r = await fetch(url); if (!r.ok) throw 0;
    const x = new DOMParser().parseFromString(await r.text(), 'application/xml');
    let d = 0; const pts = [];
    const segs = [...x.getElementsByTagName('trkseg')].map(s => {
      let p; return [...s.getElementsByTagName('trkpt')].map(t => {
        const q = [+t.getAttribute('lat'), +t.getAttribute('lon')];
        if (p) d += dist(p, q); p = q;
        pts.push({ q, d, e: +(t.getElementsByTagName('ele')[0]?.textContent || 0) }); return q;
      });
    }).filter(s => s.length);
    if (!pts.length) throw 0;
    return { segs, pts, d };
  }
  function profil(box, g, suivre) {
    const W = 600, H = 90, N = 200, hs = Array.from({ length: N }, () => []);
    g.pts.forEach(p => hs[Math.min(N - 1, p.d / g.d * N | 0)].push(p.e));
    let v = g.pts[0].e; const m = hs.map(s => s.length ? v = s.reduce((a, b) => a + b) / s.length : v);
    const max = Math.max(...g.pts.map(p => p.e)), min = Math.min(0, ...m), ech = Math.max(max, 60) - min;
    const l = m.map((e, i) => `${(i * W / (N - 1)).toFixed(1)} ${(H - 2 - (e - min) / ech * (H - 8)).toFixed(1)}`).join(' ');
    box.innerHTML = `<p class="lu"><span>Altitude</span><span>max ${Math.round(max)} m</span></p><div class="pr"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path fill="#CBD2C4" d="M0 ${H}L${l} ${W} ${H}z"/><path fill="none" stroke="#384F52" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" d="M${l}"/></svg><i hidden></i></div>`;
    const z = box.querySelector('.pr'), i = z.querySelector('i'), t = box.querySelectorAll('.lu span');
    const va = ev => {
      const r = z.getBoundingClientRect(), f = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), d = f * g.d;
      let a = 0, b = g.pts.length - 1; while (a < b) { const c = a + b >> 1; g.pts[c].d < d ? a = c + 1 : b = c; }
      const p = g.pts[a]; i.hidden = false; i.style.left = f * 100 + '%';
      t[0].textContent = 'Km ' + Math.round(d); t[1].textContent = Math.round(p.e) + ' m'; suivre(p.q);
    };
    z.addEventListener('pointerdown', va); z.addEventListener('pointermove', va);
  }
  async function ouvrir(li, zone) {
    zone.innerHTML = '<p class="etat" role="status">Chargement de la carte…</p>';
    let g; try { [g] = await Promise.all([lire(li.dataset.gpx), leaflet()]); }
    catch { zone.innerHTML = '<p class="etat" role="status">La carte ne se charge pas. Vérifie ta connexion, puis referme et rouvre l\'étape.</p>'; return; }
    zone.innerHTML = '<div class="cadre"><div class="carte"></div><button type="button" class="gr">Agrandir</button><div class="alti"></div></div>';
    const cadre = zone.firstChild, bt = cadre.querySelector('.gr'), tactile = matchMedia('(pointer:coarse)').matches;
    const map = L.map(cadre.firstChild, { scrollWheelZoom: false, dragging: !tactile, zoomSnap: .25, zoomControl: false });
    L.control.zoom({ zoomInTitle: 'Zoomer', zoomOutTitle: 'Dézoomer' }).addTo(map);
    map.attributionControl.setPrefix(false);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
    const li1 = L.polyline(g.segs, { color: '#fff', weight: 8, opacity: .9, interactive: false }).addTo(map);
    L.polyline(g.segs, { color: '#D94000', weight: 4, interactive: false }).addTo(map);
    const pt = (q, c, n) => L.circleMarker(q, { radius: 7, color: '#fff', weight: 3, fillColor: c, fillOpacity: 1 }).bindTooltip(n).addTo(map);
    pt(g.pts[0].q, '#384F52', 'Départ'); pt(g.pts.at(-1).q, '#D94000', 'Arrivée');
    const cadrer = () => map.fitBounds(li1.getBounds(), { padding: [22, 22], animate: false }); cadrer();
    let m; profil(zone.querySelector('.alti'), g, q => m ? m.setLatLng(q) : m = L.circleMarker(q, { radius: 8, color: '#26383A', weight: 3, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(map));
    const plein = on => {
      cadre.classList.toggle('plein', on); document.documentElement.classList.toggle('fige', on);
      bt.textContent = on ? 'Fermer' : 'Agrandir'; map.scrollWheelZoom[on ? 'enable' : 'disable']();
      if (tactile) map.dragging[on ? 'enable' : 'disable'](); map.invalidateSize({ animate: false }); cadrer();
    };
    bt.onclick = () => plein(!cadre.classList.contains('plein'));
    cadre.addEventListener('keydown', e => { if (e.key === 'Escape' && cadre.classList.contains('plein')) { plein(false); bt.focus(); } });
  }
  document.querySelectorAll('.j li').forEach((li, k) => {
    const a = li.querySelector('a'), b = document.createElement('button'), zone = document.createElement('div');
    li.dataset.gpx = a.getAttribute('href');
    b.type = 'button'; b.className = 'voir'; b.innerHTML = a.innerHTML; b.querySelector('.fl').remove();
    b.insertAdjacentHTML('beforeend', '<span class="vc"><span>Voir</span> la carte</span>');
    zone.className = 'zone'; zone.id = 'trace' + k; zone.hidden = true;
    b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', zone.id);
    const tl = document.createElement('a'); tl.className = 'tl'; tl.href = li.dataset.gpx; tl.download = '';
    tl.textContent = 'Télécharger ce GPX';
    const vue = document.createElement('div'); zone.append(vue, tl);
    a.replaceWith(b, zone); li.classList.add('ok');
    b.onclick = () => {
      const o = zone.hidden; zone.hidden = !o; li.classList.toggle('ouvert', o);
      b.setAttribute('aria-expanded', o); b.querySelector('.vc span').textContent = o ? 'Fermer' : 'Voir';
      if (o && !vue.querySelector('.carte')) ouvrir(li, vue);
    };
  });
})();
