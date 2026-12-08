// DatasourcesModal — admin panel for managing data sources.
//
// Two views:
//   list — every source with its status, Test / Edit / Remove, and an
//          "Add data source" button
//   form — one form for adding or editing a source; replaces the list
//
// Saving returns at once: the server checks the connection and loads the
// schema in the background, and reports the source as "checking" on
// /api/datasources/status. While any source is checking, this modal polls
// that endpoint and shows the outcome on the row.
window.AppComponents = window.AppComponents || {};
window.AppComponents.DatasourcesModal = {
  setup: function () {
    var ref = Vue.ref;
    var reactive = Vue.reactive;
    var watch = Vue.watch;

    var store = AppStore.store;

    var KINDS = ['postgres', 'mysql', 'sqlite', 'bigquery', 'snowflake',
                 'clickhouse', 'databricks'];
    var DEFAULT_PORTS = { postgres: 5432, mysql: 3306, clickhouse: 8123 };

    var view        = ref('list');     // 'list' | 'form'
    var datasources = ref([]);
    var flash       = ref('');
    var status      = reactive({});    // dsId → { available, checking, error }
    var testResults = reactive({});    // dsId → { busy, ok, error }

    function emptyForm() {
      return {
        id: '', name: '', kind: 'postgres',
        host: '', port: 5432,
        username: '', password: '',
        database_name: '',
        warehouse: '', http_path: '', scope: '',
        pool_size: 0, query_timeout: 0,
      };
    }
    var form      = reactive(emptyForm());
    var formIsNew = ref(true);
    var formError = ref('');
    var saving    = ref(false);

    // A new source's kind decides its default port.
    watch(function () { return form.kind; }, function (k) {
      if (formIsNew.value) form.port = DEFAULT_PORTS[k] || 0;
    });

    // ── list ─────────────────────────────────────────────────────────────────

    function refreshList() {
      return AppStore.loadAdminDatasources().then(function (list) {
        datasources.value = list;
      });
    }

    var pollTimer = null;

    //[ Load statuses; keep polling while a background check is running. When
    //  one finishes, the sidebar's table list and status dots are refreshed.
    //]
    function refreshStatus() {
      return AppStore.loadDsStatus().then(function (list) {
        var finished = false;
        var anyChecking = false;
        list.forEach(function (s) {
          var prev = status[s.id];
          if (prev && prev.checking && !s.checking) finished = true;
          if (s.checking) anyChecking = true;
          status[s.id] = { available: !!s.available, checking: !!s.checking, error: s.error || '' };
        });
        if (finished) {
          AppStore.loadTableList();
          AppStore.checkDsStatus();
        }
        clearTimeout(pollTimer);
        pollTimer = null;
        if (anyChecking && store.datasourcesOpen) pollTimer = setTimeout(refreshStatus, 1500);
      });
    }

    watch(function () { return store.datasourcesOpen; }, function (open) {
      if (open) {
        view.value = 'list';
        refreshList();
        refreshStatus();
      } else {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
    });

    function statusOf(ds) {
      var t = testResults[ds.id];
      if (t && t.busy) return { cls: 'busy', text: 'Testing…', error: '' };
      var s = status[ds.id];
      if (s && s.checking) return { cls: 'busy', text: 'Checking…', error: '' };
      if (t && t.ok === false) return { cls: 'bad', text: 'Failed', error: t.error };
      if (t && t.ok === true) return { cls: 'ok', text: 'Connected', error: '' };
      if (!s) return { cls: '', text: '', error: '' };
      return s.available ? { cls: 'ok', text: 'Connected', error: '' }
                         : { cls: 'bad', text: 'Unreachable', error: s.error };
    }

    function testDs(id) {
      testResults[id] = { busy: true, ok: null, error: '' };
      AppStore.testAdminDatasource(id)
        .then(function (data) {
          testResults[id] = { busy: false, ok: !!data.ok, error: data.ok ? '' : (data.error || 'Connection failed') };
          refreshStatus();
          if (data.ok) AppStore.loadTableList();   // Test reloads the schema
        })
        .catch(function () {
          testResults[id] = { busy: false, ok: false, error: 'Request failed.' };
        });
    }

    function deleteDs(ds) {
      if (!confirm('Remove data source "' + ds.name + '"?\nActive sessions will not be affected until reloaded.')) return;
      AppStore.deleteAdminDatasource(ds.id)
        .then(function (data) {
          if (data.ok) {
            delete status[ds.id];
            delete testResults[ds.id];
            AppStore.loadTableList();
            refreshList();
          }
        })
        .catch(function () {});
    }

    function showFlash(text) {
      flash.value = text;
      setTimeout(function () { if (flash.value === text) flash.value = ''; }, 4000);
    }

    // ── form ─────────────────────────────────────────────────────────────────

    function openAdd() {
      formIsNew.value = true;
      Object.assign(form, emptyForm());
      formError.value = '';
      view.value = 'form';
    }

    function openEdit(ds) {
      var extra = {};
      try { extra = ds.extra ? JSON.parse(ds.extra) : {}; } catch (e) {}
      formIsNew.value = false;
      Object.assign(form, {
        id: ds.id, name: ds.name, kind: ds.kind,
        host: ds.host, port: ds.port,
        username: ds.username,
        password: '',                                   // never prefilled; blank = keep
        database_name: ds.database_name,
        warehouse: extra.warehouse || '',
        http_path: extra.http_path || '',
        scope: extra.scope || ds.schema_name || '',      // legacy: schema → scope
        pool_size: ds.pool_size, query_timeout: ds.query_timeout,
      });
      formError.value = '';
      view.value = 'form';
    }

    function closeForm() {
      view.value = 'list';
      formError.value = '';
    }

    function buildPayload() {
      var payload = {
        id: form.id.trim(), name: form.name.trim(), kind: form.kind,
        host: form.host, port: form.port,
        username: form.username, password: form.password,
        database_name: form.database_name,
        pool_size: form.pool_size, query_timeout: Math.max(0, Math.floor(Number(form.query_timeout) || 0)),
      };
      var extra = {};
      if (form.warehouse) extra.warehouse = form.warehouse;
      if (form.http_path) extra.http_path = form.http_path;
      if (form.scope && form.scope.trim()) extra.scope = form.scope.trim();
      if (Object.keys(extra).length) payload.extra = extra;
      return payload;
    }

    function save() {
      formError.value = '';
      if (!form.id.trim() || !form.name.trim()) {
        formError.value = 'ID and name are required.';
        return;
      }
      if (formIsNew.value && datasources.value.some(function (d) { return d.id === form.id.trim(); })) {
        formError.value = 'A data source with ID "' + form.id.trim() + '" already exists.';
        return;
      }
      saving.value = true;
      var payload = buildPayload();
      AppStore.saveAdminDatasource(payload)
        .then(function (data) {
          saving.value = false;
          if (data.error) { formError.value = data.error; return; }
          // The server now checks the source in the background.
          delete testResults[payload.id];
          status[payload.id] = { available: true, checking: true, error: '' };
          showFlash((formIsNew.value ? 'Added' : 'Saved') + ' “' + payload.name + '”. Checking the connection…');
          view.value = 'list';
          refreshList();
          refreshStatus();
        })
        .catch(function () {
          saving.value = false;
          formError.value = 'Request failed.';
        });
    }

    // ── field helpers (by kind) ──────────────────────────────────────────────

    function showPort(kind)      { return ['postgres','mysql','clickhouse'].indexOf(kind) !== -1; }
    function showCreds(kind)     { return kind !== 'sqlite' && kind !== 'bigquery'; }
    // Snowflake has none: a session isn't bound to a database, so the scope
    // names DATABASE.SCHEMA entries (like Databricks' catalog.schema).
    function showDatabase(kind)  { return ['postgres','mysql','clickhouse'].indexOf(kind) !== -1; }
    function showWarehouse(kind) { return kind === 'snowflake'; }
    function showHttpPath(kind)  { return kind === 'databricks'; }
    function hostLabel(kind) {
      return kind === 'sqlite' ? 'File path' : kind === 'bigquery' ? 'Project ID'
           : kind === 'snowflake' ? 'Account' : 'Host';
    }
    function passwordLabel(kind) { return kind === 'databricks' ? 'Token' : 'Password'; }

    // Scope: the tables a source covers (its access rule). Namespace
    // patterns cover whole schemas; full table names cover single tables;
    // a leading ! excludes. The first entry's namespace is the default where
    // bare table names resolve. MySQL/ClickHouse: the Database field is the
    // default; scope adds other databases.
    function extraDatabasesOnly(kind) { return kind === 'mysql' || kind === 'clickhouse'; }
    function showScope(kind)     { return kind !== 'sqlite'; }
    // Kinds whose driver enforces a per-query timeout. Databricks sets it on
    // the SQL warehouse; SQLite has none.
    function showTimeout(kind)   { return ['postgres','mysql','clickhouse','snowflake','bigquery'].indexOf(kind) !== -1; }
    function scopeLabel(kind) {
      if (extraDatabasesOnly(kind)) return 'Other databases';
      if (kind === 'bigquery') return 'Datasets';
      return 'Schemas';
    }
    function scopePlaceholder(kind) {
      if (kind === 'databricks') return 'samples.tpch, samples.*';
      if (extraDatabasesOnly(kind)) return 'optional, e.g. sales, staging_*';
      if (kind === 'bigquery') return 'sales, analytics_*';
      if (kind === 'snowflake') return 'SALES.PUBLIC, SALES.STAGING_*';
      return 'public, sales_*';
    }
    function scopeHelp(kind) {
      var table = kind === 'databricks' || kind === 'snowflake' || kind === 'bigquery'
        ? 'catalog.schema.table' : 'schema.table';
      var rules = '; * and ? wildcards; a full ' + table + ' name covers one table; ' +
                  'a leading ! excludes (e.g. !' + (kind === 'databricks' ? 'samples.tpch_sf1000*'
                    : kind === 'snowflake' ? 'SALES.STAGING_TMP' : 'staging_*') + ').';
      if (extraDatabasesOnly(kind)) {
        return 'Comma-separated' + rules + ' Tables in the Database above keep bare names; ' +
               'others are named database.table.';
      }
      var unit = kind === 'databricks' ? 'catalog.schema' : kind === 'snowflake' ? 'database.schema'
               : kind === 'bigquery' ? 'dataset (or project.dataset)' : 'schema';
      return 'Comma-separated ' + unit + ' names' + rules + ' The first entry is the default: ' +
             'its tables keep bare names, others are qualified.' +
             (kind === 'postgres' ? ' Empty = public.' : '');
    }


    return {
      store: store, KINDS: KINDS,
      view: view, datasources: datasources, flash: flash,
      statusOf: statusOf, testResults: testResults, testDs: testDs, deleteDs: deleteDs,
      form: form, formIsNew: formIsNew, formError: formError, saving: saving,
      openAdd: openAdd, openEdit: openEdit, closeForm: closeForm, save: save,
      showPort: showPort, showCreds: showCreds, showDatabase: showDatabase, showTimeout: showTimeout,
      showWarehouse: showWarehouse, showHttpPath: showHttpPath,
      hostLabel: hostLabel, passwordLabel: passwordLabel,
      showScope: showScope, scopeLabel: scopeLabel, scopePlaceholder: scopePlaceholder,
      scopeHelp: scopeHelp,
    };
  },
  template: `
    <div class="admin-modal" v-show="store.datasourcesOpen" @click.self="store.datasourcesOpen = false">
      <div class="admin-box admin-box-resizable">

        <!-- Header: title in the list, back + title in the form -->
        <div class="admin-head">
          <button v-if="view === 'form'" class="icon-btn admin-back-btn" title="Back to the list" @click="closeForm()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
          </button>
          <span class="admin-title">
            {{ view === 'list' ? 'Data Sources' : formIsNew ? 'Add data source' : 'Edit ' + form.name }}
          </span>
          <button class="icon-btn" title="Close" @click="store.datasourcesOpen = false">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <!-- ── List view ── -->
        <template v-if="view === 'list'">
          <div class="admin-ds-toolbar">
            <span class="admin-ds-flash">{{ flash }}</span>
            <button class="admin-ds-add-btn" @click="openAdd()">+ Add data source</button>
          </div>
          <div class="admin-scroll">
            <div v-if="!datasources.length" class="admin-empty">No data sources yet.</div>
            <template v-for="ds in datasources" :key="ds.id">
              <div class="admin-ds-row">
                <div class="admin-ds-row-main">
                  <span class="admin-ds-kind">{{ ds.kind }}</span>
                  <span class="admin-ds-name" :title="ds.name">{{ ds.name }}</span>
                  <span class="admin-ds-id-label" :title="ds.id">{{ ds.id }}</span>
                  <span class="admin-ds-host-label" :title="ds.host">{{ ds.host || '' }}</span>
                </div>
                <span v-if="statusOf(ds).text" class="admin-ds-status" :class="statusOf(ds).cls"
                      :title="statusOf(ds).error">{{ statusOf(ds).text }}</span>
                <div class="admin-ds-row-actions">
                  <button class="admin-test-btn"
                          :disabled="(testResults[ds.id] && testResults[ds.id].busy) || statusOf(ds).text === 'Checking…'"
                          :title="ds.kind === 'databricks' || ds.kind === 'snowflake' || ds.kind === 'bigquery'
                                  ? 'Test connection and reload the schema (may start the warehouse)'
                                  : 'Test connection and reload the schema'"
                          @click="testDs(ds.id)">Test</button>
                  <button class="admin-edit-btn" title="Edit" @click="openEdit(ds)">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                  </button>
                  <button class="admin-del-btn" title="Remove" @click="deleteDs(ds)">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="3 6 5 6 21 6"></polyline>
                      <path d="M19 6l-1 14H6L5 6"></path>
                      <path d="M10 11v6"></path><path d="M14 11v6"></path>
                    </svg>
                  </button>
                </div>
              </div>
              <div v-if="statusOf(ds).error" class="admin-ds-test-err">{{ statusOf(ds).error }}</div>
            </template>
          </div>
        </template>

        <!-- ── Form view (add or edit) ── -->
        <template v-else>
          <div class="admin-scroll">
            <div class="admin-ds-form">
              <div class="admin-ds-fields2">
                <label class="admin-ds-field">
                  <span>Kind</span>
                  <select v-if="formIsNew" v-model="form.kind">
                    <option v-for="k in KINDS" :key="k" :value="k">{{ k }}</option>
                  </select>
                  <input v-else type="text" :value="form.kind" disabled>
                </label>
                <label class="admin-ds-field">
                  <span>ID</span>
                  <input type="text" placeholder="e.g. mydb" autocomplete="off" v-model="form.id" :disabled="!formIsNew">
                </label>
              </div>
              <label class="admin-ds-field">
                <span>Name</span>
                <input type="text" placeholder="Display name" autocomplete="off" v-model="form.name">
              </label>
              <div class="admin-ds-fields2">
                <label class="admin-ds-field" :class="{ 'admin-ds-span2': !showPort(form.kind) }">
                  <span>{{ hostLabel(form.kind) }}</span>
                  <input type="text" autocomplete="off" v-model="form.host"
                         :placeholder="form.kind === 'snowflake' ? 'e.g. abc12345.us-east-1 or myorg-myaccount' : ''">
                </label>
                <label v-if="showPort(form.kind)" class="admin-ds-field">
                  <span>Port</span>
                  <input type="number" v-model.number="form.port">
                </label>
              </div>
              <div v-if="showCreds(form.kind)" class="admin-ds-fields2">
                <label class="admin-ds-field">
                  <span>Username</span>
                  <input type="text" autocomplete="off" v-model="form.username">
                </label>
                <label class="admin-ds-field">
                  <span>{{ passwordLabel(form.kind) }}</span>
                  <input type="password" autocomplete="new-password" v-model="form.password"
                         :placeholder="formIsNew ? '' : 'unchanged'">
                </label>
              </div>
              <label v-if="form.kind === 'bigquery'" class="admin-ds-field">
                <span>Service account key (JSON)</span>
                <textarea rows="4" spellcheck="false" autocomplete="off" class="admin-ds-key" v-model="form.password"
                          :placeholder="formIsNew ? 'Paste the key file’s contents' : 'unchanged'"></textarea>
                <small class="admin-ds-help">The account needs BigQuery Job User on the project and Data Viewer on the datasets (Data Editor for writes). Leave empty to use the server's Application Default Credentials.</small>
              </label>
              <label v-if="showDatabase(form.kind)" class="admin-ds-field">
                <span>Database</span>
                <input type="text" autocomplete="off" v-model="form.database_name">
              </label>
              <label v-if="showWarehouse(form.kind)" class="admin-ds-field">
                <span>Warehouse</span>
                <input type="text" autocomplete="off" v-model="form.warehouse">
              </label>
              <label v-if="showHttpPath(form.kind)" class="admin-ds-field">
                <span>HTTP Path</span>
                <input type="text" placeholder="/sql/1.0/warehouses/…" autocomplete="off" v-model="form.http_path">
              </label>
              <label v-if="showScope(form.kind)" class="admin-ds-field">
                <span>{{ scopeLabel(form.kind) }}</span>
                <input type="text" autocomplete="off" v-model="form.scope" :placeholder="scopePlaceholder(form.kind)">
                <small class="admin-ds-help">{{ scopeHelp(form.kind) }}</small>
              </label>
              <label v-if="showTimeout(form.kind)" class="admin-ds-field">
                <span>Query timeout (seconds)</span>
                <input type="number" min="0" step="1" v-model.number="form.query_timeout">
                <small class="admin-ds-help">Stops a query that runs longer than this. 0 = no limit.</small>
              </label>
            </div>
          </div>
          <div v-if="formError" class="admin-err">{{ formError }}</div>
          <div class="admin-ds-form-footer">
            <button class="admin-ds-cancel-btn" @click="closeForm()">Cancel</button>
            <button class="admin-ds-save-btn" :disabled="saving" @click="save()">
              {{ saving ? 'Saving…' : formIsNew ? 'Add' : 'Save' }}
            </button>
          </div>
        </template>
      </div>
    </div>
  `
};
