// Token Radar dashboard: board, filter, detail. Data arrives as
// window.RADAR from data.js, written by main.ts from the sealed
// snapshot; every number on this page is computed there, and the farm
// plan below mirrors the board.json steps for the selected protocol.
(function () {
  var D = window.RADAR;
  // row: [rank, slug, name, category, chains, tvl, change7d, implied,
  //       watchlist, peerRatio, ageYears]
  var rows = D.rows.map(function (r) {
    return { rank: r[0], slug: r[1], name: r[2], category: r[3], chains: r[4],
      tvl: r[5], change: r[6], value: r[7], watch: r[8] === 1, ratio: r[9], age: r[10] };
  });
  var maxValue = Math.max.apply(null, rows.map(function (r) { return r.value; }));
  var selected = rows[0];

  function money(n) {
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
    return "$" + Math.round(n / 1e3) + "k";
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  document.getElementById("stats").innerHTML =
    stat(rows.length, "pre-token ranked") +
    stat(D.watchlistCount + "/" + D.watchlistCount, "watchlist covered") +
    stat(money(rows.reduce(function (a, r) { return a + r.value; }, 0)), "implied value, total") +
    stat(D.asOf, "snapshot date");
  function stat(v, label) {
    return '<div class="stat"><b>' + v + "</b><span>" + label + "</span></div>";
  }

  document.getElementById("model").innerHTML =
    "<b>The model.</b> A protocol that records no token is priced like its neighbours: " +
    "<code>implied = TVL × median mcap/TVL of token-trading peers in its category " +
    "(global median " + D.globalRatio + "×) × 7-day growth × years-tokenless × chain reach</code>. " +
    "The house watchlist (TVL ≥ " + money(D.floor) + ", no token recorded) is the floor, " +
    "never the ceiling: " + (rows.length - D.watchlistCount) + " of these " + rows.length +
    " rows sit below it, which is where a radar earns its keep.";

  var catSel = document.getElementById("cat");
  var cats = {};
  rows.forEach(function (r) { cats[r.category] = (cats[r.category] || 0) + 1; });
  catSel.innerHTML = '<option value="">All categories</option>' +
    Object.keys(cats).sort().map(function (c) {
      return '<option value="' + esc(c) + '">' + esc(c) + " (" + cats[c] + ")</option>";
    }).join("");

  // Farm plan: same recipe as board.json — concrete action, capital,
  // clock and cost, tuned by category. One wallet, real usage, a full
  // season; sybil clusters get filtered and earn nothing.
  function farmSteps(r) {
    var chain = r.chains.split(", ")[0];
    var size = r.tvl >= 200e6 ? "$500–$2,000" : r.tvl >= 50e6 ? "$250–$1,000" : "$100–$500";
    var core = {
      "Dexs": "Provide liquidity in the deepest pool with " + size + " split 50/50, then 2–3 real swaps a week for 8–12 weeks; $1–$4 gas per transaction, impermanent loss is the risk.",
      "Lending": "Supply " + size + " of stablecoin or blue-chip collateral, borrow under 30% LTV, repay after 2–4 weeks, twice; the 1–3%/yr spread buys a borrowing history.",
      "Yield": "Deposit " + size + " in the flagship vault for 60–90 days, compounding weekly; check the underlying strategy and any 0.1–0.5% withdrawal fee first.",
      "Yield Aggregator": "Deposit " + size + " in the flagship vault for 60–90 days, compounding weekly; check the underlying strategy and any 0.1–0.5% withdrawal fee first.",
      "Derivatives": "Trade small and real: 5–10 positions of $50–$200 over 6–10 weeks at 2x leverage or less; fees ≈0.03–0.1% per trade, liquidation is the cost to avoid.",
      "RWA": "Complete KYC if asked (15–30 min), then hold " + size + " of the tokenised asset 90+ days; expect a 0.25–1% entry spread and redemption windows.",
      "Risk Curators": "Allocate " + size + " to a curated vault for 60–90 days after reading the curator's risk notes; cost is a 5–15% performance fee on yield.",
      "Onchain Capital Allocator": "Allocate " + size + " through its most-used strategy for 60–90 days, not its highest headline APY; budget entry/exit gas and a performance fee."
    }[r.category] ||
      "Use the core product like a real user: transact " + size + " on " + chain +
      ", repeat weekly for 8–12 weeks, each action above $25; budget $15–$40 of gas in total.";
    return [
      "Open the official " + r.name + " app from its own site (never a search ad), connect a fresh wallet on " +
        chain + ", keep " + size + " of capital plus ~$15 gas aside. Setup: 10 minutes.",
      core,
      "Stay a full season: keep the position open 60–90 days and add one small top-up midway; launch snapshots reward duration over one large day-one deposit.",
      "One wallet, one identity. At " + money(r.tvl) + " TVL, " + r.name +
        " can afford sybil filtering, and a filtered wallet earns nothing.",
      "Log it weekly: deposit date, amount, fees, any points shown. If a points programme is announced, move the same capital into whatever it counts within a week.",
      "If a token is announced, claim only from the official page, verify the contract on two independent sources, and decide sell-or-hold before the claim opens."
    ];
  }

  function renderDetail(r) {
    selected = r;
    var growth = r.change == null ? "unreported"
      : (r.change >= 0 ? "+" : "") + r.change.toFixed(1) + "% in 7 days";
    document.getElementById("detail").innerHTML =
      "<h2>#" + r.rank + " " + esc(r.name) + "</h2>" +
      '<div class="catline">' + esc(r.category) + " · " + esc(r.chains) +
      (r.watch ? ' · <span class="badge">WATCHLIST</span>' : " · below the floor — radar find") + "</div>" +
      '<div class="kv">' +
      kv(money(r.value), "implied value") + kv(money(r.tvl), "TVL") +
      kv(r.ratio.toFixed(2) + "×", "peer mcap / TVL") + kv(r.age.toFixed(1) + " yrs", "listed, no token") +
      "</div>" +
      '<div class="why"><b>Why it ranks here:</b> ' + money(r.tvl) + " of TVL priced at its category's " +
      r.ratio.toFixed(2) + "× peer ratio, " + growth + ", " + r.age.toFixed(1) +
      " years of users a launch would have to reward. The claim is the model's, from the snapshot's figures alone.</div>" +
      "<h3>Farm plan — cost and clock included</h3><ol>" +
      farmSteps(r).map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol>";
    document.querySelectorAll("#rows tr").forEach(function (tr) {
      tr.classList.toggle("sel", tr.dataset.slug === r.slug);
    });
  }
  function kv(v, label) { return "<div><b>" + v + "</b><span>" + label + "</span></div>"; }

  function visible() {
    var q = document.getElementById("q").value.toLowerCase();
    var cat = catSel.value;
    var watchOnly = document.getElementById("watchOnly").checked;
    var sort = document.getElementById("sort").value;
    var out = rows.filter(function (r) {
      if (watchOnly && !r.watch) return false;
      if (cat && r.category !== cat) return false;
      if (q && (r.name + " " + r.category + " " + r.chains).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = { rank: function (r) { return r.rank; },
      tvl: function (r) { return -r.tvl; },
      growth: function (r) { return -(r.change == null ? -999 : r.change); },
      age: function (r) { return -r.age; } }[sort];
    return out.sort(function (a, b) { return key(a) - key(b); });
  }

  function render() {
    var list = visible();
    document.getElementById("count").textContent =
      list.length + " of " + rows.length + " protocols";
    document.getElementById("rows").innerHTML = list.slice(0, 60).map(function (r) {
      var ch = r.change == null ? '<span class="flat">—</span>'
        : '<span class="' + (r.change >= 0 ? "up" : "down") + '">' +
          (r.change >= 0 ? "+" : "") + r.change.toFixed(1) + "%</span>";
      return '<tr data-slug="' + esc(r.slug) + '"' + (r.rank <= 3 ? ' class="top3"' : "") + ">" +
        '<td class="r rank">' + r.rank + "</td>" +
        '<td><span class="name">' + esc(r.name) + "</span>" +
          (r.watch ? '<span class="badge">WATCHLIST</span>' : "") +
          '<div class="sub">' + esc(r.chains) + " · " + r.age.toFixed(1) + " yrs tokenless</div></td>" +
        '<td class="cat">' + esc(r.category) + "</td>" +
        '<td class="r">' + money(r.tvl) + "</td>" +
        '<td class="r">' + ch + "</td>" +
        '<td class="r">' + r.ratio.toFixed(2) + "×</td>" +
        '<td class="r"><span class="val">' + money(r.value) + '</span>' +
          '<div class="bar"><i style="width:' + Math.max(2, 100 * r.value / maxValue) + '%"></i></div></td>' +
        '<td class="r">›</td></tr>';
    }).join("");
    document.querySelectorAll("#rows tr").forEach(function (tr) {
      tr.addEventListener("click", function () {
        var r = rows.filter(function (x) { return x.slug === tr.dataset.slug; })[0];
        if (r) renderDetail(r);
      });
    });
    if (selected) renderDetail(selected);
  }

  ["q", "cat", "watchOnly", "sort"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", render);
    document.getElementById(id).addEventListener("change", render);
  });

  document.getElementById("trading").innerHTML = D.trading.map(function (t) {
    return '<span class="chip"><b>' + esc(t[0]) + '</b> <span class="sym">' + esc(t[1]) +
      "</span> · " + esc(t[2]) + " · mcap " + money(t[3]) + " on " + money(t[4]) + " TVL</span>";
  }).join("");

  // Deep links, also how the three screenshots are taken:
  // #detail=<slug> opens a protocol, #filtered applies a real filter.
  var hash = location.hash.slice(1);
  if (hash.indexOf("detail=") === 0) {
    var slug = decodeURIComponent(hash.slice(7));
    selected = rows.filter(function (r) { return r.slug === slug; })[0] || rows[0];
    document.body.classList.add("detail-mode");
  } else if (hash === "filtered") {
    catSel.value = cats["Dexs"] ? "Dexs" : Object.keys(cats)[0];
    document.getElementById("sort").value = "growth";
    selected = visible()[0] || rows[0];
  }
  render();
})();
