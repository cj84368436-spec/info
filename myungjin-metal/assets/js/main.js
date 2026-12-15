/* ==========================================================================
   (주)명진금속 — v2
   motion / interaction / hero canvas
   ========================================================================== */
(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduceMotion = reduce.matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* ---------------------------------------------------------------- header */
  var hdr = $('#hdr');
  var progressBar = $('#progress');
  var progressFill = progressBar ? progressBar.querySelector('i') : null;
  var dock = $('.dock');
  var scrollQueued = false;

  function onScrollFrame() {
    var y = window.scrollY || window.pageYOffset || 0;
    var doc = document.documentElement;
    var max = (doc.scrollHeight - window.innerHeight) || 1;
    var ratio = Math.min(1, Math.max(0, y / max));

    if (hdr) hdr.classList.toggle('is-scrolled', y > 16);
    if (progressFill) progressFill.style.width = (ratio * 100).toFixed(2) + '%';
    if (dock) dock.classList.toggle('is-on', y > 620);
    scrollQueued = false;
  }
  function onScroll() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(onScrollFrame);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScrollFrame();

  /* ---------------------------------------------------------- mobile menu */
  var burger = $('.burger');
  var mmenu = $('#mmenu');

  function setMenu(open) {
    if (!burger || !mmenu) return;
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    document.body.classList.toggle('menu-open', open);
    if (open) {
      mmenu.hidden = false;
      requestAnimationFrame(function () { mmenu.classList.add('is-open'); });
      document.body.style.overflow = 'hidden';
    } else {
      mmenu.classList.remove('is-open');
      document.body.style.overflow = '';
      window.setTimeout(function () { mmenu.hidden = true; }, reduceMotion ? 0 : 340);
    }
  }
  if (burger && mmenu) {
    burger.addEventListener('click', function () {
      setMenu(burger.getAttribute('aria-expanded') !== 'true');
    });
    mmenu.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && burger.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        burger.focus();
      }
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 1024 && burger.getAttribute('aria-expanded') === 'true') setMenu(false);
    });
  }

  /* ---------------------------------------------------------- active nav */
  var navLinks = $$('.nav a');
  var sections = navLinks.map(function (a) { return $(a.getAttribute('href')); }).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    var navObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navLinks.forEach(function (a) {
          a.classList.toggle('is-active', a.getAttribute('href') === '#' + entry.target.id);
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
    sections.forEach(function (s) { navObs.observe(s); });
  }

  /* -------------------------------------------------------------- reveal */
  var revealEls = $$('.reveal');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var revealObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        revealObs.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    revealEls.forEach(function (el) { revealObs.observe(el); });
  }

  /* ------------------------------------------------------------- count-up */
  var counters = $$('[data-count]');
  function runCount(el) {
    var target = parseFloat(el.getAttribute('data-count')) || 0;
    if (reduceMotion) { el.textContent = String(target); return; }
    var dur = 1500;
    var t0 = null;
    function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(step);
      else el.textContent = String(target);
    }
    requestAnimationFrame(step);
  }
  if ('IntersectionObserver' in window) {
    var countObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        runCount(entry.target);
        countObs.unobserve(entry.target);
      });
    }, { threshold: 0.4 });
    counters.forEach(function (el) { countObs.observe(el); });
  } else {
    counters.forEach(function (el) { el.textContent = el.getAttribute('data-count'); });
  }

  /* -------------------------------------------------------- glow borders */
  $$('.glow').forEach(function (card) {
    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
      card.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
    });
  });

  /* --------------------------------------------------------- hero canvas */
  (function heroFx() {
    var canvas = $('#fx');
    var hero = $('.hero');
    if (!canvas || !hero) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var W = 0, H = 0, dpr = 1;
    var gridCanvas = document.createElement('canvas');
    var gctx = gridCanvas.getContext('2d');

    var mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    var sparks = [];
    var dust = [];
    var running = true;
    var visible = true;
    var start = null;
    var last = 0;

    var CYCLE = 9000;     // beam period (ms)
    var SWEEP = 4600;     // active travel window
    var TILT = -0.2;      // x drift per px of height

    function size() {
      var r = canvas.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildGrid();
      seedDust();
    }

    function buildGrid() {
      gridCanvas.width = Math.round(W * dpr);
      gridCanvas.height = Math.round(H * dpr);
      gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gctx.clearRect(0, 0, W, H);

      var step = W < 720 ? 44 : 74;
      var major = step * 4;

      gctx.lineWidth = 1;
      gctx.strokeStyle = 'rgba(255,255,255,.05)';
      gctx.beginPath();
      for (var x = 0; x <= W; x += step) {
        gctx.moveTo(Math.round(x) + 0.5, 0);
        gctx.lineTo(Math.round(x) + 0.5, H);
      }
      for (var y = 0; y <= H; y += step) {
        gctx.moveTo(0, Math.round(y) + 0.5);
        gctx.lineTo(W, Math.round(y) + 0.5);
      }
      gctx.stroke();

      gctx.strokeStyle = 'rgba(255,255,255,.085)';
      gctx.beginPath();
      for (var x2 = 0; x2 <= W; x2 += major) {
        gctx.moveTo(Math.round(x2) + 0.5, 0);
        gctx.lineTo(Math.round(x2) + 0.5, H);
      }
      for (var y2 = 0; y2 <= H; y2 += major) {
        gctx.moveTo(0, Math.round(y2) + 0.5);
        gctx.lineTo(W, Math.round(y2) + 0.5);
      }
      gctx.stroke();

      /* corner registration ticks */
      gctx.strokeStyle = 'rgba(226,162,76,.30)';
      gctx.beginPath();
      var pad = 34, len = 10;
      gctx.moveTo(pad, pad + len); gctx.lineTo(pad, pad); gctx.lineTo(pad + len, pad);
      gctx.moveTo(W - pad - len, pad); gctx.lineTo(W - pad, pad); gctx.lineTo(W - pad, pad + len);
      gctx.stroke();
    }

    function seedDust() {
      dust = [];
      var n = W < 720 ? 26 : 52;
      for (var i = 0; i < n; i++) {
        dust.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: 0.5 + Math.random() * 1.1,
          vy: -6 - Math.random() * 16,
          vx: (Math.random() - 0.5) * 8,
          a: 0.05 + Math.random() * 0.1
        });
      }
    }

    function spawnSparks(x, y) {
      var n = 1 + (Math.random() < 0.45 ? 1 : 0);
      for (var i = 0; i < n; i++) {
        if (sparks.length > 150) break;
        sparks.push({
          x: x + (Math.random() - 0.5) * 4,
          y: y + (Math.random() - 0.5) * 6,
          vx: 30 + Math.random() * 150,
          vy: -40 - Math.random() * 130,
          life: 0.45 + Math.random() * 0.75,
          age: 0,
          size: Math.random() < 0.3 ? 1.8 : 1
        });
      }
    }

    function beamX(p) {
      return -0.16 * W + p * 1.32 * W;
    }

    function drawBeam(t, dt) {
      var phase = t % CYCLE;
      if (phase > SWEEP + 700) return;
      var p = Math.min(1, phase / SWEEP);
      var ease = p * p * (3 - 2 * p);
      var x0 = beamX(ease);
      var x1 = x0 + TILT * H;
      var fade = Math.sin(Math.min(1, p) * Math.PI);
      fade = 0.25 + 0.75 * fade;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      /* wide bloom */
      var g = ctx.createLinearGradient(x0, 0, x1, H);
      g.addColorStop(0, 'rgba(255,150,50,0)');
      g.addColorStop(0.28, 'rgba(255,170,80,' + (0.10 * fade) + ')');
      g.addColorStop(0.62, 'rgba(255,205,140,' + (0.22 * fade) + ')');
      g.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 26;
      ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x1, H); ctx.stroke();

      /* core */
      ctx.shadowColor = 'rgba(255,170,70,' + (0.9 * fade) + ')';
      ctx.shadowBlur = 18;
      ctx.strokeStyle = 'rgba(255,196,120,' + (0.55 * fade) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x1, H); ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = 'rgba(255,246,230,' + (0.55 * fade) + ')';
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x1, H); ctx.stroke();

      /* hot spot travelling along the sheet */
      var hy = H * 0.6;
      var hx = x0 + TILT * hy;
      var rg = ctx.createRadialGradient(hx, hy, 0, hx, hy, 90);
      rg.addColorStop(0, 'rgba(255,240,210,' + (0.5 * fade) + ')');
      rg.addColorStop(0.35, 'rgba(255,170,70,' + (0.18 * fade) + ')');
      rg.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(hx, hy, 90, 0, Math.PI * 2); ctx.fill();

      /* sparks along the cut */
      if (dt > 0 && Math.random() < 0.85) {
        for (var s = 0; s < 2; s++) {
          var ty = 0.15 + Math.random() * 0.75;
          spawnSparks(x0 + TILT * H * ty, H * ty);
        }
      }
      ctx.restore();
    }

    function drawSparks(dt) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = sparks.length - 1; i >= 0; i--) {
        var s = sparks[i];
        s.age += dt;
        if (s.age >= s.life) { sparks.splice(i, 1); continue; }
        s.vy += 300 * dt;
        s.vx *= 0.985;
        s.x += s.vx * dt;
        s.y += s.vy * dt;

        var k = 1 - s.age / s.life;
        var a = k * k * 0.95;
        ctx.strokeStyle = 'rgba(255,' + Math.round(170 + 70 * k) + ',' + Math.round(90 + 120 * k) + ',' + a.toFixed(3) + ')';
        ctx.lineWidth = s.size * 0.9;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 0.022, s.y - s.vy * 0.022);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawDust(dt) {
      ctx.save();
      for (var i = 0; i < dust.length; i++) {
        var d = dust[i];
        d.y += d.vy * dt;
        d.x += d.vx * dt;
        if (d.y < -10) { d.y = H + 6; d.x = Math.random() * W; }
        if (d.x < -6) d.x = W + 4;
        if (d.x > W + 6) d.x = -4;
        ctx.fillStyle = 'rgba(226,180,120,' + d.a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawScan(t) {
      var period = 7200;
      var p = (t % period) / period;
      var y = p * H;
      var a = Math.sin(p * Math.PI) * 0.05;
      var g = ctx.createLinearGradient(0, y - 40, 0, y + 40);
      g.addColorStop(0, 'rgba(180,210,255,0)');
      g.addColorStop(0.5, 'rgba(180,210,255,' + a + ')');
      g.addColorStop(1, 'rgba(180,210,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, y - 40, W, 80);
    }

    function frame(ts) {
      if (!running || !visible) return;
      if (start === null) { start = ts; last = ts; }
      var t = ts - start;
      var dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;

      mouse.x += (mouse.tx - mouse.x) * 0.06;
      mouse.y += (mouse.ty - mouse.y) * 0.06;
      var ox = (mouse.x - 0.5) * -18;
      var oy = (mouse.y - 0.5) * -12;

      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(gridCanvas, ox, oy, W, H);
      drawScan(t);
      drawBeam(t, dt);
      drawSparks(dt);
      drawDust(dt);

      requestAnimationFrame(frame);
    }

    function drawStatic() {
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(gridCanvas, 0, 0, W, H);
      var x0 = W * 0.52, x1 = x0 + TILT * H;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,196,120,.36)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x1, H); ctx.stroke();
      var rg = ctx.createRadialGradient(x0 + TILT * H * 0.6, H * 0.6, 0, x0 + TILT * H * 0.6, H * 0.6, 80);
      rg.addColorStop(0, 'rgba(255,200,130,.18)');
      rg.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(x0 + TILT * H * 0.6, H * 0.6, 80, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    size();

    if (reduceMotion) {
      drawStatic();
      window.addEventListener('resize', function () { size(); drawStatic(); });
      return;
    }

    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect();
      var x = (e.clientX - r.left) / r.width;
      var y = (e.clientY - r.top) / r.height;
      mouse.tx = x; mouse.ty = y;
      hero.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      hero.style.setProperty('--my', (y * 100).toFixed(1) + '%');
    }, { passive: true });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          visible = entry.isIntersecting;
          if (visible && running) requestAnimationFrame(frame);
        });
      }, { threshold: 0.01 }).observe(hero);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { running = false; }
      else if (visible) { running = true; start = null; requestAnimationFrame(frame); }
    });

    window.addEventListener('resize', function () {
      window.clearTimeout(canvas._rt);
      canvas._rt = window.setTimeout(size, 160);
    });

    requestAnimationFrame(frame);
  })();

  /* ------------------------------------------------------------- tabs */
  function setupTabs(tabSel, panelAttr, panelSel) {
    var tabs = $$(tabSel);
    var panels = $$(panelSel);
    if (!tabs.length || !panels.length) return;

    function activate(tab, focus) {
      var key = tab.getAttribute('data-tab') || tab.getAttribute('data-mat');
      var matched = panels.some(function (p) { return p.getAttribute(panelAttr) === key; });
      if (!matched) return;
      tabs.forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });
      panels.forEach(function (p) {
        var on = p.getAttribute(panelAttr) === key;
        if (on) {
          p.hidden = false;
          requestAnimationFrame(function () { p.classList.add('is-active'); });
        } else {
          p.classList.remove('is-active');
          p.hidden = true;
        }
      });
      if (focus) tab.focus();
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { activate(tab); });
      tab.addEventListener('keydown', function (e) {
        var dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1
                : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!dir) {
          if (e.key === 'Home') { e.preventDefault(); activate(tabs[0], true); }
          if (e.key === 'End') { e.preventDefault(); activate(tabs[tabs.length - 1], true); }
          return;
        }
        e.preventDefault();
        var next = (i + dir + tabs.length) % tabs.length;
        activate(tabs[next], true);
      });
    });
  }
  setupTabs('.proc-tab', 'data-panel', '.proc-panel');
  setupTabs('.mat-chips .chip', 'data-mat', '.mat-panels .mat-panel');

  /* ---------------------------------------------------------- portfolio */
  var filters = $$('.filter');
  var items = $$('#grid .item');
  var countEl = $('#portfolio [data-count-filter]');
  var currentFilter = 'all';

  function applyFilter(key) {
    currentFilter = key;
    var shown = 0;
    items.forEach(function (item) {
      var match = key === 'all' || item.getAttribute('data-cat') === key;
      item.classList.toggle('is-hide', !match);
      item.classList.remove('is-show');
      if (match) {
        shown++;
        void item.offsetWidth;
        item.classList.add('is-show');
      }
    });
    filters.forEach(function (f) {
      var def = f.getAttribute('data-filter');
      var on = def === key;
      f.classList.toggle('is-active', on);
      f.setAttribute('aria-selected', String(on));
    });
    if (countEl) countEl.textContent = String(shown);
  }
  filters.forEach(function (f) {
    f.addEventListener('click', function () { applyFilter(f.getAttribute('data-filter')); });
  });
  applyFilter('all');

  /* ----------------------------------------------------------- lightbox */
  var lb = $('#lb');
  var lbFig = lb ? lb.querySelector('.lb-fig') : null;
  var lbCap = $('#lbCap');
  var lbCount = $('#lbCount');
  var lbImg = null;
  var triggers = [];
  var current = -1;
  var lastFocus = null;

  function visibleTriggers() {
    return $$('[data-src]').filter(function (el) {
      return !el.closest('.is-hide');
    });
  }
  function ensureImg() {
    if (!lbImg) {
      lbImg = document.createElement('img');
      lbImg.alt = '';
      lbImg.decoding = 'async';
      lbFig.insertBefore(lbImg, lbCap);
    }
    return lbImg;
  }
  function show(i) {
    if (!triggers.length) return;
    current = (i + triggers.length) % triggers.length;
    var el = triggers[current];
    var img = ensureImg();
    img.alt = el.getAttribute('data-cap') || '';
    img.src = el.getAttribute('data-src');
    lbCap.textContent = el.getAttribute('data-cap') || '';
    lbCount.textContent = (current + 1) + ' / ' + triggers.length;
  }
  function openLb(el) {
    triggers = visibleTriggers();
    var idx = triggers.indexOf(el);
    if (idx < 0) triggers = [el], idx = 0;
    lastFocus = document.activeElement;
    show(idx);
    lb.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(function () { lb.classList.add('is-open'); });
    lb.querySelector('.lb-close').focus();
  }
  function closeLb() {
    lb.classList.remove('is-open');
    document.body.style.overflow = '';
    window.setTimeout(function () {
      lb.hidden = true;
      if (lbImg) lbImg.removeAttribute('src');
    }, reduceMotion ? 0 : 260);
    if (lastFocus) lastFocus.focus();
  }

  if (lb) {
    document.addEventListener('click', function (e) {
      var t = e.target.closest('[data-src]');
      if (t) { e.preventDefault(); openLb(t); }
    });
    lb.addEventListener('click', function (e) {
      if (e.target === lb || e.target.closest('.lb-close')) closeLb();
      else if (e.target.closest('.prev')) show(current - 1);
      else if (e.target.closest('.next')) show(current + 1);
    });
    window.addEventListener('keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'Escape') closeLb();
      else if (e.key === 'ArrowLeft') show(current - 1);
      else if (e.key === 'ArrowRight') show(current + 1);
      else if (e.key === 'Tab') {
        var f = $$('button', lb);
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  /* --------------------------------------------------------------- form */
  var form = $('#quoteForm');
  var status = $('#formStatus');

  function field(name) {
    var el = form.querySelector('[name="' + name + '"]');
    return el && el.value ? el.value.trim() : '';
  }
  function buildMessage() {
    return [
      '[명진금속 견적 문의]',
      '',
      '회사·성함: ' + (field('name') || '-'),
      '연락처: ' + (field('phone') || '-'),
      '재질·두께: ' + (field('material') || '-'),
      '수량: ' + (field('qty') || '-'),
      '',
      '문의 내용:',
      (field('message') || '-')
    ].join('\n');
  }

  if (form) {
    form.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-send]');
      if (!btn) return;
      var kind = btn.getAttribute('data-send');
      var text = buildMessage();
      var subject = '견적 문의' + (field('name') ? ' - ' + field('name') : '');

      if (kind === 'mail') {
        window.location.href = 'mailto:cs8436@naver.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text);
        status.textContent = '메일 앱이 열리면 도면 파일을 첨부해 보내주세요.';
      } else if (kind === 'sms') {
        var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent);
        window.location.href = 'sms:01056508436' + (isIOS ? '&' : '?') + 'body=' + encodeURIComponent(text);
        status.textContent = '문자 앱이 열리면 그대로 전송해 주세요.';
      } else if (kind === 'copy') {
        var done = function () { status.textContent = '문의 내용을 복사했습니다. 문자나 메일, 카카오톡에 붙여넣어 보내주세요.'; };
        var fail = function () { status.textContent = '복사가 되지 않으면 내용을 직접 선택해 복사해 주세요.'; };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(fail);
        } else {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.top = '-1000px';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); done(); } catch (err) { fail(); }
          document.body.removeChild(ta);
        }
      }
    });
  }

  /* --------------------------------------------------- smooth anchor fix */
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href');
    if (!id || id === '#') return;
    var target = document.querySelector(id);
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', id);
  });
})();
