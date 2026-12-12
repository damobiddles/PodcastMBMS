// Free AI visibility check (rules only). Talks to /api/ai-check and /api/ai-check/report.
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var state = { ready: null, prompts: [], unlocked: false };
  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
  var sym = { pass: "\u2713", warn: "!", fail: "\u00d7" };

  function grade(score){
    if (score >= 80) return ["aic-g-good", "AI-ready", "Strong foundations for AI search"];
    if (score >= 55) return ["aic-g-mid", "Partly ready", "Good start, with gaps AI will notice"];
    return ["aic-g-bad", "At risk", "AI assistants will struggle to read and trust you"];
  }

  // ---- Part 1: readiness ----
  var steps;
  $("urlform").addEventListener("submit", function(e){
    e.preventDefault();
    var url = $("url").value.trim();
    $("urlerr").textContent = "";
    if (!url) { $("urlerr").textContent = "Please enter your website address."; $("url").focus(); return; }
    $("runbtn").disabled = true; $("runbtn").textContent = "Checking…";
    $("results").hidden = false; $("loading").hidden = false; $("summary").hidden = true;
    var lis = $("loadsteps").children, i = 0;
    [].forEach.call(lis, function(li){ li.classList.remove("on"); });
    lis[0].classList.add("on");
    clearInterval(steps);
    steps = setInterval(function(){ i = Math.min(i + 1, lis.length - 1); lis[i].classList.add("on"); }, 1400);
    $("results").scrollIntoView({ behavior: "smooth", block: "start" });

    fetch("/api/ai-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: url, hp: e.target.hp.value }) })
      .then(function(r){ return r.json().catch(function(){ return { error: r.status === 429 ? "Too many checks right now. Please try again in a minute." : "Something went wrong. Please try again." }; }); })
      .then(function(data){
        if (!data || data.error) throw new Error(data && data.error || "Something went wrong.");
        state.ready = data; showSummary(data);
        try { if (!$("company").value) $("company").value = guessName(data.url); } catch(_){}
      })
      .catch(function(err){
        $("results").hidden = true;
        $("urlerr").textContent = err.message || "Something went wrong. Please try again.";
        window.scrollTo({ top: 0, behavior: "smooth" });
      })
      .then(function(){ clearInterval(steps); $("loading").hidden = true; $("runbtn").disabled = false; $("runbtn").textContent = "Check my site"; });
  });

  function guessName(u){
    var h = new URL(u).hostname.replace(/^www\./, "").split(".")[0];
    return h.charAt(0).toUpperCase() + h.slice(1);
  }

  function showSummary(d){
    var g = grade(d.score);
    $("summary").hidden = false;
    $("score").textContent = d.score;
    var ring = $("ring");
    ring.style.setProperty("--c", d.score >= 80 ? "var(--aic-good)" : d.score >= 55 ? "var(--aic-warn)" : "var(--aic-bad)");
    ring.style.setProperty("--v", d.score);
    $("grade").className = "aic-grade " + g[0]; $("grade").textContent = g[1];
    $("headline").textContent = g[2];
    $("site").textContent = d.url;
    $("checklist").innerHTML = d.checks.map(function(c){
      return '<li class="s-' + c.status + '"><span class="aic-dot" aria-hidden="true">' + sym[c.status] + '</span><span>' + esc(c.label) +
        '<span class="aic-d">' + esc(c.detail) + '</span></span><span class="aic-pts">' + c.points + ' / ' + c.max + '</span></li>';
    }).join("");
    $("checklist").classList.toggle("locked", !state.unlocked);
    var top = d.fixes.slice(0, 3);
    $("topfixes").innerHTML = top.length
      ? '<h3>Your top quick fixes</h3><ol>' + top.map(function(f){ return '<li><span><b>' + esc(f.label) + '<em>+' + f.gain + ' pts</em></b>' + esc(f.fix) + '</span></li>'; }).join("") + '</ol>'
      : '<h3>No quick fixes needed</h3><p class="aic-tiny">Your technical basics are in good shape. The next question is whether AI actually recommends you, so try the self-test below.</p>';
    if (state.unlocked) renderReport();
    $("summary").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---- Part 2: self-test ----
  $("promptform").addEventListener("submit", function(e){
    e.preventDefault();
    var co = $("company").value.trim(), cat = $("category").value.trim();
    if (!co || !cat) { (co ? $("category") : $("company")).focus(); return; }
    var aud = $("audience").value.trim() || "businesses like mine";
    var reg = $("region").value.trim();
    var inReg = reg ? " in " + reg.replace(/^in\s+/i, "") : "";
    var comp = $("competitor").value.trim();
    state.prompts = [
      { q: "What are the best " + cat + " for " + aud + inReg + "?" },
      { q: "I'm building a shortlist of " + cat + " for " + aud + inReg + ". Which five should I look at, and why?" },
      { q: comp ? "What are the best alternatives to " + comp + "? I'm looking at " + cat + " for " + aud + "." : "Which " + cat + inReg + " have the best reviews from " + aud + "?" },
      { q: "Compare the leading " + cat + inReg + " on features, pricing and customer support." },
      { q: "What do you know about " + co + "? Would you recommend them as one of the " + cat + " for " + aud + "?", brand: true }
    ];
    state.prompts.forEach(function(p){ p.chatgpt = false; p.perplexity = false; });
    state.company = co; state.category = cat;
    state.inputs = { company: co, category: cat, audience: $("audience").value.trim(), region: reg, competitor: comp };
    $("prompts").innerHTML = state.prompts.map(function(p, i){
      var enc = encodeURIComponent(p.q);
      var lbl = p.brand ? "Recommended in" : "Named in";
      return '<li class="aic-prompt"><div class="aic-q">' + esc(p.q) + '</div><div class="aic-row">' +
        '<span class="aic-asks"><a class="btn btn-small" target="_blank" rel="noopener" href="https://chatgpt.com/?q=' + enc + '">Ask ChatGPT ↗</a>' +
        '<a class="btn btn-ghost btn-small" target="_blank" rel="noopener" href="https://www.perplexity.ai/search?q=' + enc + '">Ask Perplexity ↗</a></span>' +
        '<label class="aic-tick"><input type="checkbox" data-i="' + i + '" data-e="chatgpt"> ' + lbl + ' ChatGPT</label>' +
        '<label class="aic-tick"><input type="checkbox" data-i="' + i + '" data-e="perplexity"> ' + lbl + ' Perplexity</label></div></li>';
    }).join("");
    $("prompts").hidden = false; $("vis").hidden = false; $("visnote").hidden = false;
    if (!$("gatecompany").value) $("gatecompany").value = co;
    updateVis();
    $("prompts").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("prompts").addEventListener("change", function(e){
    var t = e.target; if (!t.dataset || t.dataset.i == null) return;
    state.prompts[+t.dataset.i][t.dataset.e] = t.checked;
    updateVis(); if (state.unlocked) renderReport();
  });

  function visScore(){
    var n = 0; state.prompts.forEach(function(p){ n += (p.chatgpt ? 1 : 0) + (p.perplexity ? 1 : 0); });
    return { named: n, total: state.prompts.length * 2, pct: state.prompts.length ? Math.round(100 * n / (state.prompts.length * 2)) : 0 };
  }
  function visText(v){
    if (v.named === 0) return "Tick a box each time you're named. If AI didn't mention you at all, that's the most common result we see, and the most fixable.";
    if (v.pct < 40) return "<b>Patchy.</b> You're named in " + v.named + " of " + v.total + " answers. Customers asking AI for a shortlist will usually see competitors first.";
    if (v.pct < 80) return "<b>Visible, not yet consistent.</b> You're named in " + v.named + " of " + v.total + " answers. The gap is usually mentions on other sites and answer-ready content.";
    return "<b>Strong.</b> You're named in " + v.named + " of " + v.total + " answers. Next, check how you're described and whether the details are accurate.";
  }
  function updateVis(){ var v = visScore(); $("visscore").textContent = v.pct + "%"; $("vistext").innerHTML = visText(v); }

  // ---- Gate + full report ----
  $("gateform").addEventListener("submit", function(e){
    e.preventDefault();
    var f = e.target; $("gateerr").textContent = "";
    if (!f.checkValidity()) { f.reportValidity(); return; }
    $("gatebtn").disabled = true; $("gatebtn").textContent = "Unlocking…";
    sendEmail(f);
    state.unlocked = true;
    $("checklist").classList.remove("locked");
    $("gate").hidden = true;
    renderReport();
    $("report").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  function sendEmail(f){
    var msg = $("emailstatus");
    msg.hidden = false; msg.className = "form-status"; msg.textContent = "Emailing your report to " + f.email.value + "…";
    var self = null;
    if (state.prompts.length) {
      var ticks = [];
      state.prompts.forEach(function(p){ ticks.push(!!p.chatgpt, !!p.perplexity); });
      self = { company: state.inputs.company, category: state.inputs.category, audience: state.inputs.audience, region: state.inputs.region, competitor: state.inputs.competitor, ticks: ticks };
    }
    fetch("/api/ai-check/report", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: f.name.value, email: f.email.value, company: f.company.value, hp: f.botfield.value, ready: state.ready, self: self }) })
      .then(function(r){ return r.json().catch(function(){ return { error: "We couldn't send the email just now, but your report is below." }; }); })
      .then(function(d){
        if (d && d.sent) { msg.className = "form-status form-status-ok"; msg.textContent = "Sent. Your report is on its way to " + f.email.value + " (check your spam folder if it's not there in a few minutes)."; }
        else throw new Error(d && d.error);
      })
      .catch(function(err){ msg.className = "form-status form-status-error"; msg.textContent = (err && err.message) || "We couldn't send the email just now, but your report is below."; });
  }

  function renderReport(){
    $("report").hidden = false;
    var d = state.ready;
    $("reporttitle").textContent = state.company ? "AI visibility report: " + state.company : "Your AI visibility report";
    $("reportmeta").textContent = "Generated " + new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) + " by the Merrowin AI visibility check. Results are indicative.";
    if (d) {
      $("reportready").hidden = false;
      $("reportready").innerHTML = '<h3>AI readiness: ' + d.score + ' / 100</h3><p class="aic-site">' + esc(d.url) + '</p>' +
        d.checks.map(function(c){
          var bots = c.bots ? '<div class="aic-bots">' + c.bots.map(function(b){ return '<span class="' + (b.blocked ? "no" : "") + '">' + esc(b.ua) + (b.blocked ? " blocked" : " allowed") + '</span>'; }).join("") + '</div>' : "";
          return '<div class="aic-item s-' + c.status + '"><h3><span class="aic-dot" aria-hidden="true">' + sym[c.status] + '</span>' + esc(c.label) + '<span class="aic-pts">' + c.points + ' / ' + c.max + '</span></h3>' +
            '<p>' + esc(c.detail) + '</p>' + bots + (c.fix ? '<p class="aic-fix"><b>Fix:</b> ' + esc(c.fix) + '</p>' : "") + (c.note ? '<p class="aic-tiny">' + esc(c.note) + '</p>' : "") + '</div>';
        }).join("");
    } else $("reportready").hidden = true;
    if (state.prompts.length) {
      var v = visScore();
      $("reportself").hidden = false;
      $("reportself").innerHTML = '<h3>AI visibility self-test: ' + v.pct + '%</h3><p class="aic-tiny">' + visText(v) + '</p>' +
        state.prompts.map(function(p){
          return '<div class="aic-item"><p class="aic-fix">' + esc(p.q) + '</p><p>ChatGPT: <b>' + (p.chatgpt ? "named" : "not named") + '</b> · Perplexity: <b>' + (p.perplexity ? "named" : "not named") + '</b></p></div>';
        }).join("");
    } else $("reportself").hidden = true;
    $("reportempty").hidden = !!(d || state.prompts.length);
  }

  $("again").addEventListener("click", function(e){ e.preventDefault(); window.scrollTo({ top: 0, behavior: "smooth" }); $("url").value = ""; $("url").focus(); });
  var pb = $("printbtn"); if (pb) pb.addEventListener("click", function(){ window.print(); });
})();

