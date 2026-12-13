// Blog: article list + knowledge graph (index) and article reader (post).
(() => {
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const getJSON = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));
  const fmtDate = (d) => new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const page = document.body.dataset.page;
  const PORTFOLIO_PROJECTS = "../#projects";
  // A project opens its case-study page ("page" in projects.json); without one, the portfolio's projects section.
  const projUrl = (p) => (p && p.page) || PORTFOLIO_PROJECTS;
  const shortTitle = (t) => t.replace(/\s*\(.*\)$/, "");

  // ---------- shared: theme toggle (same preference as the portfolio), year, tile glow ----------
  const root = document.documentElement;
  $("#themeToggle").addEventListener("click", () => {
    const cur = root.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const next = cur === "dark" ? "light" : "dark";
    const apply = () => { root.dataset.theme = next; };
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(apply); else apply();
    try { localStorage.setItem("theme", next); } catch (e) {}
  });
  $("#year").textContent = new Date().getFullYear();
  document.addEventListener("pointermove", (e) => {
    const t = e.target.closest?.(".tile"); if (!t) return;
    const r = t.getBoundingClientRect();
    t.style.setProperty("--mx", `${e.clientX - r.left}px`); t.style.setProperty("--my", `${e.clientY - r.top}px`);
  }, { passive: true });

  // ---------- graph data: posts, projects, GitHub notes and topics ----------
  function buildGraph(posts, projects, notes) {
    const nodes = [], links = [], seen = new Set(), ids = new Set();
    const add = (n) => { if (!ids.has(n.id)) { ids.add(n.id); nodes.push(n); } };
    const link = (a, b) => { const k = a < b ? a + "|" + b : b + "|" + a; if (a !== b && !seen.has(k)) { seen.add(k); links.push({ source: a, target: b }); } };
    const projIds = new Set(projects.map((p) => p.id)), postIds = new Set(posts.map((p) => p.slug)), noteIds = new Set(notes.map((n) => n.id));
    const topicLinks = (id, topics) => topics.forEach((t) => { add({ id: "tag:" + t, label: t, type: "tag" }); link(id, "tag:" + t); });
    projects.forEach((p) => { add({ id: "project:" + p.id, label: shortTitle(p.title), type: "project", ref: p }); topicLinks("project:" + p.id, p.topics); });
    notes.forEach((n) => { add({ id: "note:" + n.id, label: n.title, type: "note", ref: n }); topicLinks("note:" + n.id, n.topics); });
    posts.forEach((p) => {
      add({ id: "post:" + p.slug, label: p.title, type: "post", ref: p });
      topicLinks("post:" + p.slug, p.tags);
      [...(p.related || []), ...(p.links || [])].forEach((x) => {
        if (projIds.has(x)) link("post:" + p.slug, "project:" + x);
        else if (noteIds.has(x)) link("post:" + p.slug, "note:" + x);
        else if (postIds.has(x)) link("post:" + p.slug, "post:" + x);
      });
    });
    return { nodes, links };
  }
  const nodeUrl = (n) => n.type === "post" ? `post.html?p=${encodeURIComponent(n.ref.slug)}`
    : n.type === "project" ? projUrl(n.ref) : n.type === "note" ? n.ref.url : `./?tag=${encodeURIComponent(n.label)}`;
  const openNode = (n) => { const u = nodeUrl(n); if (n.type === "note") window.open(u, "_blank", "noopener"); else location.href = u; };
  // Pages the reader has opened, shown in a different shade in the graphs (like Quartz).
  const VISITED_KEY = "blog-visited";
  const getVisited = () => { try { return new Set(JSON.parse(localStorage.getItem(VISITED_KEY) || "[]")); } catch (e) { return new Set(); } };
  const markVisited = (id) => { try { const v = getVisited(); v.add(id); localStorage.setItem(VISITED_KEY, JSON.stringify([...v])); } catch (e) {} };

  // Fullscreen global graph, opened from the expand button next to each graph.
  function openGlobalGraph(data, focusId) {
    const overlay = el("div", "graph-modal");
    overlay.setAttribute("role", "dialog"); overlay.setAttribute("aria-modal", "true"); overlay.setAttribute("aria-label", "Global graph");
    const box = el("div", "graph-modal-box");
    const head = el("div", "graph-modal-head");
    head.append(el("h2", null, "Global graph"), el("span", "graph-modal-hint", "Drag · scroll or pinch to zoom · click a node to open"));
    const close = Object.assign(el("button", "gbtn-s graph-modal-close", "✕"), { type: "button" });
    close.setAttribute("aria-label", "Close global graph");
    head.append(close);
    const canvas = el("canvas", "graph-canvas modal");
    box.append(head, canvas); overlay.append(box); document.body.append(overlay);
    document.body.style.overflow = "hidden";
    const g = window.KnowledgeGraph(canvas, { nodes: data.nodes, links: data.links, mode: "global", focus: focusId, visited: getVisited(), onOpen: openNode });
    const shut = () => { g.destroy(); overlay.remove(); document.body.style.overflow = ""; removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") shut(); };
    close.addEventListener("click", shut);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) shut(); });
    addEventListener("keydown", onKey);
    close.focus();
  }

  const loadAll = () => Promise.all([getJSON("posts/index.json"), getJSON("projects.json"), getJSON("notes.json").catch(() => [])]);

  // ================= INDEX =================
  function index() {
    loadAll().then(([posts, projects, notes]) => {
      const projById = Object.fromEntries(projects.map((p) => [p.id, p]));
      const noteById = Object.fromEntries(notes.map((n) => [n.id, n]));
      const topics = [...new Set([...posts.flatMap((p) => p.tags), ...projects.flatMap((p) => p.topics), ...notes.flatMap((n) => n.topics)])];
      const stats = $("#blogStats"); stats.replaceChildren();   // drop the loading placeholders
      [[posts.length, "article"], [notes.length, "GitHub note"], [projects.length, "linked project"], [topics.length, "topic"]].forEach(([n, l]) => {
        const li = el("li"); li.append(el("b", null, String(n)), document.createTextNode(" " + (n === 1 ? l : l + "s"))); stats.append(li);
      });

      // Graph + hover card
      const { nodes, links } = buildGraph(posts, projects, notes);
      const tip = $("#graphTip");
      $("#graphHint").textContent = matchMedia("(pointer: coarse)").matches
        ? "Tap the graph to interact · tap a node to open it"
        : "Click the graph to interact · then scroll to zoom, drag to pan · Esc to release";
      const KIND = { post: "Article", project: "Portfolio project", note: "GitHub note", tag: "Topic" };
      const ACTION = { post: "Click to read", project: "Click to open the case study", note: "Click to open on GitHub", tag: "Click to filter articles" };
      const g = window.KnowledgeGraph($("#graphCanvas"), {
        nodes, links, mode: "global", visited: getVisited(),
        onOpen: (n) => {
          if (n.type === "tag") { setTag(n.label); document.getElementById("postsTitle").scrollIntoView({ behavior: "smooth" }); }
          else openNode(n);
        },
        onHover: (n, x, y) => {
          if (!n) { tip.hidden = true; return; }
          const summary = n.ref?.summary || "";
          tip.innerHTML = `<small>${KIND[n.type]}</small><b>${esc(n.type === "tag" ? "#" + n.label : n.ref?.title || n.label)}</b>${summary ? `<span>${esc(summary)}</span><br>` : ""}<small style="margin-top:6px">${ACTION[n.type]}</small>`;
          const w = tip.parentElement.clientWidth;
          tip.style.left = Math.min(Math.max(x, 140), w - 140) + "px"; tip.style.top = Math.max(y, 120) + "px";
          tip.hidden = false;
        },
      });
      $("#zoomIn").addEventListener("click", () => g.zoom(1.25));
      $("#zoomOut").addEventListener("click", () => g.zoom(0.8));
      $("#zoomReset").addEventListener("click", () => { $("#graphFind").value = ""; g.reset(); g.setFocus(tag === "all" ? null : "tag:" + tag); });
      $("#graphFind").addEventListener("input", (e) => g.find(e.target.value));
      $("#graphExpand")?.addEventListener("click", () => openGlobalGraph({ nodes, links }, tag === "all" ? null : "tag:" + tag));
      const hidden = new Set();
      document.querySelectorAll(".lg").forEach((b) => b.addEventListener("click", () => {
        const t = b.dataset.type, on = b.getAttribute("aria-pressed") === "true";
        b.setAttribute("aria-pressed", String(!on)); on ? hidden.add(t) : hidden.delete(t);
        g.setHidden(hidden);
      }));

      // List + filters
      let tag = new URLSearchParams(location.search).get("tag") || "all";
      const postTags = ["all", ...new Set(posts.flatMap((p) => p.tags))];
      if (!postTags.includes(tag)) tag = "all";
      const filters = $("#filters");
      const saved = getSaved().filter((s) => posts.some((p) => p.slug === s));
      if (saved.length) postTags.splice(1, 0, "saved");
      if (new URLSearchParams(location.search).get("tag") === "saved" && saved.length) tag = "saved";
      postTags.forEach((t) => {
        const b = el("button", "filter" + (t === "saved" ? " filter-saved" : ""), t === "all" ? "All" : t === "saved" ? `★ Saved (${saved.length})` : "#" + t); b.type = "button"; b.dataset.tag = t;
        b.addEventListener("click", () => setTag(t)); filters.append(b);
      });
      function setTag(t) {
        tag = postTags.includes(t) ? t : "all";
        filters.querySelectorAll(".filter").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tag === tag)));
        g.setFocus(tag === "all" || tag === "saved" ? null : "tag:" + tag);
        // the address shows the topic too, so a filtered list can be shared or bookmarked
        history.replaceState(null, "", tag === "all" ? location.pathname : `?tag=${encodeURIComponent(tag)}`);
        render();
      }
      function render() {
        const q = $("#search").value.trim().toLowerCase();
        const shown = posts.filter((p) => (tag === "all" || (tag === "saved" ? saved.includes(p.slug) : p.tags.includes(tag))) && (!q || `${p.title} ${p.summary} ${p.tags.join(" ")}`.toLowerCase().includes(q)));
        // Each card opens its article (the title's link covers the whole card), and its topic chips are links of their
        // own: a chip filters the list to that topic, like the buttons above.
        $("#posts").replaceChildren(...shown.map((p) => {
          const a = el("article", "tile post-card"), link = Object.assign(el("a", "card-link", p.title), { href: `post.html?p=${encodeURIComponent(p.slug)}` });
          const t = el("time", null, fmtDate(p.date)); t.dateTime = p.date;
          const h = el("h3"); h.append(link); const body = el("div"); body.append(h);
          if (saved.includes(p.slug)) { a.classList.add("is-saved"); h.append(el("span", "saved-star", " ★")); }
          if (p.summary) body.append(el("p", null, p.summary));
          const chips = el("ul", "chips");
          p.tags.forEach((x) => {
            const c = Object.assign(el("a", null, "#" + x), { href: `?tag=${encodeURIComponent(x)}`, title: `All articles on ${x}` });
            if (x === tag) c.setAttribute("aria-current", "true");
            c.addEventListener("click", (e) => { e.preventDefault(); setTag(x); filters.scrollIntoView({ behavior: "smooth", block: "nearest" }); });
            const li = el("li", "chip-tag"); li.append(c); chips.append(li);
          });
          const refs = [...new Set([...(p.related || []), ...(p.links || [])])];
          refs.filter((x) => projById[x]).forEach((x) => chips.append(el("li", "chip-proj", "◆ " + shortTitle(projById[x].title))));
          const nNotes = refs.filter((x) => noteById[x]).length;
          if (nNotes) chips.append(el("li", "chip-note", `${nNotes} GitHub note${nNotes > 1 ? "s" : ""}`));
          if (p.series) { const tot = posts.filter((x) => x.series === p.series).length; chips.prepend(el("li", "chip-series", `Part ${p.part}/${tot} · ${p.series}`)); }
          chips.append(el("li", null, `${p.minutes} min read`));
          body.append(chips); a.append(t, body); return a;
        }));
        if (!shown.length) $("#posts").append(el("p", "empty", "No articles match. Try another topic or search."));
        $("#count").textContent = `${shown.length} of ${posts.length}`;
      }
      $("#search").addEventListener("input", render);
      setTag(tag);
    }).catch(() => { $("#posts").append(el("p", "empty", "Could not load articles.")); });
  }

  // ---------- small syntax highlighter for code blocks (shell, ini / toml, python, json, yaml) ----------
  // Tokenises with one regex per language and wraps matches in spans; everything else is escaped text.
  const span = (c, t) => `<span class="hl-${c}">${esc(t)}</span>`;
  function tokenize(text, rules) {
    const re = new RegExp(rules.map(([, r]) => `(${r.source})`).join("|"), "gm");
    let out = "", last = 0, m;
    while ((m = re.exec(text))) {
      if (m[0] === "") { re.lastIndex++; continue; }
      if (m.index > last) out += esc(text.slice(last, m.index));
      const k = m.slice(1).findIndex((g) => g !== undefined);
      out += rules[k][0] ? span(rules[k][0], m[0]) : esc(m[0]);
      last = re.lastIndex;
    }
    return out + esc(text.slice(last));
  }
  const RULES = {
    sh: [["c", /#.*$/], ["s", /"(?:\\.|[^"\\])*"|'[^']*'/], ["v", /\$\{?[A-Za-z_]\w*\}?/],
      ["k", /\b(?:if|then|else|elif|fi|for|in|do|done|while|case|esac|function|return|export|local|sudo)\b/],
      ["o", /(?<=\s)--?[A-Za-z][\w-]*/], ["n", /\b\d+(?:\.\d+)*\b/]],
    ini: [["c", /^\s*[#;].*$/], ["k", /^\s*\[[^\]\n]+\]/], ["f", /^\s*[\w.-]+(?=\s*=)/], ["s", /"(?:\\.|[^"\\])*"|'[^']*'/], ["n", /\b(?:\d+(?:\.\d+)?|true|false)\b/]],
    py: [["c", /#.*$/], ["s", /"{3}[\s\S]*?"{3}|'{3}[\s\S]*?'{3}|f?"(?:\\.|[^"\\\n])*"|f?'(?:\\.|[^'\\\n])*'/],
      ["k", /\b(?:def|class|import|from|as|return|if|elif|else|for|while|in|not|and|or|with|try|except|finally|raise|lambda|yield|None|True|False|pass|break|continue|is)\b/],
      ["f", /\b[A-Za-z_]\w*(?=\()/], ["n", /\b\d+(?:\.\d+)?\b/]],
    json: [["f", /"(?:\\.|[^"\\])*"(?=\s*:)/], ["s", /"(?:\\.|[^"\\])*"/], ["n", /-?\b\d+(?:\.\d+)?\b|\b(?:true|false|null)\b/]],
    yaml: [["c", /#.*$/], ["f", /^\s*-?\s*[\w.-]+(?=:)/], ["s", /"(?:\\.|[^"\\])*"|'[^']*'/], ["n", /\b(?:\d+(?:\.\d+)?|true|false|null)\b/]],
  };
  const ALIAS = { bash: "sh", sh: "sh", shell: "sh", zsh: "sh", console: "sh", ini: "ini", toml: "ini", conf: "ini", cfg: "ini", python: "py", py: "py", json: "json", yaml: "yaml", yml: "yaml" };
  function highlight(text, lang) { const r = RULES[ALIAS[lang]]; return r ? tokenize(text, r) : esc(text); }
  // One shell command line: program names, flags, strings, variables, pipes and redirects.
  function hlShell(cmd, cont) {
    return tokenize(cmd, [["s", /"(?:\\.|[^"\\])*"|'[^']*'/], ["v", /\$\{?[A-Za-z_]\w*\}?/], ["c", /(?<=\s)#\s.*$/],
      ["p", /\|\||&&|\||;|>>?|</],
      ...(cont ? [] : [["f", /^(?:sudo\s+)?[A-Za-z][\w.+-]*/]]),
      ["f", /(?<=(?:\||&&|;)\s*)[A-Za-z][\w.+-]*/], ["o", /(?<=\s)--?[A-Za-z][\w-]*(?:=[^\s"']*)?/]]);
  }

  // ---------- saved articles (per browser, used for the "Saved" filter) ----------
  const SAVED_KEY = "blog-saved";
  const getSaved = () => { try { return JSON.parse(localStorage.getItem(SAVED_KEY) || "[]"); } catch (e) { return []; } };
  const setSaved = (list) => { try { localStorage.setItem(SAVED_KEY, JSON.stringify(list)); } catch (e) {} };

  // ================= POST =================
  function post() {
    const slug = new URLSearchParams(location.search).get("p");
    const ready = () => { document.body.classList.remove("is-loading"); document.body.classList.add("is-ready"); $("#article").removeAttribute("aria-busy"); };
    const fail = (m) => { $("#postTitle").textContent = "Article not found"; $("#article").replaceChildren(el("p", "empty", m)); ready(); };
    if (!/^[a-z0-9][a-z0-9-]*$/i.test(slug || "")) return fail("This link looks broken. Head back to the blog.");

    Promise.all([loadAll(), fetch(`posts/${slug}.md`).then((r) => (r.ok ? r.text() : Promise.reject(r.status)))])
      .then(([[posts, projects, notes], md]) => {
        const i = posts.findIndex((p) => p.slug === slug);
        const meta = posts[i] || { slug, title: slug, date: "", tags: [], related: [], links: [], minutes: 1 };
        const postBy = Object.fromEntries(posts.map((p) => [p.slug, p]));
        const projBy = Object.fromEntries(projects.map((p) => [p.id, p]));
        const noteBy = Object.fromEntries(notes.map((n) => [n.id, n]));
        document.title = `${meta.title} · Blog · Devisetty Lakshmi Srinivas`;
        $("#postTitle").textContent = meta.title;
        $("#postMeta").textContent = [meta.date && fmtDate(meta.date), `${meta.minutes} min read`].filter(Boolean).join(" · ");
        meta.tags.forEach((t) => $("#postTags").append(Object.assign(el("a", null, "#" + t), { href: `./?tag=${encodeURIComponent(t)}` })));
        setupSharing(meta);
        // "Discuss on GitHub": a pre-filled issue on the site repo (no outside script, no tracking).
        { const REPO = "https://github.com/ZEROBYTE57/ZEROBYTE57.github.io", link = location.origin + location.pathname + "?p=" + encodeURIComponent(slug);
          const body = `**Article:** [${meta.title}](${link})

<!-- Write your question or thoughts below -->
`;
          $("#discussNew").href = `${REPO}/issues/new?title=${encodeURIComponent("Discussion: " + meta.title)}&body=${encodeURIComponent(body)}`;
          $("#discussSee").href = `${REPO}/issues?q=${encodeURIComponent('is:issue "' + meta.title + '"')}`;
          $("#discuss").hidden = false; }
        // Series: a "Part n of N" box under the header and a "next part" card at the end.
        if (meta.series) {
          const parts = posts.filter((p) => p.series === meta.series).sort((a, b) => (a.part || 99) - (b.part || 99));
          const at = parts.findIndex((p) => p.slug === slug);
          const box = el("nav", "series-box"); box.setAttribute("aria-label", "Series: " + meta.series);
          const head = el("p", "series-k"); head.append(el("span", null, "Series"), el("b", null, meta.series), el("span", "series-n", `Part ${at + 1} of ${parts.length}`));
          const ol = el("ol");
          parts.forEach((p, k) => {
            const li = el("li", k === at ? "here" : k < at ? "read" : "");
            li.append(k === at ? el("span", null, p.title) : Object.assign(el("a", null, p.title), { href: `post.html?p=${encodeURIComponent(p.slug)}` }));
            ol.append(li);
          });
          const bar = el("span", "series-bar"); bar.style.setProperty("--f", ((at + 1) / parts.length).toFixed(3));
          box.append(head, bar, ol);
          $(".post-head").after(box);
          const nx = parts[at + 1];
          if (nx) {
            const a = Object.assign(el("a", "series-next"), { href: `post.html?p=${encodeURIComponent(nx.slug)}` });
            a.append(el("small", null, `Next in "${meta.series}" · Part ${at + 2} of ${parts.length}`), el("b", null, nx.title + " →"));
            $("#postNav").before(a);
          }
        }

        // [[wikilinks]] -> posts, portfolio projects or GitHub notes.
        let body = md.replace(/^---[\s\S]*?\n---\s*\n/, "").replace(/<!--[\s\S]*?-->/g, "");
        body = body.replace(/\[\[([a-z0-9][a-z0-9-]*)(?:\|([^\]]+))?\]\]/gi, (m, id, text) => {
          id = id.toLowerCase();
          if (postBy[id]) return `<a class="wikilink" href="post.html?p=${id}">${esc(text || postBy[id].title)}</a>`;
          if (projBy[id]) return `<a class="wikilink proj" href="${esc(projUrl(projBy[id]))}">${esc(text || projBy[id].title)}</a>`;
          if (noteBy[id]) return `<a class="wikilink note" href="${noteBy[id].url}">${esc(text || noteBy[id].title)}</a>`;
          return esc(text || id);
        });
        const html = window.marked ? marked.parse(body) : esc(body);
        $("#article").innerHTML = window.DOMPurify ? DOMPurify.sanitize(html) : html;
        ready();
        $("#article").querySelectorAll("img").forEach((img) => { const s = img.getAttribute("src"); if (s && !/^(https?:|\/|data:)/.test(s)) img.src = "posts/" + s; img.loading = "lazy"; img.decoding = "async"; });
        $("#article").querySelectorAll("a[href^='http']").forEach((a) => { a.target = "_blank"; a.rel = "noopener"; });

        // Code blocks -> terminal windows. In shell blocks, "$ " lines are commands,
        // "# " lines are comments and anything else is output. A first line like
        // "# file: /etc/foo.toml" becomes the window title.
        $("#article").querySelectorAll("pre > code").forEach((code) => {
          const pre = code.parentElement;
          const lang = ((code.className.match(/language-(\S+)/) || [])[1] || "").toLowerCase();
          let lines = code.textContent.replace(/\n$/, "").split("\n");
          // Only blocks with "$ " prompts get command/output colouring; scripts stay plain.
          const shell = /^(bash|sh|shell|console|zsh|fish)$/.test(lang) && lines.some((l) => l.startsWith("$ "));
          let title = shell ? "zerobyte@fedora: ~" : lang || "text";
          const file = lines[0].match(/^(?:#|\/\/)\s*file:\s*(.+)$/i);
          if (file) { title = file[1].trim(); lines = lines.slice(1); }
          // Tag each line; a line after a command ending in "\" continues that command.
          let cont = false;
          const kinds = lines.map((l) => {
            const k = l.startsWith("$ ") ? "cmd" : cont ? "more" : /^#( |$)/.test(l) ? "comment" : "out";
            cont = (k === "cmd" || k === "more") && /\\\s*$/.test(l);
            return k;
          });
          const copyText = shell
            ? lines.flatMap((l, i) => kinds[i] === "cmd" ? [l.slice(2)] : kinds[i] === "more" ? [l] : []).join("\n")
            : lines.join("\n");
          if (shell) {
            code.innerHTML = lines.map((l, i) =>
              kinds[i] === "cmd" ? `<span class="t-prompt">$</span> <span class="t-cmd">${hlShell(l.slice(2))}</span>`
              : kinds[i] === "more" ? `<span class="t-cmd">${hlShell(l, true)}</span>`
              : kinds[i] === "comment" ? `<span class="t-comment">${esc(l)}</span>`
              : `<span class="t-out">${esc(l)}</span>`).join("\n");
          } else code.innerHTML = highlight(lines.join("\n"), lang);

          const term = el("div", "term"), bar = el("div", "term-bar");
          const copy = Object.assign(el("button", "term-copy", "Copy"), { type: "button" });
          copy.setAttribute("aria-label", "Copy commands");
          copy.addEventListener("click", async () => {
            try { await navigator.clipboard.writeText(copyText); copy.textContent = "Copied"; }
            catch (e) { copy.textContent = "Failed"; }
            setTimeout(() => { copy.textContent = "Copy"; }, 1500);
          });
          bar.append(el("span", "term-dots"), el("span", "term-title", title), copy);
          pre.replaceWith(term);
          term.append(bar, pre);
        });

        // Wide tables scroll sideways on small screens instead of pushing the page wider.
        $("#article").querySelectorAll("table").forEach((t) => { const w = el("div", "table-wrap"); t.replaceWith(w); w.append(t); });

        // Heading links + table of contents ("On this page") with the current section highlighted.
        const slugify = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
        const heads = [...$("#article").querySelectorAll("h2, h3")], used = new Set();
        heads.forEach((h) => {
          let id = slugify(h.textContent) || "section"; while (used.has(id)) id += "-x"; used.add(id); h.id = id;
          const a = Object.assign(el("a", "h-anchor", "#"), { href: "#" + id }); a.setAttribute("aria-label", `Link to "${h.textContent}"`);
          a.addEventListener("click", (e) => {
            e.preventDefault(); history.replaceState(null, "", "#" + id); h.scrollIntoView({ behavior: "smooth" });
            navigator.clipboard?.writeText(location.href).then(() => { a.classList.add("copied"); setTimeout(() => a.classList.remove("copied"), 1200); }).catch(() => {});
          });
          h.prepend(a);
        });
        if (heads.length >= 3) {
          const build = (ol) => heads.forEach((h) => {
            const li = el("li", h.tagName === "H3" ? "lvl3" : "lvl2"), a = Object.assign(el("a", null, h.textContent.replace(/^#/, "")), { href: "#" + h.id });
            a.dataset.target = h.id; li.append(a); ol.append(li);
          });
          build($("#toc")); build($("#tocM"));
          $("#tocTile").hidden = false; $("#tocMobile").hidden = false;
          $("#tocM").addEventListener("click", (e) => { if (e.target.closest("a")) $("#tocMobile").open = false; });
          // Highlight the last heading scrolled past (or the first one near the top of the article). In the sidebar the
          // cyan pill slides to sit beside that entry, and the list scrolls (inside its tile, never the page) to keep
          // that entry in view.
          const links = [...document.querySelectorAll(".toc a")], side = $("#toc"), sideLinks = [...side.querySelectorAll("a")];
          side.classList.add("tm");
          let ticking = false, lastCur = null, dragging = false;
          // The cyan line works as the article's scrollbar: press anywhere on it and drag. The point under the pointer
          // picks the section (the entry beside it) and how far into that section to go.
          const rail = el("span", "toc-rail"); rail.setAttribute("aria-hidden", "true"); side.append(rail);
          // Sub-sections get their own inner line, branching off the main line beside their parent entry with a smooth
          // curve (drawn as an SVG under the list); the pill moves onto whichever line its entry belongs to.
          const NS = "http://www.w3.org/2000/svg", tree = document.createElementNS(NS, "svg"), MAIN = 6.5, INNER = 22.5, groups = [];
          tree.setAttribute("class", "toc-tree"); tree.setAttribute("aria-hidden", "true"); side.prepend(tree);
          { let parent = null, g = null; sideLinks.forEach((a) => { if (a.parentElement.classList.contains("lvl3")) { if (!g) groups.push((g = { parent, kids: [] })); g.kids.push(a); } else { parent = a; g = null; } }); }
          const drawTree = () => {
            tree.setAttribute("width", side.clientWidth); tree.setAttribute("height", side.scrollHeight); tree.replaceChildren();
            groups.forEach((gr) => { const y0 = gr.parent ? gr.parent.offsetTop + gr.parent.offsetHeight - 3 : gr.kids[0].offsetTop,   // branch off just below the parent's words, not through them
                last = gr.kids[gr.kids.length - 1], y1 = last.offsetTop + last.offsetHeight / 2;
              gr.path = document.createElementNS(NS, "path"); gr.path.setAttribute("d", `M${MAIN} ${y0} Q${INNER} ${y0} ${INNER} ${y0 + 9} L${INNER} ${y1}`); tree.append(gr.path); });
          };
          const fitRail = () => { rail.style.height = side.scrollHeight + "px"; drawTree(); };
          const pageY = (n) => n.getBoundingClientRect().top + scrollY;
          const seek = (clientY) => {
            const box = side.getBoundingClientRect();
            if (clientY > box.bottom - 24) side.scrollTop += 10; else if (clientY < box.top + 24) side.scrollTop -= 10;   // past the visible part: the list follows
            const y = clientY - box.top + side.scrollTop;
            let k = sideLinks.findIndex((a) => a.offsetTop + a.offsetHeight > y); if (k < 0) k = sideLinks.length - 1;
            const a = sideLinks[k], f = Math.max(0, Math.min(1, (y - a.offsetTop) / a.offsetHeight));
            const from = pageY(heads[k]), to = heads[k + 1] ? pageY(heads[k + 1]) : pageY($("#article")) + $("#article").offsetHeight;
            scrollTo({ top: from - 129 + f * (to - from), behavior: "instant" });
          };
          rail.addEventListener("pointerdown", (e) => { dragging = true; side.classList.add("dragging"); rail.setPointerCapture(e.pointerId); seek(e.clientY); e.preventDefault(); });
          rail.addEventListener("pointermove", (e) => { if (dragging) seek(e.clientY); });
          const stop = () => { dragging = false; side.classList.remove("dragging"); };
          rail.addEventListener("pointerup", stop); rail.addEventListener("pointercancel", stop);
          fitRail(); if ("ResizeObserver" in window) new ResizeObserver(fitRail).observe(side);
          const update = () => {
            ticking = false;
            let cur = heads[0], i = 0;
            for (let k = 0; k < heads.length; k++) { if (heads[k].getBoundingClientRect().top < 130) { cur = heads[k]; i = k; } else break; }
            links.forEach((a) => a.classList.toggle("active", a.dataset.target === cur.id));
            const a = sideLinks[i]; if (!a || !a.offsetHeight) return;
            const h = Math.max(14, a.offsetHeight - 8);   // the pill covers the entry's text (its lines, not the padding)
            const sub = a.parentElement.classList.contains("lvl3");
            side.style.setProperty("--tm-top", a.offsetTop + (a.offsetHeight - h) / 2 + "px"); side.style.setProperty("--tm-h", h + "px");
            side.style.setProperty("--tm-x", (sub ? INNER : MAIN) - 3 + "px");   // centred on its line: the main one, or a sub-section's inner one
            groups.forEach((gr) => gr.path && gr.path.classList.toggle("on", gr.parent === a || gr.kids.includes(a)));   // the branch you're in lights up
            if (cur !== lastCur && !dragging) {
              lastCur = cur;
              if (side.scrollHeight > side.clientHeight) side.scrollTo({ top: Math.max(0, a.offsetTop - side.clientHeight * .35), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
            }
          };
          addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
          update();
        }
        if (location.hash) { const t = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (t) setTimeout(() => t.scrollIntoView(), 50); }

        // Click-to-zoom for images and diagrams.
        $("#article").querySelectorAll("img").forEach((img) => img.addEventListener("click", () => {
          const lb = el("div", "lightbox"); lb.setAttribute("role", "dialog"); lb.setAttribute("aria-label", img.alt || "Image");
          lb.append(Object.assign(el("img"), { src: img.src, alt: img.alt }));
          const close = () => { lb.remove(); removeEventListener("keydown", onKey); };
          const onKey = (e) => { if (e.key === "Escape") close(); };
          lb.addEventListener("click", close); addEventListener("keydown", onKey); document.body.append(lb);
        }));

        // Sidebar: related projects, linked GitHub notes, backlinks
        const refs = [...new Set([...(meta.related || []), ...(meta.links || [])])];
        const rel = refs.filter((x) => projBy[x]);
        if (rel.length) {
          $("#relatedTile").hidden = false;
          rel.forEach((x) => { const li = el("li"), a = Object.assign(el("a", null, projBy[x].title), { href: projUrl(projBy[x]) }); a.append(el("small", null, projBy[x].summary)); li.append(a); $("#related").append(li); });
        }
        const linkedNotes = refs.filter((x) => noteBy[x]);
        if (linkedNotes.length) {
          $("#notesTile").hidden = false;
          linkedNotes.forEach((x) => { const li = el("li"), a = Object.assign(el("a", null, noteBy[x].title + " ↗"), { href: noteBy[x].url, target: "_blank", rel: "noopener" }); a.append(el("small", null, noteBy[x].summary)); li.append(a); $("#notes").append(li); });
        }
        const back = posts.filter((p) => p.slug !== slug && (p.links || []).includes(slug));
        if (back.length) back.forEach((p) => { const li = el("li"), a = Object.assign(el("a", null, p.title), { href: `post.html?p=${p.slug}` }); a.append(el("small", null, fmtDate(p.date))); li.append(a); $("#backlinks").append(li); });
        else $("#backlinks").append(el("li", "none", "No other articles link here yet."));

        // Local graph: this post and what it links to directly (depth 1, like Quartz).
        const full = buildGraph(posts, projects, notes);
        const me = "post:" + slug, keep = new Set([me]);
        markVisited(me);
        full.links.forEach((l) => { if (l.source === me) keep.add(l.target); if (l.target === me) keep.add(l.source); });
        window.KnowledgeGraph($("#localGraph"), {
          nodes: full.nodes.filter((n) => keep.has(n.id)),
          links: full.links.filter((l) => keep.has(l.source) && keep.has(l.target)),
          mode: "local", focus: me, visited: getVisited(),
          onOpen: (n) => { if (n.id !== me) openNode(n); },
        });
        $("#graphExpand")?.addEventListener("click", () => openGlobalGraph(full, me));

        const nav = $("#postNav"), newer = posts[i - 1], older = posts[i + 1];
        if (older) { const a = Object.assign(el("a", "prev"), { href: `post.html?p=${older.slug}` }); a.append(el("small", null, "← Older"), el("b", null, older.title)); nav.append(a); }
        if (newer) { const a = Object.assign(el("a", "next"), { href: `post.html?p=${newer.slug}` }); a.append(el("small", null, "Newer →"), el("b", null, newer.title)); nav.append(a); }
      })
      .catch(() => fail("This article could not be loaded."));

    const bar = $("#progress");
    addEventListener("scroll", () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    }, { passive: true });
  }

  // ---------- sharing: native share, copy link, social, save, PDF, quote sharing ----------
  function setupSharing(meta) {
    // Share links point at blog/s/<slug>.html: a small static page with the article's preview
    // (title, summary, image) for LinkedIn / X / WhatsApp, which then opens the article.
    const base = location.origin + location.pathname.replace(/post\.html$/, "");
    const url = `${base}s/${encodeURIComponent(meta.slug)}.html`;
    const title = meta.title, text = meta.summary || "";
    const enc = encodeURIComponent;
    const toast = (m) => { const t = $("#shareToast"); t.textContent = m; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 1800); };
    const copy = async (s, ok) => { try { await navigator.clipboard.writeText(s); toast(ok); } catch (e) { prompt("Copy this:", s); } };
    const ICON = {
      share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
      link: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
      x: '<path d="M4 4l16 16M20 4L4 20" />',
      li: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"/>',
      wa: '<path d="M4 20l1.4-4.2A8 8 0 1 1 8.4 18.8L4 20z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2.3-2.3l.8-1-1-2L9 9.5z"/>',
      mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
      save: '<path d="M6 3h12v18l-6-4-6 4V3z"/>',
      pdf: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    };
    const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
    const social = {
      x: `https://twitter.com/intent/tweet?text=${enc(title)}&url=${enc(url)}`,
      li: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`,
      wa: `https://wa.me/?text=${enc(title + " " + url)}`,
      mail: `mailto:?subject=${enc(title)}&body=${enc((text ? text + "\n\n" : "") + url)}`,
    };
    const isSaved = () => getSaved().includes(meta.slug);
    function build(box) {
      box.replaceChildren(); box.classList.toggle("has-native", !!navigator.share);
      const btn = (cls, icon, label, tip) => { const b = el("button", "sh " + cls); b.type = "button"; b.innerHTML = svg(icon) + (label ? `<span>${label}</span>` : ""); b.setAttribute("aria-label", tip || label); b.title = tip || label; return b; };
      const link = (cls, icon, href, tip) => { const a = Object.assign(el("a", "sh " + cls), { href, target: "_blank", rel: "noopener" }); a.innerHTML = svg(icon); a.setAttribute("aria-label", tip); a.title = tip; return a; };
      if (navigator.share) {
        const b = btn("sh-main", "share", "Share", "Share this article");
        b.addEventListener("click", () => navigator.share({ title, text, url }).catch(() => {}));
        box.append(b);
      }
      const c = btn(navigator.share ? "" : "sh-main", "link", "Copy link", "Copy link to this article");
      c.addEventListener("click", () => copy(url, "Link copied"));
      box.append(c,
        link("sh-x", "x", social.x, "Share on X"),
        link("sh-li", "li", social.li, "Share on LinkedIn"),
        link("sh-wa", "wa", social.wa, "Share on WhatsApp"),
        Object.assign(link("sh-mail", "mail", social.mail, "Share by email"), { target: "_self" }));
      box.append(el("span", "sh-sep"));
      const s = btn("sh-save", "save", isSaved() ? "Saved" : "Save", "Save to your reading list on this browser");
      s.setAttribute("aria-pressed", String(isSaved()));
      s.addEventListener("click", () => {
        const list = getSaved(), on = !list.includes(meta.slug);
        setSaved(on ? [meta.slug, ...list] : list.filter((x) => x !== meta.slug));
        document.querySelectorAll(".sh-save").forEach((x) => { x.setAttribute("aria-pressed", String(on)); x.querySelector("span").textContent = on ? "Saved" : "Save"; });
        toast(on ? "Saved · find it under ★ Saved on the blog" : "Removed from saved");
      });
      const p = btn("sh-pdf", "pdf", "PDF", "Save as PDF or print");
      p.addEventListener("click", () => print());
      box.append(s, p);
    }
    build($("#shareTop")); $("#shareTop").hidden = false;

    // Select text in the article to copy or post it as a quote with the link.
    const pop = $("#quotePop"), art = $("#article");
    let quote = "";
    const hide = () => { pop.hidden = true; };
    document.addEventListener("selectionchange", () => {
      const sel = getSelection(); const t = sel && sel.toString().trim();
      if (!t || t.length < 12 || !art.contains(sel.anchorNode) || !art.contains(sel.focusNode)) return hide();
      quote = t.length > 240 ? t.slice(0, 237).trim() + "…" : t;
      const r = sel.getRangeAt(0).getBoundingClientRect();
      pop.hidden = false;
      const w = pop.offsetWidth;
      pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
      pop.style.top = Math.max(8, r.top - pop.offsetHeight - 10) + scrollY + "px";
    });
    pop.addEventListener("mousedown", (e) => e.preventDefault());   // keep the selection while clicking
    pop.addEventListener("click", (e) => {
      const k = e.target.closest("button")?.dataset.q; if (!k) return;
      if (k === "copy") copy(`"${quote}"\n— ${title}\n${url}`, "Quote copied with link");
      if (k === "x") open(`https://twitter.com/intent/tweet?text=${enc(`"${quote}"`)}&url=${enc(url)}`, "_blank", "noopener");
      if (k === "li") open(social.li, "_blank", "noopener");
      hide(); getSelection().removeAllRanges();
    });
    addEventListener("scroll", () => { if (!pop.hidden && !getSelection().toString().trim()) hide(); }, { passive: true });
  }

  ({ index, post })[page]?.();
})();

// Mobile menu: the nav opens as a dropdown under the dock below 920px.
(() => {
  const dock = document.querySelector(".dock"), btn = document.getElementById("menuBtn");
  if (!dock || !btn) return;
  const set = (open) => { dock.classList.toggle("open", open); btn.setAttribute("aria-expanded", String(open)); btn.setAttribute("aria-label", open ? "Close menu" : "Open menu"); };
  btn.addEventListener("click", () => set(!dock.classList.contains("open")));
  dock.querySelectorAll(".nav-links a").forEach((a) => a.addEventListener("click", () => set(false)));
  document.addEventListener("click", (e) => { if (!dock.contains(e.target)) set(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
  addEventListener("resize", () => { if (innerWidth > 920) set(false); }, { passive: true });
})();

// Floating back-to-top button + smooth theme fade (shared polish).
(() => {
  const fab = document.createElement("button");
  fab.className = "fab-top"; fab.type = "button"; fab.setAttribute("aria-label", "Back to top");
  fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
  fab.addEventListener("click", () => scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  document.body.append(fab);
  const onScroll = () => fab.classList.toggle("show", scrollY > 700);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
})();

// Offline support and faster repeat visits (see /sw.js).
if ("serviceWorker" in navigator && location.protocol === "https:") addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
