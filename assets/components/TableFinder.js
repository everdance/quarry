// TableFinder — the help panel's table finder: search every source the user
// can see, browse a schema's tables, open one table's columns.
// Views: overview (source cards) · search hits · one schema's tables · one table.
// The ↻ button in a schema or a table resyncs that schema from the database
// (new and dropped tables, changed columns); with no schema, the whole
// source (admins only).
// Emits 'done' after Ask about it, which moves focus to the composer. Preview
// keeps the finder open: its button shows the query running, then where the
// rows went (the data pane opens beside it).
window.AppComponents = window.AppComponents || {};
window.AppComponents.TableFinder = {
  emits: ['done'],
  setup: function (props, ctx) {
    var ref = Vue.ref;
    var computed = Vue.computed;
    var watch = Vue.watch;
    var store = AppStore.store;

    var query = ref('');
    var view = ref({ kind: 'overview' });   // { kind: 'overview' | 'namespace' | 'table', ... }
    var back = [];                           // views to return to
    var search = ref({ loading: false, hits: [], total: 0, error: '' });
    var listing = ref({ loading: false, tables: [], total: 0, error: '' });
    var detail = ref({ loading: false, table: null, error: '' });
    var nsFilter = ref('');
    var copied = ref(false);
    var previewState = ref('');             // '' | 'running' | 'done'
    var expanded = ref({});                  // source id -> all its schemas shown
    var resyncing = ref({ busy: false, note: '', error: '' });
    var searchTimer = null;
    var searchSeq = 0;

    var searching = computed(function () {
      return view.value.kind === 'overview' && query.value.trim().length >= 2;
    });

    watch(query, function (q) {
      clearTimeout(searchTimer);
      if (q.trim().length < 2) { search.value = { loading: false, hits: [], total: 0, error: '' }; return; }
      search.value = Object.assign({}, search.value, { loading: true });
      searchTimer = setTimeout(function () {
        var seq = ++searchSeq;
        AppStore.catalogSearch(q.trim()).then(function (data) {
          if (seq !== searchSeq) return;   // a newer search is under way
          search.value = { loading: false, hits: data.hits || [], total: data.total || 0, error: data.error || '' };
        });
      }, 200);
    });

    // runDirectQuery clears directLoading when its result (or error) is shown.
    watch(function () { return store.dataPane.directLoading; }, function (loading) {
      if (!loading && previewState.value === 'running') previewState.value = 'done';
    });

    function go(next) { back.push(view.value); view.value = next; clearResync(); }

    function goBack() { view.value = back.length ? back.pop() : { kind: 'overview' }; clearResync(); }

    function home() { back = []; view.value = { kind: 'overview' }; clearResync(); }

    function clearResync() { resyncing.value = { busy: false, note: '', error: '' }; }

    function openNamespace(ds, dsName, ns) {
      go({ kind: 'namespace', ds: ds, dsName: dsName, ns: ns });
      nsFilter.value = '';
      listing.value = { loading: true, tables: [], total: 0, error: '' };
      loadPage(0);
    }

    function loadPage(offset) {
      var v = view.value;
      listing.value = Object.assign({}, listing.value, { loading: true });
      AppStore.catalogList(v.ds, v.ns, offset).then(function (data) {
        if (view.value !== v) return;
        if (data.error) { listing.value = { loading: false, tables: [], total: 0, error: data.error }; return; }
        listing.value = {
          loading: false, error: '', total: data.total,
          tables: offset === 0 ? data.tables : listing.value.tables.concat(data.tables)
        };
      });
    }

    function openTable(ds, dsName, name) {
      go({ kind: 'table', ds: ds, dsName: dsName, name: name });
      copied.value = false;
      previewState.value = '';
      loadDetail();
    }

    function loadDetail() {
      detail.value = { loading: true, table: null, error: '' };
      var v = view.value;
      AppStore.catalogDescribe(v.ds, v.name).then(function (data) {
        if (view.value !== v) return;
        detail.value = data.error ? { loading: false, table: null, error: data.error }
                                  : { loading: false, table: data, error: '' };
      });
    }

    // The schema the current view resyncs: the one listed, or the table's.
    // '' means the whole source, which only an admin may resync.
    function resyncNamespace() {
      var v = view.value;
      if (v.kind === 'namespace') return v.ns || '';
      return (detail.value.table && detail.value.table.namespace) || '';
    }

    var canResync = computed(function () {
      if (view.value.kind === 'table' && !detail.value.table) return false;
      return resyncNamespace() !== '' || store.authRole === 'admin';
    });

    var resyncTitle = computed(function () {
      var ns = resyncNamespace();
      return 'Resync ' + (ns ? ns : 'every schema of this source') + ' from the database: new and dropped tables, changed columns';
    });

    function resync() {
      var v = view.value;
      var ns = resyncNamespace();
      resyncing.value = { busy: true, note: '', error: '' };
      AppStore.catalogResync(v.ds, ns).then(function (data) {
        if (view.value !== v) return;
        if (data.error) { resyncing.value = { busy: false, note: '', error: data.error }; return; }
        resyncing.value = { busy: false, error: '',
          note: 'Resynced ' + (ns || 'every schema') + ': ' + data.tables + (data.tables === 1 ? ' table' : ' tables') };
        if (v.kind === 'namespace') {
          listing.value = { loading: true, tables: [], total: 0, error: '' };
          loadPage(0);
        } else {
          loadDetail();
        }
      });
    }

    // Sources whose last check failed get only the "Cannot connect" line below.
    var connected = computed(function () {
      return store.catalog.filter(function (ds) { return store.dsStatusCache[ds.id] !== false; });
    });

    var shownTables = computed(function () {
      var f = nsFilter.value.trim().toLowerCase();
      if (!f) return listing.value.tables;
      return listing.value.tables.filter(function (t) { return t.name.toLowerCase().indexOf(f) >= 0; });
    });

    // A single-schema source's "more" opens that schema's table list.
    function openSource(ds) {
      openNamespace(ds.id, ds.name, ds.namespaces.length === 1 ? ds.namespaces[0].name : '');
    }

    function schemasOf(ds) {
      return expanded.value[ds.id] ? ds.namespaces : ds.namespaces.slice(0, 6);
    }

    function expand(ds) {
      var e = Object.assign({}, expanded.value);
      e[ds.id] = true;
      expanded.value = e;
    }

    function rowsText(t) {
      if (t.rows == null || t.rows < 0) return '';
      return (t.exact ? '' : '~') + Number(t.rows).toLocaleString() + ' rows';
    }

    function preview() {
      var v = view.value;
      previewState.value = 'running';
      AppStore.runDirectQuery(v.ds, 'SELECT * FROM ' + v.name + ' LIMIT 10');
    }

    function ask() {
      var v = view.value;
      AppStore.insertTemplate('Using ' + v.name + ' (' + v.dsName + '), ', false);
      ctx.emit('done');
    }

    function copyName() {
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(view.value.name).then(function () { copied.value = true; });
    }

    return {
      store: store, query: query, view: view, search: search, listing: listing, detail: detail,
      nsFilter: nsFilter, copied: copied, resyncing: resyncing, canResync: canResync, resyncTitle: resyncTitle, resync: resync, previewState: previewState, searching: searching, connected: connected, shownTables: shownTables,
      goBack: goBack, home: home, schemasOf: schemasOf, expand: expand, openNamespace: openNamespace, openTable: openTable, openSource: openSource,
      loadPage: loadPage, rowsText: rowsText, preview: preview, ask: ask, copyName: copyName,
      PAGE: 200
    };
  },
  template: `
    <div class="tf">
      <!-- Search box (overview only) -->
      <div v-if="view.kind === 'overview'" class="tf-search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>
        </svg>
        <input v-model="query" type="search" placeholder="Search tables and columns…" spellcheck="false">
      </div>

      <!-- Search hits -->
      <div v-if="searching" class="tf-list">
        <div v-if="search.error" class="tf-note tf-err">{{ search.error }}</div>
        <div v-else-if="!search.hits.length" class="tf-note">
          {{ search.loading ? 'Searching…' : 'No tables match “' + query.trim() + '”.' }}
        </div>
        <button v-for="h in search.hits" :key="h.ds + '.' + h.name" class="tf-row"
                @click="openTable(h.ds, h.ds_name, h.name)">
          <span class="tf-row-main">
            <span class="tf-name">{{ h.name }}</span>
            <span v-if="h.view" class="tf-tag">view</span>
            <span class="tf-src">{{ h.ds_name }}</span>
          </span>
          <span v-if="h.columns.length" class="tf-why">columns: {{ h.columns.join(', ') }}</span>
          <span v-else-if="h.match === 'comment'" class="tf-why">{{ h.comment }}</span>
        </button>
        <div v-if="search.total > search.hits.length" class="tf-note">
          Showing {{ search.hits.length }} of {{ search.total }} matches. Type more to narrow.
        </div>
      </div>

      <!-- Overview: one card per source -->
      <div v-else-if="view.kind === 'overview'" class="welcome-ds-grid">
        <div v-for="ds in connected" :key="ds.id" class="welcome-ds-card">
          <div class="welcome-ds-header">
            <span class="ds-status-dot ds-status-ok"></span>
            <span class="welcome-ds-name" :title="ds.name">{{ ds.name }}</span>
            <span class="tf-count">{{ ds.table_count.toLocaleString() }} {{ ds.table_count === 1 ? 'table' : 'tables' }}</span>
          </div>
          <div class="welcome-ds-tables">
            <template v-if="ds.namespaces.length > 1">
              <button v-for="n in schemasOf(ds)" :key="n.name" class="welcome-tbl-chip tf-ns-chip"
                      :title="n.name + ' \u00b7 ' + n.tables + (n.tables === 1 ? ' table' : ' tables')"
                      @click="openNamespace(ds.id, ds.name, n.name)">
                <span class="tf-chip-name">{{ n.name }}</span><span class="tf-chip-count">{{ n.tables }}</span>
              </button>
              <button v-if="schemasOf(ds).length < ds.namespaces.length" class="tf-more" @click="expand(ds)">
                +{{ ds.namespaces.length - 6 }} schemas
              </button>
            </template>
            <template v-else>
              <button v-for="t in ds.tables" :key="t" class="welcome-tbl-chip" :title="t"
                      @click="openTable(ds.id, ds.name, t)"><span class="tf-chip-name">{{ t }}</span></button>
              <button v-if="ds.table_count > ds.tables.length" class="tf-more" @click="openSource(ds)">
                +{{ ds.table_count - ds.tables.length }} more
              </button>
            </template>
          </div>
        </div>
        <div v-for="ds in store.dsErrors" :key="ds.id" class="welcome-ds-error" :data-tooltip="ds.error">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="12" y1="8" x2="12" y2="12"></line>
            <line x1="12" y1="16" x2="12.01" y2="16"></line>
          </svg>
          {{ ds.name }} — Cannot connect to data source
        </div>
      </div>

      <!-- One schema's tables -->
      <div v-else-if="view.kind === 'namespace'" class="tf-pane">
        <div class="tf-crumbs">
          <button class="tf-back" @click="goBack" title="Back">←</button>
          <button class="tf-crumb" @click="home">{{ view.dsName }}</button>
          <span v-if="view.ns" class="tf-sep">›</span>
          <span v-if="view.ns" class="tf-crumb-cur">{{ view.ns }}</span>
          <span class="tf-count">{{ listing.total.toLocaleString() }} {{ listing.total === 1 ? 'table' : 'tables' }}</span>
          <button v-if="canResync" class="tf-resync" :class="{ busy: resyncing.busy }" :disabled="resyncing.busy"
                  :title="resyncTitle" @click="resync">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 12a9 9 0 0 1-15.5 6.2"></path><polyline points="3 20 3 14 9 14"></polyline>
              <path d="M3 12a9 9 0 0 1 15.5-6.2"></path><polyline points="21 4 21 10 15 10"></polyline>
            </svg>
          </button>
        </div>
        <div v-if="resyncing.error" class="tf-note tf-err">{{ resyncing.error }}</div>
        <div v-else-if="resyncing.busy" class="tf-note">Resyncing from the database…</div>
        <div v-else-if="resyncing.note" class="tf-note">{{ resyncing.note }}</div>
        <input v-if="listing.total > 10" v-model="nsFilter" class="tf-filter" type="search"
               placeholder="Filter by name…" spellcheck="false">
        <div class="tf-list">
          <div v-if="listing.error" class="tf-note tf-err">{{ listing.error }}</div>
          <div v-else-if="listing.loading && !listing.tables.length" class="tf-note">Loading…</div>
          <div v-else-if="!shownTables.length" class="tf-note">No tables match.</div>
          <button v-for="t in shownTables" :key="t.name" class="tf-row" @click="openTable(view.ds, view.dsName, t.name)">
            <span class="tf-row-main">
              <span class="tf-name">{{ t.name }}</span>
              <span v-if="t.view" class="tf-tag">view</span>
              <span class="tf-src">{{ rowsText(t) }}</span>
            </span>
            <span v-if="t.comment" class="tf-why">{{ t.comment }}</span>
          </button>
          <button v-if="listing.tables.length < listing.total" class="tf-more tf-load"
                  :disabled="listing.loading" @click="loadPage(listing.tables.length)">
            {{ listing.loading ? 'Loading…' : 'Load ' + Math.min(PAGE, listing.total - listing.tables.length) + ' more' }}
          </button>
        </div>
      </div>

      <!-- One table -->
      <div v-else class="tf-pane">
        <div class="tf-crumbs">
          <button class="tf-back" @click="goBack" title="Back">←</button>
          <button class="tf-crumb" @click="home">{{ view.dsName }}</button>
          <template v-if="detail.table && detail.table.namespace">
            <span class="tf-sep">›</span>
            <button class="tf-crumb" @click="openNamespace(view.ds, view.dsName, detail.table.namespace)">{{ detail.table.namespace }}</button>
          </template>
          <span class="tf-spacer"></span>
          <button v-if="canResync" class="tf-resync" :class="{ busy: resyncing.busy }" :disabled="resyncing.busy"
                  :title="resyncTitle" @click="resync">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 12a9 9 0 0 1-15.5 6.2"></path><polyline points="3 20 3 14 9 14"></polyline>
              <path d="M3 12a9 9 0 0 1 15.5-6.2"></path><polyline points="21 4 21 10 15 10"></polyline>
            </svg>
          </button>
        </div>
        <div v-if="resyncing.error" class="tf-note tf-err">{{ resyncing.error }}</div>
        <div v-else-if="resyncing.busy" class="tf-note">Resyncing from the database…</div>
        <div v-else-if="resyncing.note" class="tf-note">{{ resyncing.note }}</div>
        <div v-if="detail.error" class="tf-note tf-err">{{ detail.error }}</div>
        <div v-else-if="detail.loading" class="tf-note">Loading…</div>
        <template v-else-if="detail.table">
          <div class="tf-title">
            <span class="tf-title-name">{{ detail.table.name }}</span>
            <span v-if="detail.table.view" class="tf-tag">view</span>
            <span class="tf-src">{{ rowsText(detail.table) }}</span>
          </div>
          <div v-if="detail.table.comment" class="tf-comment">{{ detail.table.comment }}</div>
          <div class="tf-actions">
            <button class="tf-action tf-action-primary" :disabled="previewState === 'running'" @click="preview">
              <span v-if="previewState === 'running'" class="tf-spinner"></span>
              {{ previewState === 'running' ? 'Running\u2026' : 'Preview rows' }}
            </button>
            <button class="tf-action" @click="ask">Ask about it</button>
            <button class="tf-action" @click="copyName">{{ copied ? 'Copied' : 'Copy name' }}</button>
            <span v-if="previewState === 'done'" class="tf-done" :class="{ 'tf-err': store.dataPane.errorMessage }">
              {{ store.dataPane.errorMessage ? 'Preview failed: see the data pane \u2192' : 'First 10 rows are in the data pane \u2192' }}
            </span>
          </div>
          <table class="tf-cols">
            <tr v-for="c in detail.table.columns" :key="c.name">
              <td class="tf-col-name">{{ c.name }}</td>
              <td class="tf-col-type">{{ c.type }}</td>
              <td class="tf-col-ann">{{ c.pk ? 'PK' : (!c.nullable ? 'not null' : '') }}</td>
            </tr>
          </table>
        </template>
      </div>
    </div>
  `
};
