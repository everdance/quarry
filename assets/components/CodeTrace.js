// CodeTrace — collapsible <details> showing Jo program(s) + output
window.AppComponents = window.AppComponents || {};
window.AppComponents.CodeTrace = {
  props: ['steps'],
  setup: function (props) {
    var reactive = Vue.reactive;
    var expanded = reactive({});
    var copied = reactive({});

    function toggleExpand(i) {
      expanded[i] = !expanded[i];
    }
    function copyCode(i, code) {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(code);
        copied[i] = true;
        setTimeout(function () { copied[i] = false; }, 1200);
      }
    }

    return {
      expanded: expanded,
      copied: copied,
      toggleExpand: toggleExpand,
      copyCode: copyCode,
      highlightJo: AppUtils.highlightJo,
    };
  },
  template: `
    <details class="trace">
      <summary>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="chev">
          <polyline points="9 18 15 12 9 6"></polyline>
        </svg>
        <span>Ran {{ steps.length }} program{{ steps.length === 1 ? '' : 's' }}</span>
      </summary>

      <div class="trace-step" v-for="(st, i) in steps" :key="i">
        <div class="lbl" v-if="steps.length > 1">Program {{ i + 1 }}</div>

        <div class="trace-code">
          <pre v-html="highlightJo(st.code || '')"></pre>
          <div class="trace-btns">
            <button class="trace-btn" @click="copyCode(i, st.code || '')">
              {{ copied[i] ? 'Copied' : 'Copy' }}
            </button>
          </div>
        </div>

        <template v-if="st.output">
          <div class="lbl">Output</div>
          <div class="collapsible" :class="{ clamped: st.output.split('\\n').length > 4, expanded: expanded[i] }"
               :style="st.output.split('\\n').length > 4 ? '--max-lines:4' : ''">
            <div class="collapsible-body trace-out">{{ st.output }}</div>
            <button v-if="st.output.split('\\n').length > 4" class="show-more" @click="toggleExpand(i)">
              {{ expanded[i] ? 'Show less' : 'Show ' + (st.output.split('\\n').length - 4) + ' more line' + (st.output.split('\\n').length - 4 === 1 ? '' : 's') }}
            </button>
          </div>
        </template>
      </div>
    </details>
  `
};
