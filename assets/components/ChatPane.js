// ChatPane — message list, streaming bubbles, composer
window.AppComponents = window.AppComponents || {};
window.AppComponents.ChatPane = {
  components: { 'message-bubble': window.AppComponents.MessageBubble },
  setup: function () {
    var ref = Vue.ref;
    var watch = Vue.watch;
    var nextTick = Vue.nextTick;

    var store = AppStore.store;
    var computed = Vue.computed;
    var mainEl = ref(null);
    var textareaEl = ref(null);
    var fileInputEl = ref(null);
    var helpOpen = ref(false);
    var showScrollBtn = ref(false);
    var longChatDismissed = ref(false);
    var uploadStatus = ref('idle'); // 'idle' | 'uploading' | 'done' | 'error'
    var uploadLabel = ref('');
    var dragOver = ref(false);
    var dragCounter = 0;

    var LONG_CHAT_THRESHOLD = 20; // agent turns

    var showLongChatWarning = computed(function () {
      if (longChatDismissed.value) return false;
      var agentTurns = store.messages.filter(function (m) { return m.role === 'agent'; }).length;
      return agentTurns >= LONG_CHAT_THRESHOLD;
    });

    // Reset dismissed state when session changes
    watch(function () { return store.currentSession; }, function () {
      longChatDismissed.value = false;
    });

    var dsGroups = computed(function () {
      var order = [];
      var groups = {};
      store.tableList.forEach(function (tbl) {
        var dsId = tbl.datasource || 'default';
        if (!groups[dsId]) {
          groups[dsId] = { id: dsId, name: AppStore.dsDisplayName(dsId), tables: [] };
          order.push(dsId);
        }
        groups[dsId].tables.push(tbl.name);
      });
      return order.map(function (id) { return groups[id]; });
    });

    var starterPrompts = computed(function () {
      return store.starterQuestions;
    });

    function scrollDown() {
      nextTick(function () {
        if (mainEl.value) mainEl.value.scrollTop = mainEl.value.scrollHeight;
      });
    }

    function onMainScroll() {
      var el = mainEl.value;
      if (!el) return;
      showScrollBtn.value = el.scrollHeight - el.scrollTop - el.clientHeight > 80;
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
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (store.busy) {
          var text = store.inputText.trim();
          if (text) { store.queuedMessage = text; store.inputText = ''; }
        } else {
          onSend();
        }
      }
    }

    function clearQueue() {
      store.queuedMessage = '';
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

    function triggerFileInput() {
      if (fileInputEl.value) fileInputEl.value.click();
    }

    function handleFile(file) {
      if (!file) return;
      var name = file.name.toLowerCase();
      if (!name.endsWith('.csv') && !name.endsWith('.xlsx') && !name.endsWith('.xls')) {
        uploadStatus.value = 'error';
        uploadLabel.value = 'Only CSV and Excel (.csv, .xlsx, .xls) files are supported';
        return;
      }
      uploadStatus.value = 'uploading';
      uploadLabel.value = file.name;
      AppStore.uploadFile(file)
        .then(function (data) {
          if (data.ok) {
            uploadStatus.value = 'done';
            uploadLabel.value = data.table + ' (' + data.rowCount + ' rows)';
          } else {
            uploadStatus.value = 'error';
            uploadLabel.value = data.error || 'Upload failed';
          }
        })
        .catch(function () {
          uploadStatus.value = 'error';
          uploadLabel.value = 'Upload failed';
        });
    }

    function onFileSelected(e) {
      var file = e.target.files && e.target.files[0];
      if (file) { e.target.value = ''; handleFile(file); }
    }

    function onDragEnter(e) {
      if (!e.dataTransfer.types || e.dataTransfer.types.indexOf('Files') < 0) return;
      dragCounter++;
      dragOver.value = true;
    }

    function onDragLeave() {
      dragCounter--;
      if (dragCounter <= 0) { dragCounter = 0; dragOver.value = false; }
    }

    function onDrop(e) {
      dragCounter = 0;
      dragOver.value = false;
      var file = e.dataTransfer.files && e.dataTransfer.files[0];
      handleFile(file);
    }

    function onPaste(e) {
      var items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (var i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          e.preventDefault();
          handleFile(items[i].getAsFile());
          return;
        }
      }
    }

    return {
      store: store,
      mainEl: mainEl,
      textareaEl: textareaEl,
      fileInputEl: fileInputEl,
      onKeyDown: onKeyDown,
      onInput: onInput,
      onSend: onSend,
      scrollDown: scrollDown,
      onMainScroll: onMainScroll,
      renderMarkdown: AppUtils.renderMarkdown,
      dsGroups: dsGroups,
      starterPrompts: starterPrompts,
      insertTemplate: AppStore.insertTemplate,
      helpOpen: helpOpen,
      showScrollBtn: showScrollBtn,
      showLongChatWarning: showLongChatWarning,
      longChatDismissed: longChatDismissed,
      newChat: AppStore.newChat,
      triggerFileInput: triggerFileInput,
      onFileSelected: onFileSelected,
      uploadStatus: uploadStatus,
      uploadLabel: uploadLabel,
      dragOver: dragOver,
      onDragEnter: onDragEnter,
      onDragLeave: onDragLeave,
      onDrop: onDrop,
      onPaste: onPaste,
      retryBackend: AppStore.retryBackend,
      clearQueue: clearQueue,
    };
  },
  template: `
    <div class="chat" @dragenter.prevent="onDragEnter" @dragover.prevent @dragleave="onDragLeave" @drop.prevent="onDrop">
      <div v-if="dragOver" class="drag-overlay">
        <div class="drag-overlay-label">Drop CSV or Excel file to upload</div>
      </div>

      <div class="chat-toolbar" v-if="store.messages.length > 0">
        <button class="icon-btn chat-help-btn" :class="{ active: helpOpen }" title="Data sources &amp; hints"
                @click="helpOpen = !helpOpen">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
            <line x1="12" y1="17" x2="12.01" y2="17"></line>
          </svg>
        </button>
      </div>

      <!-- Help overlay: sibling to main, fills its flex slot when open -->
      <div v-if="helpOpen && store.messages.length > 0" class="welcome-overlay-pane">
        <div class="welcome">
          <div class="welcome-heading">
            What would you like to explore?
            <button class="welcome-close icon-btn" @click="helpOpen = false" title="Close">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
          <template v-if="!store.tableListLoading">
            <div v-if="dsGroups.length || store.dsErrors.length" class="welcome-ds-grid">
              <div v-for="ds in dsGroups" :key="ds.id" class="welcome-ds-card">
                <div class="welcome-ds-header">
                  <span class="ds-status-dot"
                        :class="store.dsStatusCache[ds.id] === false ? 'ds-status-err' : 'ds-status-ok'"></span>
                  <span class="welcome-ds-name">{{ ds.name }}</span>
                </div>
                <div class="welcome-ds-tables">
                  <button v-for="tbl in ds.tables.slice(0, 4)" :key="tbl"
                          class="welcome-tbl-chip"
                          @click="insertTemplate('Show me the first 10 rows from ' + tbl, false); helpOpen = false">
                    {{ tbl }}
                  </button>
                  <span v-if="ds.tables.length > 4" class="welcome-tbl-more">+{{ ds.tables.length - 4 }} more</span>
                </div>
              </div>
              <div v-for="ds in store.dsErrors" :key="ds.id" class="welcome-ds-error" :data-tooltip="ds.error">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="12" y1="8" x2="12" y2="12"></line>
                  <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
                {{ ds.name }} \u2014 Cannot connect to data source
              </div>
            </div>
            <div v-if="starterPrompts.length" class="welcome-prompts">
              <button v-for="p in starterPrompts" :key="p" class="welcome-prompt-chip"
                      @click="insertTemplate(p, false); helpOpen = false">{{ p }}</button>
            </div>
          </template>
          <div v-else class="welcome-loading"><span class="dot"></span>Loading\u2026</div>
        </div>
      </div>

      <main ref="mainEl" v-show="!helpOpen || !store.messages.length" @scroll="onMainScroll">
        <!-- Welcome screen (initial empty state only) -->
        <div v-if="!store.messages.length && store.streamPhase === 'idle' && !store.historyLoading"
             class="welcome">
          <template v-if="!store.tableListLoading">
            <div class="welcome-heading">What would you like to explore?</div>
            <div v-if="dsGroups.length || store.dsErrors.length" class="welcome-ds-grid">
              <div v-for="ds in dsGroups" :key="ds.id" class="welcome-ds-card">
                <div class="welcome-ds-header">
                  <span class="ds-status-dot"
                        :class="store.dsStatusCache[ds.id] === false ? 'ds-status-err' : 'ds-status-ok'"></span>
                  <span class="welcome-ds-name">{{ ds.name }}</span>
                </div>
                <div class="welcome-ds-tables">
                  <button v-for="tbl in ds.tables.slice(0, 4)" :key="tbl"
                          class="welcome-tbl-chip"
                          @click="insertTemplate('Show me the first 10 rows from ' + tbl, false)">
                    {{ tbl }}
                  </button>
                  <span v-if="ds.tables.length > 4" class="welcome-tbl-more">+{{ ds.tables.length - 4 }} more</span>
                </div>
              </div>
              <div v-for="ds in store.dsErrors" :key="ds.id" class="welcome-ds-error" :data-tooltip="ds.error">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="12" y1="8" x2="12" y2="12"></line>
                  <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
                {{ ds.name }} \u2014 Cannot connect to data source
              </div>
            </div>
            <div v-if="starterPrompts.length" class="welcome-prompts">
              <button v-for="p in starterPrompts" :key="p" class="welcome-prompt-chip"
                      @click="insertTemplate(p, false)">{{ p }}</button>
            </div>
          </template>
          <div v-else class="welcome-loading"><span class="dot"></span>Loading\u2026</div>
        </div>

        <!-- Loading history -->
        <div v-show="store.historyLoading" class="loading">
          <span class="dot"></span>Loading&hellip;
        </div>

        <!-- Committed messages -->
        <div id="messages">
          <message-bubble v-for="(msg, i) in store.messages" :key="i" :msg="msg" :msg-index="i" />

          <!-- Thinking / tool-call status (no bubble chrome — visually distinct from committed messages) -->
          <div class="msg agent" v-if="store.streamPhase === 'status'">
            <div class="row">
              <div class="stream-thinking">
                <span class="dot"></span>{{ store.streamStatus }}
              </div>
            </div>
          </div>

          <!-- Live agent streaming text with progress bar; shows active tool step below text -->
          <div class="msg agent" v-if="store.streamPhase === 'agent'">
            <div class="row">
              <div class="bubble stream-bubble">
                <div class="stream-progress"></div>
                <span v-html="renderMarkdown(store.streamAgentText) || store.streamAgentText"></span>
                <div v-if="store.streamStatus" class="stream-step">
                  <span class="dot"></span>{{ store.streamStatus }}
                </div>
              </div>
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

      <!-- Long chat warning banner -->
      <div v-if="showLongChatWarning" class="long-chat-banner">
        <span>This conversation is getting long — responses may slow down or lose earlier context.</span>
        <button class="long-chat-newchat" @click="newChat()">Start new chat</button>
        <button class="long-chat-dismiss icon-btn" @click="longChatDismissed = true" title="Dismiss">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>

      <button v-if="showScrollBtn" class="scroll-to-bottom" @click="scrollDown()" title="Scroll to bottom">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="5" x2="12" y2="19"></line>
          <polyline points="19 12 12 19 5 12"></polyline>
        </svg>
      </button>

      <!-- Offline banner -->
      <div v-if="store.backendOnline === false" class="offline-banner">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="1" y1="1" x2="23" y2="23"></line>
          <path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"></path>
          <path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"></path>
          <path d="M10.71 5.05A16 16 0 0 1 22.56 9"></path>
          <path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"></path>
          <path d="M8.53 16.11a6 6 0 0 1 6.95 0"></path>
          <line x1="12" y1="20" x2="12.01" y2="20"></line>
        </svg>
        <span>Connection lost &mdash; server is unreachable</span>
        <button class="offline-retry" @click="retryBackend()">Retry</button>
      </div>

      <footer>
        <div v-if="store.queuedMessage" class="queued-banner">
          <span class="queued-label">Queued:</span>
          <span class="queued-text">{{ store.queuedMessage }}</span>
          <button class="queued-dismiss icon-btn" @click="clearQueue()" title="Cancel queued message">&times;</button>
        </div>
        <div class="pending" style="display:none"></div>
        <div v-if="uploadStatus !== 'idle'" class="upload-status" :class="'upload-' + uploadStatus">
          <span v-if="uploadStatus === 'uploading'">Uploading {{ uploadLabel }}\u2026</span>
          <span v-else-if="uploadStatus === 'done'">Loaded: {{ uploadLabel }}</span>
          <span v-else-if="uploadStatus === 'error'">{{ uploadLabel }}</span>
          <button class="upload-dismiss icon-btn" @click="uploadStatus = 'idle'" title="Dismiss">&times;</button>
        </div>
        <div class="composer">
          <input ref="fileInputEl" type="file" accept=".csv,.xlsx,.xls" style="display:none"
                 @change="onFileSelected" />
          <button class="icon-btn composer-attach" title="Upload CSV or Excel" @click="triggerFileInput()" :disabled="store.busy || uploadStatus === 'uploading'">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path>
            </svg>
          </button>
          <textarea
            ref="textareaEl"
            rows="1"
            :placeholder="store.backendOnline === false ? 'Reconnecting\u2026' : store.busy ? 'Type to queue next message\u2026' : 'Ask about your data\u2026'"
            v-model="store.inputText"
            :disabled="store.backendOnline === false"
            @keydown="onKeyDown"
            @input="onInput"
            @paste="onPaste"
          ></textarea>
          <button id="send" :class="{ stop: store.busy }" aria-label="Send" @click="onSend()" :disabled="store.backendOnline === false && !store.busy">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="12" y1="19" x2="12" y2="5"></line>
              <polyline points="5 12 12 5 19 12"></polyline>
            </svg>
          </button>
        </div>
        <div class="hint">
          <span>Enter to send \u00b7 Shift+Enter for new line</span>
          <span v-if="dsGroups.length" class="hint-ds-chips">
            <span v-for="ds in dsGroups" :key="ds.id" class="hint-ds-chip">
              <span class="ds-status-dot" :class="store.dsStatusCache[ds.id] === false ? 'ds-status-err' : 'ds-status-ok'"></span>{{ ds.name }}
            </span>
          </span>
        </div>
      </footer>
    </div>
  `
};
