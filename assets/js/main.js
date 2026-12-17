'use strict';

document.addEventListener('DOMContentLoaded', function () {
  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* ---- Top bar background once scrolled ---- */
  var topbar = document.querySelector('.topbar');
  function onScroll() {
    if (topbar) topbar.classList.toggle('is-scrolled', window.scrollY > 40);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---- Mobile menu ---- */
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  function setMenu(open) {
    if (!toggle || !nav) return;
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  }
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      setMenu(toggle.getAttribute('aria-expanded') !== 'true');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        toggle.focus();
      }
    });
  }

  /* ---- Highlight current section in nav + reveal on scroll ---- */
  if ('IntersectionObserver' in window) {
    var links = nav ? Array.prototype.slice.call(nav.querySelectorAll('a[href^="#"]')) : [];
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        links.forEach(function (a) {
          if (a.getAttribute('href') === '#' + entry.target.id) a.setAttribute('aria-current', 'true');
          else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('main section[id]').forEach(function (s) { spy.observe(s); });

    var reveal = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          reveal.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -10% 0px' });
    document.querySelectorAll('.section').forEach(function (el) {
      el.classList.add('reveal');
      reveal.observe(el);
    });
  }

  setupIntro();

  /* ---- Booking form (Formspree) ---- */
  var form = document.getElementById('booking-form');
  var status = document.getElementById('form-status');
  if (!form || !status || !window.fetch) return; // without JS the form still posts normally

  function setStatus(msg, kind) {
    status.textContent = msg;
    status.className = 'form-status' + (kind ? ' is-' + kind : '');
  }

  form.addEventListener('input', function (e) {
    var el = e.target;
    if (el.getAttribute('aria-invalid') === 'true' && el.checkValidity()) el.removeAttribute('aria-invalid');
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    var firstInvalid = null;
    Array.prototype.forEach.call(form.querySelectorAll('input, textarea'), function (el) {
      if (el.name === '_gotcha' || el.type === 'hidden') return;
      if (typeof el.value === 'string' && el.type !== 'date') el.value = el.value.trim();
      var ok = el.checkValidity();
      if (ok) el.removeAttribute('aria-invalid');
      else {
        el.setAttribute('aria-invalid', 'true');
        if (!firstInvalid) firstInvalid = el;
      }
    });
    if (firstInvalid) {
      setStatus('Please fill in your name, a valid email, and a short message.', 'error');
      firstInvalid.focus();
      return;
    }

    var button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    setStatus('Sending…');

    fetch(form.action, {
      method: 'POST',
      body: new FormData(form),
      headers: { Accept: 'application/json' }
    })
      .then(function (res) {
        if (res.ok) {
          form.reset();
          setStatus('Thanks! Your request was sent. You will hear back soon.', 'ok');
          return;
        }
        return res.json().catch(function () { return {}; }).then(function (data) {
          var msg = data && data.errors && data.errors.length
            ? data.errors.map(function (er) { return er.message; }).join(' ')
            : 'Something went wrong. Please try again in a moment.';
          setStatus(msg, 'error');
        });
      })
      .catch(function () {
        setStatus('Network error. Check your connection and try again.', 'error');
      })
      .then(function () { button.disabled = false; });
  });
});

/*
 * Hero intro: the film plays once, muted. Its last frame is the deadmellow logo;
 * at that moment an identical static logo is laid exactly over it, the film fades
 * away, and the logo glides into its place in the page layout.
 */
function setupIntro() {
  var hero = document.querySelector('.hero');
  var video = hero && hero.querySelector('.hero-video');
  var logo = hero && hero.querySelector('.hero-logo img');
  var skipBtn = hero && hero.querySelector('.intro-skip');
  var replayBtn = hero && hero.querySelector('.intro-replay');
  if (!hero || !video || !logo) return;

  // Where the logo sits in the film's final frame, as fractions of the frame.
  var LOGO_IN_FRAME = { left: 0.34271, top: 0.29750, width: 0.31771 };

  // assets/js/intro-gate.js already decided (before first paint) whether to play.
  var root = document.documentElement;
  if (!root.classList.contains('intro-pending')) return;

  var done = false;
  var startTimer = null;
  var settleTimer = null;
  var run = 0; // bumps on every (re)start so stale callbacks from a previous run are ignored

  function show(btn, on) { if (btn) btn.hidden = !on; }

  function frameRectOfLogo() {
    var r = video.getBoundingClientRect();
    var vw = video.videoWidth || 1920, vh = video.videoHeight || 800;
    var s = Math.max(r.width / vw, r.height / vh);        // object-fit: cover
    var rw = vw * s, rh = vh * s;
    var ox = r.left + (r.width - rw) / 2, oy = r.top + (r.height - rh) / 2;
    return { left: ox + LOGO_IN_FRAME.left * rw, top: oy + LOGO_IN_FRAME.top * rh, width: LOGO_IN_FRAME.width * rw };
  }

  function cleanup() {
    logo.style.transition = '';
    logo.style.transform = '';
    logo.style.opacity = '';
    hero.classList.remove('is-morphing');
    show(replayBtn, true);
  }

  function finish(morph) {
    if (done) return;
    done = true;
    clearTimeout(startTimer);
    show(skipBtn, false);

    if (!morph) {
      video.pause();
      hero.classList.remove('is-intro');
      hero.classList.add('is-outro');
      show(replayBtn, true);
      return;
    }

    // 1. Lay the static logo exactly over the film's logo.
    var to = logo.getBoundingClientRect();
    var from = frameRectOfLogo();
    var k = from.width / to.width;
    hero.classList.add('is-morphing');
    logo.style.transition = 'none';
    logo.style.opacity = '1';
    logo.style.transform = 'translate(' + (from.left - to.left) + 'px,' + (from.top - to.top) + 'px) scale(' + k + ')';

    // 2. Let the film fade out underneath it, then 3. glide the logo home.
    hero.classList.remove('is-intro');
    hero.classList.add('is-outro');
    void logo.offsetWidth; // commit the starting position before animating
    requestAnimationFrame(function () {
      logo.style.transition = 'transform 1.4s cubic-bezier(.65,0,.25,1) .7s';
      logo.style.transform = 'none';
    });
    var settled = false;
    var myRun = run;
    function onEnd(e) {
      if (settled || myRun !== run || (e && e.propertyName !== 'transform')) return;
      settled = true;
      logo.removeEventListener('transitionend', onEnd);
      cleanup();
    }
    logo.addEventListener('transitionend', onEnd);
    settleTimer = setTimeout(onEnd, 2600); // safety net if transitionend never fires
  }

  function start() {
    run++;
    var myRun = run;
    done = false;
    clearTimeout(startTimer);
    clearTimeout(settleTimer);
    // Reset any half-finished glide from a previous run.
    logo.style.transition = '';
    logo.style.transform = '';
    logo.style.opacity = '';
    hero.classList.remove('is-morphing');
    show(replayBtn, false);
    show(skipBtn, true);
    hero.classList.remove('is-outro');
    hero.classList.add('is-intro');
    root.classList.remove('intro-pending');
    video.muted = true;
    video.preload = 'auto';
    try { video.currentTime = 0; } catch (e) { /* not loaded yet */ }
    // If the film can't start promptly (slow network, autoplay blocked), skip it.
    startTimer = setTimeout(function () { if (video.paused || video.readyState < 3) finish(false); }, 6000);
    var p = video.play();
    if (p && p.catch) p.catch(function () { if (myRun === run) finish(false); });
  }

  video.addEventListener('playing', function () { clearTimeout(startTimer); });
  video.addEventListener('ended', function () { finish(true); });
  // <source> elements fire 'error' as the browser skips ones it won't use (e.g. the
  // phone-sized file on a desktop). Only give up once no source is left to try.
  video.addEventListener('error', function () {
    setTimeout(function () {
      if (video.error || video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) finish(false);
    }, 0);
  }, true);
  if (skipBtn) skipBtn.addEventListener('click', function () { finish(false); });
  if (replayBtn) replayBtn.addEventListener('click', start);

  // A tab opened in the background shouldn't burn through (or time out) the intro
  // unseen: wait until it's actually visible.
  if (document.hidden) {
    document.addEventListener('visibilitychange', function onVisible() {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', onVisible);
      start();
    });
  } else {
    start();
  }
}
