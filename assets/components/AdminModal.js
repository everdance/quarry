// AdminModal — user management panel
window.AppComponents = window.AppComponents || {};
window.AppComponents.AdminModal = {
  setup: function () {
    var ref = Vue.ref;
    var watch = Vue.watch;

    var store = AppStore.store;
    var users = ref([]);
    var newUsername = ref('');
    var newPassword = ref('');
    var newRole = ref('viewer');
    var newCanWrite = ref(false);
    var addError = ref('');

    function refresh() {
      AppStore.loadAdminUsers().then(function (list) { users.value = list; });
    }

    // Load users when the modal opens
    watch(function () { return store.adminOpen; }, function (open) {
      if (open) refresh();
    });

    function setWrite(id, canWrite) {
      AppStore.setUserCanWrite(id, canWrite);
    }

    function addUser() {
      addError.value = '';
      var u = newUsername.value.trim();
      var p = newPassword.value;
      if (!u || !p) { addError.value = 'Username and password are required.'; return; }
      AppStore.addUser(u, p, newRole.value, newCanWrite.value)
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

    return {
      store: store,
      users: users,
      newUsername: newUsername,
      newPassword: newPassword,
      newRole: newRole,
      newCanWrite: newCanWrite,
      addError: addError,
      setWrite: setWrite,
      addUser: addUser,
      deleteUser: deleteUser,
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
              <tr><th>Username</th><th>Role</th><th>Write</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-for="u in users" :key="u.id">
                <td>{{ u.username }}</td>
                <td><span class="admin-role" :class="'admin-role-' + u.role">{{ u.role }}</span></td>
                <td class="admin-write-td">
                  <input type="checkbox" :checked="!!u.can_write"
                         @change="setWrite(u.id, $event.target.checked)">
                </td>
                <td class="admin-actions">
                  <button class="admin-del-btn" @click="deleteUser(u.id, u.username)">Delete</button>
                </td>
              </tr>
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
          <label class="admin-write-label">
            <input type="checkbox" v-model="newCanWrite"> Can write
          </label>
          <button id="add-user-btn" @click="addUser()">Add</button>
        </div>
        <div v-if="addError" class="admin-err">{{ addError }}</div>
      </div>
    </div>
  `
};
