"use strict";
/* 土木小工具箱 — page logic. CPM math lives in cpm.js (window.CPM). */

function $(id) { return document.getElementById(id); }

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, function (ch) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
  });
}

function fmt(n, digits) {
  if (!Number.isFinite(n)) return "—";
  var d = digits == null ? 2 : digits;
  return Number(n.toFixed(d)).toLocaleString("zh-CN", { maximumFractionDigits: d });
}

function showError(el, message) {
  el.textContent = message || "";
  el.hidden = !message;
}

/* ============================================================
   1. Gantt chart
   ============================================================ */

function dateToStr(date) {
  var m = String(date.getMonth() + 1).padStart(2, "0");
  var d = String(date.getDate()).padStart(2, "0");
  return date.getFullYear() + "-" + m + "-" + d;
}

function addDays(dateStr, days) {
  var parts = dateStr.split("-").map(Number);
  var date = new Date(parts[0], parts[1] - 1, parts[2] + days);
  return date;
}

function ganttSample() {
  var today = new Date();
  today.setHours(0, 0, 0, 0);
  var base = dateToStr(today);
  var rows = [
    ["场地平整", 0, 5, 100],
    ["土方开挖", 5, 8, 60],
    ["基础施工", 13, 12, 30],
    ["主体结构", 25, 30, 0],
    ["砌体工程", 45, 18, 0],
    ["装饰装修", 63, 20, 0],
    ["竣工验收", 83, 3, 0],
  ];
  return rows.map(function (r) {
    return {
      name: r[0],
      start: dateToStr(addDays(base, r[1])),
      duration: r[2],
      progress: r[3],
    };
  });
}

function ganttRow(task) {
  var tr = document.createElement("tr");
  tr.innerHTML =
    '<td><input class="g-name" type="text" placeholder="工作名称"></td>' +
    '<td><input class="g-start" type="date"></td>' +
    '<td><input class="g-duration" type="number" min="1" step="1"></td>' +
    '<td class="end-date g-end">—</td>' +
    '<td><input class="g-progress" type="number" min="0" max="100" step="1"></td>' +
    '<td><button type="button" class="btn-del" title="删除这一行" aria-label="删除这一行">✕</button></td>';
  tr.querySelector(".g-name").value = task.name;
  tr.querySelector(".g-start").value = task.start;
  tr.querySelector(".g-duration").value = task.duration;
  tr.querySelector(".g-progress").value = task.progress;
  tr.querySelector(".btn-del").addEventListener("click", function () {
    tr.remove();
    renderGantt();
  });
  tr.addEventListener("input", renderGantt);
  return tr;
}

function readGanttTasks() {
  var tasks = [];
  var rows = $("ganttTable").querySelectorAll("tbody tr");
  rows.forEach(function (tr, i) {
    var name = tr.querySelector(".g-name").value.trim() || "未命名工作";
    var start = tr.querySelector(".g-start").value;
    var duration = Number(tr.querySelector(".g-duration").value);
    var progress = Number(tr.querySelector(".g-progress").value);
    if (!start || !Number.isFinite(duration) || duration <= 0) {
      throw new Error("第 " + (i + 1) + " 行（" + name + "）请填好开始日期，持续天数要大于 0。");
    }
    if (!Number.isFinite(progress)) progress = 0;
    progress = Math.min(100, Math.max(0, progress));
    var startDate = addDays(start, 0);
    var endDate = addDays(start, Math.ceil(duration) - 1);
    tr.querySelector(".g-end").textContent = dateToStr(endDate);
    tasks.push({ name: name, start: start, startDate: startDate, endDate: endDate, duration: duration, progress: progress });
  });
  if (tasks.length === 0) throw new Error("还没有工作，点「添加工作」加一行吧。");
  return tasks;
}

var DAY_MS = 24 * 60 * 60 * 1000;

function renderGantt() {
  var chart = $("ganttChart");
  var tasks;
  try {
    tasks = readGanttTasks();
    showError($("ganttError"), "");
  } catch (err) {
    showError($("ganttError"), err.message);
    chart.innerHTML = "";
    $("ganttSummary").textContent = "";
    return;
  }

  var minTime = Math.min.apply(null, tasks.map(function (t) { return t.startDate.getTime(); }));
  var maxTime = Math.max.apply(null, tasks.map(function (t) { return t.endDate.getTime() + DAY_MS; }));
  var totalDays = Math.max(1, Math.round((maxTime - minTime) / DAY_MS));

  // Pick a tick step so labels stay readable.
  var step = totalDays <= 31 ? 7 : totalDays <= 92 ? 14 : totalDays <= 366 ? 30 : 90;
  var ticks = [];
  for (var d = 0; d <= totalDays; d += step) ticks.push(d);
  if (ticks[ticks.length - 1] !== totalDays) ticks.push(totalDays);

  var axis = ticks.map(function (day) {
    var date = new Date(minTime + day * DAY_MS);
    var label = (date.getMonth() + 1) + "月" + date.getDate() + "日";
    return '<span style="left:' + (day / totalDays * 100) + '%">' + label + "</span>";
  }).join("");

  var gridlines = ticks.map(function (day) {
    return '<div class="gantt-gridline" style="left:' + (day / totalDays * 100) + '%"></div>';
  }).join("");

  var rowsHtml = tasks.map(function (task) {
    var left = (task.startDate.getTime() - minTime) / DAY_MS / totalDays * 100;
    var width = Math.max(task.duration / totalDays * 100, 0.8);
    var title = task.name + "：" + task.start + " 开始，持续 " + fmt(task.duration, 0) +
      " 天，进度 " + fmt(task.progress, 0) + "%";
    return (
      '<div class="gantt-row">' +
        '<div class="gantt-label" title="' + escapeHtml(task.name) + '">' + escapeHtml(task.name) + "</div>" +
        '<div class="gantt-track">' + gridlines +
          '<div class="gantt-bar" title="' + escapeHtml(title) + '" style="left:' + left + "%;width:" + width + '%">' +
            '<span class="done" style="width:' + task.progress + '%"></span>' +
            '<span class="bar-text">' + fmt(task.duration, 0) + "天</span>" +
          "</div>" +
        "</div>" +
      "</div>"
    );
  }).join("");

  chart.innerHTML = '<div class="gantt-inner"><div class="gantt-axis">' + axis + "</div>" + rowsHtml + "</div>";
  $("ganttSummary").textContent =
    "共 " + tasks.length + " 项工作，计划工期 " + totalDays + " 天（" +
    dateToStr(new Date(minTime)) + " ～ " + dateToStr(new Date(maxTime - DAY_MS)) + "）。";
}

function loadGanttSample() {
  var tbody = $("ganttTable").querySelector("tbody");
  tbody.innerHTML = "";
  ganttSample().forEach(function (task) { tbody.appendChild(ganttRow(task)); });
  renderGantt();
}

function exportGanttCsv() {
  var tasks;
  try {
    tasks = readGanttTasks();
  } catch (err) {
    showError($("ganttError"), err.message);
    return;
  }
  function cell(v) { return '"' + String(v).replace(/"/g, '""') + '"'; }
  var lines = [["工作名称", "开始日期", "持续天数", "完成日期", "进度%"].map(cell).join(",")];
  tasks.forEach(function (t) {
    lines.push([t.name, t.start, t.duration, dateToStr(t.endDate), t.progress].map(cell).join(","));
  });
  var blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = "施工进度计划.csv";
  a.click();
  URL.revokeObjectURL(url);
}

/* ============================================================
   2. CPM network
   ============================================================ */

var CPM_SAMPLE = [
  { id: "A", name: "场地平整", duration: 3, predecessors: "" },
  { id: "B", name: "土方开挖", duration: 5, predecessors: "A" },
  { id: "C", name: "基础施工", duration: 8, predecessors: "B" },
  { id: "D", name: "主体结构", duration: 20, predecessors: "C" },
  { id: "E", name: "砌体工程", duration: 12, predecessors: "D" },
  { id: "F", name: "屋面工程", duration: 6, predecessors: "D" },
  { id: "G", name: "装饰装修", duration: 15, predecessors: "E,F" },
  { id: "H", name: "竣工验收", duration: 2, predecessors: "G" },
];

function cpmRow(task) {
  var tr = document.createElement("tr");
  tr.innerHTML =
    '<td><input class="c-id" type="text" placeholder="A"></td>' +
    '<td><input class="c-name" type="text" placeholder="工作名称"></td>' +
    '<td><input class="c-duration" type="number" min="0" step="any"></td>' +
    '<td><input class="c-preds" type="text" placeholder="如 B,C；无则留空"></td>' +
    '<td><button type="button" class="btn-del" title="删除这一行" aria-label="删除这一行">✕</button></td>';
  tr.querySelector(".c-id").value = task.id;
  tr.querySelector(".c-name").value = task.name;
  tr.querySelector(".c-duration").value = task.duration;
  tr.querySelector(".c-preds").value = task.predecessors;
  tr.querySelector(".btn-del").addEventListener("click", function () {
    tr.remove();
    renderCpm();
  });
  tr.addEventListener("input", renderCpm);
  return tr;
}

function readCpmTasks() {
  var tasks = [];
  $("cpmTable").querySelectorAll("tbody tr").forEach(function (tr) {
    var predsText = tr.querySelector(".c-preds").value;
    tasks.push({
      id: tr.querySelector(".c-id").value.trim(),
      name: tr.querySelector(".c-name").value.trim(),
      duration: Number(tr.querySelector(".c-duration").value),
      predecessors: predsText.split(/[,，、\s]+/).filter(Boolean),
    });
  });
  return tasks;
}

function renderNetwork(result) {
  var byId = {};
  result.tasks.forEach(function (t) { byId[t.id] = t; });

  // Layer = length of the longest predecessor chain (for left-to-right layout).
  var layer = {};
  function layerOf(task) {
    if (layer[task.id] != null) return layer[task.id];
    layer[task.id] = task.predecessors.length === 0
      ? 0
      : Math.max.apply(null, task.predecessors.map(function (id) { return layerOf(byId[id]); })) + 1;
    return layer[task.id];
  }
  var layers = [];
  result.tasks.forEach(function (task) {
    var l = layerOf(task);
    if (!layers[l]) layers[l] = [];
    layers[l].push(task);
  });

  var nodeW = 132, nodeH = 50, gapX = 56, gapY = 26, pad = 16;
  var maxRows = Math.max.apply(null, layers.map(function (l) { return l.length; }));
  var width = pad * 2 + layers.length * nodeW + (layers.length - 1) * gapX;
  var height = pad * 2 + maxRows * nodeH + (maxRows - 1) * gapY;

  var pos = {};
  layers.forEach(function (tasksInLayer, l) {
    var colHeight = tasksInLayer.length * nodeH + (tasksInLayer.length - 1) * gapY;
    var y0 = (height - colHeight) / 2;
    tasksInLayer.forEach(function (task, i) {
      pos[task.id] = { x: pad + l * (nodeW + gapX), y: y0 + i * (nodeH + gapY) };
    });
  });

  var criticalEdges = {};
  for (var i = 0; i + 1 < result.criticalPath.length; i++) {
    criticalEdges[result.criticalPath[i] + "->" + result.criticalPath[i + 1]] = true;
  }

  var edges = "";
  result.tasks.forEach(function (task) {
    task.predecessors.forEach(function (predId) {
      var from = pos[predId], to = pos[task.id];
      var x1 = from.x + nodeW, y1 = from.y + nodeH / 2;
      var x2 = to.x, y2 = to.y + nodeH / 2;
      var isCritical = criticalEdges[predId + "->" + task.id] ||
        (byId[predId].critical && task.critical && Math.abs(byId[predId].ef - task.es) < 1e-9);
      var mid = Math.max(24, (x2 - x1) / 2);
      edges += '<path class="edge' + (isCritical ? " critical" : "") +
        '" marker-end="url(#arrow' + (isCritical ? "Red" : "") + ')" d="M' + x1 + " " + y1 +
        " C" + (x1 + mid) + " " + y1 + ", " + (x2 - mid) + " " + y2 + ", " + x2 + " " + y2 + '"/>';
    });
  });

  var nodes = result.tasks.map(function (task) {
    var p = pos[task.id];
    var label = task.name && task.name !== task.id ? task.name : "";
    return (
      '<g><rect class="node-rect' + (task.critical ? " critical" : "") +
        '" x="' + p.x + '" y="' + p.y + '" width="' + nodeW + '" height="' + nodeH + '"/>' +
        '<text class="node-id" x="' + (p.x + nodeW / 2) + '" y="' + (p.y + (label ? 21 : 30)) +
          '" text-anchor="middle">' + escapeHtml(task.id) + " · " + fmt(task.duration) + "天</text>" +
        (label
          ? '<text class="node-name" x="' + (p.x + nodeW / 2) + '" y="' + (p.y + 39) +
            '" text-anchor="middle">' + escapeHtml(label) + "</text>"
          : "") +
      "</g>"
    );
  }).join("");

  return (
    '<svg width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + " " + height +
      '" role="img" aria-label="单代号网络图，红色为关键线路">' +
      "<defs>" +
        '<marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">' +
          '<path d="M0 0 L7 3 L0 6 Z" fill="#94a3b8"/></marker>' +
        '<marker id="arrowRed" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">' +
          '<path d="M0 0 L7 3 L0 6 Z" fill="#dc2626"/></marker>' +
      "</defs>" + edges + nodes + "</svg>"
  );
}

function renderCpm() {
  var result;
  try {
    result = window.CPM.computeCPM(readCpmTasks());
    showError($("cpmError"), "");
  } catch (err) {
    showError($("cpmError"), err.message);
    $("cpmResult").hidden = true;
    return;
  }
  $("cpmResult").hidden = false;
  $("cpmSummary").innerHTML =
    "总工期 <strong>" + fmt(result.totalDuration) + " 天</strong>，关键线路：" +
    '<span class="path">' + result.criticalPath.map(escapeHtml).join(" → ") + "</span>" +
    "（共 " + result.criticalTaskIds.length + " 项关键工作，拖延任意一项都会拖延总工期）";
  $("networkChart").innerHTML = renderNetwork(result);
  $("cpmResultTable").querySelector("tbody").innerHTML = result.tasks.map(function (t) {
    return (
      '<tr class="' + (t.critical ? "critical" : "") + '">' +
        "<td>" + escapeHtml(t.id) + "</td>" +
        "<td>" + escapeHtml(t.name) + "</td>" +
        "<td>" + fmt(t.duration) + "</td>" +
        "<td>" + fmt(t.es) + "</td><td>" + fmt(t.ef) + "</td>" +
        "<td>" + fmt(t.ls) + "</td><td>" + fmt(t.lf) + "</td>" +
        "<td>" + fmt(t.totalFloat) + "</td>" +
        "<td>" + (t.critical ? '<span class="badge-critical">关键</span>' : "—") + "</td>" +
      "</tr>"
    );
  }).join("");
}

function loadCpmSample() {
  var tbody = $("cpmTable").querySelector("tbody");
  tbody.innerHTML = "";
  CPM_SAMPLE.forEach(function (task) { tbody.appendChild(cpmRow(task)); });
  renderCpm();
}

/* ============================================================
   3. Quantity calculators
   ============================================================ */

function num(id) { return Number($(id).value); }

function setResult(id, html, invalid) {
  var el = $(id);
  el.innerHTML = html;
  el.classList.toggle("invalid", Boolean(invalid));
}

function renderCalcs() {
  // Concrete: V = L × W × T × N
  var l = num("concL"), w = num("concW"), t = num("concT"), n = num("concN");
  if ([l, w, t, n].every(function (v) { return Number.isFinite(v) && v > 0; })) {
    setResult("concResult",
      "混凝土方量 ≈ <strong>" + fmt(l * w * t * n, 3) + " m³</strong>" +
      '<span class="sub">单块 ' + fmt(l * w * t, 3) + " m³ × " + fmt(n, 0) + " 块</span>");
  } else {
    setResult("concResult", "请把长、宽、厚、块数都填成大于 0 的数字。", true);
  }

  // Earthwork frustum: top size grows by m·h on each side.
  var bl = num("earthL"), bw = num("earthW"), h = num("earthH"), m = num("earthM");
  if ([bl, bw, h].every(function (v) { return Number.isFinite(v) && v > 0; }) &&
      Number.isFinite(m) && m >= 0) {
    var topL = bl + 2 * m * h;
    var topW = bw + 2 * m * h;
    var sBottom = bl * bw;
    var sTop = topL * topW;
    var volume = h / 3 * (sBottom + sTop + Math.sqrt(sBottom * sTop));
    setResult("earthResult",
      "挖土方量 ≈ <strong>" + fmt(volume, 2) + " m³</strong>" +
      '<span class="sub">坑口尺寸 ' + fmt(topL) + " m × " + fmt(topW) + " m" +
      "（坑底 " + fmt(bl) + " × " + fmt(bw) + " m，深 " + fmt(h) + " m，m = " + fmt(m) + "）</span>");
  } else {
    setResult("earthResult", "请把坑底长、宽、挖深填成大于 0 的数字，放坡系数不能为负。", true);
  }

  // Rebar: unit weight = 0.00617 × d² kg/m
  var d = num("rebarD"), rl = num("rebarL"), rn = num("rebarN");
  if ([d, rl, rn].every(function (v) { return Number.isFinite(v) && v > 0; })) {
    var perMeter = 0.00617 * d * d;
    var totalKg = perMeter * rl * rn;
    setResult("rebarResult",
      "钢筋总重 ≈ <strong>" + fmt(totalKg, 1) + " kg</strong>（" + fmt(totalKg / 1000, 3) + " t）" +
      '<span class="sub">Φ' + fmt(d, 0) + " 每米 " + fmt(perMeter, 3) + " kg/m，单根 " +
      fmt(perMeter * rl, 2) + " kg × " + fmt(rn, 0) + " 根</span>");
  } else {
    setResult("rebarResult", "请把直径、单根长度、根数都填成大于 0 的数字。", true);
  }
}

/* ============================================================
   Init
   ============================================================ */

$("ganttAdd").addEventListener("click", function () {
  var today = dateToStr(new Date());
  $("ganttTable").querySelector("tbody")
    .appendChild(ganttRow({ name: "新工作", start: today, duration: 7, progress: 0 }));
  renderGantt();
});
$("ganttSample").addEventListener("click", loadGanttSample);
$("ganttCsv").addEventListener("click", exportGanttCsv);
$("ganttPrint").addEventListener("click", function () { window.print(); });

$("cpmAdd").addEventListener("click", function () {
  var rows = $("cpmTable").querySelectorAll("tbody tr").length;
  var nextId = rows < 26 ? String.fromCharCode(65 + rows) : "T" + (rows + 1);
  $("cpmTable").querySelector("tbody")
    .appendChild(cpmRow({ id: nextId, name: "新工作", duration: 5, predecessors: "" }));
  renderCpm();
});
$("cpmSample").addEventListener("click", loadCpmSample);

["concL", "concW", "concT", "concN", "earthL", "earthW", "earthH", "earthM",
 "rebarD", "rebarL", "rebarN"].forEach(function (id) {
  $(id).addEventListener("input", renderCalcs);
});

loadGanttSample();
loadCpmSample();
renderCalcs();
