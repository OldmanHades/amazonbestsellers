const CSV_FILE = "./Amazon_BestSelling_Books_500.csv";
const colors = ["#1c7c8c", "#c45f31", "#4c6fb6", "#67823a", "#9b5c95", "#d59a2f", "#5f6b7a"];
let allRows = [];
let tooltip;

const fields = {
  rank: "Rank",
  title: "Title",
  author: "Author",
  category: "Category",
  subgenre: "Sub-Genre",
  format: "Format",
  price: "Price (USD)",
  rating: "Rating",
  reviews: "Reviews",
  weeks: "Weeks on List",
  publisher: "Publisher",
  year: "Year Published",
  bsr: "Amazon BSR"
};

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '"' && inQuotes && next === '"') {
      cell += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      row.push(cell);
      cell = "";
    } else if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell);
      if (row.some(value => value !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }

  const headers = rows.shift();
  return rows.map(values => Object.fromEntries(headers.map((header, i) => [header, values[i] ?? ""])));
}

function normalize(row) {
  const number = key => Number(row[key]) || 0;
  return {
    rank: number(fields.rank),
    title: row[fields.title],
    author: row[fields.author],
    category: row[fields.category],
    subgenre: row[fields.subgenre],
    format: row[fields.format],
    price: number(fields.price),
    rating: number(fields.rating),
    reviews: number(fields.reviews),
    weeks: number(fields.weeks),
    publisher: row[fields.publisher],
    year: Math.round(number(fields.year)),
    bsr: number(fields.bsr)
  };
}

function formatNumber(value, decimals = 0) {
  return Number(value).toLocaleString(undefined, {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals
  });
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (!sorted.length) return 0;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function corr(xs, ys) {
  if (xs.length < 2 || xs.length !== ys.length) return 0;
  const mx = average(xs);
  const my = average(ys);
  const numerator = xs.reduce((sum, x, i) => sum + ((x - mx) * (ys[i] - my)), 0);
  const dx = Math.sqrt(xs.reduce((sum, x) => sum + ((x - mx) ** 2), 0));
  const dy = Math.sqrt(ys.reduce((sum, y) => sum + ((y - my) ** 2), 0));
  return dx && dy ? numerator / (dx * dy) : 0;
}

function groupBy(rows, key) {
  return rows.reduce((map, row) => {
    const value = typeof key === "function" ? key(row) : row[key];
    if (!map.has(value)) map.set(value, []);
    map.get(value).push(row);
    return map;
  }, new Map());
}

function metricFor(rows, metric) {
  if (metric === "count") return rows.length;
  if (metric === "avgRating") return average(rows.map(row => row.rating));
  if (metric === "avgWeeks") return average(rows.map(row => row.weeks));
  if (metric === "avgReviews") return average(rows.map(row => row.reviews));
  if (metric === "avgPrice") return average(rows.map(row => row.price));
  return rows.length;
}

function filteredRows() {
  const category = document.querySelector("#categoryFilter").value;
  const format = document.querySelector("#formatFilter").value;
  const minYear = Number(document.querySelector("#minYear").value);
  const maxYear = Number(document.querySelector("#maxYear").value);
  const search = document.querySelector("#searchBox").value.trim().toLowerCase();

  return allRows.filter(row => {
    const matchesCategory = category === "All" || row.category === category;
    const matchesFormat = format === "All" || row.format === format;
    const matchesYear = row.year >= minYear && row.year <= maxYear;
    const haystack = `${row.title} ${row.author} ${row.publisher} ${row.subgenre}`.toLowerCase();
    const matchesSearch = !search || haystack.includes(search);
    return matchesCategory && matchesFormat && matchesYear && matchesSearch;
  });
}

function setupFilters(rows) {
  const years = rows.map(row => row.year);
  const minYear = Math.min(...years);
  const maxYear = Math.max(...years);
  document.querySelector("#minYear").value = minYear;
  document.querySelector("#maxYear").value = maxYear;

  const setOptions = (selector, values) => {
    const element = document.querySelector(selector);
    element.innerHTML = ["All", ...values].map(value => `<option value="${value}">${value}</option>`).join("");
  };

  setOptions("#categoryFilter", [...new Set(rows.map(row => row.category))].sort());
  setOptions("#formatFilter", [...new Set(rows.map(row => row.format))].sort());

  document.querySelectorAll("select,input").forEach(control => {
    control.addEventListener("input", render);
  });

  document.querySelector("#resetButton").addEventListener("click", () => {
    document.querySelector("#categoryFilter").value = "All";
    document.querySelector("#formatFilter").value = "All";
    document.querySelector("#metricSelect").value = "count";
    document.querySelector("#minYear").value = minYear;
    document.querySelector("#maxYear").value = maxYear;
    document.querySelector("#searchBox").value = "";
    render();
  });
}

function aggregateByYear(rows, metric) {
  return [...groupBy(rows, "year")]
    .map(([year, yearRows]) => ({
      year,
      value: metricFor(yearRows, metric),
      count: yearRows.length,
      avgWeeks: average(yearRows.map(row => row.weeks)),
      avgRating: average(yearRows.map(row => row.rating)),
      avgReviews: average(yearRows.map(row => row.reviews)),
      avgPrice: average(yearRows.map(row => row.price))
    }))
    .sort((a, b) => a.year - b.year);
}

function aggregateCounts(rows, key, limit = 10) {
  return [...groupBy(rows, key)]
    .map(([name, items]) => ({ name, value: items.length }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
    .slice(0, limit);
}

function createSvg(containerId, height = 320) {
  const container = document.querySelector(containerId);
  container.innerHTML = "";
  const width = Math.max(container.clientWidth, 320);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("role", "img");
  container.appendChild(svg);
  return { svg, width, height };
}

function node(name, attrs = {}, text = "") {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
  if (text) el.textContent = text;
  return el;
}

function showTooltip(event, html) {
  if (!tooltip) {
    tooltip = document.createElement("div");
    tooltip.className = "tooltip";
    document.body.appendChild(tooltip);
  }
  tooltip.innerHTML = html;
  tooltip.style.left = `${event.clientX + 12}px`;
  tooltip.style.top = `${event.clientY + 12}px`;
  tooltip.hidden = false;
}

function hideTooltip() {
  if (tooltip) tooltip.hidden = true;
}

function drawBarChart(containerId, data, options = {}) {
  const { svg, width, height } = createSvg(containerId, options.height || 320);
  const margin = options.margin || { top: 18, right: 20, bottom: 56, left: 54 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;
  const max = Math.max(...data.map(d => d.value), 1);
  const barGap = 4;
  const barW = Math.max(4, (innerW / data.length) - barGap);

  for (let i = 0; i <= 4; i++) {
    const y = margin.top + innerH - (innerH * i / 4);
    svg.appendChild(node("line", { x1: margin.left, x2: width - margin.right, y1: y, y2: y, class: "gridline" }));
    svg.appendChild(node("text", { x: margin.left - 8, y: y + 4, "text-anchor": "end", class: "axis-label" }, formatNumber(max * i / 4, options.decimals || 0)));
  }

  data.forEach((d, i) => {
    const x = margin.left + i * (innerW / data.length) + (barGap / 2);
    const h = (d.value / max) * innerH;
    const y = margin.top + innerH - h;
    const rect = node("rect", {
      x,
      y,
      width: barW,
      height: Math.max(1, h),
      rx: 3,
      fill: colors[i % colors.length]
    });
    rect.addEventListener("mousemove", event => showTooltip(event, `<strong>${d.label ?? d.year ?? d.name}</strong><br>${options.tooltipLabel || "Value"}: ${formatNumber(d.value, options.decimals || 0)}${d.count ? `<br>Books: ${d.count}` : ""}`));
    rect.addEventListener("mouseleave", hideTooltip);
    svg.appendChild(rect);

    const label = String(d.label ?? d.year ?? d.name);
    const rotate = data.length > 14;
    svg.appendChild(node("text", {
      x: rotate ? x + barW / 2 - 2 : x + barW / 2,
      y: margin.top + innerH + 18,
      "text-anchor": rotate ? "end" : "middle",
      transform: rotate ? `rotate(-45 ${x + barW / 2} ${margin.top + innerH + 18})` : "",
      class: "bar-label"
    }, label));
  });

  svg.appendChild(node("line", { x1: margin.left, x2: width - margin.right, y1: margin.top + innerH, y2: margin.top + innerH, class: "axis" }));
}

function drawHorizontalBars(containerId, data) {
  const { svg, width, height } = createSvg(containerId, 320);
  const margin = { top: 12, right: 28, bottom: 20, left: 142 };
  const innerW = width - margin.left - margin.right;
  const rowH = (height - margin.top - margin.bottom) / Math.max(data.length, 1);
  const max = Math.max(...data.map(d => d.value), 1);

  data.forEach((d, i) => {
    const y = margin.top + i * rowH + 4;
    const w = (d.value / max) * innerW;
    svg.appendChild(node("text", { x: margin.left - 9, y: y + rowH / 2 + 4, "text-anchor": "end", class: "bar-label" }, d.name));
    const rect = node("rect", { x: margin.left, y, width: Math.max(1, w), height: Math.max(10, rowH - 8), rx: 3, fill: colors[i % colors.length] });
    rect.addEventListener("mousemove", event => showTooltip(event, `<strong>${d.name}</strong><br>Books: ${d.value}`));
    rect.addEventListener("mouseleave", hideTooltip);
    svg.appendChild(rect);
    svg.appendChild(node("text", { x: margin.left + w + 6, y: y + rowH / 2 + 4, class: "axis-label" }, d.value));
  });
}

function drawScatter(rows) {
  const { svg, width, height } = createSvg("#scatterChart", 380);
  const margin = { top: 20, right: 28, bottom: 48, left: 62 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;
  const minYear = Math.min(...rows.map(row => row.year));
  const maxYear = Math.max(...rows.map(row => row.year));
  const maxWeeks = Math.max(...rows.map(row => row.weeks), 1);
  const xFor = year => margin.left + ((year - minYear) / Math.max(1, maxYear - minYear)) * innerW;
  const yFor = weeks => margin.top + innerH - (Math.log1p(weeks) / Math.log1p(maxWeeks)) * innerH;

  for (let i = 0; i <= 4; i++) {
    const y = margin.top + innerH - (innerH * i / 4);
    const labelValue = Math.round(Math.expm1(Math.log1p(maxWeeks) * i / 4));
    svg.appendChild(node("line", { x1: margin.left, x2: width - margin.right, y1: y, y2: y, class: "gridline" }));
    svg.appendChild(node("text", { x: margin.left - 8, y: y + 4, "text-anchor": "end", class: "axis-label" }, formatNumber(labelValue)));
  }

  const tickYears = [...new Set([minYear, Math.round((minYear + maxYear) / 2), maxYear])];
  tickYears.forEach(year => {
    const x = xFor(year);
    svg.appendChild(node("line", { x1: x, x2: x, y1: margin.top, y2: margin.top + innerH, class: "gridline" }));
    svg.appendChild(node("text", { x, y: margin.top + innerH + 24, "text-anchor": "middle", class: "axis-label" }, year));
  });

  rows.forEach(row => {
    const circle = node("circle", {
      cx: xFor(row.year),
      cy: yFor(row.weeks),
      r: Math.max(3, Math.min(10, Math.sqrt(row.reviews) / 50)),
      fill: row.category === "Fiction" ? colors[2] : colors[1],
      opacity: 0.68
    });
    circle.addEventListener("mousemove", event => showTooltip(event, `<strong>${row.title}</strong><br>${row.author}<br>${row.year}, ${row.category}<br>Weeks: ${formatNumber(row.weeks)}<br>Reviews: ${formatNumber(row.reviews)}`));
    circle.addEventListener("mouseleave", hideTooltip);
    svg.appendChild(circle);
  });

  svg.appendChild(node("line", { x1: margin.left, x2: width - margin.right, y1: margin.top + innerH, y2: margin.top + innerH, class: "axis" }));
  svg.appendChild(node("line", { x1: margin.left, x2: margin.left, y1: margin.top, y2: margin.top + innerH, class: "axis" }));
  svg.appendChild(node("text", { x: margin.left + innerW / 2, y: height - 10, "text-anchor": "middle", class: "axis-label" }, "Publication year"));
  svg.appendChild(node("text", { x: 15, y: margin.top + innerH / 2, "text-anchor": "middle", transform: `rotate(-90 15 ${margin.top + innerH / 2})`, class: "axis-label" }, "Weeks on list, log scale"));
}

function renderKpis(rows) {
  const yearly = aggregateByYear(rows, "count");
  const peak = yearly.reduce((best, item) => item.value > best.value ? item : best, yearly[0] || { year: "-", value: 0 });
  const yearCountCorr = corr(yearly.map(item => item.year), yearly.map(item => item.count));
  document.querySelector("#kpiBooks").textContent = formatNumber(rows.length);
  document.querySelector("#kpiPeakYear").textContent = peak ? `${peak.year} (${peak.value})` : "-";
  document.querySelector("#kpiMedianWeeks").textContent = formatNumber(median(rows.map(row => row.weeks)), 1);
  document.querySelector("#kpiRating").textContent = formatNumber(average(rows.map(row => row.rating)), 2);
  document.querySelector("#kpiCorrelation").textContent = formatNumber(yearCountCorr, 2);
}

function renderFindings(rows) {
  const yearly = aggregateByYear(rows, "count");
  const yearCountCorr = corr(yearly.map(item => item.year), yearly.map(item => item.count));
  const yearWeeksCorr = corr(rows.map(row => row.year), rows.map(row => row.weeks));
  const yearReviewsCorr = corr(rows.map(row => row.year), rows.map(row => row.reviews));
  const peak = yearly.reduce((best, item) => item.value > best.value ? item : best, yearly[0]);
  const fiction = rows.filter(row => row.category === "Fiction").length;
  const nonFiction = rows.filter(row => row.category === "Non-Fiction").length;
  const topSub = aggregateCounts(rows, "subgenre", 1)[0];
  const topPublisher = aggregateCounts(rows, "publisher", 1)[0];
  const olderHits = rows.filter(row => row.year < 2000).sort((a, b) => b.weeks - a.weeks).slice(0, 3);

  document.querySelector("#findingLead").textContent =
    `The dataset is weighted toward recent books, with ${peak ? peak.year : "-"} showing the highest count in the active filters. That is an association, not causal proof: release year is tangled with recency, current ranking, catalog survival, marketing cycles, and time available to gather reviews.`;

  const bullets = [
    `Publication year and bestseller count have a ${yearCountCorr >= 0 ? "positive" : "negative"} correlation of ${formatNumber(yearCountCorr, 2)} in the current view.`,
    `Year vs weeks on list is ${formatNumber(yearWeeksCorr, 2)}, which means older books tend to show more staying power in this snapshot.`,
    `Year vs reviews is ${formatNumber(yearReviewsCorr, 2)}, another sign that review totals are time-dependent.`,
    `Fiction and Non-Fiction are nearly balanced here: ${fiction} Fiction and ${nonFiction} Non-Fiction.`,
    topSub ? `The largest sub-genre is ${topSub.name} with ${topSub.value} books.` : "",
    topPublisher ? `The leading publisher in this slice is ${topPublisher.name} with ${topPublisher.value} books.` : "",
    olderHits.length ? `Long-running older titles include ${olderHits.map(row => `${row.title} (${row.year})`).join(", ")}.` : ""
  ].filter(Boolean);

  document.querySelector("#findingList").innerHTML = bullets.map(item => `<li>${item}</li>`).join("");
}

function renderTable(rows) {
  const tbody = document.querySelector("#bookTable");
  tbody.innerHTML = rows
    .slice()
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 250)
    .map(row => `
      <tr>
        <td>${row.rank}</td>
        <td>${row.title}</td>
        <td>${row.author}</td>
        <td>${row.category}</td>
        <td>${row.subgenre}</td>
        <td>${row.year}</td>
        <td>${formatNumber(row.rating, 1)}</td>
        <td>${formatNumber(row.reviews)}</td>
        <td>${formatNumber(row.weeks)}</td>
        <td>$${formatNumber(row.price, 2)}</td>
      </tr>
    `).join("");
}

function render() {
  const rows = filteredRows();
  const metric = document.querySelector("#metricSelect").value;
  const metricLabels = {
    count: "Bestseller count",
    avgRating: "Average rating",
    avgWeeks: "Average weeks on list",
    avgReviews: "Average reviews",
    avgPrice: "Average price"
  };
  const metricDecimals = metric === "avgRating" || metric === "avgPrice" ? 2 : metric === "count" ? 0 : 1;

  renderKpis(rows);
  renderFindings(rows);
  document.querySelector("#yearChartSubtitle").textContent = metricLabels[metric];
  drawBarChart("#yearChart", aggregateByYear(rows, metric), {
    height: 380,
    decimals: metricDecimals,
    tooltipLabel: metricLabels[metric]
  });
  drawHorizontalBars("#categoryChart", aggregateCounts(rows, "category", 8));
  drawHorizontalBars("#formatChart", aggregateCounts(rows, "format", 8));
  drawScatter(rows);
  drawHorizontalBars("#subgenreChart", aggregateCounts(rows, "subgenre", 10));
  drawHorizontalBars("#publisherChart", aggregateCounts(rows, "publisher", 10));
  renderTable(rows);
}

async function init() {
  const response = await fetch(CSV_FILE);
  const text = await response.text();
  allRows = parseCsv(text).map(normalize);
  setupFilters(allRows);
  render();
  window.addEventListener("resize", render);
}

init().catch(error => {
  document.body.innerHTML = `<main class="panel"><h1>Dashboard could not load</h1><p>${error.message}</p><p>Run a local web server from this folder so the CSV can be fetched.</p></main>`;
});
