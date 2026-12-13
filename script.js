// Sections that moved from the home page to the Services page: keep old links working.
(function () {
  const renamed = { 'hale-house': 'great-portland-street', 'the-pod-pivot': 'the-podcast-pivot' };
  const moved = ['recording', 'great-portland-street', 'mobile-remote', 'post-production', 'marketing', 'youtube-clips', 'packages'];
  let id = location.hash.slice(1);
  if (renamed[id]) {
    id = renamed[id];
    if (document.getElementById(id)) { location.replace('#' + id); return; }
  }
  if (id && moved.includes(id) && !document.getElementById(id) && document.querySelector('.hero')) {
    location.replace('services/#' + id);
  }
})();

const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();

// Mobile menu. Guarded so a page without the menu never throws.
const toggle = document.querySelector('.nav-toggle');
const links = document.getElementById('nav-links');

if (toggle && links) {
  const setMenu = (open, returnFocus = false) => {
    links.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    if (!open && returnFocus) toggle.focus();
  };
  toggle.addEventListener('click', () => setMenu(!links.classList.contains('open')));
  // Escape closes the menu and returns focus to the menu button.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && links.classList.contains('open')) setMenu(false, true);
  });
  // Choosing a link, tapping outside the menu or widening past the mobile layout closes it.
  links.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('click', (e) => {
    if (links.classList.contains('open') && !links.contains(e.target) && !toggle.contains(e.target)) setMenu(false);
  });
  window.matchMedia('(min-width: 1181px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });
}

// Sends the contact form to Web3Forms, which emails it to us, without leaving the page.
// Without JavaScript, the form still posts normally and Web3Forms redirects to /thank-you/.
const contactForm = document.getElementById('contact-form');
contactForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const status = document.getElementById('form-status');
  const button = contactForm.querySelector('button[type="submit"]');
  if (!status || !button || button.disabled) return;
  const label = button.textContent;
  const data = new FormData(contactForm);
  const page = data.get('page') ? `${data.get('page')}: ` : '';
  const call = data.get('call_date') && data.get('call_time') ? `Call request ${callLabel(data.get('call_date'))}, ${data.get('call_time')}: ` : '';
  if (call) data.set('call_date', callLabel(data.get('call_date')));
  data.set('subject', `${call}${page}Enquiry: ${data.get('interest')} (${data.get('name')})`);
  data.delete('redirect');
  button.disabled = true;
  button.textContent = 'Sending…';
  try {
    const res = await fetch(contactForm.action, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: data,
      signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) throw new Error(json.message || res.status);
    contactForm.reset();
    status.className = 'form-status form-status-ok';
    status.textContent = "Thanks, your enquiry has been sent. We'll reply within two working days.";
    button.textContent = 'Sent';
  } catch {
    status.className = 'form-status form-status-error';
    status.textContent = "Sorry, that didn't send. Please check your connection and try again.";
    button.disabled = false;
    button.textContent = label;
  }
  status.hidden = false;
});

// Embeds YouTube videos from their data-youtube-id.
document.querySelectorAll('.video-frame[data-youtube-id]').forEach((el) => {
  const id = el.dataset.youtubeId.trim();
  if (!id) return;
  const iframe = document.createElement('iframe');
  iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`;
  iframe.title = el.dataset.title || 'YouTube video';
  iframe.loading = 'lazy';
  // 'fullscreen' in allow replaces the old allowfullscreen attribute (no console warning).
  iframe.allow = 'accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen';
  el.replaceChildren(iframe);
});

// Play marked videos only while they're on screen, to save data and battery.
const inViewVideos = document.querySelectorAll('video[data-play-in-view]');
if (inViewVideos.length && 'IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause()));
  }, { threshold: 0.5 });
  inViewVideos.forEach((v) => io.observe(v));
} else {
  inViewVideos.forEach((v) => { v.controls = true; });
}

// Respect reduced motion: stop looping videos and give the viewer controls.
if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.querySelectorAll('video[autoplay]').forEach((v) => {
    v.removeAttribute('autoplay');
    v.pause();
    v.controls = true;
  });
}

// The enquiry form and call booking now live on Work with us: send old home-page links there.
if ((location.pathname === '/' || location.pathname === '/index.html') && ['#contact', '#book'].includes(location.hash)) {
  location.replace('/work-with-us/' + location.hash);
}

// Package buttons link with ?interest=…, so pre-select it in "I'm interested in".
const interest = new URLSearchParams(location.search).get('interest');
const interestSelect = document.querySelector('#contact-form select[name="interest"]');
if (interest && interestSelect) {
  const match = [...interestSelect.options].find(o => o.text === interest);
  if (match) interestSelect.value = match.value;
}

// Call picker on Work with us: weekdays only, from tomorrow up to 8 weeks ahead.
// The chosen day and time go out with the enquiry, and we confirm the call by email.
function callLabel(value) {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}
const callDate = document.getElementById('call-date');
const callTime = document.getElementById('call-time');
if (callDate && callTime) {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const day = new Date();
  day.setDate(day.getDate() + 1);
  callDate.min = iso(day);
  day.setDate(day.getDate() + 55);
  callDate.max = iso(day);
  const check = () => {
    const [y, m, d] = callDate.value.split('-').map(Number);
    const weekend = callDate.value && [0, 6].includes(new Date(y, m - 1, d).getDay());
    callDate.setCustomValidity(weekend ? 'Please choose a weekday.' : '');
    callDate.required = Boolean(callTime.value);
    callTime.required = Boolean(callDate.value);
  };
  callDate.addEventListener('change', check);
  callTime.addEventListener('change', check);
  callDate.closest('form')?.addEventListener('reset', () => setTimeout(check));
}
