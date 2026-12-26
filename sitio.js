(() => {
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const lim = (v, a, b) => Math.min(b, Math.max(a, v));
  const ABIERTA = '(min-width: 900px) 50vh, 78vw';
  const FRANJA = 26; /* ancho mínimo, en px, de una franja para que se lea como foto */
  const cercanos = new Set();

  /* ---------- Abanico ----------
     p: qué foto está abierta (con decimales mientras se mueve). a: 0 = todas en franjas iguales, 1 = una abierta en 3:4. */
  class Abanico {
    constructor(el) {
      this.el = el;
      this.caja = el.querySelector('.hojas');
      this.hojas = [...el.querySelectorAll('.hoja')];
      this.fotos = this.hojas.map(h => h.querySelector('img'));
      this.foco = this.hojas.map(h => +h.dataset.foco);
      this.n = this.hojas.length;
      this.inicial = +el.dataset.abre;
      this.esInicio = !!el.closest('.inicio');
      this.p = this.meta = this.inicial;
      this.a = this.metaA = 0;
      this.tocado = false;
      this.cuadro = 0;
      this.activa = -1;
      this.anchos = new Array(this.n);
      this.mandos();
      this.gestos();
      this.medir();
    }

    medir() {
      this.C = this.caja.clientWidth;
      this.W = this.hojas[0].offsetWidth;
      /* En pantalla angosta no caben todas las franjas con un ancho que se lea como foto: se ven a lo sumo 2K y el resto se pliega en los bordes. */
      this.K = Math.max(1, Math.round((this.C - this.W) / FRANJA / 2));
      this.dibujar();
    }

    /* Reparte el ancho: la foto abierta mide W y el resto se divide en franjas iguales (solo las 2K más cercanas; las demás miden 0). */
    repartir(p, a) {
      const { C, W, n, K } = this;
      let suma = 0, resto = 0;
      const o = this.anchos, v = this.vis || (this.vis = new Array(n));
      let lo = p - K, hi = p + K;
      if (lo < 0) { hi -= lo; lo = 0; }
      if (hi > n - 1) { lo -= hi - (n - 1); hi = n - 1; }
      for (let i = 0; i < n; i++) {
        const d = Math.max(0, 1 - Math.abs(i - p));
        o[i] = d * d * (3 - 2 * d);
        suma += o[i];
        v[i] = (1 - o[i]) * lim(Math.min(i - lo + 1, hi - i + 1), 0, 1);
        resto += v[i];
      }
      const s = (C - W * suma) / resto;
      const parejo = C / n;
      for (let i = 0; i < n; i++) o[i] = parejo + (o[i] * W + v[i] * s - parejo) * a;
      return o;
    }

    dibujar() {
      const w = this.repartir(this.p, this.a);
      let x = 0;
      for (let i = 0; i < this.n; i++) {
        this.hojas[i].style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
        const dentro = lim(w[i] / 2 - this.foco[i] * this.W, w[i] - this.W, 0);
        this.fotos[i].style.transform = `translate3d(${dentro.toFixed(2)}px,0,0)`;
        x += w[i];
      }
      const act = lim(Math.round(this.meta), 0, this.n - 1);
      if (act !== this.activa) this.activar(act);
    }

    activar(i) {
      this.activa = i;
      this.hojas.forEach((h, k) => { h.firstElementChild.tabIndex = k === i ? 0 : -1; });
      if (this.a > 0 || this.metaA > 0) this.nitida(i);
      if (this.cuenta) {
        this.cuenta.textContent = i + 1;
        this.bAntes.disabled = i === 0;
        this.bDespues.disabled = i === this.n - 1;
      }
    }

    nitida(i) {
      for (const k of [i, i + 1]) {
        const f = this.hojas[k] && this.hojas[k].querySelector('source');
        if (!f || f.sizes === ABIERTA || f.dataset.pide) continue;
        /* La versión grande se baja aparte y se cambia cuando ya está lista: así la foto nunca queda en blanco. */
        f.dataset.pide = 1;
        const g = new Image();
        g.sizes = ABIERTA; g.srcset = f.srcset;
        g.decode().then(() => { f.sizes = ABIERTA; }, () => { delete f.dataset.pide; });
      }
    }

    pedir() {
      if (quieto.matches) {
        this.p = this.meta; this.a = this.metaA; this.dibujar(); return;
      }
      if (!this.cuadro) { this.antes = 0; this.cuadro = requestAnimationFrame(t => this.paso(t)); }
    }

    paso(t) {
      const dt = this.antes ? Math.min(48, t - this.antes) : 16;
      this.antes = t;
      const kp = 1 - Math.exp(-dt / (this.arrastra ? 45 : 110));
      const ka = 1 - Math.exp(-dt / (this.esInicio ? 260 : 150));
      this.p += (this.meta - this.p) * kp;
      this.a += (this.metaA - this.a) * ka;
      const fin = Math.abs(this.meta - this.p) < 0.002 && Math.abs(this.metaA - this.a) < 0.002;
      if (fin) { this.p = this.meta; this.a = this.metaA; }
      this.dibujar();
      this.cuadro = fin ? 0 : requestAnimationFrame(u => this.paso(u));
    }

    abrir(i) {
      this.tocado = true;
      this.metaA = 1;
      this.meta = lim(i, 0, this.n - 1);
      this.nitida(Math.round(this.meta));
      this.pedir();
    }

    /* Qué foto queda bajo el punto x cuando el abanico ya está quieto. */
    bajo(x) {
      const w = this.repartir(Math.round(this.meta), this.metaA);
      let s = 0;
      for (let i = 0; i < this.n; i++) { s += w[i]; if (x < s) return i; }
      return this.n - 1;
    }

    mandos() {
      this.bAntes = this.el.querySelector('[data-antes]');
      this.bDespues = this.el.querySelector('[data-despues]');
      this.cuenta = this.el.querySelector('[data-cuenta]');
      this.bAntes.onclick = () => this.abrir(this.activa - 1);
      this.bDespues.onclick = () => this.abrir(this.activa + 1);
      this.el.addEventListener('keydown', e => {
        const d = { ArrowLeft: -1, ArrowRight: 1, Home: -this.n, End: this.n }[e.key];
        if (!d) return;
        e.preventDefault();
        this.abrir(this.activa + d);
        if (e.target.closest('.hoja')) this.hojas[this.activa === -1 ? 0 : lim(Math.round(this.meta), 0, this.n - 1)].firstElementChild.focus({ preventScroll: true });
      });
    }

    gestos() {
      const c = this.caja;
      let x0 = 0, p0 = 0, ux = 0, ut = 0, v = 0, id = null, movio = false;
      const x = e => e.clientX - c.getBoundingClientRect().left;

      c.addEventListener('pointermove', e => {
        if (e.pointerType === 'mouse' && id === null) {
          if (!e.movementX && !e.movementY) return;
          const i = this.bajo(x(e));
          if (i !== Math.round(this.meta) || this.metaA < 1) this.abrir(i);
          return;
        }
        if (e.pointerId !== id) return;
        const dx = e.clientX - x0;
        if (!movio && Math.abs(dx) > 8) {
          movio = this.arrastra = this.tocado = true;
          this.metaA = 1;
          c.setPointerCapture(id);
        }
        if (!movio) return;
        v = 0.7 * v + 0.3 * ((e.clientX - ux) / Math.max(1, e.timeStamp - ut));
        ux = e.clientX; ut = e.timeStamp;
        this.meta = lim(p0 - dx / (this.W * 0.42), -0.25, this.n - 0.75);
        this.pedir();
      });
      c.addEventListener('pointerdown', e => {
        if (e.button || e.pointerType === 'mouse') return;
        id = e.pointerId; x0 = ux = e.clientX; ut = e.timeStamp; p0 = this.p; v = 0; movio = false;
      });
      const soltar = e => {
        if (e.pointerId !== id) return;
        id = null;
        if (!movio) return;
        this.arrastra = false;
        const salto = Math.abs(v) > 0.35 ? -Math.sign(v) * lim(Math.abs(v) * 0.9, 0.5, 3) : 0;
        let i = Math.round(this.meta + salto);
        if (i === Math.round(p0) && Math.abs(v) > 0.35) i -= Math.sign(v);
        this.abrir(i);
      };
      c.addEventListener('pointerup', soltar);
      c.addEventListener('pointercancel', soltar);
      c.addEventListener('click', e => {
        e.preventDefault();
        if (movio) { movio = false; return; }
        /* Con teclado el clic no trae posición: se abre en grande la foto que tiene el foco. */
        const i = e.detail === 0 ? this.activa : this.bajo(x(e));
        if (i === Math.round(this.meta) && this.metaA === 1) visor.abrir(this.fotos, i, k => this.abrir(k));
        else this.abrir(i);
      });
    }

    /* Mientras la página baja, el abanico se abre y recorre unas fotos; al parar, se asienta en una. */
    alBajar(vh, asienta) {
      const r = this.caja.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      const t = lim((vh - r.top) / (vh * 0.62), 0, 1);
      if (!this.tocado && !this.esInicio) {
        this.metaA = asienta && t > 0.45 ? 1 : lim((t - 0.25) / 0.6, 0, 1);
        const centro = (r.top + r.height / 2 - vh / 2) / vh;
        const m = lim(this.inicial - 3 * centro, 0, this.n - 1);
        this.meta = quieto.matches ? this.inicial : asienta ? Math.round(m) : m;
        if (quieto.matches) this.metaA = 1;
        if (this.metaA > 0.5) this.nitida(Math.round(this.meta));
        this.pedir();
      }
    }
  }

  /* ---------- Visor ---------- */
  const visor = (() => {
    const d = document.querySelector('[data-visor]');
    const im = d.querySelector('[data-visor-img]');
    const cu = d.querySelector('[data-visor-cuenta]');
    const [an, de] = [d.querySelector('[data-antes]'), d.querySelector('[data-despues]')];
    let lista = [], i = 0, alCerrar;
    const grande = f => {
      const s = f.closest('picture').querySelector('source');
      return s.srcset.split(',').pop().trim().split(' ')[0];
    };
    const ver = k => {
      i = lim(k, 0, lista.length - 1);
      const f = lista[i];
      im.style.background = `url("${f.currentSrc || f.src}") center / cover`;
      im.onerror = () => { im.onerror = null; im.src = f.src; };
      im.src = grande(f);
      im.alt = f.alt;
      cu.textContent = `${i + 1} de ${lista.length}`;
      an.disabled = i === 0;
      de.disabled = i === lista.length - 1;
      if (lista[i + 1]) new Image().src = grande(lista[i + 1]);
    };
    an.onclick = () => ver(i - 1);
    de.onclick = () => ver(i + 1);
    d.querySelector('[data-cerrar]').onclick = () => d.close();
    d.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') ver(i - 1);
      if (e.key === 'ArrowRight') ver(i + 1);
    });
    let x0 = null;
    d.addEventListener('pointerdown', e => { x0 = e.isPrimary && !e.target.closest('button') ? e.clientX : null; });
    d.addEventListener('pointerup', e => {
      if (x0 === null) return;
      const dx = e.clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 40) ver(i - Math.sign(dx));
      else if (e.target === d) d.close();
    });
    d.addEventListener('close', () => {
      document.documentElement.classList.remove('con-visor');
      if (alCerrar) alCerrar(i);
    });
    return {
      abrir(l, k, fin) {
        lista = l; alCerrar = fin;
        ver(k);
        document.documentElement.classList.add('con-visor');
        d.showModal();
      }
    };
  })();

  const abanicos = [...document.querySelectorAll('[data-abanico]')].map(e => new Abanico(e));

  /* ---------- La boda completa: el reloj avanza con las fotos ---------- */
  const noche = document.querySelector('.noche');
  const momentos = [...document.querySelectorAll('.momento')].map(el => ({ el, min: +el.dataset.minuto, texto: el.dataset.texto }));
  const hora = document.querySelector('[data-hora]');
  const texto = document.querySelector('[data-texto]:not(.momento)');
  const fotosNoche = momentos.map(m => m.el.querySelector('img'));
  momentos.forEach((m, k) => m.el.querySelector('button').addEventListener('click', () => visor.abrir(fotosNoche, k)));
  let puntos = [], ultima = '', ultimoTexto = '';

  function medirNoche() {
    const y = scrollY;
    puntos = momentos.map(m => { const r = m.el.getBoundingClientRect(); return r.top + y + r.height / 2; });
    /* Dos fotos en la misma fila comparten altura: se separan un poco para que cada hora se lea. */
    for (let k = 0; k < puntos.length - 1; k++) {
      if (Math.abs(puntos[k + 1] - puntos[k]) < 4) {
        const sep = momentos[k].el.offsetHeight * 0.24;
        puntos[k] -= sep; puntos[k + 1] += sep; k++;
      }
    }
  }

  function reloj(vh) {
    const c = scrollY + vh / 2;
    let k = 0;
    while (k < puntos.length - 1 && puntos[k + 1] < c) k++;
    let min = momentos[k].min, cerca = k;
    if (c > puntos[k] && k < puntos.length - 1) {
      const t = (c - puntos[k]) / (puntos[k + 1] - puntos[k]);
      const fila = momentos[k].el.offsetTop === momentos[k + 1].el.offsetTop;
      /* En una misma fila se pasa de una hora a la otra sin horas intermedias: ninguna sería la de una foto a la vista. */
      const u = fila ? +(t > 0.5) : lim((t - 0.3) / 0.4, 0, 1);
      min = Math.round(min + (momentos[k + 1].min - min) * u);
      if (t > 0.5) cerca = k + 1;
    }
    const h = `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
    if (h !== ultima) hora.textContent = ultima = h;
    if (momentos[cerca].texto !== ultimoTexto) texto.textContent = ultimoTexto = momentos[cerca].texto;
  }

  /* ---------- Desplazamiento: una sola lectura por cuadro ---------- */
  let pedido = 0, parada = 0, vh = innerHeight, nocheA = 0, nocheB = 0;

  function medir() {
    vh = innerHeight;
    abanicos.forEach(a => a.medir());
    const y = scrollY, r = noche.getBoundingClientRect();
    nocheA = r.top + y; nocheB = r.bottom + y;
    medirNoche();
    alBajar(true);
  }
  function alBajar(asienta) {
    pedido = 0;
    const y = scrollY;
    for (const a of cercanos) a.alBajar(vh, asienta);
    if (y + vh > nocheA && y < nocheB) reloj(vh);  }
  addEventListener('scroll', () => {
    if (!pedido) pedido = requestAnimationFrame(() => alBajar(false));
    clearTimeout(parada);
    parada = setTimeout(() => alBajar(true), 140);
  }, { passive: true });

  const vista = new IntersectionObserver(es => es.forEach(e => {
    const a = abanicos.find(b => b.el === e.target);
    a.el.classList.toggle('cerca', e.isIntersecting);
    cercanos[e.isIntersecting ? 'add' : 'delete'](a);
  }), { rootMargin: '40% 0px' });
  abanicos.forEach(a => vista.observe(a.el));

  let anchoPrevio = innerWidth, espera;
  addEventListener('resize', () => {
    /* En el teléfono la barra del navegador cambia el alto a cada rato: solo se vuelve a medir si cambió el ancho. */
    if (innerWidth === anchoPrevio && matchMedia('(pointer: coarse)').matches) return;
    anchoPrevio = innerWidth;
    clearTimeout(espera);
    espera = setTimeout(medir, 80);
  });
  /* Con la portada lista, se bajan las demás fotos por secciones y en orden, para que ya estén al llegar. */
  async function adelantar() {
    medir();
    for (const s of document.querySelectorAll('main > section')) {
      const fs = [...s.querySelectorAll('img[loading="lazy"]')];
      fs.forEach(f => { f.loading = 'eager'; });
      await Promise.all(fs.map(f => f.complete || new Promise(ok => { f.addEventListener('load', ok, { once: true }); f.addEventListener('error', ok, { once: true }); })));
    }
  }
  if (document.readyState === 'complete') adelantar();
  else addEventListener('load', adelantar);
  medir();

  /* El abanico de inicio se abre apenas su foto principal está lista. */
  const ini = abanicos[0];
  const foto = ini.fotos[ini.inicial];
  const abrirInicio = () => { ini.metaA = 1; ini.nitida(ini.inicial); ini.pedir(); };
  if (foto.complete) requestAnimationFrame(abrirInicio);
  else { foto.addEventListener('load', abrirInicio, { once: true }); setTimeout(abrirInicio, 1500); }

  /* ---------- Contacto ---------- */
  const f = document.querySelector('[data-contacto]');
  const salida = f.querySelector('[data-mensaje]');
  const enviar = f.querySelector('[data-enviar]');
  const armar = () => {
    let m = `Hola, Kevin. Vi tu página y quiero consultar por fotos para ${f.tipo.value}.`;
    if (f.fecha.value) {
      const [a, me, di] = f.fecha.value.split('-').map(Number);
      if (a > 2000 && a < 2100) m += ` Fecha: ${new Date(a, me - 1, di).toLocaleDateString('es-CR', { day: 'numeric', month: 'long', year: 'numeric' })}.`;
    }
    const l = f.lugar.value.trim().replace(/[.\s]+$/, '');
    if (l) m += ` Lugar: ${l}.`;
    salida.textContent = m;
    enviar.href = `https://wa.me/${f.dataset.numero}?text=${encodeURIComponent(m)}`;
  };
  f.addEventListener('input', armar);
  f.addEventListener('submit', e => { e.preventDefault(); enviar.click(); });
  document.querySelectorAll('.pedir, .noche-cierre a').forEach(a => a.addEventListener('click', () => {
    if (a.dataset.tipo) { f.tipo.value = a.dataset.tipo; armar(); }
  }));
  armar();
})();
