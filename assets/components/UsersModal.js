// UsersModal — admin panel for user management
window.AppComponents = window.AppComponents || {};
window.AppComponents.UsersModal = {
  setup: function () {
    var ref = Vue.ref;
    var watch = Vue.watch;

    var store = AppStore.store;

    var users = ref([]);
    var newUsername = ref('');
    var newPassword = ref('');
    var newRole = ref('user');
    var addError = ref('');
    var accessError = ref('');
    var userError = ref('');
    var expandedUserId = ref(null);
    var allDatasources = ref([]);

    function refreshUsers() {
      AppStore.loadAdminUsers().then(function (list) { users.value = list; });
    }

    // Every source (not only ones with loaded tables), with its own scope
    // as a hint for limited grants.
    function refreshDatasources() {
      AppStore.loadAdminDatasources().then(function (list) {
        allDatasources.value = list.map(function (d) {
          var extra = {};
          try { extra = JSON.parse(d.extra || '{}'); } catch (e) {}
          return { id: d.id, name: d.name, kind: d.kind, scope: extra.scope || d.schema_name || '' };
        });
      });
    }

    function setRole(id, role) {
      userError.value = '';
      AppStore.setUserRole(id, role)
        .then(function (data) { if (data.error) userError.value = data.error; refreshUsers(); })
        .catch(function () { userError.value = 'Request failed.'; refreshUsers(); });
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
      userError.value = '';
      AppStore.deleteAdminUser(id)
        .then(function (data) { if (data.error) userError.value = data.error; else refreshUsers(); })
        .catch(function () { userError.value = 'Request failed.'; });
    }

    function toggleExpand(userId) {
      expandedUserId.value = expandedUserId.value === userId ? null : userId;
      resetUserId.value = null;
    }

    // Set another user's password (they are signed out everywhere). Your
    // own goes through Change password in the sidebar footer.
    var resetUserId = ref(null);
    var resetPassword = ref('');
    var resetMsg = ref('');
    function toggleReset(userId) {
      resetUserId.value = resetUserId.value === userId ? null : userId;
      resetPassword.value = '';
      resetMsg.value = '';
      expandedUserId.value = null;
    }
    function saveReset(user) {
      resetMsg.value = '';
      if (!resetPassword.value) { resetMsg.value = 'Enter a new password.'; return; }
      AppStore.resetUserPassword(user.id, resetPassword.value)
        .then(function (data) {
          if (data.error) { resetMsg.value = data.error; return; }
          resetUserId.value = null;
          userError.value = '';
          flashMsg.value = 'Password set for ' + user.username + '. They have been signed out.';
          setTimeout(function () { flashMsg.value = ''; }, 4000);
        })
        .catch(function () { resetMsg.value = 'Request failed.'; });
    }
    var flashMsg = ref('');

    // A user's grant on a source; no grant = full read, no write.
    function grantOf(user, dsId) {
      var g = (user.access || {})[dsId];
      return g ? g : { access: 'full', scope: '', can_write: false };
    }

    function isRestricted(user) {
      var a = user.access || {};
      return Object.keys(a).some(function (k) { return a[k].access !== 'full'; });
    }

    // Save one grant. A limited grant without patterns is kept locally
    // until patterns are entered (the server refuses an empty one).
    function saveGrant(user, dsId, access, scope, canWrite) {
      accessError.value = '';
      var local = Object.assign({}, user.access || {});
      local[dsId] = { access: access, scope: scope, can_write: access !== 'none' && canWrite };
      user.access = local;
      if (access === 'limited' && !scope.trim()) return;
      AppStore.setUserAccess(user.id, dsId, access, scope.trim(), access !== 'none' && canWrite)
        .then(function (data) {
          if (data.error) { accessError.value = data.error; return; }
          refreshUsers();
        })
        .catch(function () { accessError.value = 'Request failed.'; });
    }

    var accessKinds = [
      { value: 'full',    label: 'Full',    title: 'Every table in the source' },
      { value: 'limited', label: 'Limited', title: 'Only the tables the patterns name' },
      { value: 'none',    label: 'None',    title: 'The source is hidden from this user' },
    ];

    function setAccessKind(user, dsId, access) {
      if (grantOf(user, dsId).access === access) return;
      var g = grantOf(user, dsId);
      saveGrant(user, dsId, access, g.scope || '', g.can_write);
    }
    function setScope(user, dsId, scope) {
      var g = grantOf(user, dsId);
      saveGrant(user, dsId, 'limited', scope, g.can_write);
    }
    function setWrite(user, dsId, canWrite) {
      var g = grantOf(user, dsId);
      saveGrant(user, dsId, g.access, g.scope || '', canWrite);
    }

    watch(function () { return store.usersOpen; }, function (open) {
      if (open) { refreshUsers(); refreshDatasources(); }
    });

    return {
      store: store,
      users: users, newUsername: newUsername, newPassword: newPassword,
      newRole: newRole, addError: addError, accessError: accessError, userError: userError, expandedUserId: expandedUserId,
      allDatasources: allDatasources,
      setRole: setRole, addUser: addUser, deleteUser: deleteUser,
      toggleExpand: toggleExpand, grantOf: grantOf,
      resetUserId: resetUserId, resetPassword: resetPassword, resetMsg: resetMsg, flashMsg: flashMsg,
      toggleReset: toggleReset, saveReset: saveReset, isRestricted: isRestricted,
      accessKinds: accessKinds, setAccessKind: setAccessKind, setScope: setScope, setWrite: setWrite,
    };
  },
  template: `
    <div class="admin-modal" v-show="store.usersOpen" @click.self="store.usersOpen = false">
      <div class="admin-box">
        <div class="admin-head">
          <span class="admin-title">Users</span>
          <button class="icon-btn" title="Close" @click="store.usersOpen = false">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <div class="admin-scroll">
          <div v-if="userError" class="admin-err admin-user-err">{{ userError }}</div>
          <div v-if="!users.length" class="admin-empty">No users yet.</div>
          <table v-else class="admin-table">
            <thead>
              <tr><th>Username</th><th>Role</th><th>Access</th><th></th></tr>
            </thead>
            <tbody>
              <template v-for="u in users" :key="u.id">
                <tr :class="{ 'admin-row-expanded': expandedUserId === u.id }">
                  <td>{{ u.username }}</td>
                  <td>
                    <select v-if="u.username !== store.authUser"
                            class="admin-role-select" :class="'admin-role-' + u.role"
                            :value="u.role" @change="setRole(u.id, $event.target.value)">
                      <option value="user">user</option>
                      <option value="admin">admin</option>
                    </select>
                    <span v-else class="admin-role" :class="'admin-role-' + u.role">{{ u.role }}</span>
                  </td>
                  <td class="admin-restrict-td">
                    <button v-if="allDatasources.length > 0 && u.role !== 'admin' && u.username !== store.authUser"
                            class="admin-restrict-btn"
                            :class="{ active: isRestricted(u) }"
                            :title="isRestricted(u) ? 'Data source access is restricted' : 'Data source access'"
                            @click="toggleExpand(u.id)">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <ellipse cx="12" cy="5" rx="9" ry="3"></ellipse>
                        <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path>
                        <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path>
                      </svg>
                    </button>
                  </td>
                  <td class="admin-actions">
                    <button v-if="u.username !== store.authUser" class="admin-del-btn admin-reset-btn"
                            :class="{ active: resetUserId === u.id }"
                            title="Set password"
                            @click="toggleReset(u.id)">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="7.5" cy="15.5" r="4.5"></circle>
                        <path d="M10.7 12.3 21 2"></path>
                        <path d="m16 7 3 3"></path>
                        <path d="m19 4 2 2"></path>
                      </svg>
                    </button>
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
                <tr v-if="resetUserId === u.id" class="admin-access-row">
                  <td colspan="4">
                    <form class="admin-reset-row" @submit.prevent="saveReset(u)">
                      <span>New password for <strong>{{ u.username }}</strong></span>
                      <input type="password" autocomplete="new-password" v-model="resetPassword">
                      <button type="submit" class="admin-ds-save-btn">Set</button>
                      <button type="button" class="admin-ds-cancel-btn" @click="toggleReset(u.id)">Cancel</button>
                    </form>
                    <div v-if="resetMsg" class="admin-err">{{ resetMsg }}</div>
                  </td>
                </tr>
                <tr v-if="expandedUserId === u.id && u.role !== 'admin' && u.username !== store.authUser" class="admin-access-row">
                  <td colspan="4">
                    <div class="admin-access-panel">
                      <div class="admin-access-label">Data source access for <strong>{{ u.username }}</strong></div>
                      <div class="admin-access-list">
                        <div v-for="ds in allDatasources" :key="ds.id" class="admin-access-item"
                             :class="'access-' + grantOf(u, ds.id).access">
                          <div class="admin-access-source">
                            <div class="admin-access-name">{{ ds.name }}</div>
                            <div class="admin-access-meta">
                              <span class="admin-ds-kind">{{ ds.kind }}</span>
                              <span class="admin-access-id">{{ ds.id }}</span>
                            </div>
                          </div>
                          <div class="admin-seg" role="radiogroup" :aria-label="'Access to ' + ds.name">
                            <button v-for="k in accessKinds" :key="k.value" type="button"
                                    class="admin-seg-btn" :class="['seg-' + k.value, { active: grantOf(u, ds.id).access === k.value }]"
                                    role="radio" :aria-checked="grantOf(u, ds.id).access === k.value"
                                    :title="k.title"
                                    @click="setAccessKind(u, ds.id, k.value)">{{ k.label }}</button>
                          </div>
                          <label class="admin-access-write" :class="{ disabled: grantOf(u, ds.id).access === 'none' }"
                                 title="Allow INSERT / UPDATE / DELETE on the tables this user can read">
                            <input type="checkbox"
                                   :disabled="grantOf(u, ds.id).access === 'none'"
                                   :checked="grantOf(u, ds.id).can_write"
                                   @change="setWrite(u, ds.id, $event.target.checked)">
                            Write
                          </label>
                          <div v-if="grantOf(u, ds.id).access === 'limited'" class="admin-access-patterns">
                            <input type="text" autocomplete="off" spellcheck="false"
                                   :value="grantOf(u, ds.id).scope"
                                   placeholder="e.g. sales, public.orders, !public.salaries"
                                   @change="setScope(u, ds.id, $event.target.value)">
                            <div class="admin-ds-help">
                              Schemas or schema.table, * and ? wildcards, ! to exclude. Enter to save.
                              <template v-if="ds.scope"> Within this source's scope: <code>{{ ds.scope }}</code></template>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div v-if="accessError" class="admin-access-err">{{ accessError }}</div>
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
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>
          <button id="add-user-btn" @click="addUser()">Add</button>
        </div>
        <div v-if="addError" class="admin-err">{{ addError }}</div>
        <div v-if="flashMsg" class="admin-flash-line">{{ flashMsg }}</div>
      </div>
    </div>
  `
};
