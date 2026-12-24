/* The time of day where the ship is: 12:00 is when the sun stands highest there, however long a day lasts on that world. Reads the sim, never changes it. */
const Clock = (() => {
  'use strict';
  const $ = id => document.getElementById(id), set = (e, k, s) => { if (e[k] !== s) e[k] = s; }, NIGHT = -8; // degrees below the horizon at which the last light has gone
  const hour = s => Physics.hourAt(s.body, s.place, s.t);
  /* Seconds until the clock shows an hour, on the ground below. */
  const until = (s, h) => ((h - hour(s) + 48) % 24) / 24 * s.body.day;
  const dark = s => !!s.body.up && Light.sunAt(s.body, s.place, s.t) < NIGHT;
  const morning = s => s.t + until(s, 6.6);
  function words(s) {
    const b = s.body, h = hour(s), up = h >= 6 && h < 18, next = Units.time(until(s, up ? 18 : 6));
    const still = s.vessel.landed || !s.launched ? ` The sun ${up ? 'sets' : 'rises'} in ${next}.` : '';
    return `The time of day ${still ? 'here' : 'right below the ship'}. It is 12:00 when the sun is highest.${still} A day on ${b.name} lasts ${Units.time(b.day)}.`;
  }
  let told = 0;
  function show(s) {
    const mark = $('sunmark'), b = s.body; set($('local'), 'hidden', false); if (!b.up) { set($('localname'), 'textContent', 'Local time'); set($('localtime'), 'textContent', 'none'); set(mark, 'className', 'none'); $('local').title = 'There is no day and night out here.'; return; }
    const m = Math.floor(hour(s) * 60) % 1440, high = Light.sunAt(b, s.place, s.t);
    set($('localname'), 'textContent', `Local time, ${b.name}`); set($('localtime'), 'textContent', `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`); set(mark, 'className', high > 8 ? 'day' : high > NIGHT ? 'low' : 'night');
    const now = performance.now(); if (now - told > 1000 || now < told) { told = now; $('local').title = words(s); }
  }
  return { show, dark, morning, words };
})();
