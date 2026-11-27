// AdminModal — user management + datasource management
window.AppComponents = window.AppComponents || {};
window.AppComponents.AdminModal = {
  setup: function () {
    var ref = Vue.ref;
    var reactive = Vue.reactive;
    var computed = Vue.computed;
    var watch = Vue.watch;

    var store = AppStore.store;

    // ── Tab ───────────────────────────────────────────────────────────────────
    var tab = ref('users');

    // ── Users ─────────────────────────────────────────────────────────────────
    var users = ref([]);
    var newUsername = ref('');
    var newPassword = ref('');
    var newRole = ref('viewer');
    var addError = ref('');
    var expandedUserId = ref(null);

    function refreshUsers() {
      AppStore.loadAdminUsers().then(function (list) { users.value = list; });
    }

    var allDatasources = computed(function () {
      var seen = {}, result = [];
      store.tableList.forEach(function (tbl) {
        var id = tbl.datasource || 'default';
        if (!seen[id]) {
          seen[id] = true;
          result.push({ id: id, name: tbl.datasource_name || id });
        }
      });
      return result;
    });

    function setRole(id, role) {
      AppStore.setUserRole(id, role).then(function (data) { if (data.ok) refreshUsers(); });
    }

    function addUser() {
      addError.value = '';
      var u = newUsername.value.trim();
      var p = newPassword.value;
      if (!u || !p) { addError.value = 'Username and password are required.'; return; }
      AppStore.addUser(u, p, newRole.value)
        .then(function (data) {
          if (data.error) { addError.value = data.error; return; }
          newUsername.value = '';
          newPassword.value = '';
          refreshUsers();
        })
        .catch(function () { addError.value = 'Request failed.'; });
    }

    function deleteUser(id, username) {
      if (!confirm('Delete user "' + username + '"?')) return;
      AppStore.deleteAdminUser(id)
        .then(function (data) { if (data.ok) refreshUsers(); })
        .catch(function () {});
    }

    function toggleExpand(userId) {
      expandedUserId.value = expandedUserId.value === userId ? null : userId;
    }

    function isBlacklisted(user, dsId) {
      return (user.ds_blacklist || []).indexOf(dsId) !== -1;
    }

    function toggleBlacklist(user, dsId) {
      var current = (user.ds_blacklist || []).slice();
      var idx = current.indexOf(dsId);
      if (idx === -1) current.push(dsId);
      else current.splice(idx, 1);
      AppStore.setUserDsBlacklist(user.id, current)
        .then(function (data) { if (data.ok) refreshUsers(); })
        .catch(function () {});
    }

    // ── Datasources ───────────────────────────────────────────────────────────
    var datasources = ref([]);
    var dsError = ref('');
    var dsFlash = ref('');

    var KINDS = ['postgres', 'mysql', 'sqlite', 'bigquery', 'snowflake',
                 'redshift', 'clickhouse', 'databricks'];

    var DEFAULT_PORTS = { postgres: 5432, redshift: 5439, mysql: 3306, clickhouse: 8123 };

    var newDs = reactive({
      id: '', name: '', kind: 'postgres',
      host: '', port: 5432,
      username: '', password: '',
      database_name: '', schema_name: '',
      warehouse: '', http_path: '',
      pool_size: 0, query_timeout: 0,
    });

    watch(function () { return newDs.kind; }, function (k) {
      newDs.port = DEFAULT_PORTS[k] || 0;
      newDs.warehouse = '';
      newDs.http_path = '';
    });

    function refreshDs() {
      AppStore.loadAdminDatasources().then(function (list) { datasources.value = list; });
    }

    var hostLabel = computed(function () {
      if (newDs.kind === 'sqlite')   return 'File path';
      if (newDs.kind === 'bigquery') return 'Project ID';
      return 'Host';
    });
    var schemaLabel = computed(function () {
      return newDs.kind === 'bigquery' ? 'Dataset' : 'Schema';
    });
    var passwordLabel = computed(function () {
      return newDs.kind === 'databricks' ? 'Token' : 'Password';
    });
    var showPort = computed(function () {
      return ['postgres', 'mysql', 'redshift', 'clickhouse'].indexOf(newDs.kind) !== -1;
    });
    var showCreds = computed(function () {
      return newDs.kind !== 'sqlite' && newDs.kind !== 'bigquery';
    });
    var showDatabase = computed(function () {
      return ['postgres', 'mysql', 'redshift', 'snowflake', 'clickhouse'].indexOf(newDs.kind) !== -1;
    });
    var showSchema = computed(function () {
      return newDs.kind !== 'sqlite';
    });
    var showWarehouse = computed(function () { return newDs.kind === 'snowflake'; });
    var showHttpPath  = computed(function () { return newDs.kind === 'databricks'; });

    function resetDsForm() {
      newDs.id = ''; newDs.name = ''; newDs.kind = 'postgres';
      newDs.host = ''; newDs.port = 5432;
      newDs.username = ''; newDs.password = '';
      newDs.database_name = ''; newDs.schema_name = '';
      newDs.warehouse = ''; newDs.http_path = '';
      newDs.pool_size = 0; newDs.query_timeout = 0;
    }

    function saveDs() {
      dsError.value = '';
      if (!newDs.id.trim() || !newDs.name.trim() || !newDs.kind) {
        dsError.value = 'ID, name, and kind are required.';
        return;
      }
      var payload = {
        id: newDs.id.trim(), name: newDs.name.trim(), kind: newDs.kind,
        host: newDs.host, port: newDs.port,
        username: newDs.username, password: newDs.password,
        database_name: newDs.database_name, schema_name: newDs.schema_name,
        pool_size: newDs.pool_size, query_timeout: newDs.query_timeout,
      };
      var extra = {};
      if (newDs.warehouse) extra.warehouse = newDs.warehouse;
      if (newDs.http_path) extra.http_path = newDs.http_path;
      if (Object.keys(extra).length) payload.extra = extra;

      AppStore.saveAdminDatasource(payload)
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
          if (data.ok) { AppStore.loadTableList(); refreshDs(); }
        })
        .catch(function () {});
    }

    // Load data when the modal opens or tab switches
    watch(function () { return store.adminOpen; }, function (open) {
      if (open) {
        if (tab.value === 'users') refreshUsers();
        else refreshDs();
      }
    });
    watch(tab, function (t) {
      if (!store.adminOpen) return;
      if (t === 'users') refreshUsers();
      else refreshDs();
    });

    return {
      store: store, tab: tab,
      // users
      users: users, newUsername: newUsername, newPassword: newPassword,
      newRole: newRole, addError: addError, expandedUserId: expandedUserId,
      allDatasources: allDatasources,
      setRole: setRole, addUser: addUser, deleteUser: deleteUser,
      toggleExpand: toggleExpand, isBlacklisted: isBlacklisted, toggleBlacklist: toggleBlacklist,
      // datasources
      datasources: datasources, dsError: dsError, dsFlash: dsFlash,
      newDs: newDs, KINDS: KINDS,
      hostLabel: hostLabel, schemaLabel: schemaLabel, passwordLabel: passwordLabel,
      showPort: showPort, showCreds: showCreds, showDatabase: showDatabase,
      showSchema: showSchema, showWarehouse: showWarehouse, showHttpPath: showHttpPath,
      saveDs: saveDs, deleteDs: deleteDs,
    };
  },
  template: `
    <div class="admin-modal" v-show="store.adminOpen" @click.self="store.adminOpen = false">
      <div class="admin-box">
        <div class="admin-head">
          <div class="admin-tabs">
            <button class="admin-tab" :class="{ active: tab === 'users' }" @click="tab = 'users'">Users</button>
            <button class="admin-tab" :class="{ active: tab === 'datasources' }" @click="tab = 'datasources'">Datasources</button>
          </div>
          <button class="icon-btn" title="Close" @click="store.adminOpen = false">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <!-- Users tab -->
        <template v-if="tab === 'users'">
          <div class="admin-scroll">
            <div v-if="!users.length" class="admin-empty">No users yet.</div>
            <table v-else class="admin-table">
              <thead>
                <tr><th>Username</th><th>Role</th><th>Restrict</th><th></th></tr>
              </thead>
              <tbody>
                <template v-for="u in users" :key="u.id">
                  <tr :class="{ 'admin-row-expanded': expandedUserId === u.id }">
                    <td>{{ u.username }}</td>
                    <td>
                      <select v-if="u.username !== store.authUser"
                              class="admin-role-select" :class="'admin-role-' + u.role"
                              :value="u.role" @change="setRole(u.id, $event.target.value)">
                        <option value="viewer">viewer</option>
                        <option value="editor">editor</option>
                        <option value="admin">admin</option>
                      </select>
                      <span v-else class="admin-role" :class="'admin-role-' + u.role">{{ u.role }}</span>
                    </td>
                    <td class="admin-restrict-td">
                      <button v-if="allDatasources.length > 0 && u.role !== 'admin' && u.username !== store.authUser"
                              class="admin-restrict-btn"
                              :class="{ active: (u.ds_blacklist || []).length > 0 }"
                              :title="(u.ds_blacklist || []).length > 0 ? 'Datasource restrictions active' : 'Restrict datasources'"
                              @click="toggleExpand(u.id)">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <ellipse cx="12" cy="5" rx="9" ry="3"></ellipse>
                          <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path>
                          <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path>
                        </svg>
                      </button>
                    </td>
                    <td class="admin-actions">
                      <button class="admin-del-btn"
                              :disabled="u.username === store.authUser"
                              title="Delete user"
                              @click="deleteUser(u.id, u.username)">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <polyline points="3 6 5 6 21 6"></polyline>
                          <path d="M19 6l-1 14H6L5 6"></path>
                          <path d="M10 11v6"></path><path d="M14 11v6"></path>
                        </svg>
                      </button>
                    </td>
                  </tr>
                  <tr v-if="expandedUserId === u.id && u.role !== 'admin' && u.username !== store.authUser" class="admin-blacklist-row">
                    <td colspan="4">
                      <div class="admin-blacklist-panel">
                        <div class="admin-blacklist-label">Block datasource access for <strong>{{ u.username }}</strong>:</div>
                        <div class="admin-blacklist-list">
                          <label v-for="ds in allDatasources" :key="ds.id" class="admin-blacklist-item">
                            <input type="checkbox"
                                   :checked="isBlacklisted(u, ds.id)"
                                   @change="toggleBlacklist(u, ds.id)">
                            <span>{{ ds.name }}</span>
                            <span class="admin-blacklist-id">{{ ds.id }}</span>
                          </label>
                        </div>
                      </div>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>

          <div class="admin-add-user">
            <input type="text" placeholder="Username" autocomplete="off" v-model="newUsername">
            <input type="password" placeholder="Password" autocomplete="new-password" v-model="newPassword">
            <select v-model="newRole">
              <option value="viewer">Viewer</option>
              <option value="editor">Editor</option>
              <option value="admin">Admin</option>
            </select>
            <button id="add-user-btn" @click="addUser()">Add</button>
          </div>
          <div v-if="addError" class="admin-err">{{ addError }}</div>
        </template>

        <!-- Datasources tab -->
        <template v-else>
          <div class="admin-scroll">
            <div v-if="!datasources.length" class="admin-empty">No datasources yet. Add one below.</div>
            <table v-else class="admin-table">
              <thead>
                <tr><th>ID</th><th>Name</th><th>Kind</th><th>Host</th><th></th></tr>
              </thead>
              <tbody>
                <tr v-for="ds in datasources" :key="ds.id">
                  <td class="admin-ds-id">{{ ds.id }}</td>
                  <td>{{ ds.name }}</td>
                  <td><span class="admin-ds-kind">{{ ds.kind }}</span></td>
                  <td class="admin-ds-host">{{ ds.host || '—' }}</td>
                  <td class="admin-actions">
                    <button class="admin-del-btn" title="Remove datasource" @click="deleteDs(ds.id, ds.name)">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6l-1 14H6L5 6"></path>
                        <path d="M10 11v6"></path><path d="M14 11v6"></path>
                      </svg>
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="admin-add-ds">
            <div class="admin-ds-form">
              <div class="admin-ds-row2">
                <label class="admin-ds-field">
                  <span>ID</span>
                  <input type="text" placeholder="e.g. mydb" autocomplete="off" v-model="newDs.id">
                </label>
                <label class="admin-ds-field">
                  <span>Name</span>
                  <input type="text" placeholder="Display name" autocomplete="off" v-model="newDs.name">
                </label>
              </div>
              <label class="admin-ds-field admin-ds-full">
                <span>Kind</span>
                <select v-model="newDs.kind">
                  <option v-for="k in KINDS" :key="k" :value="k">{{ k }}</option>
                </select>
              </label>
              <div class="admin-ds-row2">
                <label class="admin-ds-field" :class="{ 'admin-ds-full': !showPort }">
                  <span>{{ hostLabel }}</span>
                  <input type="text" autocomplete="off" v-model="newDs.host">
                </label>
                <label v-if="showPort" class="admin-ds-field">
                  <span>Port</span>
                  <input type="number" v-model.number="newDs.port">
                </label>
              </div>
              <div v-if="showCreds" class="admin-ds-row2">
                <label class="admin-ds-field">
                  <span>Username</span>
                  <input type="text" autocomplete="off" v-model="newDs.username">
                </label>
                <label class="admin-ds-field">
                  <span>{{ passwordLabel }}</span>
                  <input type="password" autocomplete="new-password" v-model="newDs.password">
                </label>
              </div>
              <div class="admin-ds-row2">
                <label v-if="showDatabase" class="admin-ds-field">
                  <span>Database</span>
                  <input type="text" autocomplete="off" v-model="newDs.database_name">
                </label>
                <label v-if="showSchema" class="admin-ds-field" :class="{ 'admin-ds-full': !showDatabase }">
                  <span>{{ schemaLabel }}</span>
                  <input type="text" autocomplete="off" v-model="newDs.schema_name">
                </label>
              </div>
              <label v-if="showWarehouse" class="admin-ds-field admin-ds-full">
                <span>Warehouse</span>
                <input type="text" autocomplete="off" v-model="newDs.warehouse">
              </label>
              <label v-if="showHttpPath" class="admin-ds-field admin-ds-full">
                <span>HTTP Path</span>
                <input type="text" placeholder="/sql/1.0/warehouses/…" autocomplete="off" v-model="newDs.http_path">
              </label>
            </div>
            <div class="admin-ds-footer">
              <span v-if="dsFlash" class="admin-ds-flash">{{ dsFlash }}</span>
              <button class="admin-ds-add-btn" @click="saveDs()">Add datasource</button>
            </div>
          </div>
          <div v-if="dsError" class="admin-err">{{ dsError }}</div>
        </template>
      </div>
    </div>
  `
};
