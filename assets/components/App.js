// App — root component; auth gate + layout shell
window.AppComponents = window.AppComponents || {};
window.AppComponents.App = {
  components: {
    'login-overlay': window.AppComponents.LoginOverlay,
    'sidebar':       window.AppComponents.Sidebar,
    'chat-pane':     window.AppComponents.ChatPane,
    'data-pane':     window.AppComponents.DataPane,
    'datasources-modal': window.AppComponents.DatasourcesModal,
    'users-modal':   window.AppComponents.UsersModal,
    'audit-modal':   window.AppComponents.AuditModal,
    'password-modal': window.AppComponents.PasswordModal,
  },
  setup: function () {
    var store = AppStore.store;
    var watch = Vue.watch;
    var onMounted = Vue.onMounted;

    // Sync sidebarCollapsed → body.collapsed CSS class
    watch(function () { return store.sidebarCollapsed; }, function (collapsed) {
      document.body.classList.toggle('collapsed', collapsed);
    });

    onMounted(function () {
      AppStore.checkAuth();
      document.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'D') {
          e.preventDefault();
          store.showCodeTrace = !store.showCodeTrace;
        }
      });
    });

    return { store: store };
  },
  template: `
    <login-overlay v-if="!store.authenticated" />

    <template v-else>
      <sidebar />

      <!-- Sidebar re-open button (shown when collapsed) -->
      <button class="icon-btn opener" aria-label="Open panel"
              @click="store.sidebarCollapsed = false">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="3" y1="6" x2="21" y2="6"></line>
          <line x1="3" y1="12" x2="21" y2="12"></line>
          <line x1="3" y1="18" x2="21" y2="18"></line>
        </svg>
      </button>

      <chat-pane />
      <data-pane />
      <datasources-modal />
      <users-modal />
      <audit-modal />
      <password-modal />
    </template>
  `
};
