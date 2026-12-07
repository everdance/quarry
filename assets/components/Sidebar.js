// Sidebar — session list + footer
window.AppComponents = window.AppComponents || {};

function relativeTime(ts) {
  if (!ts) return '';
  var diff = (Date.now() / 1000) - ts;
  if (diff < 60)     return 'just now';
  if (diff < 3600)   return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400)  return Math.floor(diff / 3600) + 'h ago';
  if (diff < 604800) return Math.floor(diff / 86400) + 'd ago';
  var d = new Date(ts * 1000);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

window.AppComponents.Sidebar = {
  setup: function () {
    var store = AppStore.store;

    function dsNameFor(dsId) {
      return AppStore.dsDisplayName(dsId);
    }

    var deletingSessionId = Vue.ref(null);
    var deletingQueryId = Vue.ref(null);

    function confirmDeleteSession(id) {
      deletingSessionId.value = deletingSessionId.value === id ? null : id;
    }

    function cancelDeleteSession() {
      deletingSessionId.value = null;
    }

    function doDeleteSession(id) {
      AppStore.deleteSession(id);
      deletingSessionId.value = null;
    }

    function runSavedQuery(q) {
      AppStore.store.dataPane.visible = true;
      AppStore.runDirectQuery(q.datasource, q.sql);
    }

    function confirmDeleteQuery(id) {
      deletingQueryId.value = deletingQueryId.value === id ? null : id;
    }

    function cancelDeleteQuery() {
      deletingQueryId.value = null;
    }

    function doDeleteQuery(id) {
      AppStore.deleteSavedQuery(id);
      deletingQueryId.value = null;
    }

    return {
      store: store,
      dsNameFor: dsNameFor,
      openSession: AppStore.openSession,
      newChat: AppStore.newChat,
      logout: AppStore.logout,
      deletingSessionId: deletingSessionId,
      confirmDeleteSession: confirmDeleteSession,
      cancelDeleteSession: cancelDeleteSession,
      doDeleteSession: doDeleteSession,
      relativeTime: relativeTime,
      runSavedQuery: runSavedQuery,
      deletingQueryId: deletingQueryId,
      confirmDeleteQuery: confirmDeleteQuery,
      cancelDeleteQuery: cancelDeleteQuery,
      doDeleteQuery: doDeleteQuery,
    };
  },
  template: `
    <aside id="sidebar">
      <div class="brand">
        <div class="brand-mark" title="New chat" @click="newChat()">
          <span class="brand-company">Quarry</span>
        </div>
        <button class="icon-btn" aria-label="Collapse" title="Collapse"
                @click="store.sidebarCollapsed = true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
        </button>
      </div>

      <div class="sidebar-middle">
        <!-- New chat button -->
        <button class="newchat" @click="newChat()">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
            <path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4Z"></path>
          </svg>
          New chat
        </button>

        <!-- Session list -->
        <div class="panel-section">Recent</div>
        <div class="sessions">
          <div v-for="s in store.sessionList" :key="s.id"
               class="session-item" :class="{ active: s.id === store.currentSession }"
               @click="openSession(s.id)">
            <div class="session-item-row">
              <span class="session-title">{{ s.title || 'New chat' }}</span>
              <button class="session-delete" title="Delete"
                      @click.stop="confirmDeleteSession(s.id)">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6l-1 14H6L5 6"></path>
                  <path d="M10 11v6"></path><path d="M14 11v6"></path>
                </svg>
              </button>
            </div>
            <div v-if="s.time" class="session-time">{{ relativeTime(s.time) }}</div>
            <div class="session-ds-chips" v-if="s.datasources && s.datasources.length">
              <span v-for="dsId in s.datasources" :key="dsId" class="session-ds-chip">
                {{ dsNameFor(dsId) }}
              </span>
            </div>
            <div v-if="deletingSessionId === s.id" class="session-confirm-row">
              <button class="saved-query-confirm-yes" @click.stop="doDeleteSession(s.id)">Delete</button>
              <button class="saved-query-confirm-no" @click.stop="cancelDeleteSession()">Cancel</button>
            </div>
          </div>
        </div>
        <!-- Saved queries -->
        <template v-if="store.savedQueries.length">
          <div class="panel-section panel-section-sq">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
            </svg>
            Saved queries
          </div>
          <div class="saved-queries">
            <div v-for="q in store.savedQueries" :key="q.id" class="saved-query-item">
              <div class="saved-query-main" @click="runSavedQuery(q)">
                <span class="saved-query-name">{{ q.name }}</span>
                <span class="saved-query-ds">{{ dsNameFor(q.datasource) }}</span>
              </div>
              <button class="session-delete" title="Delete" @click.stop="confirmDeleteQuery(q.id)">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6l-1 14H6L5 6"></path>
                  <path d="M10 11v6"></path><path d="M14 11v6"></path>
                </svg>
              </button>
              <div v-if="deletingQueryId === q.id" class="session-confirm-row" @click.stop>
                <button class="saved-query-confirm-yes" @click="doDeleteQuery(q.id)">Delete</button>
                <button class="saved-query-confirm-no" @click="cancelDeleteQuery()">Cancel</button>
              </div>
            </div>
          </div>
        </template>
      </div><!-- /.sidebar-middle -->

      <div class="sidebar-footer">
        <div class="footer-user">
          <button type="button" class="footer-account" title="Change password"
                  @click="store.passwordOpen = true">
            <span class="footer-avatar">{{ store.authUser ? store.authUser[0].toUpperCase() : '?' }}</span>
            <span class="footer-username">{{ store.authUser }}</span>
          </button>
          <span v-if="store.version" class="footer-version" :title="'Quarry ' + store.version">v{{ store.version }}</span>
        </div>
        <div class="footer-actions">
          <button v-if="store.authRole === 'admin'" class="footer-icon-btn" title="Audit log"
                  @click="store.auditOpen = true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
              <polyline points="14 2 14 8 20 8"></polyline>
              <line x1="16" y1="13" x2="8" y2="13"></line>
              <line x1="16" y1="17" x2="8" y2="17"></line>
              <polyline points="10 9 9 9 8 9"></polyline>
            </svg>
          </button>
          <button v-if="store.authRole === 'admin'" class="footer-icon-btn" title="Data sources"
                  @click="store.datasourcesOpen = true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <ellipse cx="12" cy="5" rx="9" ry="3"></ellipse>
              <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path>
              <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path>
            </svg>
          </button>
          <button v-if="store.authRole === 'admin'" class="footer-icon-btn" title="Users"
                  @click="store.usersOpen = true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="9" cy="7" r="4"></circle>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
            </svg>
          </button>
          <button class="footer-icon-btn" title="Change password" @click="store.passwordOpen = true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="7.5" cy="15.5" r="4.5"></circle>
              <path d="M10.7 12.3 21 2"></path>
              <path d="m16 7 3 3"></path>
              <path d="m19 4 2 2"></path>
            </svg>
          </button>
          <button class="footer-icon-btn" title="Sign out" @click="logout()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16 17 21 12 16 7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
          </button>
        </div>
      </div>
    </aside>
  `
};
