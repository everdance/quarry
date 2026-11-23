// LoginOverlay — auth wall shown when not authenticated
window.AppComponents = window.AppComponents || {};
window.AppComponents.LoginOverlay = {
  setup: function () {
    var ref = Vue.ref;

    var username = ref('');
    var password = ref('');
    var error = ref('');
    var busy = ref(false);

    function onSubmit() {
      if (busy.value) return;
      error.value = '';
      busy.value = true;
      AppStore.login(username.value.trim(), password.value)
        .then(function (result) {
          busy.value = false;
          if (!result.ok) error.value = result.error || 'Invalid credentials';
        })
        .catch(function (err) {
          busy.value = false;
          error.value = err && err.message ? err.message : 'Connection error';
        });
    }

    return { username: username, password: password, error: error, busy: busy, onSubmit: onSubmit };
  },
  template: `
    <div class="login-overlay">
      <div class="login-box">
        <div class="login-eyebrow">typescope</div>
        <div class="login-brand">Data Agent</div>
        <div class="login-sub">All your data, one conversation</div>
        <form id="login-form" autocomplete="on" @submit.prevent="onSubmit()">
          <input type="text" placeholder="Username" autocomplete="username" required v-model="username">
          <input type="password" placeholder="Password" autocomplete="current-password" required v-model="password">
          <button id="login-btn" type="submit" :disabled="busy">{{ busy ? 'Signing in\u2026' : 'Sign in' }}</button>
          <div v-if="error" class="login-err">{{ error }}</div>
        </form>
        <div class="login-hint">Powered by <span class="mark">HARPE</span></div>
      </div>
    </div>
  `
};
