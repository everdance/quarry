// MessageBubble — renders one message row (user / agent / error)
window.AppComponents = window.AppComponents || {};
window.AppComponents.MessageBubble = {
  props: ['msg'],
  components: { 'code-trace': window.AppComponents.CodeTrace },
  setup: function () {
    function fileUrl(name) {
      var session = AppStore.store.currentSession;
      return session ? AppStore.apiFileUrl(session, name) : '#';
    }
    return { renderMarkdown: AppUtils.renderMarkdown, fileUrl: fileUrl };
  },
  template: `
    <div class="msg" :class="msg.role === 'user' ? 'user' : 'agent'">
      <div class="row">
        <div v-if="msg.role === 'user'" class="bubble">{{ msg.text }}</div>

        <div v-else-if="msg.role === 'agent'" class="bubble">
          <span v-if="msg.text" v-html="renderMarkdown(msg.text) || msg.text"></span>
          <a v-if="msg.fileRef" class="msg-file-link"
             :href="fileUrl(msg.fileRef)" :download="msg.fileRef">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
            {{ msg.fileRef }}
          </a>
          <code-trace v-if="msg.steps && msg.steps.length" :steps="msg.steps" />
        </div>

        <div v-else-if="msg.role === 'error'" class="bubble error">
          {{ msg.text || 'Error' }}
        </div>
      </div>
    </div>
  `
};
