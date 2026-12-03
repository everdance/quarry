// DatasourcesModal — admin panel for managing data sources
window.AppComponents = window.AppComponents || {};
window.AppComponents.DatasourcesModal = {
  setup: function () {
    var ref = Vue.ref;
    var reactive = Vue.reactive;
    var watch = Vue.watch;

    var store = AppStore.store;

    var datasources = ref([]);
    var dsError = ref('');
    var dsFlash = ref('');
    var editingDsId = ref(null);   // id of the row currently being edited, or null

    var KINDS = ['postgres', 'mysql', 'sqlite', 'bigquery', 'snowflake',
                 'redshift', 'clickhouse', 'databricks'];

    var DEFAULT_PORTS = { postgres: 5432, redshift: 5439, mysql: 3306, clickhouse: 8123 };

    function emptyDs() {
      return {
        id: '', name: '', kind: 'postgres',
        host: '', port: 5432,
        username: '', password: '',
        database_name: '', schema_name: '',
        warehouse: '', http_path: '',
        pool_size: 0, query_timeout: 0,
        _isNew: true,
      };
    }

    var newDs = reactive(emptyDs());

    watch(function () { return newDs.kind; }, function (k) {
      newDs.port = DEFAULT_PORTS[k] || 0;
      newDs.warehouse = '';
      newDs.http_path = '';
    });

    function refreshDs() {
      AppStore.loadAdminDatasources().then(function (list) {
        datasources.value = list;
        // Keep editingDsId in sync — clear if the row was removed
        if (editingDsId.value && !list.find(function(d){ return d.id === editingDsId.value; })) {
          editingDsId.value = null;
        }
      });
    }

    // Per-row edit state: reactive map keyed by ds.id
    var editForms = reactive({});

    function startEdit(ds) {
      // Parse extra JSON for warehouse / http_path
      var extra = {};
      try { extra = ds.extra ? JSON.parse(ds.extra) : {}; } catch(e) {}
      editForms[ds.id] = {
        id: ds.id,
        name: ds.name,
        kind: ds.kind,
        host: ds.host,
        port: ds.port,
        username: ds.username,
        password: '',           // never prefill password
        database_name: ds.database_name,
        schema_name: ds.schema_name,
        warehouse: extra.warehouse || '',
        http_path: extra.http_path || '',
        pool_size: ds.pool_size,
        query_timeout: ds.query_timeout,
      };
      editingDsId.value = ds.id;
    }

    function cancelEdit() {
      editingDsId.value = null;
    }

    function buildPayload(form) {
      var payload = {
        id: form.id.trim(), name: form.name.trim(), kind: form.kind,
        host: form.host, port: form.port,
        username: form.username, password: form.password,
        database_name: form.database_name, schema_name: form.schema_name,
        pool_size: form.pool_size, query_timeout: form.query_timeout,
      };
      var extra = {};
      if (form.warehouse) extra.warehouse = form.warehouse;
      if (form.http_path) extra.http_path = form.http_path;
      if (Object.keys(extra).length) payload.extra = extra;
      return payload;
    }

    function saveEdit(dsId) {
      dsError.value = '';
      var form = editForms[dsId];
      if (!form.name.trim()) { dsError.value = 'Name is required.'; return; }
      AppStore.saveAdminDatasource(buildPayload(form))
        .then(function (data) {
          if (data.error) { dsError.value = data.error; return; }
          editingDsId.value = null;
          dsFlash.value = 'Saved!';
          setTimeout(function () { dsFlash.value = ''; }, 2000);
          AppStore.loadTableList();
          refreshDs();
        })
        .catch(function () { dsError.value = 'Request failed.'; });
    }

    function resetDsForm() {
      Object.assign(newDs, emptyDs());
    }

    function saveDs() {
      dsError.value = '';
      if (!newDs.id.trim() || !newDs.name.trim() || !newDs.kind) {
        dsError.value = 'ID, name, and kind are required.';
        return;
      }
      AppStore.saveAdminDatasource(buildPayload(newDs))
        .then(function (data) {
          if (data.error) { dsError.value = data.error; return; }
          resetDsForm();
          dsFlash.value = 'Added!';
          setTimeout(function () { dsFlash.value = ''; }, 2000);
          AppStore.loadTableList();
          refreshDs();
        })
        .catch(function () { dsError.value = 'Request failed.'; });
    }

    function deleteDs(id, name) {
      if (!confirm('Remove datasource "' + name + '"?\nActive sessions will not be affected until reloaded.')) return;
      AppStore.deleteAdminDatasource(id)
        .then(function (data) {
          if (data.ok) {
            if (editingDsId.value === id) editingDsId.value = null;
            AppStore.loadTableList();
            refreshDs();
          }
        })
        .catch(function () {});
    }

    // ── Test connection ──────────────────────────────────────────────────────
    // Per-row result: { busy: bool, ok: bool|null, error: string }
    var testResults = reactive({});

    function testDs(id) {
      testResults[id] = { busy: true, ok: null, error: '' };
      AppStore.testAdminDatasource(id)
        .then(function (data) {
          testResults[id] = { busy: false, ok: !!data.ok, error: data.ok ? '' : (data.error || 'Connection failed') };
        })
        .catch(function () {
          testResults[id] = { busy: false, ok: false, error: 'Request failed.' };
        });
    }

    // Field visibility helpers — take a kind string directly (works for both new + edit forms)
    function showPort(kind)      { return ['postgres','mysql','redshift','clickhouse'].indexOf(kind) !== -1; }
    function showCreds(kind)     { return kind !== 'sqlite' && kind !== 'bigquery'; }
    function showDatabase(kind)  { return ['postgres','mysql','redshift','snowflake','clickhouse'].indexOf(kind) !== -1; }
    function showSchema(kind)    { return kind !== 'sqlite'; }
    function showWarehouse(kind) { return kind === 'snowflake'; }
    function showHttpPath(kind)  { return kind === 'databricks'; }
    function hostLabel(kind)     { return kind === 'sqlite' ? 'File path' : kind === 'bigquery' ? 'Project ID' : 'Host'; }
    function schemaLabel(kind)   { return kind === 'bigquery' ? 'Dataset' : 'Schema'; }
    function passwordLabel(kind) { return kind === 'databricks' ? 'Token' : 'Password'; }

    watch(function () { return store.datasourcesOpen; }, function (open) {
      if (open) refreshDs();
    });

    return {
      store: store,
      datasources: datasources, dsError: dsError, dsFlash: dsFlash,
      newDs: newDs, KINDS: KINDS, editingDsId: editingDsId, editForms: editForms,
      startEdit: startEdit, cancelEdit: cancelEdit, saveEdit: saveEdit,
      saveDs: saveDs, deleteDs: deleteDs,
      testResults: testResults, testDs: testDs,
      showPort: showPort, showCreds: showCreds, showDatabase: showDatabase,
      showSchema: showSchema, showWarehouse: showWarehouse, showHttpPath: showHttpPath,
      hostLabel: hostLabel, schemaLabel: schemaLabel, passwordLabel: passwordLabel,
    };
  },
  template: `
    <div class="admin-modal" v-show="store.datasourcesOpen" @click.self="store.datasourcesOpen = false">
      <div class="admin-box">
        <div class="admin-head">
          <span class="admin-title">Data Sources</span>
          <span v-if="dsFlash" class="admin-head-flash">{{ dsFlash }}</span>
          <button class="icon-btn" title="Close" @click="store.datasourcesOpen = false">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <div class="admin-scroll">
          <div v-if="!datasources.length" class="admin-empty">No data sources yet. Add one below.</div>
          <template v-for="ds in datasources" :key="ds.id">

            <!-- Normal row -->
            <div v-if="editingDsId !== ds.id" class="admin-ds-row">
              <div class="admin-ds-row-main">
                <span class="admin-ds-kind">{{ ds.kind }}</span>
                <span class="admin-ds-name">{{ ds.name }}</span>
                <span class="admin-ds-id-label">{{ ds.id }}</span>
                <span class="admin-ds-host-label">{{ ds.host || '' }}</span>
              </div>
              <div class="admin-ds-row-actions">
                <button class="admin-test-btn"
                        :class="{ ok: testResults[ds.id] && testResults[ds.id].ok === true,
                                  bad: testResults[ds.id] && testResults[ds.id].ok === false }"
                        :disabled="testResults[ds.id] && testResults[ds.id].busy"
                        :title="ds.kind === 'databricks' || ds.kind === 'snowflake' || ds.kind === 'bigquery'
                                ? 'Test connection and reload the schema (may start the warehouse)'
                                : 'Test connection and reload the schema'"
                        @click="testDs(ds.id)">
                  {{ testResults[ds.id] && testResults[ds.id].busy ? 'Testing…'
                     : testResults[ds.id] && testResults[ds.id].ok === true ? 'Connected'
                     : testResults[ds.id] && testResults[ds.id].ok === false ? 'Failed'
                     : 'Test' }}
                </button>
                <button class="admin-edit-btn" title="Edit" @click="startEdit(ds)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                  </svg>
                </button>
                <button class="admin-del-btn" title="Remove" @click="deleteDs(ds.id, ds.name)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6l-1 14H6L5 6"></path>
                    <path d="M10 11v6"></path><path d="M14 11v6"></path>
                  </svg>
                </button>
              </div>
            </div>

            <!-- Inline edit form -->
            <div v-else class="admin-ds-edit-form">
              <div class="admin-ds-form">
                <div class="admin-ds-fields2">
                  <label class="admin-ds-field">
                    <span>Name</span>
                    <input type="text" autocomplete="off" v-model="editForms[ds.id].name">
                  </label>
                  <label class="admin-ds-field">
                    <span>{{ hostLabel(editForms[ds.id].kind) }}</span>
                    <input type="text" autocomplete="off" v-model="editForms[ds.id].host">
                  </label>
                </div>
                <div class="admin-ds-fields2">
                  <label v-if="showPort(editForms[ds.id].kind)" class="admin-ds-field">
                    <span>Port</span>
                    <input type="number" v-model.number="editForms[ds.id].port">
                  </label>
                  <label v-if="showCreds(editForms[ds.id].kind)" class="admin-ds-field">
                    <span>Username</span>
                    <input type="text" autocomplete="off" v-model="editForms[ds.id].username">
                  </label>
                  <label v-if="showCreds(editForms[ds.id].kind)" class="admin-ds-field">
                    <span>{{ passwordLabel(editForms[ds.id].kind) }} (leave blank to keep)</span>
                    <input type="password" autocomplete="new-password" v-model="editForms[ds.id].password">
                  </label>
                </div>
                <div class="admin-ds-fields2">
                  <label v-if="showDatabase(editForms[ds.id].kind)" class="admin-ds-field">
                    <span>Database</span>
                    <input type="text" autocomplete="off" v-model="editForms[ds.id].database_name">
                  </label>
                  <label v-if="showSchema(editForms[ds.id].kind)" class="admin-ds-field">
                    <span>{{ schemaLabel(editForms[ds.id].kind) }}</span>
                    <input type="text" autocomplete="off" v-model="editForms[ds.id].schema_name">
                  </label>
                </div>
                <label v-if="showWarehouse(editForms[ds.id].kind)" class="admin-ds-field">
                  <span>Warehouse</span>
                  <input type="text" autocomplete="off" v-model="editForms[ds.id].warehouse">
                </label>
                <label v-if="showHttpPath(editForms[ds.id].kind)" class="admin-ds-field">
                  <span>HTTP Path</span>
                  <input type="text" autocomplete="off" v-model="editForms[ds.id].http_path">
                </label>
              </div>
              <div class="admin-ds-edit-footer">
                <button class="admin-ds-cancel-btn" @click="cancelEdit()">Cancel</button>
                <button class="admin-ds-save-btn" @click="saveEdit(ds.id)">Save</button>
              </div>
            </div>

            <div v-if="editingDsId !== ds.id && testResults[ds.id] && testResults[ds.id].ok === false"
                 class="admin-ds-test-err">{{ testResults[ds.id].error }}</div>
          </template>
        </div>

        <!-- Add new datasource form -->
        <div class="admin-add-ds">
          <div class="admin-ds-add-label">Add data source</div>
          <div class="admin-ds-form">
            <div class="admin-ds-fields2">
              <label class="admin-ds-field">
                <span>ID</span>
                <input type="text" placeholder="e.g. mydb" autocomplete="off" v-model="newDs.id">
              </label>
              <label class="admin-ds-field">
                <span>Name</span>
                <input type="text" placeholder="Display name" autocomplete="off" v-model="newDs.name">
              </label>
            </div>
            <label class="admin-ds-field">
              <span>Kind</span>
              <select v-model="newDs.kind">
                <option v-for="k in KINDS" :key="k" :value="k">{{ k }}</option>
              </select>
            </label>
            <div class="admin-ds-fields2">
              <label class="admin-ds-field" :class="{ 'admin-ds-span2': !showPort(newDs.kind) }">
                <span>{{ hostLabel(newDs.kind) }}</span>
                <input type="text" autocomplete="off" v-model="newDs.host">
              </label>
              <label v-if="showPort(newDs.kind)" class="admin-ds-field">
                <span>Port</span>
                <input type="number" v-model.number="newDs.port">
              </label>
            </div>
            <div v-if="showCreds(newDs.kind)" class="admin-ds-fields2">
              <label class="admin-ds-field">
                <span>Username</span>
                <input type="text" autocomplete="off" v-model="newDs.username">
              </label>
              <label class="admin-ds-field">
                <span>{{ passwordLabel(newDs.kind) }}</span>
                <input type="password" autocomplete="new-password" v-model="newDs.password">
              </label>
            </div>
            <div class="admin-ds-fields2">
              <label v-if="showDatabase(newDs.kind)" class="admin-ds-field">
                <span>Database</span>
                <input type="text" autocomplete="off" v-model="newDs.database_name">
              </label>
              <label v-if="showSchema(newDs.kind)" class="admin-ds-field"
                     :class="{ 'admin-ds-span2': !showDatabase(newDs.kind) }">
                <span>{{ schemaLabel(newDs.kind) }}</span>
                <input type="text" autocomplete="off" v-model="newDs.schema_name">
              </label>
            </div>
            <label v-if="showWarehouse(newDs.kind)" class="admin-ds-field">
              <span>Warehouse</span>
              <input type="text" autocomplete="off" v-model="newDs.warehouse">
            </label>
            <label v-if="showHttpPath(newDs.kind)" class="admin-ds-field">
              <span>HTTP Path</span>
              <input type="text" placeholder="/sql/1.0/warehouses/…" autocomplete="off" v-model="newDs.http_path">
            </label>
          </div>
          <div class="admin-ds-footer">
            <button class="admin-ds-add-btn" @click="saveDs()">Add</button>
          </div>
        </div>
        <div v-if="dsError" class="admin-err">{{ dsError }}</div>
      </div>
    </div>
  `
};
