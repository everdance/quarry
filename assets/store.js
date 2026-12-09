// Reactive store + all API methods
// Exposed on window.AppStore
(function () {
  'use strict';
  var reactive = Vue.reactive;

  var store = reactive({
    // ── Auth ────────────────────────────────────────────────────────────────
    authenticated: false,
    authUser: '',
    authRole: '',
    version: '',

    // ── Sessions ─────────────────────────────────────────────────────────────
    sessionList: [],
    currentSession: null,

    // ── UI layout ─────────────────────────────────────────────────────────────
    sidebarCollapsed: false,
    datasourcesOpen: false,
    usersOpen: false,
    auditOpen: false,
    passwordOpen: false,

    // ── Table finder: per source, table count, schemas, first few names ─────
    catalog: [],
    dsErrors: [],
    tableListLoading: true,
    dsStatusCache: {}, // { [dsId]: bool }

    // ── Chat ──────────────────────────────────────────────────────────────────
    messages: [],          // [{ role, text, steps, fileRef, result }]
    activeMessageIndex: null,
    historyLoading: false,
    busy: false,
    stopSent: false,
    backendOnline: null,   // null = not yet checked; true = ok; false = unreachable

    // ── Streaming (ephemeral per-turn) ────────────────────────────────────────
    streamPhase: 'idle',   // 'idle' | 'status' | 'agent' | 'error'
    streamStatus: '',
    streamAgentText: '',

    // ── Data pane ─────────────────────────────────────────────────────────────
    dataPane: {
      visible: false,
      sql: '',
      sqlType: 'select',  // 'select' | 'dml'
      datasource: '',     // datasource id of the current result
      type: null,
      columns: [],
      rows: [],
      rowCount: 0,
      truncated: false,
      fileRef: null,
      errorMessage: '',
      viewMode: 'table',  // 'table' | 'chart'
      chartType: 'bar',   // 'bar' | 'line' | 'pie'
      xCol: '',
      numericCols: [],    // all numeric columns in the result (Y axis candidates)
      yCols: [],
      hasChart: false,    // true when the result has at least one numeric column
      sortCol: '',        // column name currently sorted, '' = unsorted
      sortDir: 'asc',     // 'asc' | 'desc'
      resultIndex: 0,     // which result is active when msg has multiple results
      // Direct query edit mode
      editMode: false,
      editSql: '',
      editDatasource: '',
      directLoading: false,
      directError: '',
    },

    // ── Saved queries ─────────────────────────────────────────────────────────
    savedQueries: [],   // [{ id, name, datasource, sql, created_at }]

    // ── Developer ─────────────────────────────────────────────────────────────
    showCodeTrace: false,

    // ── Composer ──────────────────────────────────────────────────────────────
    inputText: '',
    queuedMessage: '',  // typed while busy; auto-sent on turnFinish
  });

  // ── Helpers ──────────────────────────────────────────────────────────────────

  // Wrapper around fetch that auto-logs out on 401. Used for all API calls
  // except /api/login itself (which legitimately returns 401 for bad creds).
  function apiFetch(url, opts) {
    return fetch(url, opts).then(function (r) {
      if (r.status === 401) { doLogout(); throw new Error('401'); }
      return r;
    });
  }

  function normalizeRow(row) {
    var steps = row.steps || [];
    var fileRef = null;
    for (var i = 0; i < steps.length; i++) {
      if (steps[i].fileRef) { fileRef = steps[i].fileRef; break; }
    }
    // Collect ALL results in order so multi-query turns can be navigated.
    // Only include steps with a structured result field — skip steps whose
    // output merely parses into an error string.
    var results = [];
    for (var j = 0; j < steps.length; j++) {
      var r = steps[j].result;
      if (r) results.push(r);
    }
    var result = results.length > 0 ? results[results.length - 1] : null;
    var datasources = [];
    for (var k = 0; k < steps.length; k++) {
      var ds = steps[k].result && steps[k].result.datasource;
      if (ds && datasources.indexOf(ds) < 0) datasources.push(ds);
    }
    return { role: row.role, text: row.text || '', steps: steps, fileRef: fileRef, result: result, results: results, datasources: datasources, duration: row.duration || null };
  }

  // ── Auth ──────────────────────────────────────────────────────────────────────

  function checkAuth() {
    apiFetch('/api/auth', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        store.version = data.version || '';
        if (data.authenticated) {
          store.authUser = data.username || '';
          store.authRole = data.role || '';
          store.authenticated = true;
          loadTableList();
          loadSessions();
          loadSavedQueries();
          startDsHeartbeat();
          routeFromUrl();
        } else {
          store.authenticated = false;
        }
      })
      .catch(function () { store.authenticated = false; });
  }

  function login(username, password) {
    return fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username: username, password: password })
    })
      .then(function (r) {
        if (!r.ok && r.status >= 500) throw new Error('Server error (' + r.status + ')');
        return r.json();
      })
      .then(function (data) {
        if (data.ok) {
          store.authUser = data.username || username;
          store.authRole = data.role || '';
          store.authenticated = true;
          loadTableList();
          loadSessions();
          loadSavedQueries();
          startDsHeartbeat();
          routeFromUrl();
          return { ok: true };
        }
        return { ok: false, error: data.error || 'Invalid credentials' };
      });
  }

  function doLogout() {
    detachTurn();
    store.authUser = '';
    store.authRole = '';
    store.authenticated = false;
    store.sessionList = [];
    store.currentSession = null;
    store.messages = [];
    store.savedQueries = [];
    store.busy = false;
    store.streamPhase = 'idle';
    store.queuedMessage = '';
    store.backendOnline = null;
    stopDsHeartbeat();
    clearDataPane();
  }

  function logout() {
    fetch('/api/logout', { method: 'POST', credentials: 'same-origin' }).catch(function () {});
    doLogout();
  }

  // ── Sessions ──────────────────────────────────────────────────────────────────

  function loadSessions() {
    apiFetch('/api/sessions', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        store.sessionList = data.sessions || [];
        if (store.currentSession) patchSessionDatasources(store.currentSession);
      })
      .catch(function () {});
  }

  // Derive unique datasource IDs from the currently loaded messages and patch
  // the matching session entry in sessionList so chips reflect actual queries.
  function patchSessionDatasources(sessionId) {
    var ids = [];
    store.messages.forEach(function (msg) {
      (msg.datasources || []).forEach(function (id) {
        if (ids.indexOf(id) < 0) ids.push(id);
      });
    });
    var entry = store.sessionList.find(function (s) { return s.id === sessionId; });
    if (entry) entry.datasources = ids;
  }

  // Stop following the current turn (its poll and stream state) when the
  // view leaves its chat. The turn keeps running on the server; opening
  // the chat again reconnects to it (loadHistory).
  function detachTurn() {
    pollGen++;
    store.busy = false;
    store.stopSent = false;
    store.streamPhase = 'idle';
    store.streamAgentText = '';
    store.queuedMessage = '';
    turnTextBuf = '';
  }

  function openSession(id) {
    history.pushState({}, '', '/c/' + id);
    detachTurn();
    store.currentSession = id;
    loadHistory(id);
  }

  function deleteSession(id) {
    apiFetch('/api/session', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ session: id })
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.ok) {
          if (id === store.currentSession) newChat();
          loadSessions();
        }
      })
      .catch(function () {});
  }

  function newChat() {
    detachTurn();
    store.currentSession = null;
    store.messages = [];
    store.streamPhase = 'idle';
    // A pending history load for the old chat returns without touching the
    // store, so clear its spinner here.
    store.historyLoading = false;
    history.pushState({}, '', '/');
    clearDataPane();
  }

  function routeFromUrl() {
    var m = /\/c\/([^/?]+)/.exec(location.pathname);
    if (m) {
      store.currentSession = m[1];
      loadHistory(store.currentSession);
    }
  }

  // ── History ───────────────────────────────────────────────────────────────────

  function loadHistory(id) {
    store.messages = [];
    store.streamPhase = 'idle';
    store.historyLoading = true;

    apiFetch('/api/history?session=' + encodeURIComponent(id), { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        // Another chat was opened while this one loaded.
        if (store.currentSession !== id) return;
        store.historyLoading = false;
        store.messages = (data.messages || []).map(normalizeRow);
        store.activeMessageIndex = null;
        clearDataPane();
        patchSessionDatasources(id);
        // Reconnect to an in-progress turn if the session is still active
        if (data.state && data.state.active && !store.busy) {
          store.busy = true;
          store.streamPhase = 'status';
          store.streamStatus = 'thinking\u2026';
          store.streamAgentText = '';
          turnTextBuf = '';
          turnRafPending = false;
          pollTurn(id, 0, pollGen);
        }
      })
      .catch(function () { if (store.currentSession === id) store.historyLoading = false; });
  }

  // ── Turn event streaming (poll-based) ────────────────────────────────────────

  // Per-turn text buffer for RAF-batched streaming output (reset each turn).
  var turnTextBuf = '';
  var turnRafPending = false;
  // Bumped when the view leaves a chat: a poll from an older generation
  // stops instead of writing another chat's events into this one.
  var pollGen = 0;

  function flushTurnText() {
    store.streamAgentText += turnTextBuf;
    turnTextBuf = '';
    turnRafPending = false;
  }

  // Handle one event from the /api/events poll stream.
  // TurnView.rows always starts with the user row; we skip it here because
  // the user message is already in store.messages (placeholder or history).
  function handleStreamEvent(ev) {
    if (ev.type === 'status') {
      store.streamPhase = 'status';
      store.streamStatus = ev.label || '';
      return;
    }
    if (ev.type === 'assistant-chunk') {
      store.streamPhase = 'agent';
      turnTextBuf += ev.text || '';
      if (!turnRafPending) { turnRafPending = true; requestAnimationFrame(flushTurnText); }
      return;
    }
    if (ev.type === 'tool') {
      store.streamStatus = ev.summary || ev.name || '';
      return;
    }
    if (ev.type === 'turnFinish') {
      if (turnTextBuf) { store.streamAgentText += turnTextBuf; turnTextBuf = ''; }
      store.streamPhase = 'idle';
      var allRows = (ev.rows || []).map(normalizeRow);
      // Skip the leading user row — it is already present in store.messages
      var agentRows = (allRows.length > 0 && allRows[0].role === 'user') ? allRows.slice(1) : allRows;
      if (ev.durationMs != null) {
        for (var d = agentRows.length - 1; d >= 0; d--) {
          if (agentRows[d].role === 'agent') { agentRows[d].duration = ev.durationMs; break; }
        }
      }
      var baseIndex = store.messages.length;
      agentRows.forEach(function (row) { store.messages.push(row); });
      for (var i = agentRows.length - 1; i >= 0; i--) {
        if (agentRows[i].role === 'agent' && agentRows[i].result) {
          store.activeMessageIndex = baseIndex + i;
          store.dataPane.resultIndex = (agentRows[i].results || []).length - 1;
          renderDataPaneResult(agentRows[i].result);
          break;
        }
      }
      loadSessions();
      endTurn(true);
      return;
    }
    if (ev.type === 'interrupted' || ev.type === 'failed') {
      store.streamStatus = ev.type === 'interrupted' ? 'Cancelled.' : (ev.detail || 'Failed.');
      store.streamPhase = 'error';
      store.queuedMessage = '';
      endTurn();
      return;
    }
    if (ev.type === 'error') {
      store.streamStatus = ev.detail || 'Error';
      store.streamPhase = 'error';
      store.queuedMessage = '';
      endTurn();
      return;
    }
  }

  // Poll /api/events until the turn ends (active = false) or a terminal event fires.
  function pollTurn(sessionId, cursor, gen) {
    if (gen !== pollGen) return;
    apiFetch('/api/events?session=' + encodeURIComponent(sessionId) + '&seen=' + cursor, {
      credentials: 'same-origin'
    })
      .then(function (r) {
        if (gen !== pollGen) return null;
        if (!r.ok) {
          store.streamStatus = 'Server error (' + r.status + ')';
          store.streamPhase = 'error';
          endTurn();
          return null;
        }
        return r.json();
      })
      .then(function (data) {
        if (!data || gen !== pollGen) return;
        (data.events || []).forEach(handleStreamEvent);
        // Continue polling only while turn is active AND no terminal event ended it
        if (data.active && store.busy) {
          setTimeout(function () { pollTurn(sessionId, data.next || cursor, gen); }, 2000);
        }
      })
      .catch(function () {
        if (gen !== pollGen) return;
        store.streamStatus = 'Connection error';
        store.streamPhase = 'error';
        endTurn();
      });
  }

  // ── Send / stream ─────────────────────────────────────────────────────────────

  function sendMessage() {
    var text = store.inputText.trim();
    if (!text || store.busy) return;
    store.inputText = '';
    store.busy = true;
    store.stopSent = false;
    store.streamPhase = 'status';
    store.streamStatus = 'thinking\u2026';
    store.streamAgentText = '';
    turnTextBuf = '';
    turnRafPending = false;

    store.messages.push({ role: 'user', text: text, steps: [] });
    var gen = pollGen;

    apiFetch('/api/message', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ text: text, session: store.currentSession || '' })
    })
      .then(function (r) {
        if (gen !== pollGen) return null;
        if (!r.ok) {
          store.streamStatus = r.status === 429
            ? 'Too many requests. Wait a moment and try again.'
            : 'Server error (' + r.status + ')';
          store.streamPhase = 'error';
          endTurn();
          return null;
        }
        return r.json();
      })
      .then(function (data) {
        if (!data || gen !== pollGen) return;
        if (data.error) {
          store.streamStatus = data.error;
          store.streamPhase = 'error';
          endTurn();
          return;
        }
        var sid = data.session || store.currentSession;
        if (data.session && data.session !== store.currentSession) {
          store.currentSession = data.session;
          history.pushState({}, '', '/c/' + data.session);
        }
        pollTurn(sid, 0, gen);
      })
      .catch(function () {
        if (gen !== pollGen) return;
        store.streamStatus = 'Connection error';
        store.streamPhase = 'error';
        endTurn();
      });
  }

  function cancelTurn() {
    if (store.stopSent || !store.currentSession) return;
    store.stopSent = true;
    apiFetch('/api/stop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ session: store.currentSession })
    }).catch(function () {});
  }

  function endTurn(autoSend) {
    store.busy = false;
    if (autoSend && store.queuedMessage) {
      var queued = store.queuedMessage;
      store.queuedMessage = '';
      store.inputText = queued;
      sendMessage();
    }
  }

  // ── Data pane ─────────────────────────────────────────────────────────────────

  // A whole number-like value: 12, "3.5", "-1e3". Not "2024-01-05" or
  // "12 apples", which parseFloat would read as 2024 and 12.
  function isNumber(v) {
    if (typeof v === 'number') return isFinite(v);
    if (typeof v !== 'string' || v.trim() === '') return false;
    return isFinite(Number(v));
  }

  function isNumericCol(rows, idx) {
    if (!rows.length) return false;
    return rows.every(function (r) { return isNumber(r[idx]); });
  }

  function guessXCol(columns, rows) {
    for (var i = 0; i < columns.length; i++) {
      if (!isNumericCol(rows, i)) return columns[i];
    }
    return columns[0] || '';
  }


  function renderDataPaneResult(result) {
    var dp = store.dataPane;

    // Reset edit state and show the pane whenever a result is rendered
    dp.visible = true;
    dp.editMode = false;
    dp.editSql = '';
    dp.editDatasource = '';
    dp.directLoading = false;
    dp.directError = '';

    if (result.sql) {
      var isDml = /^\s*(insert|update|delete)\b/i.test(result.sql.trim());
      dp.sql = result.sql.trim();
      dp.sqlType = isDml ? 'dml' : 'select';
    }
    dp.datasource = result.datasource || '';

    var columns = result.columns || [];
    var rows = result.rows || [];
    var count = result.rowCount != null ? result.rowCount : rows.length;

    dp.type = result.type;
    dp.columns = columns;
    dp.rows = rows;
    dp.rowCount = count;
    dp.truncated = !!result.truncated;
    dp.fileRef = result.fileRef || null;
    dp.errorMessage = result.message || '';

    if (result.type === 'error' || (columns.length === 0 && rows.length === 0)) {
      dp.viewMode = 'table';
      dp.sortCol = '';
      dp.sortDir = 'asc';
      return;
    }

    var xCol = guessXCol(columns, rows);
    var numericYs = columns.filter(function (c, i) { return c !== xCol && isNumericCol(rows, i); });
    dp.xCol = xCol;
    dp.hasChart = numericYs.length > 0;
    dp.numericCols = numericYs;
    dp.yCols = numericYs.length > 0 ? [numericYs[0]] : [];
    dp.viewMode = 'table';
    dp.chartType = 'bar';
    dp.sortCol = '';
    dp.sortDir = 'asc';
  }

  function selectMessage(index) {
    if (index === store.activeMessageIndex && store.dataPane.visible) return;
    var msg = store.messages[index];
    if (!msg || !msg.result) return;
    store.activeMessageIndex = index;
    store.dataPane.resultIndex = Math.max(0, (msg.results || []).length - 1);
    renderDataPaneResult(msg.result);
    store.dataPane.visible = true;
  }

  function navigateResult(delta) {
    var msg = store.messages[store.activeMessageIndex];
    if (!msg || !msg.results || msg.results.length <= 1) return;
    var next = store.dataPane.resultIndex + delta;
    if (next < 0 || next >= msg.results.length) return;
    store.dataPane.resultIndex = next;
    renderDataPaneResult(msg.results[next]);
  }

  function clearDataPane() {
    store.activeMessageIndex = null;
    var dp = store.dataPane;
    dp.visible = false;
    dp.sql = '';
    dp.sqlType = 'select';
    dp.datasource = '';
    dp.type = null;
    dp.columns = [];
    dp.rows = [];
    dp.rowCount = 0;
    dp.truncated = false;
    dp.fileRef = null;
    dp.errorMessage = '';
    dp.viewMode = 'table';
    dp.chartType = 'bar';
    dp.sortCol = '';
    dp.sortDir = 'asc';
    dp.xCol = '';
    dp.numericCols = [];
    dp.yCols = [];
    dp.hasChart = false;
    dp.resultIndex = 0;
    dp.editMode = false;
    dp.editSql = '';
    dp.editDatasource = '';
    dp.directLoading = false;
    dp.directError = '';
  }

  function runDirectQuery(dsId, sql) {
    store.activeMessageIndex = null;
    var dp = store.dataPane;
    dp.directLoading = true;
    dp.directError = '';
    apiFetch('/api/query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ datasource: dsId, sql: sql })
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        dp.directLoading = false;
        if (data.error) {
          if (dp.editMode) { dp.directError = data.error; }
          else { renderDataPaneResult({ type: 'error', message: data.error, sql: sql, datasource: dsId }); }
          return;
        }
        if (data.type === 'error') {
          if (dp.editMode) { dp.directError = data.message || 'Query error'; }
          else { renderDataPaneResult({ type: 'error', message: data.message || 'Query error', sql: data.sql || sql, datasource: dsId }); }
          return;
        }
        renderDataPaneResult(data);
      })
      .catch(function () {
        dp.directLoading = false;
        if (dp.editMode) { dp.directError = 'Connection error'; }
        else { renderDataPaneResult({ type: 'error', message: 'Connection error', sql: sql, datasource: dsId }); }
      });
  }

  // ── Table explorer ────────────────────────────────────────────────────────────

  var TABLE_ACTIONS = [
    { id: 'filter', label: 'Query', tpl: function (t) { return 'Find rows in ' + t + ' where '; }, send: false },
    { id: 'count',  label: 'Count', tpl: function (t) { return 'How many rows are in ' + t + '?'; }, send: true }
  ];

  // Only the first load shows the loading state: the finder is hidden while
  // it's set, so a reload (a resync, a status change) would reset its view.
  function loadTableList() {
    if (!store.catalog.length) store.tableListLoading = true;
    apiFetch('/api/tables', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        store.catalog = (data.datasources || []).map(function (ds) {
          return {
            id: ds.id, name: ds.name, kind: ds.kind || '',
            table_count: ds.table_count || 0, tables: ds.tables || [], namespaces: ds.namespaces || []
          };
        });
        store.tableListLoading = false;
      })
      .catch(function () { store.tableListLoading = false; });
  }

  // The table finder's lookups (/api/tables/*). Each resolves to the JSON
  // body; failures resolve to { error } so the finder can show them.
  function catalogGet(url) {
    return apiFetch(url, { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .catch(function () { return { error: 'Request failed.' }; });
  }

  function catalogSearch(q) {
    return catalogGet('/api/tables/search?q=' + encodeURIComponent(q));
  }

  function catalogList(dsId, ns, offset) {
    return catalogGet('/api/tables/list?ds=' + encodeURIComponent(dsId) +
                      '&namespace=' + encodeURIComponent(ns || '') + '&offset=' + (offset || 0));
  }

  function catalogDescribe(dsId, name) {
    return catalogGet('/api/tables/describe?ds=' + encodeURIComponent(dsId) + '&name=' + encodeURIComponent(name));
  }

  // Reload one schema from the database (ns '' = the whole source, admins
  // only), then the overview's counts. Resolves to { ok, tables } or { error }.
  function catalogResync(dsId, ns) {
    return apiFetch('/api/tables/resync', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ds: dsId, namespace: ns || '' })
    })
      .then(function (r) {
        if (r.status === 429) return { error: 'Too many requests. Try again in a moment.' };
        return r.json();
      })
      .then(function (data) { if (data.ok) loadTableList(); return data; })
      .catch(function () { return { error: 'Request failed.' }; });
  }

  function checkDsStatus() {
    apiFetch('/api/datasources/status', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        var wasOffline = store.backendOnline === false;
        store.backendOnline = true;
        var changed = false;
        var errors = [];
        (data.datasources || []).forEach(function (ds) {
          var prev = store.dsStatusCache[ds.id];
          if (prev !== undefined && prev !== ds.available) changed = true;
          store.dsStatusCache[ds.id] = ds.available;
          if (!ds.available) errors.push(ds);
        });
        store.dsErrors = errors;
        if (changed || wasOffline) loadTableList();
      })
      .catch(function () {
        // Only flip to offline if we had a confirmed online state before.
        // A null state means the first check hasn't succeeded yet — don't
        // show the banner just because the initial call had a transient failure.
        if (store.backendOnline === true) store.backendOnline = false;
      });
  }

  var dsHeartbeatInterval = null;
  var networkListeners = false;

  function startDsHeartbeat() {
    if (dsHeartbeatInterval) return;
    checkDsStatus();
    dsHeartbeatInterval = setInterval(checkDsStatus, 20000);
    // Instant offline detection via browser network events (added once:
    // a sign-out and sign-in restarts the heartbeat, not the listeners).
    if (networkListeners) return;
    networkListeners = true;
    window.addEventListener('offline', function () { if (store.authenticated) store.backendOnline = false; });
    window.addEventListener('online', function () { if (dsHeartbeatInterval) checkDsStatus(); });
  }

  function stopDsHeartbeat() {
    if (dsHeartbeatInterval) { clearInterval(dsHeartbeatInterval); dsHeartbeatInterval = null; }
  }

  function insertTemplate(text, autoSend) {
    store.inputText = text;
    if (autoSend) sendMessage();
  }

  // ── Admin ─────────────────────────────────────────────────────────────────────

  function loadAuditLog(params) {
    var qs = [];
    if (params.userId) qs.push('user_id=' + encodeURIComponent(params.userId));
    if (params.sessionId) qs.push('session_id=' + encodeURIComponent(params.sessionId));
    if (params.datasource) qs.push('datasource=' + encodeURIComponent(params.datasource));
    if (params.success !== '') qs.push('success=' + encodeURIComponent(params.success));
    if (params.limit) qs.push('limit=' + encodeURIComponent(params.limit));
    var path = '/admin/audit' + (qs.length ? '?' + qs.join('&') : '');
    return apiFetch(path, { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) { return data.entries || []; })
      .catch(function () { return []; });
  }

  function loadAdminUsers() {
    return apiFetch('/admin/users', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) { return data.users || []; })
      .catch(function () { return []; });
  }

  function setUserRole(id, role) {
    return apiFetch('/admin/users/role', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ id: id, role: role })
    }).then(function (r) { return r.json(); });
  }

  function addUser(username, password, role) {
    return apiFetch('/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username: username, password: password, role: role })
    }).then(function (r) { return r.json(); });
  }

  // Change your own password (other sessions are signed out).
  function changePassword(current, password) {
    return apiFetch('/api/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ current: current, password: password })
    }).then(function (r) { return r.json(); });
  }

  // Admin: set a user's password (they are signed out everywhere).
  function resetUserPassword(id, password) {
    return apiFetch('/admin/users/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ id: id, password: password })
    }).then(function (r) { return r.json(); });
  }

  function deleteAdminUser(id) {
    return apiFetch('/admin/users/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ id: id })
    }).then(function (r) { return r.json(); });
  }

  // One user's grant on one source: access 'none' | 'full' | 'limited',
  // scope = patterns for limited, canWrite = may mutate.
  function setUserAccess(id, dsId, access, scope, canWrite) {
    return apiFetch('/admin/users/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ id: id, ds_id: dsId, access: access, scope: scope, can_write: canWrite })
    }).then(function (r) { return r.json(); });
  }

  function loadAdminDatasources() {
    return apiFetch('/admin/datasources', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) { return data.datasources || []; })
      .catch(function () { return []; });
  }

  // Raw per-source status: [{ id, available, checking, error, last_checked }].
  function loadDsStatus() {
    return apiFetch('/api/datasources/status', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) { return data.datasources || []; })
      .catch(function () { return []; });
  }

  function saveAdminDatasource(ds) {
    return apiFetch('/admin/datasources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(ds)
    }).then(function (r) { return r.json(); });
  }

  function deleteAdminDatasource(id) {
    return apiFetch('/admin/datasources/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ id: id })
    }).then(function (r) { return r.json(); });
  }

  // Check one datasource on demand. Resolves to { ok, error }; refreshes the
  // cached status and table list so the chips and sidebar update right away.
  function testAdminDatasource(id) {
    return apiFetch('/admin/datasources/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ id: id })
    }).then(function (r) { return r.json(); })
      .then(function (data) {
        checkDsStatus();
        if (data.ok) loadTableList();
        return data;
      });
  }

  // ── Display helpers ───────────────────────────────────────────────────────────

  var DS_DISPLAY_NAMES = { '__uploads__': 'Uploads' };

  function dsDisplayName(dsId) {
    if (DS_DISPLAY_NAMES[dsId]) return DS_DISPLAY_NAMES[dsId];
    var entry = store.catalog.find(function (ds) { return ds.id === dsId; });
    if (entry && entry.name) return entry.name;
    var errEntry = store.dsErrors.find(function (ds) { return ds.id === dsId; });
    if (errEntry && errEntry.name) return errEntry.name;
    return dsId;
  }

  function apiFileUrl(session, fileRef) {
    return '/api/file?session=' + encodeURIComponent(session) + '&name=' + encodeURIComponent(fileRef);
  }

  // ── Saved queries ─────────────────────────────────────────────────────────────

  function loadSavedQueries() {
    apiFetch('/api/saved-queries', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (data) { store.savedQueries = data.queries || []; })
      .catch(function () {});
  }

  function saveQuery(name, datasource, sql) {
    return apiFetch('/api/saved-queries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ name: name, datasource: datasource, sql: sql })
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.id) store.savedQueries.unshift(data);
        return data;
      });
  }

  function deleteSavedQuery(id) {
    store.savedQueries = store.savedQueries.filter(function (q) { return q.id !== id; });
    apiFetch('/api/saved-query', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ id: id })
    }).catch(function () { loadSavedQueries(); }); // re-sync on failure
  }

  function uploadFile(file) {
    var fd = new FormData();
    fd.append('file', file);
    // Session ID goes in the query string so the server knows the destination
    // directory before harpe starts writing the uploaded file.
    var url = store.currentSession
      ? '/api/upload?session=' + encodeURIComponent(store.currentSession)
      : '/api/upload';
    return apiFetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      body: fd
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.ok && data.session && data.session !== store.currentSession) {
          store.currentSession = data.session;
          history.pushState({}, '', '/c/' + data.session);
        }
        return data;
      });
  }

  // ── Export ────────────────────────────────────────────────────────────────────

  window.AppStore = {
    store: store,
    TABLE_ACTIONS: TABLE_ACTIONS,
    checkAuth: checkAuth,
    retryBackend: checkDsStatus,
    login: login,
    logout: logout,
    loadSessions: loadSessions,
    openSession: openSession,
    deleteSession: deleteSession,
    newChat: newChat,
    sendMessage: sendMessage,
    cancelTurn: cancelTurn,
    loadTableList: loadTableList,
    catalogSearch: catalogSearch,
    catalogList: catalogList,
    catalogDescribe: catalogDescribe,
    catalogResync: catalogResync,
    startDsHeartbeat: startDsHeartbeat,
    stopDsHeartbeat: stopDsHeartbeat,
    insertTemplate: insertTemplate,
    loadAdminUsers: loadAdminUsers,
    loadAuditLog: loadAuditLog,
    setUserRole: setUserRole,
    addUser: addUser,
    changePassword: changePassword,
    resetUserPassword: resetUserPassword,
    deleteAdminUser: deleteAdminUser,
    setUserAccess: setUserAccess,
    loadAdminDatasources: loadAdminDatasources,
    saveAdminDatasource: saveAdminDatasource,
    loadDsStatus: loadDsStatus,
    checkDsStatus: checkDsStatus,
    deleteAdminDatasource: deleteAdminDatasource,
    testAdminDatasource: testAdminDatasource,
    clearDataPane: clearDataPane,
    navigateResult: navigateResult,
    selectMessage: selectMessage,
    runDirectQuery: runDirectQuery,
    dsDisplayName: dsDisplayName,
    isNumber: isNumber,
    apiFileUrl: apiFileUrl,
    uploadFile: uploadFile,
    loadSavedQueries: loadSavedQueries,
    saveQuery: saveQuery,
    deleteSavedQuery: deleteSavedQuery,
  };
})();
