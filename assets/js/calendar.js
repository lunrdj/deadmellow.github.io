'use strict';

/*
 * Renders upcoming (and, if none, recent) shows from /calendar.ics.
 * All text is inserted with textContent: calendar data is never treated as HTML.
 */
(function () {
  var TZ = 'America/Denver';          // shows are in Denver; display venue-local time
  var MAX_UPCOMING = 6;
  var MAX_RECENT = 3;
  var LOOKAHEAD_DAYS = 400;
  var LOOKBACK_DAYS = 365;
  var MAX_ITERATIONS = 2000;           // guard against runaway recurrence rules
  var DEFAULT_LENGTH_MS = 4 * 3600e3;  // assumed set length when an event has no end

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function fmt(date, opts) {
    opts.timeZone = TZ;
    return new Intl.DateTimeFormat('en-US', opts).format(date);
  }

  // RFC 5545 text escaping
  function escapeICS(value) {
    return String(value || '')
      .replace(/\\/g, '\\\\')
      .replace(/\r\n|\r|\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');
  }

  // 20250501T010000Z
  function icsUTC(date) {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }

  function safeFilename(name) {
    var cleaned = String(name || '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
    return (cleaned || 'event').slice(0, 60);
  }

  function downloadICS(show) {
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//deadmellow//shows//EN',
      'BEGIN:VEVENT',
      'UID:' + show.start.getTime() + '-' + safeFilename(show.title) + '@deadmellow.com',
      'DTSTAMP:' + icsUTC(new Date()),
      show.allDay ? 'DTSTART;VALUE=DATE:' + icsDate(show.start) : 'DTSTART:' + icsUTC(show.start),
      show.allDay ? 'DTEND;VALUE=DATE:' + icsDate(show.end) : 'DTEND:' + icsUTC(show.end),
      'SUMMARY:' + escapeICS(show.rawTitle),
      show.location ? 'LOCATION:' + escapeICS(show.location) : null,
      'END:VEVENT',
      'END:VCALENDAR'
    ].filter(Boolean);
    var url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = safeFilename(show.title) + '.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function cleanTitle(summary) {
    var t = String(summary || 'deadmellow live').trim();
    var stripped = t.replace(/^deadmellow\s+(live\s+)?@\s*/i, '');
    return stripped || t;
  }

  // All-day dates have no time or zone. Pin them to noon UTC so they land on the
  // same calendar day in Denver whatever the visitor's own time zone is.
  function dayToDate(t) { return new Date(Date.UTC(t.year, t.month - 1, t.day, 12)); }

  function icsDate(date) { return date.toISOString().slice(0, 10).replace(/-/g, ''); }

  function toShow(ev, start, end) {
    var location = ev.location ? String(ev.location).trim() : '';
    var allDay = !!start.isDate;
    var startDate = allDay ? dayToDate(start) : start.toJSDate();
    var endDate = end ? (allDay ? dayToDate(end) : end.toJSDate()) : null;
    if (!endDate || endDate <= startDate) {
      endDate = new Date(startDate.getTime() + (allDay ? 864e5 : DEFAULT_LENGTH_MS));
    }
    return {
      allDay: allDay,
      rawTitle: ev.summary || 'deadmellow live',
      title: cleanTitle(ev.summary),
      venue: location.split(/\n/)[0],
      location: location,
      start: startDate,
      end: endDate
    };
  }

  function collectShows(icsText) {
    var root = new ICAL.Component(ICAL.parse(icsText));

    // Register the calendar's own time zones so TZID times convert correctly.
    root.getAllSubcomponents('vtimezone').forEach(function (vtz) {
      var tz = new ICAL.Timezone(vtz);
      if (tz.tzid && !ICAL.TimezoneService.has(tz.tzid)) ICAL.TimezoneService.register(tz.tzid, tz);
    });

    // Group overrides (RECURRENCE-ID) with their master event.
    var masters = {};
    var exceptions = [];
    root.getAllSubcomponents('vevent').forEach(function (comp, i) {
      var ev = new ICAL.Event(comp);
      if (ev.isRecurrenceException()) exceptions.push(ev);
      else masters[ev.uid || 'no-uid-' + i] = ev;   // don't let UID-less events overwrite each other
    });
    exceptions.forEach(function (ex) {
      var master = masters[ex.uid];
      if (master) master.relateException(ex);
    });

    var now = Date.now();
    var windowStart = now - LOOKBACK_DAYS * 864e5;
    var windowEnd = now + LOOKAHEAD_DAYS * 864e5;
    var shows = [];

    Object.keys(masters).forEach(function (uid) {
      var ev = masters[uid];
      if (!ev.startDate) return;

      if (!ev.isRecurring()) {
        var s = toShow(ev, ev.startDate, ev.endDate);
        if (s.end.getTime() >= windowStart && s.start.getTime() <= windowEnd) shows.push(s);
        return;
      }

      var it = ev.iterator();
      var next;
      for (var i = 0; i < MAX_ITERATIONS && (next = it.next()); i++) {
        var t = next.toJSDate().getTime();
        if (t > windowEnd) break;
        if (t < windowStart - 864e5) continue;
        var occ = ev.getOccurrenceDetails(next);
        var item = toShow(occ.item, occ.startDate, occ.endDate);
        if (item.end.getTime() >= windowStart) shows.push(item);
      }
    });

    shows.sort(function (a, b) { return a.start - b.start; });
    var upcoming = shows.filter(function (s) { return s.end.getTime() >= now; });
    var past = shows.filter(function (s) { return s.end.getTime() < now; });
    return {
      upcoming: upcoming.slice(0, MAX_UPCOMING),
      recent: past.slice(-MAX_RECENT).reverse()
    };
  }

  function renderShow(show, isPast) {
    var card = el('article', 'show' + (isPast ? ' is-past' : ''));

    var badge = el('div', 'show-date');
    badge.appendChild(el('span', 'm', fmt(show.start, { month: 'short' })));
    badge.appendChild(el('span', 'd', fmt(show.start, { day: 'numeric' })));
    var dt = el('time');
    dt.dateTime = show.start.toISOString();
    dt.appendChild(badge);
    card.appendChild(dt);

    var body = el('div', 'show-body');
    body.appendChild(el('h3', null, show.title));
    var meta = el('p', 'show-meta');
    meta.appendChild(document.createTextNode(show.allDay
      ? fmt(show.start, { weekday: 'short', year: isPast ? 'numeric' : undefined }) + ' · All day'
      : fmt(show.start, { weekday: 'short', year: isPast ? 'numeric' : undefined, hour: 'numeric', minute: '2-digit' }) + ' MT'
    ));
    if (show.venue) {
      meta.appendChild(document.createTextNode(' · '));
      var map = el('a', null, show.venue);
      map.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(show.location.replace(/\n/g, ', '));
      map.target = '_blank';
      map.rel = 'noopener';
      meta.appendChild(map);
    }
    body.appendChild(meta);
    card.appendChild(body);

    if (!isPast) {
      var actions = el('div', 'show-actions');
      var btn = el('button', 'btn btn-small btn-ghost', 'Add to calendar');
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Add ' + show.title + ' on ' + fmt(show.start, { month: 'long', day: 'numeric' }) + ' to your calendar');
      btn.addEventListener('click', function () { downloadICS(show); });
      actions.appendChild(btn);
      card.appendChild(actions);
    }
    return card;
  }

  function render(listEl, data) {
    listEl.textContent = '';
    if (data.upcoming.length) {
      data.upcoming.forEach(function (s) { listEl.appendChild(renderShow(s, false)); });
      return;
    }
    var empty = el('div', 'empty-state');
    empty.appendChild(el('p', null, 'No shows on the calendar right now. Subscribe to the calendar or book a set below.'));
    listEl.appendChild(empty);
    if (data.recent.length) {
      listEl.appendChild(el('p', 'show-group-label', 'Recent shows'));
      data.recent.forEach(function (s) { listEl.appendChild(renderShow(s, true)); });
    }
  }

  function fail(listEl, err) {
    if (window.console) console.error('Calendar failed to load:', err);
    listEl.textContent = '';
    var box = el('div', 'empty-state');
    box.appendChild(el('p', null, 'Could not load shows right now.'));
    listEl.appendChild(box);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var listEl = document.getElementById('calendar-list');
    if (!listEl) return;
    if (!window.ICAL) return fail(listEl, new Error('ical.js not loaded'));

    fetch('calendar.ics', { cache: 'no-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(function (text) { render(listEl, collectShows(text)); })
      .catch(function (err) { fail(listEl, err); });
  });
})();
