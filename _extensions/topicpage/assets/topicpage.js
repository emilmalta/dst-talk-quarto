// topicpage.js: fills keyboxes, charts, figure box footers and Statbank
// links from api.statbank.dk when the page opens.
//
// The shortcodes (topicpage.lua) only wrote placeholders with the query in
// data-* attributes. Everything below is: read attributes -> ask the API ->
// write numbers. The API allows cross-origin requests (CORS: *), so no
// proxy is needed.
(function () {
  "use strict";

  const API = "https://api.statbank.dk/v1";
  // Folder this script was served from; the map geometry and the offline
  // fixture sit next to it. Read now: currentScript is null later.
  const SCRIPT_BASE = ((document.currentScript && document.currentScript.src)
    || "").replace(/[^/]*$/, "");

  // Our listings use custom templates, which don't register with Quarto's
  // listing script; that script then throws on every in-page #link.
  window["quarto-listings"] = window["quarto-listings"] || {};

  const TEXT = {
    da: {
      months: ["januar", "februar", "marts", "april", "maj", "juni", "juli",
               "august", "september", "oktober", "november", "december"],
      quarter: (q, y) => `${q}. kvt. ${y}`,
      half: (h, y) => `${h}. halvår ${y}`,
      time: "Tid",
      more: (text, id) => `Hent flere tal i Statistikbanken om ${text} (${id})`,
      error: "Tallene kunne ikke hentes fra Statistikbanken",
      tooMany: (id, n, vars) =>
        `${id}: forespørgslen gav ${n} tal, ikke 1. Fastlås ${vars}, ` +
        `eller tilføj aggregate=sum.`,
      tooManyVars: (id, vars) =>
        `${id}: en figur kan variere højst 2 variable, her varierer ${vars}.`,
      oneValue: (id) => `${id}: forespørgslen gav ét tal. Brug keybox.`,
      locale: "da-DK"
    },
    en: {
      months: ["January", "February", "March", "April", "May", "June",
               "July", "August", "September", "October", "November",
               "December"],
      quarter: (q, y) => `Q${q} ${y}`,
      half: (h, y) => `H${h} ${y}`,
      time: "Time",
      more: (text, id) => `Get more figures in StatBank Denmark on ${text} (${id})`,
      error: "The figures could not be loaded from StatBank Denmark",
      tooMany: (id, n, vars) =>
        `${id}: the query returned ${n} numbers, not 1. Pin ${vars}, ` +
        `or add aggregate=sum.`,
      tooManyVars: (id, vars) =>
        `${id}: a chart can vary at most 2 variables, this one varies ${vars}.`,
      oneValue: (id) => `${id}: the query returned one number. Use keybox.`,
      locale: "en-GB"
    }
  };
  const t = (lang) => TEXT[lang] || TEXT.da;

  // ------------------------------------------------------------ formatting

  const fmtNum = (v, d, lang) =>
    v == null ? "–" : v.toLocaleString(t(lang).locale, {
      minimumFractionDigits: d, maximumFractionDigits: d
    });

  // "2026M11" -> "November 2026" ("Nov 2026" when short), "2025K3" -> ...
  function fmtPeriod(code, lang, short) {
    const L = t(lang);
    let m = /^(\d{4})M(\d{2})$/.exec(code);
    if (m) {
      let name = L.months[+m[2] - 1];
      if (short) name = name.slice(0, 3);
      return name[0].toUpperCase() + name.slice(1) + " " + m[1];
    }
    if ((m = /^(\d{4})K(\d)$/.exec(code))) return L.quarter(m[2], m[1]);
    if ((m = /^(\d{4})H(\d)$/.exec(code))) return L.half(m[2], m[1]);
    return code;
  }

  // "2026-12-10T08:00:00" -> "10.12.2026"
  function fmtDate(iso) {
    const m = /^(\d+)-(\d+)-(\d+)/.exec(iso || "");
    return m ? `${+m[3]}.${+m[2]}.${m[1]}` : iso;
  }

  // ------------------------------------------------------------------- API

  const memo = new Map();
  const once = (key, fn) => {
    if (!memo.has(key)) memo.set(key, fn());
    return memo.get(key);
  };

  // ---- offline fallback
  // assets/offline.json holds recorded API answers, keyed like `memo`.
  // When a live call fails (no network, API down), or the page is opened
  // with ?offline, the answer comes from there instead. The page looks the
  // same either way; the console says which source each answer came from.
  // A real API error (a bad query) is never papered over.
  const FORCE_OFFLINE = /[?&]offline\b/.test(location.search);
  let fixture = null;
  const loadFixture = () => fixture || (fixture =
    fetch(SCRIPT_BASE + "offline.json")
      .then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
  function note(source, key, why) {
    const style = source === "live"
      ? "color:#0a7d32;font-weight:bold" : "color:#b35c00;font-weight:bold";
    console.info(`%c[topicpage] ${source.toUpperCase()}%c ${key}` +
      (why ? `  (${why})` : ""), style, "color:inherit");
  }

  async function live(url, options) {
    const res = await fetch(url, options);
    let body = null;
    try { body = await res.json(); } catch (_) { /* not JSON */ }
    if (body && body.errorTypeCode) {
      const err = new Error(`${body.errorTypeCode}: ${body.message}`);
      err.fromApi = true;
      throw err;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return body;
  }

  async function call(key, url, options) {
    let failure = null;
    if (!FORCE_OFFLINE) {
      try {
        const body = await live(url, options);
        note("live", key);
        return body;
      } catch (err) {
        if (err.fromApi) throw err;
        failure = err;
      }
    }
    const fx = await loadFixture();
    if (Object.prototype.hasOwnProperty.call(fx, key)) {
      note("offline", key, failure ? `live failed: ${failure.message}`
        : "?offline in URL");
      return fx[key];
    }
    throw failure || new Error(`Offline, and no recorded answer for: ${key}`);
  }

  const tableinfo = (id, lang) => {
    const key = `tableinfo ${id} ${lang}`;
    return once(key, () => call(key,
      `${API}/tableinfo/${encodeURIComponent(id)}?format=JSON&lang=${lang}`));
  };

  // query: {"OMRÅDE": "000", "Tid": "*"} as written in the shortcode.
  // Values keep DST's syntax and are split on commas. The time variable
  // gets `defaultTime` when the author left it out; everything else that is
  // left out is eliminated by the API (or the API says it can't be).
  function data(info, query, lang, defaultTime) {
    const byKey = {};
    for (const v of info.variables) byKey[v.id.toUpperCase()] = v;
    const time = info.variables.find((v) => v.time);
    const variables = [];
    let hasTime = false;
    for (const [key, value] of Object.entries(query)) {
      const v = byKey[key.toUpperCase()];
      if (!v) {
        throw new Error(`${info.id} has no variable '${key}'. ` +
          `Variables: ${info.variables.map((x) => x.id).join(", ")}`);
      }
      if (v.time) hasTime = true;
      variables.push({
        code: v.id,
        values: String(value).split(",").map((s) => s.trim()).filter(Boolean)
      });
    }
    if (!hasTime && time) variables.push({ code: time.id, values: [defaultTime] });
    const body = JSON.stringify({
      table: info.id, format: "JSONSTAT", lang, variables
    });
    const key = `data ${body}`;
    return once(key, () => call(key, `${API}/data`, {
      method: "POST", headers: { "content-type": "application/json" }, body
    }));
  }

  // JSON-stat -> { rows: [{codes, labels, value}], multi, time, decimals }
  function readJsonstat(json) {
    const ds = json.dataset;
    const ids = ds.dimension.id, sizes = ds.dimension.size;
    const dims = ids.map((id) => {
      const cat = ds.dimension[id].category;
      const codes = [];
      for (const [code, pos] of Object.entries(cat.index)) codes[pos] = code;
      return { id, codes, labels: cat.label };
    });
    let decimals = 0;
    const units = ds.dimension.ContentsCode.category.unit || {};
    for (const u of Object.values(units)) decimals = u.decimals || 0;

    const rows = ds.value.map((value, i) => {
      const row = { codes: {}, labels: {}, value };
      let rest = i;
      for (let d = ids.length - 1; d >= 0; d--) {
        const code = dims[d].codes[rest % sizes[d]];
        rest = Math.floor(rest / sizes[d]);
        row.codes[ids[d]] = code;
        row.labels[ids[d]] = dims[d].labels[code];
      }
      return row;
    });
    const multi = dims.filter((d, i) => sizes[i] > 1 && d.id !== "ContentsCode");
    const time = ds.dimension.role && ds.dimension.role.time &&
      ds.dimension.role.time[0];
    return { rows, multi, time, decimals };
  }

  // Collapses res to one row per value of `keep`, summing the rest
  function sumOverAllBut(res, keep) {
    const sums = new Map();
    for (const r of res.rows) {
      const code = r.codes[keep];
      if (!sums.has(code)) {
        sums.set(code, { codes: { [keep]: code },
                         labels: { [keep]: r.labels[keep] }, value: null });
      }
      if (r.value != null) sums.get(code).value += r.value;
    }
    res.rows = [...sums.values()];
    res.multi = res.multi.filter((d) => d.id === keep);
  }

  function showError(el, lang, err) {
    console.error("[topicpage]", err);
    el.classList.remove("is-loading");
    el.classList.add("is-error");
    const box = document.createElement("div");
    box.className = "topicpage-error";
    box.textContent = `${t(lang).error}. ${err.message}`;
    return box;
  }

  // ---------------------------------------------------------------- keybox

  async function keybox(el) {
    const id = el.dataset.table, lang = el.dataset.lang || "da";
    try {
      const info = await tableinfo(id, lang);
      const query = JSON.parse(el.dataset.query || "{}");
      const res = readJsonstat(await data(info, query, lang, "(1)"));

      let row = res.rows[0], value = row.value;
      if (res.rows.length > 1) {
        if (el.dataset.aggregate !== "sum") {
          const vars = res.multi.map((m) => `${m.id} (${m.codes.length})`);
          throw new Error(t(lang).tooMany(id, res.rows.length, vars.join(", ")));
        }
        const periods = new Set(res.rows.map((r) => r.codes[res.time]));
        if (periods.size > 1) throw new Error(`${id}: aggregate=sum over several periods`);
        value = res.rows.reduce((s, r) => s + (r.value || 0), 0);
      }

      let unit = el.dataset.unit;
      if (unit === undefined && !["Antal", "Number", "-"].includes(info.unit)) {
        unit = info.unit;
      }
      if ("autoTitle" in el.dataset) {
        el.querySelector(".keybox-title").textContent = info.text;
      }
      el.querySelector(".keybox-number").textContent =
        fmtNum(value, res.decimals, lang);
      el.querySelector(".keybox-unit").textContent = unit ? " " + unit : "";
      el.querySelector(".keybox-period").textContent =
        res.time ? fmtPeriod(row.codes[res.time], lang) : "";
      el.classList.remove("is-loading");
    } catch (err) {
      el.querySelector(".keybox-value").replaceChildren(showError(el, lang, err));
    }
  }

  // ---------------------------------------------------------------- charts

  // Colours come from the skin: --tp-palette (series) and --tp-map (the
  // five map classes, light to dark) are comma-separated CSS custom
  // properties. topicpage-base.css sets neutral Bootstrap ones; dst.scss
  // and statgl.scss set their own. Read when the charts are drawn, after
  // the stylesheets have loaded.
  function cssList(name) {
    return getComputedStyle(document.documentElement)
      .getPropertyValue(name).split(",").map((c) => c.trim())
      .filter(Boolean);
  }
  let palette = [];
  let mapColors = [];
  let ink = "";

  // dst.dk labels the last value of a line chart. Chart.js has no data
  // labels built in, so this small plugin draws that one label.
  const lastValue = {
    id: "lastValue",
    afterDatasetsDraw(chart, _args, opts) {
      if (!opts.enabled) return;
      if (chart.$reveal != null && chart.$reveal < 1) return; // after reveal
      const ctx = chart.ctx;
      chart.data.datasets.forEach((ds, i) => {
        const meta = chart.getDatasetMeta(i);
        if (meta.hidden) return;
        let j = ds.data.length - 1;
        while (j >= 0 && ds.data[j] == null) j--;
        if (j < 0) return;
        const pt = meta.data[j];
        ctx.save();
        ctx.font = `600 12px ${Chart.defaults.font.family}`;
        ctx.fillStyle = ink;
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText(fmtNum(ds.data[j], opts.decimals, opts.lang), pt.x, pt.y - 6);
        ctx.restore();
      });
    }
  };

  // ------------------------------------------------- animate on scroll
  //
  // Mirrors statwww: a chart is drawn the first time at least 20% of it is
  // in view (IntersectionObserver), plays once, never replays, and charts
  // not yet drawn are drawn without animation before printing. The motion
  // copies Highcharts' defaults, which statwww and dst.dk both use as is:
  // 1000 ms, easeInOutSine; lines are revealed left to right, bars grow
  // from the axis.

  const DURATION = 1000;
  const reduceMotion = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const easeInOutSine = (x) => -(Math.cos(Math.PI * x) - 1) / 2;

  // Line reveal: clip the series to a rectangle that widens from the left,
  // like Highcharts' clip-path animation.
  const reveal = {
    id: "reveal",
    beforeInit(chart, _args, opts) {
      if (opts.animate) chart.$reveal = 0;
    },
    beforeDatasetsDraw(chart) {
      const p = chart.$reveal;
      if (p == null || p >= 1) return;
      const a = chart.chartArea, ctx = chart.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(a.left - 10, a.top - 30, (a.right - a.left + 20) * p,
               a.bottom - a.top + 40);
      ctx.clip();
      chart.$clipped = true;
    },
    afterDatasetsDraw(chart) {
      if (chart.$clipped) {
        chart.ctx.restore();
        chart.$clipped = false;
      }
    }
  };

  function playReveal(chart) {
    const t0 = performance.now();
    const step = (now) => {
      const x = Math.min(1, Math.max(0, (now - t0) / DURATION));
      chart.$reveal = easeInOutSine(x);
      chart.draw();
      if (x < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  const pending = new Set();

  function run(job, animate) {
    if (job.done) return;
    job.done = true;
    if (job.io) job.io.disconnect();
    pending.delete(job);
    job.draw(animate && !reduceMotion);
  }

  function whenVisible(target, draw) {
    const job = { draw, done: false };
    if (!("IntersectionObserver" in window)) return run(job, false);
    job.io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting && e.intersectionRatio > 0.2) run(job, true);
      }
    }, { threshold: [0, 0.2, 0.5, 1] });
    pending.add(job);
    job.io.observe(target);
  }

  window.addEventListener("beforeprint", () => {
    [...pending].forEach((job) => run(job, false));
  });

  async function dstchart(el) {
    const id = el.dataset.table, lang = el.dataset.lang || "da";
    const type = el.dataset.type || "line";
    const status = el.querySelector(".dstchart-status");
    try {
      const info = await tableinfo(id, lang);
      const query = JSON.parse(el.dataset.query || "{}");
      const res = readJsonstat(await data(info, query, lang, "*"));
      if (type === "map") return await dstmap(el, info, res, lang);

      // aggregate=sum adds up every varying variable except time, so
      // ALDER=">=100" Tid=* gives one line
      if (el.dataset.aggregate === "sum" && res.time) {
        sumOverAllBut(res, res.time);
      }
      if (res.multi.length === 0) throw new Error(t(lang).oneValue(id));
      if (res.multi.length > 2) {
        throw new Error(t(lang).tooManyVars(id, res.multi.map((m) => m.id).join(", ")));
      }

      // x = time when time varies, else the first varying variable;
      // the other varying variable (if any) becomes the series
      let [x, series] = res.multi;
      if (series && series.id === res.time) [x, series] = [series, x];

      const exclude = new Set((el.dataset.exclude || "").split(/[,\s]+/));
      let xcodes = x.codes.filter((c) => !exclude.has(c));
      const scodes = series ? series.codes.filter((c) => !exclude.has(c)) : ["_"];

      const lookup = new Map();
      for (const r of res.rows) {
        lookup.set(`${series ? r.codes[series.id] : "_"}|${r.codes[x.id]}`, r.value);
      }
      const val = (s, c) => lookup.get(`${s}|${c}`);

      const sort = el.dataset.sort, top = +el.dataset.top;
      if (sort === "desc" || sort === "asc") {
        const s0 = scodes[0], sign = sort === "desc" ? -1 : 1;
        xcodes.sort((a, b) => sign * ((val(s0, a) ?? -Infinity) - (val(s0, b) ?? -Infinity)));
      }
      if (top && top < xcodes.length) xcodes = xcodes.slice(0, top);

      const labels = xcodes.map((c) =>
        x.id === res.time ? fmtPeriod(c, lang, true) : x.labels[c]);
      const datasets = scodes.map((s, i) => {
        const c = palette[i % palette.length];
        return {
          label: series ? series.labels[s] : info.unit,
          data: xcodes.map((code) => val(s, code) ?? null),
          borderColor: c, backgroundColor: c, borderWidth: 2,
          pointRadius: 0, pointHoverRadius: 4, tension: 0, spanGaps: true
        };
      });

      // Title and "Tid: Nov 2026" subtitle, as on dst.dk
      if ("autoTitle" in el.querySelector(".dstchart-title").dataset) {
        el.querySelector(".dstchart-title").textContent = info.text;
      }
      const varies = (id) => x.id === id || (series && series.id === id);
      if (!el.dataset.fixedSubtitle && res.time && !varies(res.time)) {
        el.querySelector(".dstchart-subtitle").textContent =
          `${t(lang).time}: ${fmtPeriod(res.rows[0].codes[res.time], lang, true)}`;
      }

      const d = res.decimals, horizontal = type === "bar";
      const unit = info.unit === "-" ? "" : info.unit;
      const valueAxis = {
        beginAtZero: type !== "line",
        grid: { color: "#e4e4e4" },
        border: { display: false },
        ticks: { callback: (v) => v.toLocaleString(t(lang).locale) },
        title: { display: !!unit, text: unit }
      };
      const catAxis = {
        grid: { display: false },
        ticks: { autoSkip: true, maxRotation: 45, minRotation: 0 }
      };

      // The data is here; the box keeps its fixed height while it waits to
      // scroll into view, so nothing below it jumps.
      status.remove();
      el.classList.remove("is-loading");
      const n = labels.length;
      whenVisible(el.querySelector(".dstchart-canvas"), (animate) => {
        const chart = new Chart(el.querySelector("canvas"), {
          type: type === "line" ? "line" : "bar",
          data: { labels, datasets },
          options: {
            indexAxis: horizontal ? "y" : "x",
            responsive: true,
            maintainAspectRatio: false,
            // Bars grow from the axis (Chart.js' own entry animation), with a
            // small left-to-right stagger. Lines use the reveal plugin.
            animation: animate && type !== "line" ? {
              duration: DURATION,
              easing: "easeInOutSine",
              delay: (c) => c.type === "data" && c.mode === "default" &&
              !c.chart.$grown
                ? Math.round(c.dataIndex * Math.min(15, 300 / n)) : 0
            } : false,
            layout: { padding: { top: 18, right: 8 } },
            interaction: { mode: "index", intersect: false },
            scales: horizontal ? { x: valueAxis, y: catAxis }
                               : { x: catAxis, y: valueAxis },
            plugins: {
              legend: { display: datasets.length > 1, position: "bottom" },
              tooltip: {
                // Chart.js puts the tooltip at the top of the hovered bar,
                // so on a bar chart it jumps up and down as the mouse moves
                // sideways. Anchor it to the cursor instead, with no glide.
                position: type === "line" ? "average" : "cursor",
                animation: type === "line" ? {} : false,
                callbacks: {
                  label: (c) => (datasets.length > 1 ? c.dataset.label + ": " : "") +
                    fmtNum(c.raw, d, lang)
                }
              },
              lastValue: { enabled: type === "line", decimals: d, lang },
              reveal: { animate: animate && type === "line" }
            }
          },
          plugins: [reveal, lastValue]
        });
        if (animate && type === "line") playReveal(chart);
        setTimeout(() => { chart.$grown = true; }, DURATION + 400);
      });
    } catch (err) {
      status.replaceChildren(showError(el, lang, err));
    }
  }

  // ---------------------------------------------------- kommune maps
  //
  // {{< dstchart FOLK1AM OMRÅDE=* Tid=(1) type=map >}}
  //
  // A choropleth drawn as plain SVG, no map library. The shapes are a
  // simplified TopoJSON of the 99 municipalities (assets/kommuner.topo.json,
  // ids = DST's OMRÅDE codes; see tools/build_kommuner.py). Rows whose code
  // has no shape (Hele landet, regions) are ignored.

  const KX = Math.cos(56 * Math.PI / 180); // squash longitude at 56° N
  const INSET = new Set(["400", "411"]);   // Bornholm, Christiansø

  const geometry = () => once("kommuner", async () => {
    const r = await fetch(SCRIPT_BASE + "kommuner.topo.json");
    if (!r.ok) throw new Error(`kommuner.topo.json: HTTP ${r.status}`);
    return decodeTopo(await r.json());
  });

  // TopoJSON -> [{id, name, polys: [[ring of [x, y]]]}] in map units
  function decodeTopo(topo) {
    const [sx, sy] = topo.transform.scale;
    const [tx, ty] = topo.transform.translate;
    const arcs = topo.arcs.map((arc) => {
      let x = 0, y = 0;
      return arc.map(([dx, dy]) => {
        x += dx; y += dy;
        const lon = x * sx + tx, lat = y * sy + ty;
        return [lon * KX * 100, -lat * 100];
      });
    });
    const ring = (idx) => idx.flatMap((i, k) => {
      const a = i >= 0 ? arcs[i] : arcs[~i].slice().reverse();
      return k ? a.slice(1) : a;
    });
    return topo.objects.kommuner.geometries.map((g) => ({
      id: g.id, name: g.properties.name,
      polys: g.arcs.map((poly) => poly.map(ring))
    }));
  }

  function bbox(shapes) {
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const s of shapes) for (const p of s.polys) for (const r of p) {
      for (const [x, y] of r) {
        if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x;
        if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
      }
    }
    return b;
  }

  // Bornholm sits far east; like most Danish maps, move it into a framed
  // inset in the empty Kattegat corner (top right).
  function layoutShapes(base) {
    const shapes = base.map((s) => ({ ...s }));
    const main = bbox(shapes.filter((s) => !INSET.has(s.id)));
    const ins = shapes.filter((s) => INSET.has(s.id));
    let frame = null;
    if (ins.length) {
      const b = bbox(ins), pad = 8;
      const dx = main.x1 - b.x1 - pad, dy = main.y0 - b.y0 + pad;
      for (const s of ins) {
        s.polys = s.polys.map((p) => p.map((r) =>
          r.map(([x, y]) => [x + dx, y + dy])));
      }
      frame = { x: b.x0 + dx - pad, y: b.y0 + dy - pad,
                w: b.x1 - b.x0 + 2 * pad, h: b.y1 - b.y0 + 2 * pad };
    }
    return { shapes, frame, box: bbox(shapes) };
  }

  const pathD = (polys) => polys.map((p) => p.map((r) =>
    "M" + r.map(([x, y]) => x.toFixed(1) + "," + y.toFixed(1)).join("L") +
    "Z").join("")).join("");

  async function dstmap(el, info, res, lang) {
    const id = info.id;
    const area = res.multi.find((m) => m.id !== res.time);
    if (!area || res.multi.length > 1) {
      throw new Error(`${id}: a map needs one area variable and one period ` +
        `(e.g. OMRÅDE=* Tid=(1)).`);
    }
    const values = new Map();
    for (const r of res.rows) values.set(r.codes[area.id], r.value);

    const { shapes, frame, box } = layoutShapes(await geometry());
    const matched = shapes.filter((s) => values.has(s.id));
    if (matched.length < shapes.length * 0.9) {
      throw new Error(`${id}: ${area.id} doesn't look like municipalities ` +
        `(${matched.length} of ${shapes.length} matched).`);
    }

    // five classes with equal counts (quantiles)
    const sorted = matched.map((s) => values.get(s.id))
      .filter((v) => v != null).sort((a, b) => a - b);
    const q = (p) => sorted[Math.min(sorted.length - 1,
      Math.floor(p * sorted.length))];
    const breaks = [0.2, 0.4, 0.6, 0.8].map(q);
    const cls = (v) => breaks.filter((b) => v >= b).length;
    const d = res.decimals;

    const NS = "http://www.w3.org/2000/svg";
    const pad = 6;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", [box.x0 - pad, box.y0 - pad,
      box.x1 - box.x0 + 2 * pad, box.y1 - box.y0 + 2 * pad].join(" "));
    svg.setAttribute("class", "dstmap");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label",
      el.querySelector(".dstchart-title").textContent);

    const paths = [];
    for (const s of shapes) {
      const v = values.get(s.id);
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", pathD(s.polys));
      path.setAttribute("fill", v == null ? "#eee" : mapColors[cls(v)]);
      path.dataset.label = `${s.name}: ${fmtNum(v, d, lang)}`;
      const b = bbox([s]);
      path.$x = (b.x0 + b.x1) / 2;
      svg.appendChild(path);
      paths.push(path);
    }
    if (frame) {
      const rect = document.createElementNS(NS, "rect");
      for (const [k, v] of Object.entries(frame)) {
        rect.setAttribute(k === "w" ? "width" : k === "h" ? "height" : k, v);
      }
      rect.setAttribute("class", "dstmap-inset");
      svg.appendChild(rect);
    }

    const holder = el.querySelector(".dstchart-canvas");
    el.querySelector("canvas").remove();
    el.querySelector(".dstchart-status").remove();
    el.classList.remove("is-loading");

    // legend: one swatch per class with its range
    const bounds = [sorted[0], ...breaks, sorted[sorted.length - 1]];
    const legend = document.createElement("div");
    legend.className = "dstmap-legend";
    legend.innerHTML = mapColors.map((c, i) =>
      `<div><span style="background:${c}"></span>` +
      `${fmtNum(bounds[i], d, lang)} – ${fmtNum(bounds[i + 1], d, lang)}</div>`
    ).join("");

    const tip = document.createElement("div");
    tip.className = "dstmap-tip";
    tip.hidden = true;
    svg.addEventListener("mousemove", (e) => {
      const p = e.target.closest("path");
      if (!p) { tip.hidden = true; return; }
      const r = holder.getBoundingClientRect();
      tip.textContent = p.dataset.label;
      tip.style.left = (e.clientX - r.left + 12) + "px";
      tip.style.top = (e.clientY - r.top + 12) + "px";
      tip.hidden = false;
    });
    svg.addEventListener("mouseleave", () => { tip.hidden = true; });

    // reveal: municipalities fade in from west to east, once in view
    paths.forEach((p) => { p.style.opacity = 0; });
    holder.append(svg, legend, tip);
    const credit = document.createElement("div");
    credit.className = "dstmap-credit";
    credit.textContent = lang === "en"
      ? "Boundaries: Danish Geodata Agency (DAGI)"
      : "Kortgrundlag: Geodatastyrelsen (DAGI)";
    holder.after(credit);
    whenVisible(holder, (animate) => {
      paths.forEach((p) => {
        if (animate) {
          const delay = (p.$x - box.x0) / (box.x1 - box.x0) * (DURATION * .6);
          p.style.transition = `opacity ${DURATION * .6}ms ` +
            `cubic-bezier(0.37, 0, 0.63, 1) ${Math.round(delay)}ms`;
        }
      });
      requestAnimationFrame(() => paths.forEach((p) => { p.style.opacity = 1; }));
    });
  }

  // ------------------------------------------- figure box footers + links

  const pageLang = () =>
    document.documentElement.lang.slice(0, 2) === "en" ? "en" : "da";

  async function footer(el) {
    const lang = pageLang();
    try {
      const info = await tableinfo(el.dataset.table, lang);
      el.querySelector('[data-fill="updated"]').textContent = fmtDate(info.updated);
      el.querySelector('[data-fill="table-text"]').textContent = ": " + info.text;
      const doc = info.documentation && info.documentation.url;
      if (doc) {
        const p = el.querySelector('[data-fill="doc"]');
        p.querySelector("a").href = doc;
        p.hidden = false;
      }
    } catch (err) {
      el.querySelector('[data-fill="updated"]').textContent = "–";
      console.error("[topicpage]", err);
    }
  }

  async function sblink(el) {
    const lang = pageLang();
    try {
      const info = await tableinfo(el.dataset.table, lang);
      el.textContent = t(lang).more(info.text, info.id);
    } catch (_) { /* keep the text the shortcode wrote */ }
  }

  function init() {
    Chart.Tooltip.positioners.cursor = (_items, pos) => pos;
    // Charts take the page's font and text colour, and the skin's colours
    const body = getComputedStyle(document.body);
    Chart.defaults.font.family = body.fontFamily;
    Chart.defaults.color = ink = body.color;
    palette = cssList("--tp-palette");
    mapColors = cssList("--tp-map");
    document.querySelectorAll(".keybox[data-table]").forEach(keybox);
    document.querySelectorAll(".dstchart[data-table]").forEach(dstchart);
    document.querySelectorAll(".figurebox-footer[data-table]").forEach(footer);
    document.querySelectorAll("a.sblink[data-table]").forEach(sblink);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
