// The free podcast check, scored with fixed rules. No AI and no paid API: every finding
// below comes from the show's public feed or channel, measured the same way every time.
// Returns the same "audit" shape the results page and emails already use, plus a score
// and the list of checks.

const H = '/how-it-works/';
export const SERVICES = {
  'plan-coach': { name: 'Plan and coach', url: `${H}#plan` },
  record: { name: 'Recording', url: `${H}#recording` },
  'edit-transcribe': { name: 'Edit and transcribe', url: `${H}#post-production` },
  distribute: { name: 'Distribution', url: `${H}#distribution` },
  shorts: { name: 'Shorts and a monthly content calendar', url: `${H}#shorts` },
  youtube: { name: 'YouTube channel growth', url: `${H}#youtube` },
};

export const GOALS = {
  audience: 'Grow the audience',
  leads: 'Win more business from the show',
  consistency: 'Publish more consistently',
  youtube: 'Grow on YouTube',
  shorts: 'Get more from clips and shorts',
  other: 'Something else',
};

const DAY = 86400000;
const words = (s) => (String(s || '').trim() ? String(s).trim().split(/\s+/).length : 0);
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

// A title that says nothing about the episode: "Episode 12", "Ep. 4", "#31", "Show 7", "Part 2"
const BARE_TITLE = /^\s*(?:(?:episode|ep\.?|show|part|session|week)\s*#?\d+|#\d+)\s*$/i;
// A title that starts with the number, wasting the first words people see in an app
const NUMBER_FIRST = /^\s*(?:(?:episode|ep\.?)\s*#?\d+|#\d+|\d+\s*[.:|\-–—])/i;

function cadence(episodes, now) {
  const dates = episodes.map((e) => Date.parse(e.date)).filter(Boolean).sort((a, b) => b - a);
  if (!dates.length) return { known: false };
  const gaps = [];
  for (let i = 0; i < dates.length - 1 && i < 10; i++) gaps.push((dates[i] - dates[i + 1]) / DAY);
  const med = median(gaps);
  const spread = gaps.length >= 3 ? Math.max(...gaps) / Math.max(1, med) : null;
  return { known: true, sinceLast: Math.floor((now - dates[0]) / DAY), medianGap: med, spread, counted: gaps.length + 1 };
}

const every = (d) => {
  if (d == null) return 'not enough episodes to tell';
  if (d <= 2) return 'every day or two';
  if (d <= 9) return 'about weekly';
  if (d <= 18) return 'about every two weeks';
  if (d <= 40) return 'about monthly';
  return `about every ${Math.round(d / 7)} weeks`;
};

/**
 * Scores a show read by readShow(). `goal` is one of GOALS. `now` is for tests.
 * Returns { audit, score, checks }.
 */
export function scoreShow(show, { goal = 'other', now = Date.now() } = {}) {
  const yt = show.kind === 'youtube';
  const eps = (show.episodes || []).filter((e) => (yt ? true : e.episodeType !== 'trailer' && e.episodeType !== 'bonus'));
  const all = show.episodes || [];
  const n = eps.length || all.length;
  const list = eps.length ? eps : all;
  const checks = [];
  const add = (id, label, status, detail, fix, weight = 1) => checks.push({ id, label, status, detail, fix, weight });

  // 1. Show description
  const dw = words(show.description);
  if (dw >= 40) add('description', 'Show description', 'pass', `Your ${yt ? 'channel' : 'show'} description is ${dw} words, enough to tell a new ${yt ? 'viewer' : 'listener'} what it’s about.`,
    'Make sure the first sentence says who it’s for and what they get, because apps often cut the rest.');
  else if (dw >= 15) add('description', 'Show description', 'warn', `Your ${yt ? 'channel' : 'show'} description is ${dw} words. That’s short for someone deciding whether to try it.`,
    'Write three or four sentences: who the show is for, what they’ll get from it, how often it comes out and who hosts it.', 1.5);
  else add('description', 'Show description', 'fail', dw ? `Your ${yt ? 'channel' : 'show'} description is only ${dw} words.` : `We couldn’t find a ${yt ? 'channel' : 'show'} description.`,
    'Write three or four sentences: who the show is for, what they’ll get from it, how often it comes out and who hosts it.', 1.5);

  // 2. Artwork and categories (feeds only: YouTube always has a channel image)
  if (!yt) {
    if (show.hasArtwork) add('artwork', 'Show artwork', 'pass', 'Your feed includes show artwork.', 'Check it reads clearly as a small square on a phone: big title, few words, strong contrast.');
    else add('artwork', 'Show artwork', 'fail', 'We couldn’t find show artwork in your feed.', 'Add square artwork (3000 × 3000 pixels is the usual size) through your podcast host so apps can show it.', 1.5);
    const cats = (show.categories || []).length;
    if (cats) add('categories', 'Category', 'pass', `Listed under ${show.categories.slice(0, 2).join(' and ')}.`, 'Check the category matches what your ideal listener browses.');
    else add('categories', 'Category', 'fail', 'Your feed doesn’t list a category.', 'Pick a category in your podcast host’s settings so apps can file your show where people browse.');
  }

  // 3. Episode titles
  const titles = list.map((e) => e.title || '');
  const bare = titles.filter((t) => BARE_TITLE.test(t)).length;
  const numFirst = titles.filter((t) => !BARE_TITLE.test(t) && NUMBER_FIRST.test(t)).length;
  const lens = titles.map((t) => t.length).filter(Boolean);
  const avgLen = lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : 0;
  const long = titles.filter((t) => t.length > 90).length;
  const titleSeen = `Of your last ${plural(n, 'episode')}, ${bare} ${bare === 1 ? 'has' : 'have'} a number-only title, ${numFirst} start${numFirst === 1 ? 's' : ''} with the episode number and ${long} ${long === 1 ? 'is' : 'are'} over 90 characters. Titles average ${avgLen} characters; many apps cut them off at about 60 to 70.`;
  if (bare) add('titles', 'Episode titles', 'fail', titleSeen, 'Give every episode a title that says what the listener will learn or who they’ll hear, in under 70 characters. Put any episode number at the end, if at all.', 1.5);
  else if (pct(numFirst, n) >= 30 || pct(long, n) >= 20 || avgLen > 75 || avgLen < 20) add('titles', 'Episode titles', 'warn', titleSeen, 'Keep titles under 70 characters and put the topic first, so the part people see in an app says what the episode is about. Guest names and episode numbers can go at the end or in the notes.', 1.5);
  else add('titles', 'Episode titles', 'pass', titleSeen, 'Keep leading with the topic or guest. Try writing the title as the question the episode answers.');

  // 4. Show notes
  const noteWords = list.map((e) => e.descriptionWords || 0);
  const medNotes = Math.round(median(noteWords) || 0);
  const thin = noteWords.filter((w) => w < 30).length;
  const withLinks = list.filter((e) => e.hasLinks).length;
  const notesSeen = `Your ${yt ? 'video descriptions' : 'show notes'} are ${medNotes} words long in a typical episode. ${plural(thin, 'episode')} of ${n} ${thin === 1 ? 'has' : 'have'} fewer than 30 words${yt ? '' : `, and ${withLinks} include${withLinks === 1 ? 's' : ''} a link`}.`;
  if (medNotes < 30) add('notes', yt ? 'Video descriptions' : 'Show notes', 'fail', notesSeen, 'Write 100 to 200 words per episode: a two-line summary, three or four points covered, the guest’s name and role, and one clear link to your website.', 1.5);
  else if (medNotes < 80 || (!yt && pct(withLinks, n) < 50)) add('notes', yt ? 'Video descriptions' : 'Show notes', 'warn', notesSeen, 'Aim for 100 to 200 words: a short summary, the main points, who the guest is, and a link back to your website or offer.', 1.5);
  else add('notes', yt ? 'Video descriptions' : 'Show notes', 'pass', notesSeen, 'Keep the first two lines strong: that’s all most apps show before “more”.');

  // 5. Publishing rhythm: how recent, and how regular
  const c = cadence(list, now);
  let rhythmSeen = 'We couldn’t read episode dates from your feed.';
  if (c.known) {
    rhythmSeen = `Your latest ${yt ? 'video' : 'episode'} came out ${c.sinceLast === 0 ? 'today' : `${plural(c.sinceLast, 'day')} ago`}. Over the last ${plural(c.counted, 'episode')} you published ${every(c.medianGap)}${c.spread != null && c.spread >= 3 ? ', with some long gaps in between' : ''}.`;
    if (c.sinceLast > 60) add('recent', 'Recent episodes', 'fail', rhythmSeen, 'Publish something in the next fortnight, even a short update, so new visitors don’t think the show has stopped.', 2);
    else if (c.sinceLast > Math.max(30, (c.medianGap || 0) * 2)) add('recent', 'Recent episodes', 'warn', rhythmSeen, 'Your last episode is older than your usual gap. Get the next one out soon, and batch-record a few to stay ahead.', 2);
    else add('recent', 'Recent episodes', 'pass', rhythmSeen, 'Keep it up: a steady run of new episodes is what apps and listeners reward.', 2);
    if (c.spread == null) add('cadence', 'Regular schedule', 'warn', 'Not enough episodes yet to see a pattern.', 'Pick a schedule you can keep (weekly or fortnightly) and say it in your show description.');
    else if (c.spread >= 3) add('cadence', 'Regular schedule', 'warn', `Gaps between episodes vary a lot: the longest is about ${Math.round(c.spread)} times your usual gap.`, 'Pick a schedule you can keep, record two or three episodes ahead, and say the schedule in your description.', 1.5);
    else add('cadence', 'Regular schedule', 'pass', `You publish ${every(c.medianGap)}, and the gaps are fairly even.`, 'Say your schedule in your show description so listeners know when to come back.', 1.5);
  } else {
    add('recent', 'Recent episodes', 'warn', rhythmSeen, 'Make sure each episode has a publish date in your podcast host.', 2);
  }

  // 6. Episode length (feeds only)
  if (!yt) {
    const durs = list.map((e) => e.durationSec).filter((d) => d && d > 60);
    if (durs.length >= 3) {
      const med = median(durs) / 60;
      const lo = Math.min(...durs) / 60; const hi = Math.max(...durs) / 60;
      const seen = `A typical episode runs about ${Math.round(med)} minutes (shortest ${Math.round(lo)}, longest ${Math.round(hi)}).`;
      if (hi / Math.max(1, lo) > 4) add('length', 'Episode length', 'warn', seen, 'Settle on a usual length so listeners know what they’re signing up for. Long-running chats can be split into two parts.');
      else add('length', 'Episode length', 'pass', seen, 'A consistent length helps listeners fit you into a commute or a workout.');
    } else {
      add('length', 'Episode length', 'warn', 'Your feed doesn’t give the length of most episodes.', 'Most podcast hosts add durations automatically. Check the setting is on so apps can show it.', 0.5);
    }
    // 7. Chapters and transcripts (Podcasting 2.0 tags)
    const ch = list.filter((e) => e.hasChapters).length;
    const tr = list.filter((e) => e.hasTranscript).length;
    if (tr) add('transcripts', 'Transcripts', pct(tr, n) >= 50 ? 'pass' : 'warn', `${tr} of your last ${plural(n, 'episode')} include a transcript in the feed.`, 'Add a transcript to every episode: it helps accessibility, and search engines and AI assistants can read it.', 1.5);
    else add('transcripts', 'Transcripts', 'fail', 'None of your recent episodes include a transcript in your feed.', 'Apple Podcasts makes its own transcripts inside its app, but other apps, search engines and AI assistants only get one if it’s in your feed. Turn on transcripts in your podcast host or upload your own.', 1.5);
    if (ch) add('chapters', 'Chapters', pct(ch, n) >= 50 ? 'pass' : 'warn', `${ch} of your last ${plural(n, 'episode')} include chapters.`, 'Add chapters to every episode so listeners can jump to the part they want.', 0.5);
    else add('chapters', 'Chapters', 'warn', 'None of your recent episodes include chapters in the feed.', 'Add chapter markers in your podcast host so listeners can jump to the part they want.', 0.5);
    // 8. Website link
    if (show.website) add('website', 'Link to your website', 'pass', 'Your feed links to a website.', 'Make sure that page has every episode on it, with notes and a way to get in touch.', 0.5);
    else add('website', 'Link to your website', 'warn', 'Your feed doesn’t link to a website.', 'Add your website in your podcast host so listeners can find out more and get in touch.', 0.5);
  } else {
    // YouTube: long-form versus Shorts
    const shorts = all.filter((e) => e.isShort).length;
    const longForm = all.length - shorts;
    const seen = `Of your last ${plural(all.length, 'upload')}, ${shorts} ${shorts === 1 ? 'is a Short' : 'are Shorts'} and ${longForm} ${longForm === 1 ? 'is' : 'are'} full-length.`;
    if (!shorts) add('shorts', 'Shorts from your episodes', 'warn', seen, 'Cut two or three Shorts from each episode. They’re how new viewers find a channel and they lead people back to the full episode.', 1.5);
    else if (!longForm) add('shorts', 'Full episodes', 'warn', seen, 'Post the full episodes too, so people who like a Short have somewhere to go next.', 1.5);
    else add('shorts', 'Shorts from your episodes', 'pass', seen, 'Link each Short to its full episode so viewers can keep watching.', 1.5);
  }

  // Score: pass = full weight, warn = half, fail = none
  const total = checks.reduce((t, x) => t + x.weight, 0);
  const got = checks.reduce((t, x) => t + (x.status === 'pass' ? x.weight : x.status === 'warn' ? x.weight / 2 : 0), 0);
  const score = Math.round((got / total) * 100);

  // Three quick wins: failures first, then warnings, heaviest first
  const rank = { fail: 0, warn: 1, pass: 2 };
  const ordered = [...checks].sort((a, b) => rank[a.status] - rank[b.status] || b.weight - a.weight);
  const quick_wins = ordered.slice(0, 3).map((x) => ({ title: x.status === 'pass' ? `Keep going: ${x.label.toLowerCase()}` : `Fix: ${x.label.toLowerCase()}`, detail: x.fix }));

  const get = (id) => checks.find((x) => x.id === id) || { status: 'pass', detail: '', fix: '' };
  const fails = checks.filter((x) => x.status === 'fail').length;
  const warns = checks.filter((x) => x.status === 'warn').length;
  const name = show.title || 'Your show';
  const verdict = score >= 80 ? 'In good shape. A few small things would make it even easier to find and follow.'
    : score >= 55 ? 'A solid base, with some clear things to tidy up.'
      : 'There’s a lot of easy ground to make up here.';
  const summary = `${name} scored ${score} out of 100 on our ${checks.length} podcast checks: ${plural(checks.length - fails - warns, 'pass', 'passes')}, ${plural(warns, 'thing')} to improve and ${plural(fails, 'thing')} to fix. ${quick_wins[0] && ordered[0].status !== 'pass' ? `The first thing we’d do: ${ordered[0].fix}` : 'Keep doing what you’re doing.'}`;

  // The bigger opportunity: led by their goal, then by what the checks found
  let service = 'plan-coach';
  if (goal === 'youtube') service = 'youtube';
  else if (goal === 'shorts') service = 'shorts';
  else if (goal === 'consistency' || get('recent').status !== 'pass' || get('cadence').status === 'warn') service = 'plan-coach';
  else if (get('transcripts').status === 'fail' || get('notes').status === 'fail') service = 'edit-transcribe';
  else if (goal === 'audience') service = yt ? 'shorts' : 'youtube';
  else if (goal === 'leads') service = 'distribute';
  const BIG = {
    'plan-coach': ['Plan a season you can keep up', 'A show grows when it turns up on time. We help you plan a season of episodes, line up guests and record a few ahead, so the schedule holds even in busy weeks.'],
    'edit-transcribe': ['Make every episode easier to find', 'Full show notes and a transcript for each episode give apps, search engines and AI assistants far more to work with. We edit, transcribe and write the notes for you.'],
    youtube: ['Grow the show on YouTube', 'YouTube is where many people now find podcasts. We set up the channel properly, publish full episodes with good titles and thumbnails, and add Shorts that lead back to them.'],
    shorts: ['Turn each episode into a month of clips', 'One good conversation holds plenty of short moments. We cut Shorts and clips for each channel and plan them into a monthly content calendar.'],
    distribute: ['Get each episode in front of the right people', 'We publish to every major app, put each episode on your website with notes, and share the best moments where your customers already are.'],
    record: ['Sound and look better', 'We record with you at your office or in a London studio, so every episode sounds and looks the part.'],
  };
  const [bigTitle, bigDetail] = BIG[service];

  const audit = {
    data_quality: n >= 3 ? 'ok' : 'thin',
    summary,
    show: { verdict, detail: `${get('description').detail} ${yt ? '' : get('artwork').detail}`.trim() },
    titles: { observed: get('titles').detail, comment: get('titles').fix },
    descriptions: { observed: get('notes').detail, comment: get('notes').fix },
    rhythm: { observed: get('recent').detail, comment: (get('cadence').status !== 'pass' ? get('cadence').fix : get('recent').fix) },
    quick_wins,
    bigger_opportunity: { service, title: bigTitle, detail: bigDetail },
  };
  return { audit, score, checks: checks.map(({ id, label, status, detail, fix }) => ({ id, label, status, detail, fix })) };
}
