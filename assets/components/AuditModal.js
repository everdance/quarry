// AuditModal — audit log viewer for admin users
window.AppComponents = window.AppComponents || {};
window.AppComponents.AuditModal = {
  setup: function () {
    var ref = Vue.ref;
    var watch = Vue.watch;

    var store = AppStore.store;
    var entries = ref([]);
    var loading = ref(false);
    var filterUser = ref('');
    var filterSession = ref('');
    var filterDs = ref('');
    var dsOptions = ref([]);
    var filterSuccess = ref('');
    var filterLimit = ref(200);
    var expandedId = ref(null);

    function refresh() {
      loading.value = true;
      AppStore.loadAuditLog({
        userId: filterUser.value,
        sessionId: filterSession.value,
        datasource: filterDs.value,
        success: filterSuccess.value,
        limit: filterLimit.value,
      }).then(function (list) {
        entries.value = list;
        loading.value = false;
      });
    }

    watch(function () { return store.auditOpen; }, function (open) {
      if (!open) return;
      refresh();
      AppStore.loadAdminDatasources().then(function (list) { dsOptions.value = list || []; });
    });

    function toggleExpand(id) {
      expandedId.value = expandedId.value === id ? null : id;
    }

    function formatTime(ts) {
      if (!ts) return '';
      // ts is "YYYY-MM-DD HH:MM:SS" from SQLite CURRENT_TIMESTAMP
      return ts.replace('T', ' ').substring(0, 19);
    }

    function shortSession(id) {
      if (!id) return '—';
      // session IDs are like "20241105T123456-ab12" — show last 6 chars
      return id.length > 6 ? '\u2026' + id.slice(-6) : id;
    }

    return {
      store: store,
      entries: entries,
      loading: loading,
      filterUser: filterUser,
      filterSession: filterSession,
      filterDs: filterDs,
      dsOptions: dsOptions,
      filterSuccess: filterSuccess,
      filterLimit: filterLimit,
      expandedId: expandedId,
      refresh: refresh,
      toggleExpand: toggleExpand,
      formatTime: formatTime,
      shortSession: shortSession,
    };
  },
  template: `
    <div class="admin-modal" v-show="store.auditOpen" @click.self="store.auditOpen = false">
      <div class="admin-box audit-box">
        <div class="admin-head">
          <span class="admin-title">Audit Log</span>
          <button class="icon-btn" title="Close" @click="store.auditOpen = false">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <div class="audit-filters">
          <input class="audit-filter-input" type="text" placeholder="User name or ID" v-model="filterUser" @keydown.enter="refresh()">
          <input class="audit-filter-input" type="text" placeholder="Session ID" v-model="filterSession" @keydown.enter="refresh()">
          <select class="audit-filter-select" v-model="filterDs" @change="refresh()">
            <option value="">All sources</option>
            <option v-for="d in dsOptions" :key="d.id" :value="d.id">{{ d.name }}</option>
          </select>
          <select class="audit-filter-select" v-model="filterSuccess">
            <option value="">All</option>
            <option value="1">Success</option>
            <option value="0">Failure</option>
          </select>
          <select class="audit-filter-select" v-model="filterLimit">
            <option :value="100">100</option>
            <option :value="200">200</option>
            <option :value="500">500</option>
            <option :value="1000">1000</option>
          </select>
          <button class="audit-refresh-btn" @click="refresh()" title="Refresh">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="23 4 23 10 17 10"></polyline>
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
            </svg>
          </button>
        </div>

        <div class="admin-scroll">
          <div v-if="loading" class="audit-loading"><span class="dot"></span>Loading\u2026</div>
          <div v-else-if="!entries.length" class="admin-empty">No entries found.</div>
          <table v-else class="admin-table audit-table">
            <colgroup>
              <col style="width: 138px"><col style="width: 84px"><col style="width: 70px">
              <col style="width: 120px"><col style="width: 68px"><col style="width: 180px">
              <col style="width: 52px"><col style="width: 54px"><col>
            </colgroup>
            <thead>
              <tr>
                <th>Time</th>
                <th>User</th>
                <th>Session</th>
                <th>Source</th>
                <th>Op</th>
                <th>Tables</th>
                <th>Rows</th>
                <th>Status</th>
                <th>SQL</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="e in entries" :key="e.id">
                <tr class="audit-row" :class="{ 'audit-row-fail': !e.success }" @click="toggleExpand(e.id)">
                  <td class="audit-td-time">{{ formatTime(e.executed_at) }}</td>
                  <td>{{ e.username }}</td>
                  <td class="audit-td-session" :title="e.session_id">{{ shortSession(e.session_id) }}</td>
                  <td class="audit-td-ds" :title="e.datasource">{{ e.datasource_name || '—' }}</td>
                  <td><span class="audit-op" :class="'audit-op-' + e.op_type">{{ e.op_type || '?' }}</span></td>
                  <td class="audit-td-tables" :title="e.tables_used">{{ e.tables_used ? e.tables_used.split(',').join(', ') : '—' }}</td>
                  <td class="audit-td-rows">{{ e.success ? e.row_count : '—' }}</td>
                  <td>
                    <span class="audit-status" :class="e.success ? 'audit-ok' : 'audit-err'">
                      {{ e.success ? 'ok' : 'err' }}
                    </span>
                  </td>
                  <td class="audit-td-sql">
                    <span class="audit-sql-preview">{{ e.sql_text }}</span>
                  </td>
                </tr>
                <tr v-if="expandedId === e.id" class="audit-expand-row">
                  <td colspan="9">
                    <div class="audit-expand-panel">
                      <div class="audit-expand-sql">{{ e.sql_text }}</div>
                      <div v-if="e.tables_used" class="audit-expand-tables">Tables: {{ e.tables_used.split(',').join(', ') }}</div>
                      <div v-if="!e.success && e.error_text" class="audit-expand-error">{{ e.error_text }}</div>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `
};
