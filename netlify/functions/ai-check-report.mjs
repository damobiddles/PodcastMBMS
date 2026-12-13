// POST /api/ai-check/report  ->  emails the visitor their AI visibility report (Resend),
// and sends the Merrowin team a copy at CHECK_NOTIFY_TO (set in Netlify, never in the code).
// Only signed readiness results (from /api/ai-check) and self-test ticks are accepted,
// and every visitor-supplied string is length-limited, link-free and escaped,
// so the endpoint can't be used to send arbitrary mail.
import { verify } from '../lib/ai-check/sign.mjs';
import { buildPrompts } from '../lib/ai-check/prompts.mjs';
import { sendEmail, emailConfigured } from '../lib/store.mjs';

export const config = {
  path: '/api/ai-check/report',
  rateLimit: { windowLimit: 3, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

const SITE = 'https://mbmspodcaststudio.com';
const BOOK = `${SITE}/work-with-us/?interest=Free%2020-minute%20chat#contact`;
const INK = '#17161c', MINT = '#37d6a6', MINT_TEXT = '#0e7a5c', MUTED = '#5c5866', LINE = '#e4e3df', STONE = '#f3f3f1', WARN = '#b26b00', BAD = '#b3261e';
const DAY = 86_400_000;
const byIp = new Map();
const byEmail = new Map();

function over(map, key, limit) {
  const now = Date.now();
  const list = (map.get(key) || []).filter((t) => now - t < DAY);
  if (list.length >= limit) { map.set(key, list); return true; }
  list.push(now); map.set(key, list);
  if (map.size > 5000) map.clear();
  return false;
}

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Short free-text fields: no links, no markup, no line breaks.
function field(v, max) {
  const s = String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > max) throw new Error('too_long');
  if (/https?:|www\.|@|<|>|\.(com|net|org|io|ru|cn|xyz|top)\b/i.test(s)) throw new Error('link');
  return s;
}

const EMAIL_RE = /^[^\s@<>()",;:]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export function grade(score) {
  if (score >= 80) return ['AI-ready', MINT_TEXT, 'Strong foundations for AI search'];
  if (score >= 55) return ['Partly ready', WARN, 'Good start, with gaps AI will notice'];
  return ['At risk', BAD, 'AI assistants will struggle to read and trust you'];
}

function visLine(named, total) {
  const pct = Math.round((100 * named) / total);
  if (named === 0) return 'You weren’t named in any of the answers you ticked. That’s the most common result, and the most fixable.';
  if (pct < 40) return `Patchy: you were named in ${named} of ${total} answers. Customers asking AI for a shortlist will usually see competitors first.`;
  if (pct < 80) return `Visible, not yet consistent: you were named in ${named} of ${total} answers. The gap is usually mentions on other sites and answer-ready content.`;
  return `Strong: you were named in ${named} of ${total} answers. Next, check how you’re described and whether the details are accurate.`;
}

const dotColour = { pass: MINT_TEXT, warn: '#f2b84b', fail: BAD };
const dotChar = { pass: '&#10003;', warn: '!', fail: '&times;' };

export function renderEmail({ name, company, ready, self }) {
  const font = "font-family:Inter,'Helvetica Neue',Arial,sans-serif;";
  const head = "font-family:Poppins,'Helvetica Neue',Arial,sans-serif;font-weight:700;";
  const hi = name ? `Hi ${esc(name.split(' ')[0])},` : 'Hi,';
  let readyHtml = '', selfHtml = ''; const text = [];

  if (ready) {
    const [g, gc, gline] = grade(ready.score);
    const host = new URL(ready.url).hostname;
    text.push(`AI READINESS: ${ready.score}/100 (${g}) for ${host}`, '');
    readyHtml = `
<tr><td style="padding:28px 32px 8px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
    <td width="110" valign="middle"><div style="width:84px;height:84px;border-radius:42px;background:${STONE};border:6px solid ${gc};text-align:center;${head}font-size:30px;line-height:84px;color:${INK}">${ready.score}</div></td>
    <td valign="middle" style="${font}color:${INK}">
      <div style="font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:${gc}">${g}</div>
      <div style="${head}font-size:20px;margin:4px 0">${esc(gline)}</div>
      <div style="font-size:13px;color:${MUTED}">AI readiness score out of 100 for ${esc(host)}</div>
    </td></tr></table>
</td></tr>
<tr><td style="padding:8px 32px 8px">${ready.checks.map((c) => {
      text.push(`- ${c.label}: ${c.points}/${c.max}. ${c.detail}${c.fix ? `\n  Fix: ${c.fix}` : ''}`);
      const bots = c.bots ? `<div style="font-size:12px;color:${MUTED};margin-top:6px">${c.bots.map((b) => `<span style="display:inline-block;margin:2px 4px 2px 0;padding:2px 8px;border-radius:4px;border:1px solid ${b.blocked ? '#e9b8b2' : LINE};${b.blocked ? `background:#fbe9e7;color:${BAD}` : ''}">${esc(b.ua)} ${b.blocked ? 'blocked' : 'allowed'}</span>`).join('')}</div>` : '';
      return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid ${LINE}"><tr>
  <td width="28" valign="top" style="padding:14px 0"><div style="width:18px;height:18px;border-radius:9px;background:${dotColour[c.status]};color:#fff;font:bold 11px/18px Arial,sans-serif;text-align:center">${dotChar[c.status]}</div></td>
  <td valign="top" style="padding:14px 0;${font}color:${INK}">
    <div style="font-size:15px;font-weight:bold">${esc(c.label)} <span style="float:right;font-weight:normal;color:${MUTED};font-size:13px">${c.points} / ${c.max}</span></div>
    <div style="font-size:14px;color:${MUTED};margin-top:4px;line-height:1.5">${esc(c.detail)}</div>${bots}
    ${c.fix ? `<div style="font-size:14px;margin-top:6px;line-height:1.5"><b style="color:${MINT_TEXT}">Fix:</b> ${esc(c.fix)}</div>` : ''}
  </td></tr></table>`;
    }).join('')}
  <p style="${font}font-size:12px;color:${MUTED};margin:12px 0 0;line-height:1.5">Indicative: based on your home page, robots.txt, llms.txt and sitemap as of ${new Date(ready.checkedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>
</td></tr>`;
    text.push('');
  }

  if (self) {
    const named = self.ticks.filter(Boolean).length;
    const total = self.ticks.length;
    const pct = Math.round((100 * named) / total);
    text.push(`AI VISIBILITY SELF-TEST: ${pct}%`, visLine(named, total), '');
    selfHtml = `
<tr><td style="padding:24px 32px 8px">
  <div style="${head}font-size:20px;color:${INK}">AI visibility self-test: <span style="color:${MINT_TEXT}">${pct}%</span></div>
  <p style="${font}font-size:14px;color:${MUTED};margin:6px 0 10px;line-height:1.5">${esc(visLine(named, total))}</p>
  ${self.prompts.map((q, i) => {
      const c = self.ticks[i * 2], p = self.ticks[i * 2 + 1];
      text.push(`- ${q}\n  ChatGPT: ${c ? 'named' : 'not named'} | Perplexity: ${p ? 'named' : 'not named'}`);
      return `<div style="border-top:1px solid ${LINE};padding:12px 0;${font}"><div style="font-size:14px;color:${INK}">${esc(q)}</div>
  <div style="font-size:13px;color:${MUTED};margin-top:4px">ChatGPT: <b style="color:${c ? MINT_TEXT : MUTED}">${c ? 'named' : 'not named'}</b> &nbsp;·&nbsp; Perplexity: <b style="color:${p ? MINT_TEXT : MUTED}">${p ? 'named' : 'not named'}</b></div></div>`;
    }).join('')}
</td></tr>`;
    text.push('');
  }

  const title = company ? `AI visibility report: ${company}` : 'Your AI visibility report';
  const html = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${STONE}">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${STONE}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border:1px solid ${LINE};border-radius:10px;overflow:hidden">
<tr><td style="background:${INK};padding:28px 32px 30px">
  <img src="${SITE}/images/brand/merrowin-lockup-dark-1200.png" width="150" height="32" alt="Merrowin" style="display:block;border:0;height:32px;width:150px">
  <p style="${head}margin:22px 0 6px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:${MINT}">Free AI visibility check</p>
  <h1 style="${head}margin:0;font-size:26px;line-height:1.2;color:#f3f0ea">${esc(title)}</h1>
</td></tr>
<tr><td style="padding:26px 32px 0;${font}font-size:15px;line-height:1.6;color:${INK}">
  <p style="margin:0 0 12px">${hi}</p>
  <p style="margin:0">Here’s your full report from the Merrowin AI visibility check, with every finding and the fix for each. Most fixes are things you or your web person can do this month.</p>
</td></tr>
${readyHtml}${selfHtml}
<tr><td style="padding:24px 32px 32px">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${INK};border-radius:10px"><tr><td style="padding:24px 26px">
    <div style="${head}font-size:19px;color:#f3f0ea;line-height:1.3">Want help getting found?</div>
    <div style="${font}font-size:14px;color:#c9c6d1;margin:8px 0 18px;line-height:1.5">We make conversational content and the written, findable version of it, so search engines and AI assistants can read and cite you. Book a free 20-minute chat and we’ll talk through your results.</div>
    <a href="${BOOK}" style="display:inline-block;background:${MINT};color:${INK};${head}font-size:15px;text-decoration:none;padding:12px 22px;border-radius:4px">Book a free chat</a>
  </td></tr></table>
  <p style="${font}font-size:14px;color:${INK};margin:18px 0 0;line-height:1.6">Any questions about your results? Just reply to this email.</p>
</td></tr>
</table>
<p style="${font}font-size:12px;color:${MUTED};margin:16px 0 0;line-height:1.5;max-width:640px">You’re getting this because you asked for your report at merrowin.com/ai-check. We won’t add you to a mailing list. <a href="${SITE}/privacy/" style="color:${MUTED}">Privacy</a><br>Merrowin, Marlow, Buckinghamshire.</p>
</td></tr></table></body></html>`;

  const plain = [hi, '', 'Here’s your full report from the Merrowin AI visibility check.', '', ...text,
    'Want help getting found? Book a free 20-minute chat: ' + BOOK, '',
    'Any questions about your results? Just reply to this email.', '', 'Merrowin, Marlow, Buckinghamshire'].join('\n');
  return { subject: ready ? `${company || new URL(ready.url).hostname} scored ${ready.score}/100 for AI readiness` : title, html, text: plain };
}

export default async (req, context) => {
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' });
  if (!emailConfigured()) return json(503, { error: 'Email isn’t set up yet, but your report is below.' });
  let d;
  try { d = await req.json(); } catch { return json(400, { error: 'Bad request.' }); }
  if (!d || d.hp) return json(400, { error: 'Bad request.' });

  const email = String(d.email || '').trim();
  if (!EMAIL_RE.test(email) || email.length > 200) return json(400, { error: 'Please enter a valid email address.' });

  let name, company, self = null, ready = null;
  try {
    name = field(d.name, 60);
    company = field(d.company, 60);
    if (d.self) {
      const s = d.self;
      const inp = {
        company: field(s.company, 60), category: field(s.category, 60), audience: field(s.audience, 60),
        region: field(s.region, 40), competitor: field(s.competitor, 60),
      };
      if (!inp.company || !inp.category) throw new Error('missing');
      if (!Array.isArray(s.ticks) || s.ticks.length !== 10) throw new Error('ticks');
      self = { prompts: buildPrompts(inp), ticks: s.ticks.map(Boolean) };
      if (!company) company = inp.company;
    }
  } catch { return json(400, { error: 'Some details couldn’t be used. Please keep names short and without links.' }); }

  if (d.ready) {
    const { sig, ...r } = d.ready;
    if (!verify(r, sig) || Date.now() - Date.parse(r.checkedAt) > DAY) return json(400, { error: 'Your check results have expired. Please run the check again.' });
    ready = r;
  }
  if (!ready && !self) return json(400, { error: 'Run the check or the self-test first.' });

  const ip = context?.ip || req.headers.get('x-nf-client-connection-ip') || 'unknown';
  if (over(byIp, ip, 10) || over(byEmail, email.toLowerCase(), 3)) return json(429, { error: 'We’ve already sent a few reports here today. Please try again tomorrow.' });

  const mail = renderEmail({ name, company, ready, self });
  const sent = await sendEmail({ to: email, ...mail });
  if (!sent) return json(502, { error: 'We couldn’t send the email just now, but your report is below.' });

  // Copy for the Merrowin team, so we can reply to questions (address set in Netlify only).
  if (process.env.CHECK_NOTIFY_TO) {
    const who = [name, company].filter(Boolean).join(', ');
    await sendEmail({
      to: process.env.CHECK_NOTIFY_TO, replyTo: email,
      subject: `AI check lead: ${who || email}${ready ? ` (${ready.score}/100)` : ''}`,
      html: `<p style="font-family:Arial,sans-serif;font-size:14px">New AI visibility check report sent to <b>${esc(email)}</b>${who ? ` (${esc(who)})` : ''}. Reply to this email to answer them. Their copy follows.</p><hr>${mail.html}`,
      text: `New AI visibility check report sent to ${email}${who ? ` (${who})` : ''}.\n\n${mail.text}`,
    });
  }
  return json(200, { sent: true });
};
