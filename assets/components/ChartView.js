// ChartView — manages a single Chart.js instance lifecycle
// Mounts fresh on each chart-mode activation; destroys on unmount or prop change.
window.AppComponents = window.AppComponents || {};
window.AppComponents.ChartView = {
  props: ['columns', 'rows', 'chartType', 'xCol', 'yCols'],
  setup: function (props, ctx) {
    var ref = Vue.ref;
    var watch = Vue.watch;
    var onMounted = Vue.onMounted;
    var onUnmounted = Vue.onUnmounted;

    // Categorical palette, fixed order. Validated (dataviz validate_palette.js,
    // light mode, adjacent pairs incl. pie wrap-around last→first):
    // CVD ΔE ≥ 9.8, normal-vision ΔE ≥ 22.4.
    // Slot 1 is teal on purpose — single-series charts use only slot 1, and it
    // should not look like the UI accent (--accent indigo, slot 3 here).
    var CHART_SOLID = ['#2a9d8f','#d4703f','#4c63b6','#5b8c3a','#c95f8f','#d9a21b'];
    var CHART_ALPHA = [
      'rgba(42,157,143,.12)','rgba(212,112,63,.12)','rgba(76,99,182,.12)',
      'rgba(91,140,58,.12)','rgba(201,95,143,.12)','rgba(217,162,27,.12)'
    ];
    var OTHER_COLOR = '#a3a9b1';   // neutral gray for the folded "Other" pie slice

    var canvas = ref(null);
    var chartInstance = null;

    function buildConfig() {
      var columns = props.columns;
      var rows = props.rows;
      var chartType = props.chartType;
      var xCol = props.xCol;
      var yCols = props.yCols;

      var xIdx = columns.indexOf(xCol);
      function labelOf(r) { return xIdx >= 0 ? String(r[xIdx] != null ? r[xIdx] : '') : ''; }
      var labels = rows.map(labelOf);
      var isPie = chartType === 'pie';
      var datasets;

      if (isPie) {
        // Largest slices first; anything beyond the palette folds into "Other"
        // so colors never repeat across different categories.
        var yi = columns.indexOf(yCols[0]);
        var slices = rows.map(function (r) {
          var v = parseFloat(r[yi]);
          return { label: labelOf(r), value: isNaN(v) ? 0 : v };
        }).sort(function (a, b) { return b.value - a.value; });
        if (slices.length > CHART_SOLID.length) {
          var keep = slices.slice(0, CHART_SOLID.length - 1);
          var rest = slices.slice(CHART_SOLID.length - 1);
          var otherSum = rest.reduce(function (s, x) { return s + x.value; }, 0);
          keep.push({ label: 'Other (' + rest.length + ')', value: otherSum, other: true });
          slices = keep;
        }
        labels = slices.map(function (s) { return s.label; });
        datasets = [{
          label: yCols[0],
          data: slices.map(function (s) { return s.value; }),
          backgroundColor: slices.map(function (s, i) { return s.other ? OTHER_COLOR : CHART_SOLID[i]; }),
          borderColor: '#fff', borderWidth: 2
        }];
      } else {
        datasets = yCols.map(function (yCol, i) {
          var yIdx = columns.indexOf(yCol);
          return {
            label: yCol,
            data: rows.map(function (r) { var v = parseFloat(r[yIdx]); return isNaN(v) ? 0 : v; }),
            backgroundColor: chartType === 'line' ? CHART_ALPHA[i % CHART_ALPHA.length] : CHART_SOLID[i % CHART_SOLID.length],
            borderColor: CHART_SOLID[i % CHART_SOLID.length],
            borderWidth: 2, fill: chartType === 'line',
            tension: 0.3, pointRadius: rows.length > 40 ? 0 : 3
          };
        });
      }

      return {
        type: chartType,
        data: { labels: labels, datasets: datasets },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: {
            legend: {
              display: isPie || yCols.length > 1,
              position: 'bottom',
              labels: { boxWidth: 12, font: { size: 11 } }
            }
          },
          scales: isPie ? {} : {
            x: {
              title: { display: !!xCol, text: xCol, font: { size: 12, weight: '600' }, color: '#5f6670' },
              ticks: { font: { size: 11 } }, grid: { color: 'rgba(0,0,0,.04)' }
            },
            y: {
              title: { display: yCols.length > 0, text: yCols.join(', '), font: { size: 12, weight: '600' }, color: '#5f6670' },
              ticks: { font: { size: 11 } }, grid: { color: 'rgba(0,0,0,.04)' }, beginAtZero: true
            }
          }
        }
      };
    }

    function rebuild() {
      if (chartInstance) { chartInstance.destroy(); chartInstance = null; }
      if (!canvas.value || !props.yCols.length) return;
      if (typeof Chart === 'undefined') return;
      chartInstance = new Chart(canvas.value, buildConfig());
    }

    // Export the current chart as a PNG. The canvas is transparent, so it is
    // composited onto a white background for viewers / docs with dark themes.
    function exportPng(filename) {
      if (!chartInstance || !canvas.value) return;
      var src = canvas.value;
      var out = document.createElement('canvas');
      out.width = src.width;
      out.height = src.height;
      var g = out.getContext('2d');
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, out.width, out.height);
      g.drawImage(src, 0, 0);
      var a = document.createElement('a');
      a.href = out.toDataURL('image/png');
      a.download = filename || 'chart.png';
      a.click();
    }

    onMounted(function () { rebuild(); });
    onUnmounted(function () { if (chartInstance) { chartInstance.destroy(); chartInstance = null; } });
    watch(
      function () { return [props.chartType, props.xCol, props.yCols.join(',')]; },
      function () { rebuild(); },
      { deep: true }
    );

    ctx.expose({ exportPng: exportPng });

    return { canvas: canvas };
  },
  template: `
    <div class="data-chart-wrap">
      <canvas ref="canvas"></canvas>
    </div>
  `
};
