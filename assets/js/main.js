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

  /* ---- Booking form (Formspree) ---- */
  var form = document.getElementById('booking-form');
  var status = document.getElementById('form-status');
  if (!form || !status || !window.fetch) return; // without JS the form still posts normally

  function setStatus(msg, kind) {
    status.textContent = msg;
    status.className = 'form-status' + (kind ? ' is-' + kind : '');
  }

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
