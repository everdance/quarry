// MessageBubble — renders one message row (user / agent / error)
window.AppComponents = window.AppComponents || {};
window.AppComponents.MessageBubble = {
  props: ['msg', 'msgIndex'],
  components: { 'code-trace': window.AppComponents.CodeTrace },
  setup: function (props) {
    var store = AppStore.store;
    var computed = Vue.computed;
    function fileUrl(name) {
      var session = store.currentSession;
      return session ? AppStore.apiFileUrl(session, name) : '#';
    }
    // Resolve datasource IDs to display names using the sidebar's tableList
    var dsNames = computed(function () {
      var ids = (props.msg && props.msg.datasources) || [];
      return ids.map(function (id) {
        var entry = store.tableList.find(function (t) { return (t.datasource || 'default') === id; });
        return (entry && entry.datasource_name) || id;
      });
    });
    function onBubbleClick(event) {
      var result = props.msg.result;
      if (!result || !result.rows || !result.rows.length) return;
      if (event.target.closest('a.msg-file-link')) return;
      AppStore.selectMessage(props.msgIndex);
    }
    function onDataBtnClick(event) {
      event.stopPropagation();
      AppStore.selectMessage(props.msgIndex);
    }
    return { store: store, renderMarkdown: AppUtils.renderMarkdown, fileUrl: fileUrl, onBubbleClick: onBubbleClick, onDataBtnClick: onDataBtnClick, dsNames: dsNames };
  },
  template: `
    <div class="msg" :class="[msg.role === 'user' ? 'user' : 'agent', { active: msgIndex === store.activeMessageIndex }]">
      <div class="row">
        <div v-if="msg.role === 'user'" class="bubble">{{ msg.text }}</div>

        <div v-else-if="msg.role === 'agent'" class="bubble"
             :class="{ 'has-data': msg.result && msg.result.rows && msg.result.rows.length > 0 }"
             @click="onBubbleClick($event)">
          <span v-if="msg.text" v-html="renderMarkdown(msg.text) || msg.text"></span>
          <div class="msg-bubble-footer">
            <span v-if="msg.duration" class="msg-duration">{{ (msg.duration / 1000).toFixed(1) }}s</span>
            <span v-for="name in dsNames" :key="name" class="msg-ds-chip">{{ name }}</span>
            <a v-if="msg.fileRef" class="msg-file-link"
               :href="fileUrl(msg.fileRef)" :download="msg.fileRef">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                <polyline points="7 10 12 15 17 10"></polyline>
                <line x1="12" y1="15" x2="12" y2="3"></line>
              </svg>
            </a>
            <button v-if="msg.result && msg.result.rows && msg.result.rows.length > 0" class="msg-data-btn" :class="{ active: msgIndex === store.activeMessageIndex }"
                    @click="onDataBtnClick($event)" title="View data">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2"></rect>
                <line x1="3" y1="9" x2="21" y2="9"></line>
                <line x1="3" y1="15" x2="21" y2="15"></line>
                <line x1="9" y1="9" x2="9" y2="21"></line>
              </svg>
            </button>
          </div>
          <code-trace v-if="store.showCodeTrace && msg.steps && msg.steps.length" :steps="msg.steps" />
        </div>

        <div v-else-if="msg.role === 'error'" class="bubble error">
          {{ msg.text || 'Error' }}
        </div>
      </div>
    </div>
  `
};
