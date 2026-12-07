// PasswordModal — change your own password (any signed-in user).
// Opened from the key icon in the sidebar footer. Other sessions of the user
// are signed out by the server; this one stays.
window.AppComponents = window.AppComponents || {};
window.AppComponents.PasswordModal = {
  setup: function () {
    var ref = Vue.ref;
    var watch = Vue.watch;
    var store = AppStore.store;

    var current = ref('');
    var next = ref('');
    var confirmNext = ref('');
    var error = ref('');
    var done = ref(false);
    var saving = ref(false);

    watch(function () { return store.passwordOpen; }, function (open) {
      if (open) {
        current.value = ''; next.value = ''; confirmNext.value = '';
        error.value = ''; done.value = false;
      }
    });

    function close() { store.passwordOpen = false; }

    function save() {
      error.value = '';
      if (!current.value || !next.value) { error.value = 'Enter your current and new password.'; return; }
      if (next.value !== confirmNext.value) { error.value = 'The new passwords don’t match.'; return; }
      saving.value = true;
      AppStore.changePassword(current.value, next.value)
        .then(function (data) {
          if (data.error) { error.value = data.error; return; }
          done.value = true;
        })
        .catch(function () { error.value = 'Request failed.'; })
        .finally(function () { saving.value = false; });
    }

    return {
      store: store, current: current, next: next, confirmNext: confirmNext,
      error: error, done: done, saving: saving, close: close, save: save,
    };
  },
  template: `
    <div class="admin-modal" v-show="store.passwordOpen" @click.self="close()">
      <div class="admin-box password-box">
        <div class="admin-head">
          <span class="admin-title">Change password</span>
          <button class="icon-btn" title="Close" @click="close()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
        <div v-if="done" class="password-done">
          Password changed. Your other sessions have been signed out.
        </div>
        <form v-else class="admin-ds-form password-form" @submit.prevent="save()">
          <label class="admin-ds-field">
            <span>Current password</span>
            <input type="password" autocomplete="current-password" v-model="current">
          </label>
          <label class="admin-ds-field">
            <span>New password</span>
            <input type="password" autocomplete="new-password" v-model="next">
          </label>
          <label class="admin-ds-field">
            <span>New password, again</span>
            <input type="password" autocomplete="new-password" v-model="confirmNext">
          </label>
          <div v-if="error" class="admin-err password-err">{{ error }}</div>
          <div class="admin-ds-form-footer password-footer">
            <button type="button" class="admin-ds-cancel-btn" @click="close()">Cancel</button>
            <button type="submit" class="admin-ds-save-btn" :disabled="saving">{{ saving ? 'Saving…' : 'Change' }}</button>
          </div>
        </form>
      </div>
    </div>
  `
};
