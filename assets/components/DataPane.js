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
    var dpWidth = ref(360);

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

    var metaText = computed(function () {
      var count = dp.rowCount;
      var base = (dp.truncated ? ('Showing 100 of ' + count) : count) +
        ' row' + (count === 1 ? '' : 's');
      return dp.columns.length ? base + ' \u00b7 ' + dp.columns.length + ' col' + (dp.columns.length === 1 ? '' : 's') : base;
    });

    function downloadUrl() {
      if (!dp.fileRef || !store.currentSession) return '';
      return AppStore.apiFileUrl(store.currentSession, dp.fileRef);
    }

    function downloadClientCsv() {
      var lines = [];
      function escapeCell(v) {
        var s = v == null ? '' : String(v);
        return (s.indexOf(',') >= 0 || s.indexOf('"') >= 0 || s.indexOf('\n') >= 0)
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
      URL.revokeObjectURL(url);
    }

    return {
      store: store,
      dp: dp,
      sqlInspectorEl: sqlInspectorEl,
      metaText: metaText,
      downloadUrl: downloadUrl,
      downloadClientCsv: downloadClientCsv,
      TABLE_ACTIONS: AppStore.TABLE_ACTIONS,
      dpWidth: dpWidth,
      startResize: startResize,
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
        </summary>
        <pre class="sql-inspector-code" :class="'sql-' + dp.sqlType">{{ dp.sql }}</pre>
      </details>

      <!-- Result content -->
      <div class="data-content">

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
          <div class="data-meta">{{ metaText }}</div>

          <a v-if="dp.fileRef && store.currentSession"
             class="data-download-btn"
             :href="downloadUrl()"
             :download="dp.fileRef">
            Download CSV ({{ dp.rowCount }} rows)
          </a>
          <button v-else-if="dp.columns.length > 0"
                  class="data-download-btn"
                  @click="downloadClientCsv()">
            Download CSV
          </button>

          <!-- View controls -->
          <div class="data-controls">
            <div class="view-toggle">
              <button class="view-btn" :class="{ active: dp.viewMode === 'table' }" @click="dp.viewMode = 'table'">Table</button>
              <button v-if="dp.hasChart" class="view-btn" :class="{ active: dp.viewMode === 'chart' }" @click="dp.viewMode = 'chart'">Chart</button>
            </div>

            <div class="chart-opts" v-show="dp.viewMode === 'chart' && dp.hasChart">
              <span class="chart-opt-label">Type</span>
              <select class="chart-sel" v-model="dp.chartType">
                <option value="bar">Bar</option>
                <option value="line">Line</option>
                <option value="pie">Pie</option>
              </select>

              <span class="chart-opt-label">X</span>
              <select class="chart-sel" v-model="dp.xCol">
                <option v-for="col in dp.columns" :key="col" :value="col">{{ col }}</option>
              </select>

              <span class="chart-opt-label">Y</span>
              <div class="chart-y-checks">
                <label v-for="col in dp.numericCols" :key="col" class="chart-y-item">
                  <input type="checkbox" :value="col" v-model="dp.yCols"> {{ col }}
                </label>
              </div>
            </div>
          </div>

          <!-- Table view -->
          <div v-if="dp.viewMode === 'table'" class="data-view">
            <div v-if="!dp.columns.length" class="data-empty">No columns returned.</div>
            <div v-else class="data-table-wrap">
              <table class="data-table">
                <thead>
                  <tr><th v-for="col in dp.columns" :key="col">{{ col }}</th></tr>
                </thead>
                <tbody>
                  <tr v-for="(row, ri) in dp.rows" :key="ri">
                    <td v-for="(cell, ci) in row" :key="ci" :title="String(cell)">{{ cell }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Chart view -->
          <chart-view v-else-if="dp.hasChart"
            :columns="dp.columns"
            :rows="dp.rows"
            :chart-type="dp.chartType"
            :x-col="dp.xCol"
            :y-cols="dp.yCols"
          />
        </template>
      </div>
    </aside>
  `
};
