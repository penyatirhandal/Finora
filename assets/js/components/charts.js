import { formatCurrency, parseDate } from '../utils.js';
import { icon, refreshIcons } from '../icons.js';

// Chart.js dimuat malas hanya saat grafik benar-benar dibutuhkan.
const CHART_LIBRARY_SRC = new URL(
  '../../vendor/chart.umd.min.js',
  import.meta.url
).href;
const CHART_LOAD_ERROR =
  'Library grafik tidak dapat dimuat. Periksa koneksi internet.';

const chartInstances = new WeakMap();
const chartRenderers = new Map();
const chartRenderTokens = new WeakMap();
const compactCurrency = new Intl.NumberFormat('id-ID', {
  notation: 'compact',
  maximumFractionDigits: 1
});
const shortDateFormatter = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short'
});

let chartLibraryPromise = null;

function hasChartLibrary() {
  return typeof window !== 'undefined' && typeof window.Chart === 'function';
}

function loadChartLibrary() {
  if (hasChartLibrary()) {
    return Promise.resolve(true);
  }

  if (chartLibraryPromise) {
    return chartLibraryPromise;
  }

  if (typeof document === 'undefined') {
    return Promise.resolve(false);
  }

  chartLibraryPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = CHART_LIBRARY_SRC;
    script.async = true;
    script.dataset.chartLibrary = 'true';

    const settle = (loaded) => {
      chartLibraryPromise = null;

      if (!loaded) {
        script.remove();
      }

      resolve(loaded && hasChartLibrary());
    };

    script.addEventListener('load', () => settle(hasChartLibrary()), {
      once: true
    });
    script.addEventListener('error', () => settle(false), { once: true });
    document.head.appendChild(script);
  });

  return chartLibraryPromise;
}

function nextRenderToken(canvas) {
  const token = (chartRenderTokens.get(canvas) || 0) + 1;
  chartRenderTokens.set(canvas, token);
  return token;
}

function formatCompact(value) {
  return `Rp${compactCurrency.format(Number(value) || 0)}`;
}

function chartColors() {
  const defaults = {
    text: '#817B91',
    grid: 'rgba(236, 232, 243, 0.8)',
    tooltipBg: '#25213A',
    tooltipText: '#ffffff',
    line: '#7C3AED',
    area: 'rgba(124, 58, 237, 0.22)',
    areaSoft: 'rgba(124, 58, 237, 0.1)',
    areaFade: 'rgba(124, 58, 237, 0)',
    pointBg: '#ffffff',
    danger: '#EF4444',
    dangerHover: '#DC2626',
    info: '#3B82F6',
    infoHover: '#2563EB',
    doughnutBorder: '#ffffff'
  };

  if (typeof document === 'undefined') {
    return defaults;
  }

  const styles = getComputedStyle(document.documentElement);
  const read = (name, fallback) =>
    styles.getPropertyValue(name).trim() || fallback;

  return {
    text: read('--chart-text', defaults.text),
    grid: read('--chart-grid', defaults.grid),
    tooltipBg: read('--chart-tooltip-bg', defaults.tooltipBg),
    tooltipText: read('--chart-tooltip-text', defaults.tooltipText),
    line: read('--chart-line', defaults.line),
    area: read('--chart-area', defaults.area),
    areaSoft: read('--chart-area-soft', defaults.areaSoft),
    areaFade: read('--chart-area-fade', defaults.areaFade),
    pointBg: read('--chart-point-bg', defaults.pointBg),
    danger: read('--chart-danger', defaults.danger),
    dangerHover: read('--chart-danger-hover', defaults.dangerHover),
    info: read('--chart-info', defaults.info),
    infoHover: read('--chart-info-hover', defaults.infoHover),
    doughnutBorder: read(
      '--chart-doughnut-border',
      defaults.doughnutBorder
    )
  };
}

function destroyChart(canvas) {
  const existing = chartInstances.get(canvas);

  if (existing) {
    existing.destroy();
    chartInstances.delete(canvas);
  }
}

function getWrapper(canvas) {
  return canvas.closest('.chart-wrap, .detail-chart-wrap');
}

function clearEmptyState(canvas) {
  const wrapper = getWrapper(canvas);
  wrapper?.querySelector('.chart-empty')?.remove();
  canvas.hidden = false;
}

function showEmptyState(canvas, message) {
  const wrapper = getWrapper(canvas);

  if (!wrapper) {
    return;
  }

  canvas.hidden = true;
  wrapper.querySelector('.chart-empty')?.remove();

  const empty = document.createElement('div');
  empty.className = 'chart-empty';
  empty.innerHTML = `${icon('chart-no-axes-combined')}<span>${message}</span>`;
  wrapper.appendChild(empty);
  refreshIcons();
}

function showLoadingState(canvas) {
  const wrapper = getWrapper(canvas);

  if (!wrapper) {
    return;
  }

  canvas.hidden = true;
  wrapper.querySelector('.chart-empty')?.remove();

  const loading = document.createElement('div');
  loading.className = 'chart-empty chart-empty-loading';
  loading.setAttribute('role', 'status');
  loading.innerHTML =
    '<span class="spinner" aria-hidden="true"></span><span>Memuat grafik...</span>';
  wrapper.appendChild(loading);
}

function scheduleLibraryRender(canvas, token, render) {
  showLoadingState(canvas);

  loadChartLibrary().then((loaded) => {
    if (!canvas.isConnected || chartRenderTokens.get(canvas) !== token) {
      return;
    }

    if (loaded) {
      render();
    } else {
      showEmptyState(canvas, CHART_LOAD_ERROR);
    }
  });
}

function applyChartDefaults() {
  if (!hasChartLibrary()) {
    return;
  }

  if (!applyChartDefaults.done) {
    applyChartDefaults.done = true;
    window.Chart.defaults.font.family =
      '"Plus Jakarta Sans", Inter, system-ui, sans-serif';
    window.Chart.defaults.font.size = 11;
  }

  window.Chart.defaults.color = chartColors().text;
}

function baseOptions(extra = {}) {
  const colors = chartColors();
  const { scales: extraScales, ...rest } = extra;
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    resizeDelay: 150,
    devicePixelRatio: Math.min(globalThis.devicePixelRatio || 1, 2),
    interaction: {
      mode: 'index',
      intersect: false
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: colors.tooltipBg,
        titleColor: colors.tooltipText,
        bodyColor: colors.tooltipText,
        padding: 11,
        cornerRadius: 9,
        titleFont: { size: 11, weight: '600' },
        bodyFont: { size: 11 },
        displayColors: false,
        callbacks: {
          label: (context) => formatCurrency(context.parsed.y)
        }
      }
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 },
        ...extraScales?.x
      },
      y: {
        beginAtZero: true,
        grid: { color: colors.grid },
        border: { display: false },
        ticks: {
          maxTicksLimit: 5,
          callback: (value) => formatCompact(value)
        },
        ...extraScales?.y
      }
    },
    ...rest
  };

  return options;
}

function trackRenderer(canvas, render) {
  chartRenderers.set(canvas, render);
}

export function renderSavingsChart(canvas, series) {
  if (!canvas) {
    return;
  }

  const token = nextRenderToken(canvas);
  trackRenderer(canvas, () => renderSavingsChart(canvas, series));
  destroyChart(canvas);

  if (!series?.hasTransactions) {
    showEmptyState(
      canvas,
      'Grafik akan muncul setelah ada setoran atau penarikan tabungan.'
    );
    return;
  }

  if (!hasChartLibrary()) {
    scheduleLibraryRender(canvas, token, () =>
      renderSavingsChart(canvas, series)
    );
    return;
  }

  applyChartDefaults();
  clearEmptyState(canvas);
  const colors = chartColors();
  const context = canvas.getContext('2d');
  const gradient = context.createLinearGradient(0, 0, 0, 260);
  gradient.addColorStop(0, colors.area);
  gradient.addColorStop(1, colors.areaFade);

  const chart = new window.Chart(canvas, {
    type: 'line',
    data: {
      labels: series.labels,
      datasets: [
        {
          data: series.values,
          borderColor: colors.line,
          backgroundColor: gradient,
          borderWidth: 2.5,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: colors.pointBg,
          pointBorderColor: colors.line,
          pointBorderWidth: 2,
          fill: true,
          tension: 0.35
        }
      ]
    },
    options: baseOptions()
  });

  chartInstances.set(canvas, chart);
}

export function renderComparisonChart(canvas, comparison) {
  if (!canvas) {
    return;
  }

  const token = nextRenderToken(canvas);
  trackRenderer(canvas, () => renderComparisonChart(canvas, comparison));
  destroyChart(canvas);

  const debt = Number(comparison?.debt) || 0;
  const receivable = Number(comparison?.receivable) || 0;

  if (debt <= 0 && receivable <= 0) {
    showEmptyState(
      canvas,
      'Belum ada utang atau piutang untuk dibandingkan.'
    );
    return;
  }

  if (!hasChartLibrary()) {
    scheduleLibraryRender(canvas, token, () =>
      renderComparisonChart(canvas, comparison)
    );
    return;
  }

  applyChartDefaults();
  clearEmptyState(canvas);
  const colors = chartColors();

  const chart = new window.Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: ['Sisa utang', 'Sisa piutang'],
      datasets: [
        {
          data: [debt, receivable],
          backgroundColor: [colors.danger, colors.info],
          hoverBackgroundColor: [colors.dangerHover, colors.infoHover],
          borderWidth: 3,
          borderColor: colors.doughnutBorder,
          hoverOffset: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      resizeDelay: 150,
      devicePixelRatio: Math.min(globalThis.devicePixelRatio || 1, 2),
      cutout: '72%',
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: colors.tooltipBg,
          titleColor: colors.tooltipText,
          bodyColor: colors.tooltipText,
          padding: 11,
          cornerRadius: 9,
          displayColors: false,
          callbacks: {
            label: (context) =>
              `${context.label}: ${formatCurrency(context.parsed)}`
          }
        }
      }
    }
  });

  chartInstances.set(canvas, chart);
}

export function renderSavingsDetailChart(canvas, transactions) {
  if (!canvas) {
    return;
  }

  const token = nextRenderToken(canvas);
  trackRenderer(canvas, () =>
    renderSavingsDetailChart(canvas, transactions)
  );
  destroyChart(canvas);

  const sorted = (transactions || [])
    .map((transaction) => ({
      ...transaction,
      parsedDate: parseDate(transaction.transaction_date)
    }))
    .filter((transaction) => transaction.parsedDate)
    .sort((first, second) => first.parsedDate - second.parsedDate);

  if (sorted.length === 0) {
    showEmptyState(canvas, 'Belum ada transaksi untuk digambarkan.');
    return;
  }

  if (!hasChartLibrary()) {
    scheduleLibraryRender(canvas, token, () =>
      renderSavingsDetailChart(canvas, transactions)
    );
    return;
  }

  let running = 0;
  const labels = [];
  const values = [];

  sorted.forEach((transaction) => {
    running +=
      transaction.type === 'deposit'
        ? Number(transaction.amount)
        : -Number(transaction.amount);
    labels.push(shortDateFormatter.format(transaction.parsedDate));
    values.push(running);
  });

  applyChartDefaults();
  clearEmptyState(canvas);
  const colors = chartColors();

  const chart = new window.Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          data: values,
          borderColor: colors.line,
          backgroundColor: colors.areaSoft,
          borderWidth: 2,
          pointRadius: 2.5,
          fill: true,
          tension: 0.3
        }
      ]
    },
    options: baseOptions({
      scales: {
        x: { ticks: { maxRotation: 0, maxTicksLimit: 6 } },
        y: { ticks: { maxTicksLimit: 4 } }
      }
    })
  });

  chartInstances.set(canvas, chart);
}

function refreshChartsForTheme() {
  if (!hasChartLibrary()) {
    return;
  }

  applyChartDefaults();

  Array.from(chartRenderers.entries()).forEach(([canvas, render]) => {
    if (!canvas.isConnected) {
      chartRenderers.delete(canvas);
      return;
    }

    render();
  });
}

if (typeof document !== 'undefined') {
  document.addEventListener('finora:themechange', refreshChartsForTheme);
}

export function destroyAllCharts() {
  Array.from(chartRenderers.keys()).forEach((canvas) => {
    nextRenderToken(canvas);
    destroyChart(canvas);
  });
  chartRenderers.clear();
}
