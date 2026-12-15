/* (주)명진금속 — 1차 시안 스크립트 */
(function () {
  'use strict';

  var header = document.getElementById('siteHeader');
  var menuToggle = document.querySelector('.menu-toggle');
  var mobileMenu = document.getElementById('mobileMenu');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- header state ---------- */
  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    header.classList.toggle('is-scrolled', y > 12);
    var dock = document.querySelector('.float-dock');
    if (dock) dock.classList.toggle('is-visible', y > 520);
  }
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---------- mobile menu ---------- */
  function setMenu(open) {
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    if (open) {
      mobileMenu.hidden = false;
    } else {
      mobileMenu.hidden = true;
    }
  }
  if (menuToggle && mobileMenu) {
    setMenu(false);
    menuToggle.addEventListener('click', function () {
      setMenu(menuToggle.getAttribute('aria-expanded') !== 'true');
    });
    mobileMenu.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        menuToggle.focus();
      }
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 980 && menuToggle.getAttribute('aria-expanded') === 'true') setMenu(false);
    });
  }

  /* ---------- active nav ---------- */
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav a'));
  var sections = navLinks
    .map(function (a) { return document.querySelector(a.getAttribute('href')); })
    .filter(Boolean);

  if ('IntersectionObserver' in window && sections.length) {
    var navObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navLinks.forEach(function (a) {
          a.classList.toggle('is-active', a.getAttribute('href') === '#' + entry.target.id);
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
    sections.forEach(function (s) { navObserver.observe(s); });
  }

  window.addEventListener('scroll', function () {
    if ((window.scrollY || 0) < 140) {
      navLinks.forEach(function (a) { a.classList.remove('is-active'); });
    }
  }, { passive: true });

  /* ---------- reveal on scroll ---------- */
  var revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  if (reduceMotion) {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
    revealEls = [];
  } else {
    var revealCheck = function () {
      var vh = window.innerHeight || document.documentElement.clientHeight;
      for (var i = revealEls.length - 1; i >= 0; i--) {
        var el = revealEls[i];
        var box = el.getBoundingClientRect();
        if (box.top < vh - 40 && box.bottom > 0) {
          el.classList.add('is-in');
          revealEls.splice(i, 1);
        }
      }
    };
    var ticking = false;
    var onRevealScroll = function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { ticking = false; revealCheck(); });
    };
    window.addEventListener('scroll', onRevealScroll, { passive: true });
    window.addEventListener('resize', onRevealScroll);
    window.addEventListener('load', revealCheck);
    window.addEventListener('hashchange', function () { window.setTimeout(revealCheck, 320); });
    revealCheck();
    window.setTimeout(revealCheck, 500);
    revealEls.forEach(function (el, i) { el.style.transitionDelay = (Math.min(i % 4, 3) * 55) + 'ms'; });
  }

  /* ---------- lightbox ---------- */
  var lightbox = document.getElementById('lightbox');
  var lbFigure = lightbox ? lightbox.querySelector('.lb-figure') : null;
  var lbCaption = document.getElementById('lbCaption');
  var lbCount = document.getElementById('lbCount');
  var lbImage = null;

  function getLbImage() {
    if (!lbImage) {
      lbImage = document.createElement('img');
      lbImage.alt = '';
      lbImage.decoding = 'async';
      lbFigure.insertBefore(lbImage, lbCaption);
    }
    return lbImage;
  }
  var triggers = Array.prototype.slice.call(document.querySelectorAll('[data-src]'));
  var current = -1;
  var lastFocused = null;

  // gallery tiles: show caption on hover
  document.querySelectorAll('#gallery button[data-caption]').forEach(function (btn) {
    btn.setAttribute('data-cap', '');
    btn.dataset.cap = btn.dataset.caption;
  });

  function preload(index) {
    var item = triggers[(index + triggers.length) % triggers.length];
    if (item) { var img = new Image(); img.src = item.dataset.src; }
  }

  function show(index) {
    if (!triggers.length) return;
    current = (index + triggers.length) % triggers.length;
    var item = triggers[current];
    var img = getLbImage();
    img.alt = item.dataset.caption || '';
    img.src = item.dataset.src;
    lbCaption.textContent = item.dataset.caption || '';
    lbCount.textContent = (current + 1) + ' / ' + triggers.length;
    preload(current + 1);
    preload(current - 1);
  }

  function openLightbox(index) {
    lastFocused = document.activeElement;
    show(index);
    lightbox.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(function () { lightbox.classList.add('is-open'); });
    lightbox.querySelector('.lb-close').focus();
  }

  function closeLightbox() {
    lightbox.classList.remove('is-open');
    document.body.style.overflow = '';
    window.setTimeout(function () {
      lightbox.hidden = true;
      if (lbImage) lbImage.removeAttribute('src');
    }, reduceMotion ? 0 : 200);
    if (lastFocused) lastFocused.focus();
  }

  triggers.forEach(function (el, i) {
    el.addEventListener('click', function () { openLightbox(i); });
  });

  if (lightbox) {
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox || e.target.closest('.lb-close')) closeLightbox();
      else if (e.target.closest('.lb-prev')) show(current - 1);
      else if (e.target.closest('.lb-next')) show(current + 1);
    });
    window.addEventListener('keydown', function (e) {
      if (lightbox.hidden) return;
      if (e.key === 'Escape') closeLightbox();
      else if (e.key === 'ArrowLeft') show(current - 1);
      else if (e.key === 'ArrowRight') show(current + 1);
      else if (e.key === 'Tab') {
        var f = lightbox.querySelectorAll('button');
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  /* ---------- quote form ---------- */
  var form = document.getElementById('quoteForm');
  var statusEl = document.getElementById('formStatus');

  function buildMessage() {
    var get = function (name) {
      var el = form.querySelector('[name="' + name + '"]');
      return el && el.value ? el.value.trim() : '';
    };
    var lines = [
      '[명진금속 견적 문의]',
      '',
      '회사·성함: ' + (get('name') || '-'),
      '연락처: ' + (get('phone') || '-'),
      '재질·두께: ' + (get('material') || '-'),
      '수량: ' + (get('qty') || '-'),
      '',
      '문의 내용:',
      (get('message') || '-')
    ];
    return lines.join('\n');
  }

  if (form) {
    form.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-send]');
      if (!btn) return;
      var kind = btn.dataset.send;
      var text = buildMessage();
      var subject = '견적 문의' + (form.querySelector('[name="name"]').value ? ' - ' + form.querySelector('[name="name"]').value.trim() : '');

      if (kind === 'mail') {
        window.location.href = 'mailto:cs8436@naver.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text);
        statusEl.textContent = '메일 앱이 열리면 도면 파일을 첨부해 보내주세요.';
      } else if (kind === 'sms') {
        var isIOS = /iP(hone|ad|od)/.test(navigator.userAgent);
        window.location.href = 'sms:01056508436' + (isIOS ? '&' : '?') + 'body=' + encodeURIComponent(text);
        statusEl.textContent = '문자 앱이 열리면 그대로 전송해 주세요.';
      } else if (kind === 'copy') {
        var done = function () { statusEl.textContent = '문의 내용을 복사했습니다. 문자나 메일, 카카오톡에 붙여넣어 보내주세요.'; };
        var fail = function () { statusEl.textContent = '복사가 되지 않으면 내용을 직접 선택해 복사해 주세요.'; };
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
})();
