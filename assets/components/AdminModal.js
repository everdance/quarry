// AdminModal — user management panel
window.AppComponents = window.AppComponents || {};
window.AppComponents.AdminModal = {
  setup: function () {
    var ref = Vue.ref;
    var computed = Vue.computed;
    var watch = Vue.watch;

    var store = AppStore.store;
    var users = ref([]);
    var newUsername = ref('');
    var newPassword = ref('');
    var newRole = ref('viewer');
    var addError = ref('');
    var expandedUserId = ref(null);

    function refresh() {
      AppStore.loadAdminUsers().then(function (list) { users.value = list; });
    }

    // Load users when the modal opens
    watch(function () { return store.adminOpen; }, function (open) {
      if (open) refresh();
    });

    // All datasource IDs available in this deployment (from sidebar table list)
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
      AppStore.setUserRole(id, role).then(function (data) { if (data.ok) refresh(); });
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
          refresh();
        })
        .catch(function () { addError.value = 'Request failed.'; });
    }

    function deleteUser(id, username) {
      if (!confirm('Delete user "' + username + '"?')) return;
      AppStore.deleteAdminUser(id)
        .then(function (data) { if (data.ok) refresh(); })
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
        .then(function (data) { if (data.ok) refresh(); })
        .catch(function () {});
    }

    return {
      store: store,
      users: users,
      newUsername: newUsername,
      newPassword: newPassword,
      newRole: newRole,
      addError: addError,
      expandedUserId: expandedUserId,
      allDatasources: allDatasources,
      setRole: setRole,
      addUser: addUser,
      deleteUser: deleteUser,
      toggleExpand: toggleExpand,
      isBlacklisted: isBlacklisted,
      toggleBlacklist: toggleBlacklist,
    };
  },
  template: `
    <div class="admin-modal" v-show="store.adminOpen" @click.self="store.adminOpen = false">
      <div class="admin-box">
        <div class="admin-head">
          <span class="admin-title">Users</span>
          <button class="icon-btn" title="Close" @click="store.adminOpen = false">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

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
      </div>
    </div>
  `
};
