(() => {
  const $ = (id) => document.getElementById(id);

  /* ---------- The working day at the top of the page ---------- */

  // All times are minutes after midnight. The rules are the app's own: a punch-in needs a
  // 3-minute stay and is dated from arrival; the day runs from first in to last out.
  const FIRST_IN = 538, LUNCH_OUT = 790, LUNCH_IN = 832, LAST_OUT = 1100;
  const STAY = 3, FULL_DAY = 540;
  const METRES = 100 / 74; // the 100 m circle has a radius of 74 on the map
  const OFFICE = [180, 190];

  // Where the person is: [time, x, y]
  const WALK = [
    [510, 92, 378], [522, 92, 340], [534, 180, 340], [538, 180, 264], [541, 180, 190],
    [786, 180, 190], [790, 180, 301], [792, 180, 340], [800, 270, 340], [822, 270, 340],
    [829, 180, 340], [832, 180, 264], [835, 180, 190],
    [1096, 180, 190], [1100, 180, 301], [1102, 180, 340], [1116, 92, 340], [1130, 92, 378],
  ];

  // Playback lingers on the moments that matter: [seconds, time of day]
  const PLAY = [[0, 510], [2.4, 538], [4, 552], [5.6, 780], [6.6, 792], [8.6, 818], [10, 846], [12, 1076], [13.2, 1090], [14.6, 1104], [16, 1130]];

  const between = (table, at) => {
    const i = Math.max(1, table.findIndex((row) => row[0] >= at));
    const a = table[i - 1], b = table[i];
    const k = Math.min(1, Math.max(0, (at - a[0]) / (b[0] - a[0])));
    return a.slice(1).map((v, n) => v + (b[n + 1] - v) * k);
  };
  const clock = (m) => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`;
  const length = (m) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;

  function dayAt(t) {
    if (t < FIRST_IN + STAY) return { tone: 'idle', isIn: false, worked: 0, status: 'Not punched in yet' };
    const out = t >= LAST_OUT ? LAST_OUT : t >= LUNCH_OUT && t < LUNCH_IN + STAY ? LUNCH_OUT : null;
    const worked = (out ?? t) - FIRST_IN;
    const tone = worked >= FULL_DAY ? 'done' : out ? 'short' : 'working';
    return { tone, isIn: !out, worked, status: out ? `Out since ${clock(out)}` : 'You’re in' };
  }

  function storyAt(t) {
    if (t < FIRST_IN) return 'On the way. Nothing is recorded yet.';
    if (t < FIRST_IN + STAY) return 'Inside the 100 m circle. After three minutes, it counts.';
    if (t < FIRST_IN + STAY + 14) return 'Punched in. Confirm it’s you with a fingerprint or face.';
    if (t < LUNCH_OUT) return 'At work. Yellow means the day isn’t full yet.';
    if (t < LUNCH_IN + STAY) return 'Out for lunch, past 150 m, so you’re punched out. Red means under 9 hours.';
    if (t < FIRST_IN + FULL_DAY) return 'Back at work. The day still counts from 8:58 AM.';
    if (t < LAST_OUT) return 'Nine hours reached. Green means a full day.';
    return 'Heading home, punched out. 8:58 AM to 6:20 PM makes a full day.';
  }

  // Notifications stay up for a short while after each automatic punch.
  const NOTES = [
    [FIRST_IN + STAY, 'Confirm you’re at Head office', `Punched in at ${clock(FIRST_IN)}. Open PunchIn within 30 minutes to confirm.`],
    [LUNCH_OUT, `Punched out automatically at ${clock(LUNCH_OUT)}`, 'You’ve left Head office.'],
    [LUNCH_IN + STAY, `Punched in automatically at ${clock(LUNCH_IN)}`, 'You’ve reached Head office.'],
    [LAST_OUT, `Punched out automatically at ${clock(LAST_OUT)}`, 'You’ve left Head office.'],
  ];

  const range = $('time');
  const first = Number(range.min), last = Number(range.max);

  function show(t) {
    const [x, y] = between(WALK, t);
    const away = Math.hypot(x - OFFICE[0], y - OFFICE[1]) * METRES;
    const near = away <= 100.5;
    const day = dayAt(t);
    const left = FULL_DAY - day.worked;

    for (const id of ['dot', 'halo']) { $(id).setAttribute('cx', x); $(id).setAttribute('cy', y); }
    $('ringIn').classList.toggle('here', near);

    $('sim').dataset.tone = day.tone;
    $('simStatus').textContent = day.status;
    $('simTime').textContent = length(day.worked);
    $('simLeft').textContent = left <= 0 ? 'Full day complete' : `${length(left)} ${day.tone === 'short' ? 'short' : 'to go'}`;
    const filled = Math.min(100, (day.worked / FULL_DAY) * 100);
    $('bar').style.opacity = filled ? 1 : 0;
    $('bar').setAttribute('stroke-dasharray', `${filled} 100`);
    $('simBtn').textContent = day.isIn ? 'Punch out' : 'Punch in';
    $('simBtn').classList.toggle('off', !near);
    $('simCap').textContent = near ? 'You’re at Head office' : `You’re ${Math.round(away / 10) * 10} m from Head office. Punching works within 100 m.`;
    $('simFirst').textContent = day.worked ? clock(FIRST_IN) : '–';
    $('simFull').textContent = day.worked ? clock(FIRST_IN + FULL_DAY) : '–';

    const note = NOTES.find(([at]) => t >= at && t < at + 14);
    $('note').classList.toggle('show', !!note);
    if (note) { $('noteTitle').textContent = note[1]; $('noteText').textContent = note[2]; }

    $('clock').textContent = clock(t);
    $('story').textContent = storyAt(t);
    range.value = t;
    range.setAttribute('aria-valuetext', clock(t));
    range.style.setProperty('--p', `${((t - first) / (last - first)) * 100}%`);
  }

  let frame = 0;
  function setPlaying(on) {
    $('play').setAttribute('aria-label', on ? 'Pause' : 'Play the day');
    $('playIcon').setAttribute('d', on ? 'M7 5h4v14H7zM13 5h4v14h-4z' : 'M8 5v14l11-7z');
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    setPlaying(false);
  }
  function play() {
    // Carry on from wherever the slider is, or start again from the end.
    const now = Number(range.value);
    const from = now >= last ? first : now;
    const i = Math.max(1, PLAY.findIndex((row) => row[1] >= from));
    const [a, b] = [PLAY[i - 1], PLAY[i]];
    const skip = a[0] + ((from - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
    const began = performance.now() - skip * 1000;
    setPlaying(true);
    const step = (ms) => {
      const seconds = Math.max(0, (ms - began) / 1000);
      show(Math.round(between(PLAY, Math.min(seconds, 16))[0]));
      if (seconds < 16) frame = requestAnimationFrame(step);
      else stop();
    };
    frame = requestAnimationFrame(step);
  }

  $('play').addEventListener('click', () => (frame ? stop() : play()));
  range.addEventListener('input', () => { stop(); show(Number(range.value)); });
  range.addEventListener('pointerdown', stop);
  show(Number(range.value));

  // Play once by itself when the demo is in view, unless the visitor prefers less motion.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    let touched = false;
    for (const type of ['pointerdown', 'keydown']) $('stage').addEventListener(type, () => { touched = true; }, { once: true });
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      setTimeout(() => { if (!touched) { show(first); play(); } }, 900);
    }, { threshold: 0.45 });
    seen.observe($('stage'));
  }

  /* ---------- Movement ---------- */

  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // Parts below the first screen come in once, as they're reached.
  if (!calm.matches && 'IntersectionObserver' in window) {
    const total = $('total');
    const countUp = () => {
      const began = performance.now();
      const step = (ms) => {
        const k = Math.min(1, Math.max(0, (ms - began) / 1200));
        total.textContent = length(Math.round((LAST_OUT - FIRST_IN) * (1 - (1 - k) ** 3)));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const arrive = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        arrive.unobserve(target);
        target.classList.remove('wait');
        if (target.contains(total)) countUp();
      }
    }, { threshold: 0.2 });
    for (const part of document.querySelectorAll('.perks, .day, .tones, .phones, .rail')) {
      [...part.children].forEach((child, i) => child.style.setProperty('--i', i));
      if (part.getBoundingClientRect().top < innerHeight) continue;
      part.classList.add('wait');
      arrive.observe(part);
    }
  }

  // Questions open and close smoothly. A second click part-way turns it around.
  for (const item of document.querySelectorAll('details')) {
    const summary = item.querySelector('summary');
    const answer = item.querySelector('p');
    let moving = null;
    summary.addEventListener('click', (event) => {
      if (calm.matches || !item.animate) return; // the browser opens it at once
      event.preventDefault();
      const opening = !item.open || item.classList.contains('closing');
      const from = item.offsetHeight;
      if (moving) moving.cancel();
      item.open = true;
      item.classList.toggle('closing', !opening);
      const edges = item.offsetHeight - item.clientHeight;
      const to = opening ? item.offsetHeight : summary.offsetHeight + edges;
      const timing = { duration: opening ? 320 : 240, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };
      item.style.overflow = 'hidden';
      if (opening) answer.animate([{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], timing);
      const run = item.animate({ height: [`${from}px`, `${to}px`] }, timing);
      moving = run;
      run.onfinish = () => {
        if (!opening) item.open = false;
        item.classList.remove('closing');
        item.style.overflow = '';
        moving = null;
      };
    });
  }

  /* ---------- Copy the setup commands ---------- */

  const copy = $('copy');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('cmds').textContent);
      copy.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren($('cmds'));
      copy.textContent = 'Press Ctrl+C';
    }
    setTimeout(() => { copy.textContent = 'Copy'; }, 2000);
  });
})();
