// Data Agent — browser client
// Handles: auth, session management, turn streaming, data pane, SQL inspector

var msgs        = document.getElementById('messages');
var input       = document.getElementById('input');
var sendBtn     = document.getElementById('send');
var pendingBar  = document.getElementById('pending');
var loginOverlay = document.getElementById('login-overlay');
var appEl       = document.getElementById('app');
var loginForm   = document.getElementById('login-form');
var loginErr    = document.getElementById('login-err');
var loginBtn    = document.getElementById('login-btn');
var userBadge   = document.getElementById('user-badge');
var logoutBtn   = document.getElementById('logout-btn');
var dataPaneEl  = document.getElementById('data-pane');
var dataContent = document.getElementById('data-content');
var sqlCode     = document.getElementById('sql-inspector-code');
var sqlLabel    = document.getElementById('sql-inspector-label');
var sqlInspector = document.getElementById('sql-inspector');

var NL = String.fromCharCode(10);
var busy = false;
var currentSession = null;
var stopSent = false;
var sessionList = [];
var authToken = sessionStorage.getItem('admin_token') || '';
var authUser  = '';
var authRole  = '';
var currentChart = null;
var tablesOpen = {};          // {tableName: bool}
var dsOpen = {};              // {datasourceId: bool}
var dsStatusCache = {};       // {datasourceId: bool} — last known availability

// ── helpers ──────────────────────────────────────────────────────────────────

function el(tag, cls, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function escapeHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// Jo syntax highlighting (from harpe web template)
var JO_TOKEN = new RegExp([
  '(?<c>\\/\\/+\\[[\\s\\S]*?\\/\\/+\\]|\\/\\/.*)',
  '(?<s>"""[\\s\\S]*?"""|"(?:\\\\.|[^"\\\\])*"|`(?:\\\\.|[^`\\\\\\n])*`|\'(?:\\\\.|[^\'\\\\])\')',
  '(?<n>\\b0[xX][0-9a-fA-F_]+\\b|\\b\\d[\\d_]*\\.\\d[\\d_]*(?:[eE][+-]?\\d+)?\\b|\\b\\d[\\d_]*\\b)',
  '(?<k>\\b(?:if|then|else|while|do|for|in|match|case|end|begin|return|break|continue|rescue|annotation|def|val|var|fun|type|class|object|interface|extension|pattern|union|param|section|allow|as|auto|defer|import|namespace|new|private|receives|view|is|with)\\b)',
  '(?<l>\\b(?:true|false|this)\\b)',
  '(?<t>\\b[A-Z][A-Za-z0-9_]*\\b)',
  '(?<o>=>|[+\\-*/%|&^><=:?!@~]+)'
].join('|'), 'g');
var JO_CLASS = { c:'hl-c', s:'hl-s', n:'hl-n', k:'hl-k', l:'hl-l', t:'hl-t', o:'hl-o' };
function highlightJo(code) {
  var out = '', last = 0, m;
  JO_TOKEN.lastIndex = 0;
  while ((m = JO_TOKEN.exec(code)) !== null) {
    if (m[0].length === 0) { JO_TOKEN.lastIndex++; continue; }
    out += escapeHtml(code.slice(last, m.index));
    var key = Object.keys(m.groups).filter(function(g){ return m.groups[g] !== undefined; })[0];
    out += '<span class="' + JO_CLASS[key] + '">' + escapeHtml(m[0]) + '</span>';
    last = m.index + m[0].length;
  }
  return out + escapeHtml(code.slice(last));
}

// Markdown
var md = (typeof markdownit !== 'undefined')
  ? markdownit({ linkify: false, breaks: true,
      highlight: function(code, lang) { return /^jo$/i.test(lang||'') ? highlightJo(code) : ''; } })
  : null;
function renderMarkdown(src) { return md ? md.render(src) : null; }

function scrollDown() {
  var main = document.querySelector('main');
  if (main) main.scrollTop = main.scrollHeight;
}

// ── Auth ──────────────────────────────────────────────────────────────────────

function apiUrl(path) {
  var sep = path.indexOf('?') >= 0 ? '&' : '?';
  return authToken ? path + sep + 'token=' + encodeURIComponent(authToken) : path;
}

function checkAuth() {
  fetch(apiUrl('/api/auth'))
    .then(function(r){ return r.json(); })
    .then(function(data) {
      if (data.authenticated) {
        authUser = data.username || '';
        authRole = data.role || '';
        showApp();
      } else {
        showLogin();
      }
    })
    .catch(function(){ showLogin(); });
}

function showLogin() {
  loginOverlay.style.display = 'flex';
  appEl.style.display = 'none';
}

function showApp() {
  loginOverlay.style.display = 'none';
  appEl.style.display = 'flex';
  userBadge.textContent = authUser;
  document.getElementById('admin-btn').style.display = authRole === 'admin' ? '' : 'none';
  loadTableList();
  loadSessions();
  startDsHeartbeat();
  routeFromUrl();
}

loginForm.addEventListener('submit', function(e) {
  e.preventDefault();
  var username = document.getElementById('login-user').value.trim();
  var password = document.getElementById('login-pass').value;
  loginErr.style.display = 'none';
  loginBtn.disabled = true;
  loginBtn.textContent = 'Signing in…';

  fetch('/api/login', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({username: username, password: password})
  })
  .then(function(r){
    if (!r.ok && r.status >= 500) {
      throw new Error('Server error (' + r.status + ')');
    }
    return r.json();
  })
  .then(function(data) {
    loginBtn.disabled = false;
    loginBtn.textContent = 'Sign in';
    if (data.token) {
      authToken = data.token;
      authUser  = data.username || username;
      authRole  = data.role || '';
      sessionStorage.setItem('admin_token', authToken);
      showApp();
    } else {
      loginErr.textContent = data.error || 'Invalid credentials';
      loginErr.style.display = 'block';
    }
  })
  .catch(function(err) {
    loginBtn.disabled = false;
    loginBtn.textContent = 'Sign in';
    loginErr.textContent = err && err.message ? err.message : 'Connection error';
    loginErr.style.display = 'block';
  });
});

logoutBtn.addEventListener('click', function() {
  fetch('/api/logout?' + 'token=' + encodeURIComponent(authToken), {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({token: authToken})
  }).catch(function(){});
  authToken = '';
  authUser  = '';
  authRole  = '';
  sessionStorage.removeItem('admin_token');
  showLogin();
});

// ── Sessions ──────────────────────────────────────────────────────────────────

function loadSessions() {
  fetch(apiUrl('/api/sessions'))
    .then(function(r){ return r.json(); })
    .then(function(data) {
      sessionList = data.sessions || [];
      renderSessionList();
    })
    .catch(function(){});
}

function renderSessionList() {
  var container = document.getElementById('sessions');
  container.innerHTML = '';
  sessionList.forEach(function(s) {
    var item = el('div', 'session-item' + (s.id === currentSession ? ' active' : ''));
    var title = el('span', 'session-title', s.title || 'New chat');
    var del = el('button', 'session-delete');
    del.title = 'Delete';
    del.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14H6L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>';
    del.addEventListener('click', function(e) { e.stopPropagation(); deleteSession(s.id); });
    item.appendChild(title);
    item.appendChild(del);
    item.addEventListener('click', function() { openSession(s.id); });
    container.appendChild(item);
  });
}

function openSession(id) {
  history.pushState({}, '', '/c/' + id + '?token=' + encodeURIComponent(authToken));
  currentSession = id;
  renderSessionList();
  loadHistory(id);
}

function deleteSession(id) {
  fetch(apiUrl('/api/session'), {
    method: 'DELETE',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({session: id})
  })
  .then(function(r){ return r.json(); })
  .then(function(data) {
    if (data.ok) {
      if (id === currentSession) { newChat(); }
      loadSessions();
    }
  })
  .catch(function(){});
}

// ── New chat ──────────────────────────────────────────────────────────────────

document.getElementById('newchat').addEventListener('click', newChat);

function newChat() {
  currentSession = null;
  history.pushState({}, '', '/');
  msgs.innerHTML = '';
  document.getElementById('empty').style.display = '';
  clearDataPane();
  renderSessionList();
}

// ── History ───────────────────────────────────────────────────────────────────

function loadHistory(id) {
  var loading = document.getElementById('loading');
  msgs.innerHTML = '';
  loading.style.display = 'flex';
  document.getElementById('empty').style.display = 'none';

  fetch(apiUrl('/api/history') + '&session=' + encodeURIComponent(id))
    .then(function(r){ return r.json(); })
    .then(function(data) {
      loading.style.display = 'none';
      (data.messages || []).forEach(function(row){ appendRow(row); });
      scrollDown();
    })
    .catch(function(){ loading.style.display = 'none'; });
}

function routeFromUrl() {
  var m = /\/c\/([^/?]+)/.exec(location.pathname);
  if (m) {
    currentSession = m[1];
    loadHistory(currentSession);
    renderSessionList();
  }
}

// ── Send / stream ─────────────────────────────────────────────────────────────

input.addEventListener('keydown', function(e) {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});
sendBtn.addEventListener('click', function() {
  if (busy) { cancelTurn(); } else { sendMessage(); }
});

function sendMessage() {
  var text = input.value.trim();
  if (!text || busy) return;
  input.value = '';
  input.style.height = '';
  busy = true; stopSent = false;
  sendBtn.classList.add('stop');
  input.disabled = true;

  // Show user bubble immediately
  appendRow({role:'user', text: text});
  scrollDown();

  var statusEl = el('div', 'msg agent');
  var statusRow = el('div', 'row');
  var statusBubble = el('div', 'bubble notice', 'thinking…');
  statusRow.appendChild(statusBubble);
  statusEl.appendChild(statusRow);
  msgs.appendChild(statusEl);
  scrollDown();

  var body = {text: text, session: currentSession || ''};
  var url = '/api/message?' + 'token=' + encodeURIComponent(authToken);

  fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body)
  })
  .then(function(r) {
    if (!r.ok) {
      statusBubble.textContent = 'Server error (' + r.status + ')';
      statusBubble.classList.add('error');
      endTurn();
      return;
    }
    var reader = r.body.getReader();
    var decoder = new TextDecoder();
    var buf = '';
    var agentText = '';
    var agentBubble = null;
    var stepsList = [];

    function pump() {
      reader.read().then(function(chunk) {
        if (chunk.done) { finishTurn(statusEl, agentBubble, agentText, stepsList); return; }
        buf += decoder.decode(chunk.value, {stream: true});
        var lines = buf.split('\n');
        buf = lines.pop();
        lines.forEach(function(line) {
          if (!line.trim()) return;
          var ev;
          try { ev = JSON.parse(line); } catch(e) { return; }
          handleEvent(ev);
        });
        pump();
      }).catch(function(){
        statusBubble.textContent = 'Connection lost';
        statusBubble.classList.add('error');
        finishTurn(statusEl, agentBubble, agentText, stepsList);
      });
    }

    function handleEvent(ev) {
      if (ev.type === 'session') {
        currentSession = ev.id;
        history.pushState({}, '', '/c/' + ev.id + '?token=' + encodeURIComponent(authToken));
        renderSessionList();
        return;
      }
      if (ev.type === 'status') {
        statusBubble.textContent = ev.label || '';
        scrollDown();
        return;
      }
      if (ev.type === 'assistant-chunk') {
        statusEl.style.display = 'none';
        if (!agentBubble) {
          var wrap = el('div', 'msg agent');
          var row  = el('div', 'row');
          agentBubble = el('div', 'bubble');
          row.appendChild(agentBubble);
          wrap.appendChild(row);
          msgs.appendChild(wrap);
        }
        agentText += ev.text || '';
        var html = renderMarkdown(agentText);
        if (html) agentBubble.innerHTML = html; else agentBubble.textContent = agentText;
        scrollDown();
        return;
      }
      if (ev.type === 'tool') {
        statusBubble.textContent = ev.summary || ev.name || '';
        scrollDown();
        return;
      }
      if (ev.type === 'turnFinish') {
        statusEl.remove();
        if (agentBubble) agentBubble.parentElement.parentElement.remove();
        agentBubble = null; agentText = '';
        (ev.rows || []).forEach(function(row){ appendRow(row); });
        // Extract SQL results from the last agent row's steps
        var rows = ev.rows || [];
        for (var i = rows.length - 1; i >= 0; i--) {
          if (rows[i].role === 'agent' && rows[i].steps && rows[i].steps.length > 0) {
            processStepsForDataPane(rows[i].steps);
            break;
          }
        }
        scrollDown();
        loadSessions();
        endTurn();
        return;
      }
      if (ev.type === 'interrupted' || ev.type === 'failed') {
        statusBubble.textContent = ev.type === 'interrupted' ? 'Cancelled.' : (ev.detail || 'Failed.');
        statusBubble.classList.add('error');
        endTurn();
        return;
      }
      if (ev.type === 'error') {
        statusBubble.textContent = ev.detail || 'Error';
        statusBubble.classList.add('error');
        endTurn();
        return;
      }
    }

    pump();
  })
  .catch(function() {
    statusBubble.textContent = 'Connection error';
    statusBubble.classList.add('error');
    endTurn();
  });
}

function cancelTurn() {
  if (stopSent) return;
  stopSent = true;
  if (!currentSession) return;
  fetch('/api/stop?' + 'token=' + encodeURIComponent(authToken), {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({session: currentSession})
  }).catch(function(){});
}

function finishTurn(statusEl, agentBubble, agentText, stepsList) {
  endTurn();
}

function endTurn() {
  busy = false;
  sendBtn.classList.remove('stop');
  input.disabled = false;
  input.focus();
}

// ── Message rendering ─────────────────────────────────────────────────────────

function appendRow(row) {
  var empty = document.getElementById('empty');
  if (empty) empty.style.display = 'none';

  if (row.role === 'user') {
    var wrap = el('div', 'msg user');
    var r = el('div', 'row');
    var b = el('div', 'bubble', row.text || '');
    r.appendChild(b);
    wrap.appendChild(r);
    msgs.appendChild(wrap);
    return;
  }

  if (row.role === 'agent') {
    var wrap = el('div', 'msg agent');
    var r = el('div', 'row');
    var b = el('div', 'bubble');

    // Render text
    if (row.text) {
      var html = renderMarkdown(row.text);
      if (html) b.innerHTML = html; else b.textContent = row.text;
    }

    // runCode trace (collapsible)
    if (row.steps && row.steps.length > 0) {
      b.appendChild(codeTrace(row.steps));
      processStepsForDataPane(row.steps);
    }

    r.appendChild(b);
    wrap.appendChild(r);
    msgs.appendChild(wrap);
    return;
  }

  if (row.role === 'error') {
    var wrap = el('div', 'msg agent');
    var r = el('div', 'row');
    var b = el('div', 'bubble error', row.text || 'Error');
    r.appendChild(b);
    wrap.appendChild(r);
    msgs.appendChild(wrap);
    return;
  }
}

// ── Code trace (collapsible, shows Jo program + output) ───────────────────────

function codeTrace(steps) {
  var d = el('details', 'trace');
  var sum = el('summary');
  var chev = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  chev.setAttribute('viewBox', '0 0 24 24');
  chev.setAttribute('fill', 'none');
  chev.setAttribute('stroke', 'currentColor');
  chev.setAttribute('stroke-width', '2');
  chev.setAttribute('stroke-linecap', 'round');
  chev.setAttribute('stroke-linejoin', 'round');
  chev.setAttribute('class', 'chev');
  var poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  poly.setAttribute('points', '9 18 15 12 9 6');
  chev.appendChild(poly);
  sum.appendChild(chev);
  sum.appendChild(el('span', null, 'Ran ' + steps.length + (steps.length === 1 ? ' program' : ' programs')));
  d.appendChild(sum);

  steps.forEach(function(st, i) {
    var step = el('div', 'trace-step');
    if (steps.length > 1) step.appendChild(el('div', 'lbl', 'Program ' + (i + 1)));

    var codeWrap = el('div', 'trace-code');
    var pre = el('pre');
    pre.innerHTML = highlightJo(st.code || '');

    var btns = el('div', 'trace-btns');
    var copy = el('button', 'trace-btn', 'Copy');
    copy.addEventListener('click', function() {
      if (navigator.clipboard) navigator.clipboard.writeText(st.code || '');
      copy.textContent = 'Copied';
      setTimeout(function(){ copy.textContent = 'Copy'; }, 1200);
    });
    btns.appendChild(copy);
    codeWrap.appendChild(pre);
    codeWrap.appendChild(btns);
    step.appendChild(codeWrap);

    if (st.output) {
      step.appendChild(el('div', 'lbl', 'Output'));
      var outWrap = el('div', 'collapsible');
      var outBody = el('div', 'collapsible-body trace-out', st.output);
      outWrap.appendChild(outBody);
      var lineCount = String(st.output).split(NL).length;
      if (lineCount > 4) {
        outWrap.classList.add('clamped');
        outWrap.style.setProperty('--max-lines', 4);
        var hidden = lineCount - 4;
        var toggle = el('button', 'show-more', 'Show ' + hidden + ' more line' + (hidden === 1 ? '' : 's'));
        toggle.addEventListener('click', function() {
          toggle.textContent = outWrap.classList.toggle('expanded') ? 'Show less' : ('Show ' + hidden + ' more line' + (hidden === 1 ? '' : 's'));
        });
        outWrap.appendChild(toggle);
      }
      step.appendChild(outWrap);
    }
    d.appendChild(step);
  });
  return d;
}

// ── Data pane & SQL inspector ─────────────────────────────────────────────────

// Parse the output of a runCode step for a SQL result JSON line.
// The runtime prints: {"type":"table"|"chart"|"error",...}
function parseSqlResult(output) {
  if (!output) return null;
  var lines = output.split('\n');
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (line.startsWith('{')) {
      try {
        var obj = JSON.parse(line);
        if (obj.type === 'table' || obj.type === 'error') return obj;
      } catch(e) {}
    }
  }
  return null;
}

function processStepsForDataPane(steps) {
  for (var i = steps.length - 1; i >= 0; i--) {
    var result = parseSqlResult(steps[i].output);
    if (result) { renderDataPane(result); return; }
  }
}

function clearDataPane() {
  if (currentChart) { currentChart.destroy(); currentChart = null; }
  dataContent.innerHTML = '<div class="data-empty">Results will appear here after a query.</div>';
  sqlCode.textContent = '';
  sqlLabel.textContent = 'SQL';
  sqlInspector.removeAttribute('open');
}

// ── Column type helpers ───────────────────────────────────────────────────────

function isNumericCol(rows, idx) {
  if (!rows.length) return false;
  return rows.every(function(r) {
    var v = r[idx]; return v != null && v !== '' && !isNaN(parseFloat(v));
  });
}

function guessXCol(columns, rows) {
  for (var i = 0; i < columns.length; i++) {
    if (!isNumericCol(rows, i)) return columns[i];
  }
  return columns[0] || '';
}

function guessYCols(columns, rows, xCol) {
  var ys = columns.filter(function(c, i) { return c !== xCol && isNumericCol(rows, i); });
  return ys.length ? ys : (columns.length > 1 ? [columns[1]] : []);
}

// ── Chart colours (consistent with design system) ────────────────────────────

var CHART_SOLID = ['#2f6df6','#f76b4f','#4fd97c','#f7c94f','#af4ff7','#4fd9d9'];
var CHART_ALPHA = [
  'rgba(47,109,246,.12)','rgba(247,107,79,.12)','rgba(79,217,124,.12)',
  'rgba(247,201,79,.12)','rgba(175,79,247,.12)','rgba(79,217,217,.12)'
];

// ── Table renderer ────────────────────────────────────────────────────────────

function buildTable(columns, rows, container) {
  if (!columns.length) { container.appendChild(el('div', 'data-empty', 'No columns returned.')); return; }
  var wrap  = el('div', 'data-table-wrap');
  var table = el('table', 'data-table');
  var thead = el('thead');
  var hrow  = el('tr');
  columns.forEach(function(c) { hrow.appendChild(el('th', null, c)); });
  thead.appendChild(hrow);
  table.appendChild(thead);
  var tbody = el('tbody');
  rows.forEach(function(row) {
    var tr = el('tr');
    (row || []).forEach(function(cell) {
      var td = el('td');
      td.title = String(cell);
      td.textContent = String(cell);
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  wrap.appendChild(table);
  container.appendChild(wrap);
}

// ── Chart renderer ────────────────────────────────────────────────────────────

function buildChart(columns, rows, chartType, xCol, yCols, container) {
  if (typeof Chart === 'undefined') {
    container.appendChild(el('div', 'data-empty', 'Chart.js not loaded — run make vendor.'));
    return;
  }
  if (!yCols.length) {
    container.appendChild(el('div', 'data-empty', 'Select at least one Y column.'));
    return;
  }
  var wrap = el('div', 'data-chart-wrap');
  var canvas = document.createElement('canvas');
  wrap.appendChild(canvas);
  container.appendChild(wrap);

  var xIdx = columns.indexOf(xCol);
  var labels = rows.map(function(r) { return xIdx >= 0 ? String(r[xIdx] != null ? r[xIdx] : '') : ''; });
  var isPie  = chartType === 'pie';

  var datasets;
  if (isPie) {
    var yi = columns.indexOf(yCols[0]);
    datasets = [{
      label: yCols[0],
      data: rows.map(function(r) { var v = parseFloat(r[yi]); return isNaN(v) ? 0 : v; }),
      backgroundColor: rows.map(function(_, i) { return CHART_SOLID[i % CHART_SOLID.length]; }),
      borderColor: '#fff', borderWidth: 2
    }];
  } else {
    datasets = yCols.map(function(yCol, i) {
      var yi = columns.indexOf(yCol);
      return {
        label: yCol,
        data: rows.map(function(r) { var v = parseFloat(r[yi]); return isNaN(v) ? 0 : v; }),
        backgroundColor: chartType === 'line' ? CHART_ALPHA[i % CHART_ALPHA.length] : CHART_SOLID[i % CHART_SOLID.length],
        borderColor: CHART_SOLID[i % CHART_SOLID.length],
        borderWidth: 2, fill: chartType === 'line',
        tension: 0.3, pointRadius: rows.length > 40 ? 0 : 3
      };
    });
  }

  if (currentChart) { currentChart.destroy(); currentChart = null; }
  currentChart = new Chart(canvas, {
    type: chartType,
    data: { labels: labels, datasets: datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: {
          display: isPie || yCols.length > 1,
          position: 'bottom',
          labels: { boxWidth: 12, font: { size: 11 } }
        }
      },
      scales: isPie ? {} : {
        x: { ticks: { font: { size: 11 } }, grid: { color: 'rgba(0,0,0,.04)' } },
        y: { ticks: { font: { size: 11 } }, grid: { color: 'rgba(0,0,0,.04)' }, beginAtZero: true }
      }
    }
  });
}

// ── Main data pane renderer ───────────────────────────────────────────────────

function renderDataPane(result) {
  // SQL inspector — sql is embedded in the result JSON by the runtime
  if (result.sql) {
    var isDml = /^\s*(insert|update)\b/i.test(result.sql.trim());
    sqlCode.textContent = result.sql.trim();
    sqlCode.className = 'sql-inspector-code ' + (isDml ? 'sql-dml' : 'sql-select');
    sqlLabel.textContent = isDml ? 'SQL · MUTATE' : 'SQL · QUERY';
    sqlInspector.setAttribute('open', '');
  }

  if (currentChart) { currentChart.destroy(); currentChart = null; }
  dataContent.innerHTML = '';
  dataPaneEl.classList.remove('hidden');

  if (result.type === 'error') {
    dataContent.appendChild(el('div', 'data-error', 'Error: ' + (result.message || 'unknown')));
    return;
  }

  var columns = result.columns || [];
  var rows    = result.rows    || [];
  var count   = result.rowCount != null ? result.rowCount : rows.length;

  // DML result
  if (columns.length === 0 && rows.length === 0) {
    dataContent.appendChild(el('div', 'data-dml-ok', count + ' row' + (count === 1 ? '' : 's') + ' affected'));
    return;
  }

  // Auto-detect chart vs table: default to chart when numeric Y columns exist
  var xCol      = guessXCol(columns, rows);
  var numericYs = columns.filter(function(c, i) { return c !== xCol && isNumericCol(rows, i); });
  var viewMode  = numericYs.length > 0 ? 'chart' : 'table';
  var chartType = 'bar';
  var yCols     = numericYs.length > 0 ? numericYs : (columns.length > 1 ? [columns[1]] : []);

  // Meta row — show truncation notice when result was capped at 100
  var metaText = (result.truncated ? ('Showing 100 of ' + count) : count) +
    ' row' + (count === 1 ? '' : 's') +
    (columns.length ? ' · ' + columns.length + ' col' + (columns.length === 1 ? '' : 's') : '');
  dataContent.appendChild(el('div', 'data-meta', metaText));

  // Download link when full result was persisted to CSV
  if (result.fileRef && currentSession) {
    var a = el('a', 'data-download-btn', 'Download CSV (' + count + ' rows)');
    a.href = apiUrl('/api/file') + '&session=' + encodeURIComponent(currentSession) + '&name=' + encodeURIComponent(result.fileRef);
    a.download = result.fileRef;
    dataContent.appendChild(a);
  }

  // ── Controls ─────────────────────────────────────────────────────────────
  var controls = el('div', 'data-controls');

  // View toggle
  var toggle   = el('div', 'view-toggle');
  var tableBtn = el('button', 'view-btn' + (viewMode === 'table' ? ' active' : ''), 'Table');
  var chartBtn = el('button', 'view-btn' + (viewMode === 'chart' ? ' active' : ''), 'Chart');
  toggle.appendChild(tableBtn); toggle.appendChild(chartBtn);
  controls.appendChild(toggle);

  // Chart options (type + X + Y checkboxes)
  var chartOpts = el('div', 'chart-opts');
  if (viewMode !== 'chart') chartOpts.style.display = 'none';

  // Type selector
  var typeSel = el('select', 'chart-sel');
  ['bar','line','pie'].forEach(function(t) {
    var o = document.createElement('option');
    o.value = t; o.textContent = t.charAt(0).toUpperCase() + t.slice(1);
    if (t === chartType) o.selected = true;
    typeSel.appendChild(o);
  });
  chartOpts.appendChild(el('span', 'chart-opt-label', 'Type'));
  chartOpts.appendChild(typeSel);

  // X selector
  var xSel = el('select', 'chart-sel');
  columns.forEach(function(c) {
    var o = document.createElement('option');
    o.value = c; o.textContent = c;
    if (c === xCol) o.selected = true;
    xSel.appendChild(o);
  });
  chartOpts.appendChild(el('span', 'chart-opt-label', 'X'));
  chartOpts.appendChild(xSel);

  // Y checkboxes
  var yChecks = el('div', 'chart-y-checks');
  columns.forEach(function(c) {
    var lbl = el('label', 'chart-y-item');
    var cb  = document.createElement('input');
    cb.type = 'checkbox'; cb.value = c;
    cb.checked = yCols.indexOf(c) >= 0;
    lbl.appendChild(cb);
    lbl.appendChild(document.createTextNode(c));
    yChecks.appendChild(lbl);
  });
  chartOpts.appendChild(el('span', 'chart-opt-label', 'Y'));
  chartOpts.appendChild(yChecks);

  controls.appendChild(chartOpts);
  dataContent.appendChild(controls);

  // ── View container ────────────────────────────────────────────────────────
  var viewEl = el('div', 'data-view');
  dataContent.appendChild(viewEl);

  function redrawChart() {
    viewEl.innerHTML = '';
    buildChart(columns, rows, chartType, xCol, yCols, viewEl);
  }

  // Initial render
  if (viewMode === 'table') buildTable(columns, rows, viewEl);
  else redrawChart();

  // ── Events ────────────────────────────────────────────────────────────────
  tableBtn.addEventListener('click', function() {
    if (viewMode === 'table') return;
    viewMode = 'table';
    tableBtn.classList.add('active'); chartBtn.classList.remove('active');
    chartOpts.style.display = 'none';
    viewEl.innerHTML = '';
    if (currentChart) { currentChart.destroy(); currentChart = null; }
    buildTable(columns, rows, viewEl);
  });

  chartBtn.addEventListener('click', function() {
    if (viewMode === 'chart') return;
    viewMode = 'chart';
    chartBtn.classList.add('active'); tableBtn.classList.remove('active');
    chartOpts.style.display = 'flex';
    viewEl.innerHTML = '';
    redrawChart();
  });

  typeSel.addEventListener('change', function() {
    chartType = typeSel.value;
    if (viewMode === 'chart') redrawChart();
  });

  xSel.addEventListener('change', function() {
    xCol = xSel.value;
    if (viewMode === 'chart') redrawChart();
  });

  yChecks.addEventListener('change', function() {
    yCols = [];
    yChecks.querySelectorAll('input[type=checkbox]:checked').forEach(function(cb) { yCols.push(cb.value); });
    if (viewMode === 'chart') redrawChart();
  });
}

// Data pane close button
document.getElementById('data-pane-close').addEventListener('click', function() {
  dataPaneEl.classList.add('hidden');
});

// ── Sidebar collapse ──────────────────────────────────────────────────────────

document.getElementById('collapse').addEventListener('click', function() {
  document.body.classList.add('collapsed');
});
document.getElementById('opener').addEventListener('click', function() {
  document.body.classList.remove('collapsed');
});

// ── Textarea auto-grow ────────────────────────────────────────────────────────

input.addEventListener('input', function() {
  this.style.height = 'auto';
  this.style.height = Math.min(this.scrollHeight, 160) + 'px';
});

// ── Table explorer ───────────────────────────────────────────────────────────

var ACTIONS = [
  { id: 'filter', label: 'Query',   tpl: function(t){ return 'Find rows in ' + t + ' where '; },                      send: false },
  { id: 'count',  label: 'Count',   tpl: function(t){ return 'How many rows are in ' + t + '?'; },                    send: true  }
];


function updateDsStatusDots(datasources) {
  datasources.forEach(function(ds) {
    var header = document.querySelector('[data-ds-id="' + ds.id + '"]');
    if (!header) return;
    var dot = header.querySelector('.ds-status-dot');
    if (!dot) return;
    if (ds.available) {
      dot.className = 'ds-status-dot ds-status-ok';
      dot.title = 'connected';
    } else {
      dot.className = 'ds-status-dot ds-status-err';
      dot.title = 'unavailable';
    }
  });
}

function startDsHeartbeat() {
  setInterval(function() {
    fetch(apiUrl('/api/datasources/status'))
      .then(function(r) { return r.json(); })
      .then(function(data) {
        var changed = false;
        (data.datasources || []).forEach(function(ds) {
          var prev = dsStatusCache[ds.id];
          if (prev !== undefined && prev !== ds.available) changed = true;
          dsStatusCache[ds.id] = ds.available;
        });
        updateDsStatusDots(data.datasources || []);
        if (changed) loadTableList();
      })
      .catch(function() {});
  }, 20000);
}

function loadTableList() {
  fetch(apiUrl('/api/tables'))
    .then(function(r) { return r.json(); })
    .then(function(data) {
      var errors = data.datasource_errors || [];
      // Seed status cache from the table response so the first heartbeat diff is meaningful.
      errors.forEach(function(ds) { dsStatusCache[ds.id] = false; });
      (data.tables || []).forEach(function(tbl) {
        if (dsStatusCache[tbl.datasource] === undefined) dsStatusCache[tbl.datasource] = true;
      });
      renderTableList(data.tables || [], errors);
    })
    .catch(function() {});
}

function renderTableList(tables, dsErrors) {
  var sec = document.getElementById('tables-section');
  sec.innerHTML = '';
  if (!tables.length && !dsErrors.length) {
    sec.appendChild(el('div', 'tbl-empty', 'No accessible tables.'));
    return;
  }

  (dsErrors || []).forEach(function(ds) {
    var header = el('div', 'panel-section ds-unavailable');
    var nameWrap = el('span', 'ds-section-name');
    nameWrap.appendChild(document.createTextNode(ds.name));
    var warnSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    warnSvg.setAttribute('viewBox', '0 0 24 24');
    warnSvg.setAttribute('fill', 'none');
    warnSvg.setAttribute('stroke', 'currentColor');
    warnSvg.setAttribute('stroke-width', '2');
    warnSvg.setAttribute('stroke-linecap', 'round');
    warnSvg.setAttribute('stroke-linejoin', 'round');
    warnSvg.setAttribute('class', 'ds-warn-icon');
    warnSvg.setAttribute('title', ds.error || 'unavailable');
    var circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', '12'); circle.setAttribute('cy', '12'); circle.setAttribute('r', '10');
    var line1 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line1.setAttribute('x1', '12'); line1.setAttribute('y1', '8');
    line1.setAttribute('x2', '12'); line1.setAttribute('y2', '12');
    var line2 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line2.setAttribute('x1', '12'); line2.setAttribute('y1', '16');
    line2.setAttribute('x2', '12.01'); line2.setAttribute('y2', '16');
    warnSvg.appendChild(circle); warnSvg.appendChild(line1); warnSvg.appendChild(line2);
    header.appendChild(nameWrap);
    header.appendChild(warnSvg);
    sec.appendChild(header);
  });

  // Group tables by datasource, preserving order of first appearance.
  var groupOrder = [];
  var groups = {};
  tables.forEach(function(tbl) {
    var dsId = tbl.datasource || 'default';
    if (!groups[dsId]) {
      groups[dsId] = { name: tbl.datasource_name || dsId, tables: [] };
      groupOrder.push(dsId);
    }
    groups[dsId].tables.push(tbl);
  });

  groupOrder.forEach(function(dsId) {
    var group = groups[dsId];
    var isOpen = dsOpen[dsId] === true; // default collapsed

    // Collapsible header for this datasource
    var toggle = el('div', 'panel-section section-toggle');
    toggle.setAttribute('data-ds-id', dsId);
    var chevSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevSvg.setAttribute('viewBox', '0 0 24 24');
    chevSvg.setAttribute('fill', 'none');
    chevSvg.setAttribute('stroke', 'currentColor');
    chevSvg.setAttribute('stroke-width', '2');
    chevSvg.setAttribute('stroke-linecap', 'round');
    chevSvg.setAttribute('stroke-linejoin', 'round');
    chevSvg.setAttribute('class', 'section-chev');
    if (!isOpen) chevSvg.style.transform = 'rotate(-90deg)';
    var poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    poly.setAttribute('points', '6 9 12 15 18 9');
    chevSvg.appendChild(poly);
    var nameWrap = el('span', 'ds-section-name');
    var dot = el('span', 'ds-status-dot ds-status-ok');
    dot.title = 'connected';
    nameWrap.appendChild(dot);
    nameWrap.appendChild(document.createTextNode(group.name));
    toggle.appendChild(nameWrap);
    toggle.appendChild(chevSvg);

    var tableList = el('div', 'ds-tables');
    tableList.style.display = isOpen ? '' : 'none';

    toggle.addEventListener('click', function() {
      var open = tableList.style.display === 'none';
      dsOpen[dsId] = open;
      tableList.style.display = open ? '' : 'none';
      chevSvg.style.transform = open ? '' : 'rotate(-90deg)';
    });

    sec.appendChild(toggle);
    sec.appendChild(tableList);

    group.tables.forEach(function(tbl) {
    var isOpen = !!tablesOpen[tbl.name];

    var item = el('div', 'tbl-item');

    // ── Header row ────────────────────────────────────────────────────────
    var head = el('div', 'tbl-head');
    var chev = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chev.setAttribute('viewBox', '0 0 24 24');
    chev.setAttribute('fill', 'none');
    chev.setAttribute('stroke', 'currentColor');
    chev.setAttribute('stroke-width', '2');
    chev.setAttribute('stroke-linecap', 'round');
    chev.setAttribute('stroke-linejoin', 'round');
    chev.setAttribute('class', 'tbl-chev' + (isOpen ? ' open' : ''));
    var poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    poly.setAttribute('points', '9 18 15 12 9 6');
    chev.appendChild(poly);

    var nameSpan = el('span', 'tbl-name', tbl.name);
    if (tbl.can_write) nameSpan.title = 'read / write';
    else               nameSpan.title = 'read only';

    head.appendChild(chev);
    head.appendChild(nameSpan);
    item.appendChild(head);

    // ── Detail panel (schema + actions) ───────────────────────────────────
    var detail = el('div', 'tbl-detail');
    detail.style.display = isOpen ? '' : 'none';

    // Column list
    var colList = el('div', 'tbl-cols');
    (tbl.columns || []).forEach(function(col) {
      var row = el('div', 'tbl-col');
      var nm  = el('span', 'tbl-col-name', col.name);
      var ty  = el('span', 'tbl-col-type', col.type);
      var badges = el('span', 'tbl-col-badges');
      if (col.pk)       badges.appendChild(el('span', 'tbl-badge pk',  'PK'));
      if (!col.nullable && !col.pk) badges.appendChild(el('span', 'tbl-badge nn', 'NN'));
      row.appendChild(nm);
      row.appendChild(ty);
      row.appendChild(badges);
      colList.appendChild(row);
    });
    detail.appendChild(colList);

    // Action pills
    var pills = el('div', 'tbl-actions');
    ACTIONS.forEach(function(action) {
      if (action.write && !tbl.can_write) return;
      var btn = el('button', 'tbl-action-btn', action.label);
      btn.addEventListener('click', function(e) {
        e.stopPropagation();
        insertTemplate(action.tpl(tbl.name), action.send);
      });
      pills.appendChild(btn);
    });
    detail.appendChild(pills);

    item.appendChild(detail);

    // Toggle on header click
    head.addEventListener('click', function() {
      var open = detail.style.display === 'none';
      tablesOpen[tbl.name] = open;
      detail.style.display = open ? '' : 'none';
      chev.classList.toggle('open', open);
    });

      tableList.appendChild(item);
    });
  });
}

function insertTemplate(text, autoSend) {
  input.value = text;
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 160) + 'px';
  input.focus();
  // Place cursor at end
  input.selectionStart = input.selectionEnd = text.length;
  if (autoSend) sendMessage();
}

// ── Admin panel ───────────────────────────────────────────────────────────────

var adminModal = document.getElementById('admin-modal');

document.getElementById('admin-btn').addEventListener('click', openAdminPanel);
document.getElementById('admin-close').addEventListener('click', function() { adminModal.style.display = 'none'; });
adminModal.addEventListener('click', function(e) { if (e.target === adminModal) adminModal.style.display = 'none'; });

function openAdminPanel() {
  adminModal.style.display = 'flex';
  loadAdminUsers();
}

function loadAdminUsers() {
  fetch(apiUrl('/admin/users'))
    .then(function(r) { return r.json(); })
    .then(function(data) { renderAdminUsers(data.users || []); })
    .catch(function() {});
}

function renderAdminUsers(users) {
  var list = document.getElementById('admin-users-list');
  if (!users.length) {
    list.innerHTML = '<div class="admin-empty">No users yet.</div>';
    return;
  }
  var table = el('table', 'admin-table');
  var thead = el('thead');
  var hrow  = el('tr');
  ['Username', 'Role', 'Write', ''].forEach(function(h) { hrow.appendChild(el('th', null, h)); });
  thead.appendChild(hrow);
  table.appendChild(thead);
  var tbody = el('tbody');
  users.forEach(function(u) {
    var tr = el('tr');
    tr.appendChild(el('td', null, u.username));
    var roleTd = el('td');
    roleTd.appendChild(el('span', 'admin-role admin-role-' + u.role, u.role));
    tr.appendChild(roleTd);
    var writeTd = el('td', 'admin-write-td');
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!u.can_write;
    cb.addEventListener('change', function() { setUserCanWrite(u.id, cb.checked); });
    writeTd.appendChild(cb);
    tr.appendChild(writeTd);
    var td  = el('td', 'admin-actions');
    var del = el('button', 'admin-del-btn', 'Delete');
    del.addEventListener('click', function() { deleteAdminUser(u.id, u.username); });
    td.appendChild(del);
    tr.appendChild(td);
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  list.innerHTML = '';
  list.appendChild(table);
}

function setUserCanWrite(id, canWrite) {
  fetch(apiUrl('/admin/users/write'), {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({id: id, can_write: canWrite})
  }).catch(function() {});
}

document.getElementById('add-user-btn').addEventListener('click', function() {
  var username = document.getElementById('new-username').value.trim();
  var password = document.getElementById('new-password').value;
  var role     = document.getElementById('new-role').value;
  var err      = document.getElementById('admin-user-err');
  err.style.display = 'none';
  if (!username || !password) {
    err.textContent = 'Username and password are required.';
    err.style.display = '';
    return;
  }
  fetch(apiUrl('/admin/users'), {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({username: username, password: password, role: role, can_write: document.getElementById('new-can-write').checked})
  })
  .then(function(r) { return r.json(); })
  .then(function(data) {
    if (data.error) {
      err.textContent = data.error;
      err.style.display = '';
    } else {
      document.getElementById('new-username').value = '';
      document.getElementById('new-password').value = '';
      loadAdminUsers();
    }
  })
  .catch(function() { err.textContent = 'Request failed.'; err.style.display = ''; });
});

function deleteAdminUser(id, username) {
  if (!confirm('Delete user "' + username + '"?')) return;
  fetch(apiUrl('/admin/users/delete'), {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({id: id})
  })
  .then(function(r) { return r.json(); })
  .then(function(data) { if (data.ok) loadAdminUsers(); })
  .catch(function() {});
}

// ── Init ──────────────────────────────────────────────────────────────────────

checkAuth();
