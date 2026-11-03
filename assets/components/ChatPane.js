// ChatPane — message list, streaming bubbles, composer
window.AppComponents = window.AppComponents || {};
window.AppComponents.ChatPane = {
  components: { 'message-bubble': window.AppComponents.MessageBubble },
  setup: function () {
    var ref = Vue.ref;
    var watch = Vue.watch;
    var nextTick = Vue.nextTick;

    var store = AppStore.store;
    var mainEl = ref(null);
    var textareaEl = ref(null);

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

    return {
      store: store,
      mainEl: mainEl,
      textareaEl: textareaEl,
      onKeyDown: onKeyDown,
      onInput: onInput,
      onSend: onSend,
      renderMarkdown: AppUtils.renderMarkdown,
    };
  },
  template: `
    <div class="chat">
      <main ref="mainEl">
        <!-- Empty state -->
        <div v-show="!store.messages.length && store.streamPhase === 'idle' && !store.historyLoading"
             class="empty">
          Ask the agent anything about your data.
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
            placeholder="Ask about your data\u2026"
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
