// ChatPane — message list, streaming bubbles, composer
window.AppComponents = window.AppComponents || {};
window.AppComponents.ChatPane = {
  components: { 'message-bubble': window.AppComponents.MessageBubble },
  setup: function () {
    var ref = Vue.ref;
    var computed = Vue.computed;
    var watch = Vue.watch;
    var nextTick = Vue.nextTick;
    var onMounted = Vue.onMounted;
    var onUnmounted = Vue.onUnmounted;

    var store = AppStore.store;
    var mainEl = ref(null);
    var textareaEl = ref(null);
    var dsDropdownOpen = ref(false);

    function scrollDown() {
      nextTick(function () {
        if (mainEl.value) mainEl.value.scrollTop = mainEl.value.scrollHeight;
      });
    }

    // Auto-scroll on new messages or stream updates
    watch([
      function () { return store.messages.length; },
      function () { return store.streamAgentText; },
      function () { return store.streamStatus; },
    ], scrollDown);

    // Auto-grow textarea + reset on programmatic changes (e.g. insertTemplate)
    watch(function () { return store.inputText; }, function () {
      nextTick(function () {
        if (textareaEl.value) {
          var el = textareaEl.value;
          el.style.height = 'auto';
          el.style.height = Math.min(el.scrollHeight, 160) + 'px';
        }
      });
    });

    function onKeyDown(e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend(); }
    }

    function onInput(e) {
      e.target.style.height = 'auto';
      e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px';
    }

    function onSend() {
      if (store.busy) {
        AppStore.cancelTurn();
      } else {
        AppStore.sendMessage();
      }
    }

    // ── Datasource switcher ───────────────────────────────────────────────────

    var dsGroups = computed(function () {
      var order = [], groups = {};
      store.tableList.forEach(function (tbl) {
        var id = tbl.datasource || 'default';
        if (!groups[id]) {
          groups[id] = { id: id, name: tbl.datasource_name || id };
          order.push(id);
        }
      });
      store.dsErrors.forEach(function (ds) {
        if (!groups[ds.id]) {
          groups[ds.id] = { id: ds.id, name: ds.name || ds.id };
          order.push(ds.id);
        }
      });
      return order.map(function (id) { return groups[id]; });
    });

    var currentDsName = computed(function () {
      var id = store.currentDatasource;
      if (!id) return '';
      var match = dsGroups.value.find(function (ds) { return ds.id === id; });
      return match ? match.name : id;
    });

    function isDsAvailable(dsId) {
      return store.dsStatusCache[dsId] !== false;
    }

    function toggleDsDropdown() {
      dsDropdownOpen.value = !dsDropdownOpen.value;
    }

    function selectDs(dsId) {
      AppStore.setDatasource(dsId);
      dsDropdownOpen.value = false;
    }

    function onDocClick() {
      dsDropdownOpen.value = false;
    }

    onMounted(function () { document.addEventListener('click', onDocClick); });
    onUnmounted(function () { document.removeEventListener('click', onDocClick); });

    return {
      store: store,
      mainEl: mainEl,
      textareaEl: textareaEl,
      dsGroups: dsGroups,
      currentDsName: currentDsName,
      dsDropdownOpen: dsDropdownOpen,
      isDsAvailable: isDsAvailable,
      toggleDsDropdown: toggleDsDropdown,
      selectDs: selectDs,
      onKeyDown: onKeyDown,
      onInput: onInput,
      onSend: onSend,
      renderMarkdown: AppUtils.renderMarkdown,
    };
  },
  template: `
    <div class="chat">
      <!-- Datasource bar -->
      <div class="ds-bar" v-if="dsGroups.length > 0">
        <div class="ds-bar-inner" @click.stop>
          <button class="ds-badge" @click="toggleDsDropdown()">
            <span class="ds-status-dot"
                  :class="store.currentDatasource && isDsAvailable(store.currentDatasource) ? 'ds-status-ok' : 'ds-status-err'">
            </span>
            <span class="ds-badge-name">{{ currentDsName || 'Select datasource' }}</span>
            <svg class="ds-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                 stroke-linecap="round" stroke-linejoin="round">
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </button>
          <div class="ds-dropdown" v-if="dsDropdownOpen">
            <button v-for="ds in dsGroups" :key="ds.id"
                    class="ds-dropdown-item" :class="{ active: ds.id === store.currentDatasource }"
                    @click="selectDs(ds.id)">
              <span class="ds-status-dot"
                    :class="isDsAvailable(ds.id) ? 'ds-status-ok' : 'ds-status-err'">
              </span>
              {{ ds.name }}
            </button>
          </div>
        </div>
      </div>

      <main ref="mainEl">
        <!-- Empty state -->
        <div v-show="!store.messages.length && store.streamPhase === 'idle' && !store.historyLoading"
             class="empty">
          Ask the agent anything about {{ currentDsName || 'your data' }}.
        </div>

        <!-- Loading history -->
        <div v-show="store.historyLoading" class="loading">
          <span class="dot"></span>Loading&hellip;
        </div>

        <!-- Committed messages -->
        <div id="messages">
          <message-bubble v-for="(msg, i) in store.messages" :key="i" :msg="msg" :msg-index="i" />

          <!-- Live status bubble (during thinking / tool calls) -->
          <div class="msg agent" v-if="store.streamPhase === 'status'">
            <div class="row">
              <div class="bubble notice">{{ store.streamStatus }}</div>
            </div>
          </div>

          <!-- Live agent streaming text -->
          <div class="msg agent" v-if="store.streamPhase === 'agent'">
            <div class="row">
              <div class="bubble" v-html="renderMarkdown(store.streamAgentText) || store.streamAgentText"></div>
            </div>
          </div>

          <!-- Error bubble (persists until next send) -->
          <div class="msg agent" v-if="store.streamPhase === 'error'">
            <div class="row">
              <div class="bubble error">{{ store.streamStatus }}</div>
            </div>
          </div>
        </div>
      </main>

      <footer>
        <div class="pending" style="display:none"></div>
        <div class="composer">
          <textarea
            ref="textareaEl"
            rows="1"
            :placeholder="'Ask about ' + (currentDsName || 'your data') + '\u2026'"
            v-model="store.inputText"
            :disabled="store.busy"
            @keydown="onKeyDown"
            @input="onInput"
          ></textarea>
          <button id="send" :class="{ stop: store.busy }" aria-label="Send" @click="onSend()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="12" y1="19" x2="12" y2="5"></line>
              <polyline points="5 12 12 5 19 12"></polyline>
            </svg>
          </button>
        </div>
        <div class="hint">Enter to send \u00b7 Shift+Enter for new line</div>
      </footer>
    </div>
  `
};
