// ChartView — manages a single Chart.js instance lifecycle
// Mounts fresh on each chart-mode activation; destroys on unmount or prop change.
window.AppComponents = window.AppComponents || {};
window.AppComponents.ChartView = {
  props: ['columns', 'rows', 'chartType', 'xCol', 'yCols'],
  setup: function (props) {
    var ref = Vue.ref;
    var watch = Vue.watch;
    var onMounted = Vue.onMounted;
    var onUnmounted = Vue.onUnmounted;

    var CHART_SOLID = ['#2f6df6','#f76b4f','#4fd97c','#f7c94f','#af4ff7','#4fd9d9'];
    var CHART_ALPHA = [
      'rgba(47,109,246,.12)','rgba(247,107,79,.12)','rgba(79,217,124,.12)',
      'rgba(247,201,79,.12)','rgba(175,79,247,.12)','rgba(79,217,217,.12)'
    ];

    var canvas = ref(null);
    var chartInstance = null;

    function buildConfig() {
      var columns = props.columns;
      var rows = props.rows;
      var chartType = props.chartType;
      var xCol = props.xCol;
      var yCols = props.yCols;

      var xIdx = columns.indexOf(xCol);
      var labels = rows.map(function (r) {
        return xIdx >= 0 ? String(r[xIdx] != null ? r[xIdx] : '') : '';
      });
      var isPie = chartType === 'pie';
      var datasets;

      if (isPie) {
        var yi = columns.indexOf(yCols[0]);
        datasets = [{
          label: yCols[0],
          data: rows.map(function (r) { var v = parseFloat(r[yi]); return isNaN(v) ? 0 : v; }),
          backgroundColor: rows.map(function (_, i) { return CHART_SOLID[i % CHART_SOLID.length]; }),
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
            x: { ticks: { font: { size: 11 } }, grid: { color: 'rgba(0,0,0,.04)' } },
            y: { ticks: { font: { size: 11 } }, grid: { color: 'rgba(0,0,0,.04)' }, beginAtZero: true }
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

    onMounted(function () { rebuild(); });
    onUnmounted(function () { if (chartInstance) { chartInstance.destroy(); chartInstance = null; } });
    watch(
      function () { return [props.chartType, props.xCol, props.yCols.join(',')]; },
      function () { rebuild(); },
      { deep: true }
    );

    return { canvas: canvas };
  },
  template: `
    <div class="data-chart-wrap">
      <canvas ref="canvas"></canvas>
    </div>
  `
};
