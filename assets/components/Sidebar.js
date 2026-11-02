// Sidebar — session list + table explorer + footer
window.AppComponents = window.AppComponents || {};
window.AppComponents.Sidebar = {
  setup: function () {
    var store = AppStore.store;
    var TABLE_ACTIONS = AppStore.TABLE_ACTIONS;

    // Build datasource groups from tableList for rendering
    var computed = Vue.computed;

    var dsGroups = computed(function () {
      var order = [];
      var groups = {};
      store.tableList.forEach(function (tbl) {
        var dsId = tbl.datasource || 'default';
        if (!groups[dsId]) {
          groups[dsId] = { id: dsId, name: tbl.datasource_name || dsId, tables: [] };
          order.push(dsId);
        }
        groups[dsId].tables.push(tbl);
      });
      return order.map(function (id) { return groups[id]; });
    });

    function toggleDs(dsId) {
      store.dsOpen[dsId] = !store.dsOpen[dsId];
    }
    function toggleTable(name) {
      store.tablesOpen[name] = !store.tablesOpen[name];
    }

    var dsNameMap = Vue.computed(function () {
      var map = {};
      store.tableList.forEach(function (tbl) {
        var id = tbl.datasource || 'default';
        if (!map[id]) map[id] = tbl.datasource_name || id;
      });
      store.dsErrors.forEach(function (ds) {
        if (!map[ds.id]) map[ds.id] = ds.name || ds.id;
      });
      return map;
    });

    function dsNameFor(dsId) {
      return dsNameMap.value[dsId] || dsId;
    }

    return {
      store: store,
      dsGroups: dsGroups,
      TABLE_ACTIONS: TABLE_ACTIONS,
      toggleDs: toggleDs,
      toggleTable: toggleTable,
      dsNameFor: dsNameFor,
      openSession: AppStore.openSession,
      deleteSession: AppStore.deleteSession,
      newChat: AppStore.newChat,
      logout: AppStore.logout,
      insertTemplate: AppStore.insertTemplate,
      setDatasource: AppStore.setDatasource,
    };
  },
  template: `
    <aside id="sidebar">
      <div class="brand">
        <span class="agent-name" title="New chat" @click="newChat()">Data Agent</span>
        <button class="icon-btn" aria-label="Collapse" title="Collapse"
                @click="store.sidebarCollapsed = true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 18 9 12 15 6"></polyline>
          </svg>
        </button>
      </div>

      <div class="sidebar-middle">
        <!-- Table explorer -->
        <div class="tables-section">
          <!-- Unavailable datasources -->
          <div v-for="ds in store.dsErrors" :key="ds.id" class="panel-section ds-unavailable">
            <span class="ds-section-name">{{ ds.name }}</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="ds-warn-icon" :title="ds.error || 'unavailable'">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="8" x2="12" y2="12"></line>
              <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
          </div>

          <div class="tbl-empty" v-if="!store.tableList.length && !store.dsErrors.length">
            No accessible tables.
          </div>

          <!-- Datasource groups -->
          <template v-for="ds in dsGroups" :key="ds.id">
            <div class="panel-section section-toggle">
              <span class="ds-section-name" :class="{ 'ds-section-active': ds.id === store.currentDatasource }"
                    :title="ds.id === store.currentDatasource ? 'Active datasource' : 'Set as active datasource'"
                    @click.stop="setDatasource(ds.id)">
                <span class="ds-status-dot"
                      :class="store.dsStatusCache[ds.id] === false ? 'ds-status-err' : 'ds-status-ok'"
                      :title="store.dsStatusCache[ds.id] === false ? 'unavailable' : 'connected'">
                </span>
                {{ ds.name }}
              </span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="section-chev"
                   :style="!store.dsOpen[ds.id] ? 'transform:rotate(-90deg)' : ''"
                   @click.stop="toggleDs(ds.id)">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </div>

            <div class="ds-tables" v-show="store.dsOpen[ds.id]">
              <div class="tbl-item" v-for="tbl in ds.tables" :key="tbl.name">
                <div class="tbl-head" @click="toggleTable(tbl.name)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
                       class="tbl-chev" :class="{ open: store.tablesOpen[tbl.name] }">
                    <polyline points="9 18 15 12 9 6"></polyline>
                  </svg>
                  <span class="tbl-name" :title="tbl.can_write ? 'read / write' : 'read only'">{{ tbl.name }}</span>
                </div>
                <div class="tbl-detail" v-show="store.tablesOpen[tbl.name]">
                  <div class="tbl-cols">
                    <div class="tbl-col" v-for="col in tbl.columns || []" :key="col.name">
                      <span class="tbl-col-name">{{ col.name }}</span>
                      <span class="tbl-col-type">{{ col.type }}</span>
                      <span class="tbl-col-badges">
                        <span v-if="col.pk" class="tbl-badge pk">PK</span>
                        <span v-else-if="!col.nullable" class="tbl-badge nn">NN</span>
                      </span>
                    </div>
                  </div>
                  <div class="tbl-actions">
                    <button v-for="action in TABLE_ACTIONS" :key="action.id"
                            class="tbl-action-btn"
                            @click.stop="insertTemplate(action.tpl(tbl.name), action.send)">
                      {{ action.label }}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </div>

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
                      @click.stop="deleteSession(s.id)">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6l-1 14H6L5 6"></path>
                  <path d="M10 11v6"></path><path d="M14 11v6"></path>
                </svg>
              </button>
            </div>
            <div class="session-ds-chips" v-if="s.datasources && s.datasources.length">
              <span v-for="dsId in s.datasources" :key="dsId" class="session-ds-chip">
                {{ dsNameFor(dsId) }}
              </span>
            </div>
          </div>
        </div>
      </div><!-- /.sidebar-middle -->

      <div class="sidebar-footer">
        <div class="footer-user">
          <span class="footer-avatar">{{ store.authUser ? store.authUser[0].toUpperCase() : '?' }}</span>
          <span class="footer-username">{{ store.authUser }}</span>
        </div>
        <div class="footer-actions">
          <button v-if="store.authRole === 'admin'" class="footer-icon-btn" title="Users"
                  @click="store.adminOpen = true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="9" cy="7" r="4"></circle>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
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
