// DataPane — SQL inspector + table/chart result view
window.AppComponents = window.AppComponents || {};
window.AppComponents.DataPane = {
  components: { 'chart-view': window.AppComponents.ChartView },
  setup: function () {
    var ref = Vue.ref;
    var watch = Vue.watch;
    var computed = Vue.computed;
    var nextTick = Vue.nextTick;

    var store = AppStore.store;
    var dp = store.dataPane;

    var sqlInspectorEl = ref(null);
    var editTextareaEl = ref(null);
    var saveNameEl = ref(null);
    var saveMode = ref(false);
    var saveName = ref('');
    var saveFlash = ref(false);
    var copyFlash = ref(false);

    function calcDefaultWidth() {
      return Math.min(800, Math.max(360, Math.round(window.innerWidth * 0.38)));
    }
    var dpWidth = ref(calcDefaultWidth());
    var userAdjustedWidth = false;

    function onWindowResize() {
      if (!userAdjustedWidth) dpWidth.value = calcDefaultWidth();
    }
    window.addEventListener('resize', onWindowResize);

    function startResize(e) {
      var startX = e.clientX;
      var startWidth = dpWidth.value;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      function onMove(e) {
        var delta = startX - e.clientX;
        dpWidth.value = Math.min(800, Math.max(240, startWidth + delta));
      }
      function onUp() {
        userAdjustedWidth = true;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      }
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    }

    // Open the SQL inspector whenever new SQL arrives
    watch(function () { return dp.sql; }, function (sql) {
      if (sql) nextTick(function () {
        if (sqlInspectorEl.value) sqlInspectorEl.value.open = true;
      });
    });

    function enterEditMode() {
      dp.editSql = dp.sql;
      dp.editDatasource = dp.datasource;
      dp.editMode = true;
      dp.directError = '';
      nextTick(function () { if (editTextareaEl.value) editTextareaEl.value.focus(); });
    }

    function cancelEditMode() {
      dp.editMode = false;
      dp.directError = '';
    }

    function enterSaveMode() {
      // Derive a default name: first table from SQL or truncated SQL
      var sql = dp.sql || '';
      var m = sql.match(/\bfrom\s+(\w+)/i);
      saveName.value = m ? m[1] : sql.replace(/\s+/g, ' ').substring(0, 40).trim();
      saveMode.value = true;
      Vue.nextTick(function () { if (saveNameEl.value) saveNameEl.value.select(); });
    }

    function cancelSaveMode() {
      saveMode.value = false;
    }

    function confirmSave() {
      var name = saveName.value.trim();
      if (!name || !dp.sql || !dp.datasource) return;
      AppStore.saveQuery(name, dp.datasource, dp.sql).then(function (data) {
        // Only flash "Saved!" for a real save; on an error the input stays.
        if (!data || !data.id) return;
        saveMode.value = false;
        saveFlash.value = true;
        setTimeout(function () { saveFlash.value = false; }, 1800);
      }).catch(function () {});
    }

    function runQuery() {
      if (!dp.editSql.trim() || !dp.editDatasource) return;
      AppStore.runDirectQuery(dp.editDatasource, dp.editSql.trim());
    }

    var sortedRows = computed(function () {
      if (!dp.sortCol) return dp.rows;
      var ci = dp.columns.indexOf(dp.sortCol);
      if (ci < 0) return dp.rows;
      var dir = dp.sortDir === 'asc' ? 1 : -1;
      return dp.rows.slice().sort(function (a, b) {
        var av = a[ci], bv = b[ci];
        // Numbers compare as numbers; anything else (dates included: ISO
        // text sorts correctly) as text. parseFloat would read "2024-01-05"
        // as 2024 and tie every date in a year.
        if (AppStore.isNumber(av) && AppStore.isNumber(bv)) return (Number(av) - Number(bv)) * dir;
        return String(av == null ? '' : av).localeCompare(String(bv == null ? '' : bv), undefined, { numeric: true }) * dir;
      });
    });

    function sortBy(col) {
      if (dp.sortCol === col) {
        dp.sortDir = dp.sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        dp.sortCol = col;
        dp.sortDir = 'asc';
      }
    }

    var metaText = computed(function () {
      var count = dp.rowCount;
      var base = (dp.truncated ? ('Showing ' + dp.rows.length + ' of ' + count) : count) +
        ' row' + (count === 1 ? '' : 's');
      var colPart = dp.columns.length ? ' \u00b7 ' + dp.columns.length + ' col' + (dp.columns.length === 1 ? '' : 's') : '';
      var dsPart = dp.datasource ? ' \u00b7 ' + AppStore.dsDisplayName(dp.datasource) : '';
      return base + colPart + dsPart;
    });

    function copyMarkdown() {
      if (!dp.columns.length) return;
      var rows = sortedRows.value;
      // A newline would end the table row: cells stay on one line.
      function escapeCell(v) { return String(v == null ? '' : v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' '); }
      var header = '| ' + dp.columns.map(escapeCell).join(' | ') + ' |';
      var sep    = '| ' + dp.columns.map(function () { return '---'; }).join(' | ') + ' |';
      var body   = rows.map(function (row) {
        return '| ' + row.map(escapeCell).join(' | ') + ' |';
      });
      var md = [header, sep].concat(body).join('\n');
      navigator.clipboard.writeText(md).then(function () {
        copyFlash.value = true;
        setTimeout(function () { copyFlash.value = false; }, 1500);
      });
    }

    var resultNav = computed(function () {
      var msg = store.messages[store.activeMessageIndex];
      if (!msg || !msg.results || msg.results.length <= 1) return null;
      return { index: dp.resultIndex, total: msg.results.length };
    });

    function navigateResult(delta) {
      AppStore.navigateResult(delta);
    }

    function downloadUrl() {
      if (!dp.fileRef || !store.currentSession) return '';
      return AppStore.apiFileUrl(store.currentSession, dp.fileRef);
    }

    var chartViewEl = ref(null);

    var CHART_TYPES = [
      { value: 'bar', label: 'Bar' },
      { value: 'line', label: 'Line' },
      { value: 'pie', label: 'Pie' },
    ];

    // A pie shows a single value column; keep only the first when switching.
    function setChartType(t) {
      dp.chartType = t;
      if (t === 'pie' && dp.yCols.length > 1) dp.yCols = [dp.yCols[0]];
    }

    function toggleYCol(col) {
      if (dp.chartType === 'pie') { dp.yCols = [col]; return; }
      var i = dp.yCols.indexOf(col);
      dp.yCols = i === -1 ? dp.yCols.concat([col]) : dp.yCols.filter(function (c) { return c !== col; });
    }

    function downloadChartPng() {
      if (!chartViewEl.value) return;
      var name = 'chart-' + dp.chartType + '-' + dp.yCols.join('_') + '.png';
      chartViewEl.value.exportPng(name.replace(/[^\w.-]+/g, '_'));
    }

    function downloadClientCsv() {
      var lines = [];
      function escapeCell(v) {
        var s = v == null ? '' : String(v);
        return /[",\r\n]/.test(s)
          ? '"' + s.replace(/"/g, '""') + '"'
          : s;
      }
      lines.push(dp.columns.map(escapeCell).join(','));
      dp.rows.forEach(function (row) {
        lines.push(row.map(escapeCell).join(','));
      });
      var blob = new Blob([lines.join('\n')], { type: 'text/csv' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'query.csv';
      a.click();
      // Revoking at once can cancel the download in some browsers.
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    return {
      store: store,
      dp: dp,
      sqlInspectorEl: sqlInspectorEl,
      editTextareaEl: editTextareaEl,
      saveNameEl: saveNameEl,
      metaText: metaText,
      downloadUrl: downloadUrl,
      downloadClientCsv: downloadClientCsv,
      chartViewEl: chartViewEl,
      CHART_TYPES: CHART_TYPES,
      setChartType: setChartType,
      toggleYCol: toggleYCol,
      downloadChartPng: downloadChartPng,
      TABLE_ACTIONS: AppStore.TABLE_ACTIONS,
      dpWidth: dpWidth,
      startResize: startResize,
      enterEditMode: enterEditMode,
      cancelEditMode: cancelEditMode,
      runQuery: runQuery,
      saveMode: saveMode,
      saveName: saveName,
      saveFlash: saveFlash,
      enterSaveMode: enterSaveMode,
      cancelSaveMode: cancelSaveMode,
      confirmSave: confirmSave,
      sortedRows: sortedRows,
      sortBy: sortBy,
      copyMarkdown: copyMarkdown,
      copyFlash: copyFlash,
      resultNav: resultNav,
      navigateResult: navigateResult,
    };
  },
  template: `
    <aside id="data-pane" :class="{ hidden: !dp.visible }" :style="{ width: dpWidth + 'px' }">
      <div class="data-pane-resizer" @mousedown.prevent="startResize($event)"></div>
      <div class="data-pane-head">
        <span class="data-pane-title">Data</span>
        <button class="icon-btn" title="Close data pane" @click="dp.visible = false; store.activeMessageIndex = null">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>

      <!-- SQL Inspector -->
      <details ref="sqlInspectorEl" class="sql-inspector">
        <summary class="sql-inspector-summary">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="chev">
            <polyline points="9 18 15 12 9 6"></polyline>
          </svg>
          <span>{{ dp.sqlType === 'dml' ? 'SQL \u00b7 MUTATE' : 'SQL \u00b7 QUERY' }}</span>
          <button v-if="dp.sql && dp.sqlType === 'select' && !dp.editMode"
                  class="sql-edit-btn" title="Edit and run SQL"
                  @click.stop.prevent="enterEditMode()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
            </svg>
          </button>
          <button v-if="dp.sql && dp.sqlType === 'select' && !dp.editMode && dp.datasource !== '__uploads__'"
                  class="sql-save-btn" :class="{ 'sql-save-flash': saveFlash }"
                  :title="saveFlash ? 'Saved!' : 'Save query'"
                  @click.stop.prevent="enterSaveMode()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
              <polyline points="17 21 17 13 7 13 7 21"></polyline>
              <polyline points="7 3 7 8 15 8"></polyline>
            </svg>
          </button>
        </summary>

        <!-- Static SQL display -->
        <pre v-if="!dp.editMode && !saveMode" class="sql-inspector-code" :class="'sql-' + dp.sqlType">{{ dp.sql }}</pre>

        <!-- Save mode -->
        <div v-if="saveMode" class="sql-save-panel">
          <input ref="saveNameEl" class="sql-save-input" v-model="saveName"
                 placeholder="Query name" @keydown.enter="confirmSave()" @keydown.esc="cancelSaveMode()" />
          <div class="sql-edit-actions">
            <button class="sql-run-btn" :disabled="!saveName.trim()" @click="confirmSave()">Save</button>
            <button class="sql-cancel-btn" @click="cancelSaveMode()">Cancel</button>
          </div>
        </div>

        <!-- Edit mode -->
        <div v-if="dp.editMode" class="sql-edit-panel">
          <textarea ref="editTextareaEl" class="sql-edit-textarea" v-model="dp.editSql" spellcheck="false" rows="6"></textarea>
          <div v-if="dp.directError" class="sql-edit-error">{{ dp.directError }}</div>
          <div class="sql-edit-actions">
            <button class="sql-run-btn" :disabled="dp.directLoading || !dp.editSql.trim() || !dp.editDatasource" @click="runQuery()">
              <span v-if="dp.directLoading">Running\u2026</span>
              <span v-else>Run</span>
            </button>
            <button class="sql-cancel-btn" :disabled="dp.directLoading" @click="cancelEditMode()">Cancel</button>
          </div>
        </div>
      </details>

      <!-- Result content -->
      <div class="data-content">

        <!-- Multi-result navigator — always visible when there are multiple results -->
        <div v-if="resultNav" class="result-nav">
          <button class="result-nav-btn" :disabled="resultNav.index === 0" @click="navigateResult(-1)">&#9664;</button>
          <span class="result-nav-label">Result {{ resultNav.index + 1 }} of {{ resultNav.total }}</span>
          <button class="result-nav-btn" :disabled="resultNav.index === resultNav.total - 1" @click="navigateResult(1)">&#9654;</button>
        </div>

        <!-- Error result -->
        <div v-if="dp.type === 'error'" class="data-error">
          Error: {{ dp.errorMessage || 'unknown' }}
        </div>

        <!-- DML result (no rows) -->
        <div v-else-if="dp.columns.length === 0 && dp.rows.length === 0 && dp.type !== null" class="data-dml-ok">
          {{ dp.rowCount }} row{{ dp.rowCount === 1 ? '' : 's' }} affected
        </div>

        <!-- Empty placeholder -->
        <div v-else-if="dp.type === null" class="data-empty">
          Results will appear here after a query.
        </div>

        <!-- Table / chart result -->
        <template v-else>
          <!-- Tabs: Table | Chart, with result meta on the right -->
          <div class="data-tabs" role="tablist">
            <button class="data-tab" role="tab" :aria-selected="dp.viewMode === 'table'"
                    :class="{ active: dp.viewMode === 'table' }" @click="dp.viewMode = 'table'">Table</button>
            <button v-if="dp.hasChart" class="data-tab" role="tab" :aria-selected="dp.viewMode === 'chart'"
                    :class="{ active: dp.viewMode === 'chart' }" @click="dp.viewMode = 'chart'">Chart</button>
            <span class="data-meta">{{ metaText }}</span>
          </div>

          <!-- Table tab -->
          <div v-if="dp.viewMode === 'table' || !dp.hasChart" class="data-view" role="tabpanel">
            <div v-if="dp.columns.length > 0" class="data-toolbar">
              <a v-if="dp.fileRef && store.currentSession"
                 class="data-download-btn"
                 :href="downloadUrl()"
                 :download="dp.fileRef">
                Download CSV ({{ dp.rowCount }} rows)
              </a>
              <button v-else class="data-download-btn" @click="downloadClientCsv()">Download CSV</button>
              <button class="data-download-btn"
                      :class="{ 'copy-flash': copyFlash }"
                      @click="copyMarkdown()">
                {{ copyFlash ? 'Copied!' : 'Copy as Markdown' }}
              </button>
            </div>

            <div v-if="!dp.columns.length" class="data-empty">No columns returned.</div>
            <div v-else class="data-table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th v-for="col in dp.columns" :key="col"
                        class="sortable-th" :class="{ 'sort-active': dp.sortCol === col }"
                        @click="sortBy(col)">
                      {{ col }}<span class="sort-icon">{{ dp.sortCol === col ? (dp.sortDir === 'asc' ? '\u2191' : '\u2193') : '\u21c5' }}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, ri) in sortedRows" :key="ri">
                    <td v-for="(cell, ci) in row" :key="ci" :title="String(cell)">{{ cell }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Chart tab -->
          <div v-else class="data-view" role="tabpanel">
            <div class="chart-opts">
              <div class="chart-opt-row">
                <span class="chart-opt-label">Type</span>
                <div class="chart-seg">
                  <button v-for="t in CHART_TYPES" :key="t.value"
                          class="chart-seg-btn" :class="{ active: dp.chartType === t.value }"
                          @click="setChartType(t.value)">{{ t.label }}</button>
                </div>
              </div>
              <div class="chart-opt-row">
                <span class="chart-opt-label">{{ dp.chartType === 'pie' ? 'Label' : 'X axis' }}</span>
                <select class="chart-sel" v-model="dp.xCol">
                  <option v-for="col in dp.columns" :key="col" :value="col">{{ col }}</option>
                </select>
              </div>
              <div class="chart-opt-row">
                <span class="chart-opt-label">{{ dp.chartType === 'pie' ? 'Value' : 'Y axis' }}</span>
                <div class="chart-pills">
                  <button v-for="col in dp.numericCols" :key="col"
                          class="chart-pill" :class="{ active: dp.yCols.indexOf(col) !== -1 }"
                          @click="toggleYCol(col)">{{ col }}</button>
                </div>
              </div>
            </div>

            <div v-if="!dp.yCols.length" class="data-empty">Select at least one {{ dp.chartType === 'pie' ? 'value' : 'Y axis' }} column.</div>
            <template v-else>
              <chart-view
                ref="chartViewEl"
                :columns="dp.columns"
                :rows="dp.rows"
                :chart-type="dp.chartType"
                :x-col="dp.xCol"
                :y-cols="dp.yCols"
              />
              <div class="data-chart-footer">
                <button class="data-download-btn" @click="downloadChartPng()">Download PNG</button>
              </div>
            </template>
          </div>
        </template>
      </div>
    </aside>
  `
};
