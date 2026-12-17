'use strict';
/*
 * Runs in <head> before first paint (deliberately not deferred, and tiny) so a
 * page that is about to play the intro starts in the intro state instead of
 * flashing the finished hero first. assets/js/main.js takes over from here.
 */
(function () {
  try {
    var root = document.documentElement;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (navigator.connection && navigator.connection.saveData) return;
    var h = location.hash;
    if (h && h !== '#home' && h !== '#top') return;
    var v = document.createElement('video');
    if (!v.canPlayType || !(v.canPlayType('video/mp4') || v.canPlayType('video/webm'))) return;
    root.classList.add('intro-pending');
    // Fail-safe: never leave the hero hidden if main.js doesn't run.
    setTimeout(function () { root.classList.remove('intro-pending'); }, 8000);
  } catch (e) { /* show the normal hero */ }
})();
