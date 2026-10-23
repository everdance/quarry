// MessageBubble — renders one message row (user / agent / error)
window.AppComponents = window.AppComponents || {};
window.AppComponents.MessageBubble = {
  props: ['msg'],
  components: { 'code-trace': window.AppComponents.CodeTrace },
  setup: function () {
    return { renderMarkdown: AppUtils.renderMarkdown };
  },
  template: `
    <div class="msg" :class="msg.role === 'user' ? 'user' : 'agent'">
      <div class="row">
        <div v-if="msg.role === 'user'" class="bubble">{{ msg.text }}</div>

        <div v-else-if="msg.role === 'agent'" class="bubble">
          <span v-if="msg.text" v-html="renderMarkdown(msg.text) || msg.text"></span>
          <code-trace v-if="msg.steps && msg.steps.length" :steps="msg.steps" />
        </div>

        <div v-else-if="msg.role === 'error'" class="bubble error">
          {{ msg.text || 'Error' }}
        </div>
      </div>
    </div>
  `
};
