const { useEffect, useMemo, useState } = React;

const slides = [
  "Executive",
  "Distribution",
  "Trend",
  "Story vs Tech",
  "Tail",
  "Actions"
];

const typeOptions = ["All", "Story", "Tech"];

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const k = ((sorted.length - 1) * p) / 100;
  const lo = Math.floor(k);
  const hi = Math.ceil(k);
  if (lo === hi) return sorted[lo];
  return sorted[lo] * (hi - k) + sorted[hi] * (k - lo);
}

function fmt(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) return "-";
  return Number(value).toLocaleString("ru-RU", { maximumFractionDigits: digits });
}

function buildStats(items) {
  const values = items.map((x) => x.leadDays).filter((x) => Number.isFinite(x));
  if (!values.length) return { total: 0, mean: 0, median: 0, p75: 0, p85: 0, p95: 0 };
  return {
    total: values.length,
    mean: values.reduce((a, b) => a + b, 0) / values.length,
    median: percentile(values, 50),
    p75: percentile(values, 75),
    p85: percentile(values, 85),
    p95: percentile(values, 95),
    max: Math.max(...values)
  };
}

function buildDistribution(items) {
  const buckets = [
    ["0-1d", 0, 1],
    ["1-3d", 1, 3],
    ["3-7d", 3, 7],
    ["7-14d", 7, 14],
    ["14-30d", 14, 30],
    ["30-60d", 30, 60],
    ["60-90d", 60, 90],
    ["90d+", 90, 100000]
  ];
  return buckets.map(([bucket, lo, hi]) => {
    const count = items.filter((x) => x.leadDays >= lo && x.leadDays < hi).length;
    return { bucket, count, pct: items.length ? (count * 100) / items.length : 0 };
  });
}

function buildMonthly(items) {
  const groups = {};
  items.forEach((item) => {
    const month = item.resolvedDate.slice(0, 7);
    groups[month] ||= [];
    groups[month].push(item.leadDays);
  });
  return Object.entries(groups)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, values]) => ({
      month,
      count: values.length,
      median: percentile(values, 50),
      p85: percentile(values, 85),
      p95: percentile(values, 95)
    }));
}

function Metric({ label, value, hint }) {
  return (
    <div className="metric">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

function TypeControl({ value, onChange }) {
  return (
    <div className="segmented" aria-label="Фильтр по типу задач">
      {typeOptions.map((option) => (
        <button key={option} className={value === option ? "active" : ""} onClick={() => onChange(option)}>
          {option}
        </button>
      ))}
    </div>
  );
}

function DistributionChart({ data }) {
  const width = 860;
  const height = 360;
  const pad = { top: 20, right: 24, bottom: 54, left: 48 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(...data.map((d) => d.count), 1);
  const barGap = 14;
  const barW = (innerW - barGap * (data.length - 1)) / data.length;

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img">
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
        const y = pad.top + innerH - tick * innerH;
        return (
          <g key={tick} className="axis">
            <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#e8edf1" />
            <text x={8} y={y + 4}>{Math.round(max * tick)}</text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const h = (d.count / max) * innerH;
        const x = pad.left + i * (barW + barGap);
        const y = pad.top + innerH - h;
        return (
          <g key={d.bucket}>
            <rect className="bar" x={x} y={y} width={barW} height={h} rx="4" />
            <text x={x + barW / 2} y={y - 8} textAnchor="middle" fill="#152028" fontSize="13" fontWeight="700">
              {fmt(d.pct)}%
            </text>
            <text x={x + barW / 2} y={height - 22} textAnchor="middle" fill="#5d6974" fontSize="13">
              {d.bucket}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function TrendChart({ data }) {
  const width = 860;
  const height = 360;
  const pad = { top: 26, right: 28, bottom: 54, left: 50 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(...data.flatMap((d) => [d.p85, d.median]), 1);
  const x = (i) => pad.left + (data.length === 1 ? innerW / 2 : (i * innerW) / (data.length - 1));
  const y = (v) => pad.top + innerH - (v / max) * innerH;
  const path = (key) => data.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d[key])}`).join(" ");

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img">
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
        const yy = pad.top + innerH - tick * innerH;
        return (
          <g key={tick} className="axis">
            <line x1={pad.left} x2={width - pad.right} y1={yy} y2={yy} stroke="#e8edf1" />
            <text x={8} y={yy + 4}>{Math.round(max * tick)}d</text>
          </g>
        );
      })}
      <path className="line-p85" d={path("p85")} />
      <path className="line-p50" d={path("median")} />
      {data.map((d, i) => (
        <g key={d.month}>
          <circle className="dot" cx={x(i)} cy={y(d.median)} r="5" stroke="#0f8b8d" />
          <circle className="dot" cx={x(i)} cy={y(d.p85)} r="5" stroke="#f05d3f" />
          <text x={x(i)} y={height - 24} textAnchor="middle" fill="#5d6974" fontSize="13">
            {d.month.slice(5)}
          </text>
          <text x={x(i)} y={height - 8} textAnchor="middle" fill="#89949e" fontSize="11">
            n={d.count}
          </text>
        </g>
      ))}
    </svg>
  );
}

function TypeBars({ items }) {
  const groups = ["Story", "Tech"].map((type) => {
    const slice = items.filter((x) => x.issueType === type);
    const stats = buildStats(slice);
    return { type, ...stats };
  });
  const width = 860;
  const height = 330;
  const pad = { top: 24, right: 30, bottom: 48, left: 54 };
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(...groups.map((g) => g.p85), 1);
  const barW = 92;
  const gap = 180;
  const baseX = 190;

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`}>
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
        const yy = pad.top + innerH - tick * innerH;
        return (
          <g key={tick} className="axis">
            <line x1={pad.left} x2={width - pad.right} y1={yy} y2={yy} stroke="#e8edf1" />
            <text x={8} y={yy + 4}>{Math.round(max * tick)}d</text>
          </g>
        );
      })}
      {groups.map((g, idx) => {
        const x0 = baseX + idx * (barW * 2 + gap);
        const medH = (g.median / max) * innerH;
        const p85H = (g.p85 / max) * innerH;
        return (
          <g key={g.type}>
            <rect className={`bar ${g.type.toLowerCase()}`} x={x0} y={pad.top + innerH - medH} width={barW} height={medH} rx="4" />
            <rect className="bar" x={x0 + barW + 12} y={pad.top + innerH - p85H} width={barW} height={p85H} rx="4" fill="#f05d3f" />
            <text x={x0 + barW - 6} y={pad.top + innerH - medH - 8} textAnchor="middle" fontWeight="700">{fmt(g.median)}d</text>
            <text x={x0 + barW * 1.5 + 12} y={pad.top + innerH - p85H - 8} textAnchor="middle" fontWeight="700">{fmt(g.p85)}d</text>
            <text x={x0 + barW + 6} y={height - 20} textAnchor="middle" fill="#5d6974">{g.type}, n={g.total}</text>
          </g>
        );
      })}
    </svg>
  );
}

function TailTable({ items }) {
  const [limit, setLimit] = useState(10);
  const slow = [...items].sort((a, b) => b.leadDays - a.leadDays).slice(0, limit);
  return (
    <>
      <div className="controls" style={{ marginBottom: 12 }}>
        <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
          <option value="10">Top 10</option>
          <option value="20">Top 20</option>
          <option value="50">Top 50</option>
        </select>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Key</th>
              <th>Type</th>
              <th>Lead time</th>
              <th>Resolved</th>
              <th>Assignee</th>
              <th>Summary</th>
            </tr>
          </thead>
          <tbody>
            {slow.map((item) => (
              <tr key={item.key}>
                <td><span className="pill">{item.key}</span></td>
                <td>{item.issueType}</td>
                <td><strong>{fmt(item.leadDays)}d</strong></td>
                <td>{item.resolvedDate}</td>
                <td>{item.assignee}</td>
                <td className="summary">{item.summary}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function App() {
  const [summary, setSummary] = useState(null);
  const [issues, setIssues] = useState([]);
  const [slide, setSlide] = useState(0);
  const [type, setType] = useState("All");

  useEffect(() => {
    Promise.all([fetch("./data/summary.json").then((r) => r.json()), fetch("./data/issues.json").then((r) => r.json())])
      .then(([summaryData, issueData]) => {
        setSummary(summaryData);
        setIssues(issueData);
      });
  }, []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "ArrowRight") setSlide((x) => Math.min(slides.length - 1, x + 1));
      if (event.key === "ArrowLeft") setSlide((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const filtered = useMemo(() => (type === "All" ? issues : issues.filter((x) => x.issueType === type)), [issues, type]);
  const stats = useMemo(() => buildStats(filtered), [filtered]);
  const distribution = useMemo(() => buildDistribution(filtered), [filtered]);
  const monthly = useMemo(() => buildMonthly(filtered), [filtered]);
  const tailPct = distribution.find((x) => x.bucket === "90d+")?.pct || 0;

  if (!summary) {
    return <div className="deck">Загрузка данных...</div>;
  }

  return (
    <div className="app">
      <aside className="rail">
        <div className="brand">
          <h1>PB Lead Time</h1>
          <p>Closed Story & Tech, project PB, resolved since 2026-01-01</p>
        </div>
        <nav className="nav">
          {slides.map((name, idx) => (
            <button key={name} className={idx === slide ? "active" : ""} onClick={() => setSlide(idx)}>
              {idx + 1}. {name}
            </button>
          ))}
        </nav>
        <div className="rail-note">
          Lead time = `resolutiondate - created`. Источник: Jira REST, JQL сохранен в `data/summary.json`.
        </div>
      </aside>

      <main className="deck">
        <section className={`slide ${slide === 0 ? "active" : ""}`}>
          <div className="slide-header">
            <div>
              <p className="eyebrow">Executive view</p>
              <h2>Поток закрывает много, но хвост старения съедает предсказуемость</h2>
              <p className="subtitle">
                По всему PB за 2026 год закрыто {fmt(summary.total, 0)} Story/Tech. Медиана выглядит терпимо, но p85 и p95 показывают,
                что значимая часть задач живет месяцами.
              </p>
            </div>
            <TypeControl value={type} onChange={setType} />
          </div>
          <div className="grid cols-4">
            <Metric label="Closed issues" value={fmt(stats.total, 0)} hint="после фильтра типа" />
            <Metric label="Median" value={`${fmt(stats.median)}d`} hint="типичное время" />
            <Metric label="P85" value={`${fmt(stats.p85)}d`} hint="обещание для 85%" />
            <Metric label="90d+ tail" value={`${fmt(tailPct)}%`} hint="стареющий хвост" />
          </div>
          <div className="grid cols-2" style={{ marginTop: 18 }}>
            <div className="panel">
              <h3>Главный сигнал</h3>
              <p className="callout">
                Среднее {fmt(stats.mean)} дня почти в 3 раза выше медианы {fmt(stats.median)} дня. Это не проблема скорости всех задач;
                это проблема тяжелого хвоста, aging WIP и несвоевременного закрытия/пересмотра старых элементов.
              </p>
            </div>
            <div className="panel">
              <h3>Контекст продукта</h3>
              <p className="subtitle" style={{ fontSize: 15, margin: 0 }}>
                PA-контекст: Bets владеет core betting: заключение ставки, ошибки, Cash Out и «Мои Пари».
                Текущий JQL шире команды Bets: это весь PB, поэтому выводы относятся к поставке PB-потока, а не только к core Bets.
              </p>
            </div>
          </div>
        </section>

        <section className={`slide ${slide === 1 ? "active" : ""}`}>
          <div className="slide-header">
            <div>
              <p className="eyebrow">Lead Time Distribution</p>
              <h2>31% закрытых задач пришли из хвоста 90+ дней</h2>
              <p className="subtitle">Это ключевой график: не один “средний срок”, а форма потока.</p>
            </div>
            <TypeControl value={type} onChange={setType} />
          </div>
          <div className="panel">
            <DistributionChart data={distribution} />
          </div>
        </section>

        <section className={`slide ${slide === 2 ? "active" : ""}`}>
          <div className="slide-header">
            <div>
              <p className="eyebrow">Monthly Trend</p>
              <h2>Медиана стабилизировалась, но p85 долго оставался высоким</h2>
              <p className="subtitle">Нижняя часть потока ускоряется, верхний квантиль показывает накопленную старую работу.</p>
            </div>
            <TypeControl value={type} onChange={setType} />
          </div>
          <div className="panel">
            <TrendChart data={monthly} />
            <div className="legend"><span>Median</span><span className="p85">P85</span></div>
          </div>
        </section>

        <section className={`slide ${slide === 3 ? "active" : ""}`}>
          <div className="slide-header">
            <div>
              <p className="eyebrow">Class of work</p>
              <h2>Tech-задачи заметно тяжелее Story</h2>
              <p className="subtitle">Tech имеет похожий объем закрытия, но гораздо более длинный хвост.</p>
            </div>
          </div>
          <div className="grid cols-2">
            <div className="panel">
              <TypeBars items={issues} />
              <div className="legend"><span>Median</span><span className="p85">P85</span></div>
            </div>
            <div className="insights">
              <div className="insight">
                <strong>Story</strong>
                <p>822 задач, median 33.8d, p85 168.1d. Поток лучше, но хвост все равно слишком дорогой.</p>
              </div>
              <div className="insight">
                <strong>Tech</strong>
                <p>910 задач, median 45.5d, p85 296.0d, p95 647.7d. Нужна отдельная политика aging и ревью ценности.</p>
              </div>
              <div className="insight">
                <strong>Интерпретация</strong>
                <p>Tech часто закрывается как “долг прошлых периодов”. Это улучшает throughput закрытия, но не означает свежую поставку ценности.</p>
              </div>
            </div>
          </div>
        </section>

        <section className={`slide ${slide === 4 ? "active" : ""}`}>
          <div className="slide-header">
            <div>
              <p className="eyebrow">Aging tail</p>
              <h2>Самые долгие задачи выглядят как backlog hygiene debt</h2>
              <p className="subtitle">Такие элементы надо разбирать отдельно от delivery-скорости: часть из них не “долго делалась”, а “долго лежала”.</p>
            </div>
            <TypeControl value={type} onChange={setType} />
          </div>
          <TailTable items={filtered} />
        </section>

        <section className={`slide ${slide === 5 ? "active" : ""}`}>
          <div className="slide-header">
            <div>
              <p className="eyebrow">Recommendations</p>
              <h2>Что менять в процессе поставки</h2>
              <p className="subtitle">Фокус не на “заставить быстрее”, а на управлении старением, размером и явными правилами прохождения потока.</p>
            </div>
          </div>
          <div className="grid cols-3">
            <div className="insight">
              <strong>1. Ввести aging SLA</strong>
              <p>Каждая Story/Tech старше 30/60/90 дней должна иметь явное решение: завершить, порезать, заморозить или закрыть как неактуальную.</p>
            </div>
            <div className="insight">
              <strong>2. Разделить свежую поставку и уборку хвоста</strong>
              <p>Отдельно считать lead time задач, созданных и закрытых в 2026. Иначе cleanup старого backlog искажает оценку delivery.</p>
            </div>
            <div className="insight">
              <strong>3. Tech вести как класс обслуживания</strong>
              <p>Для Tech нужен capacity budget и еженедельный triage, иначе он превращается в самый длинный и непрозрачный хвост.</p>
            </div>
            <div className="insight">
              <strong>4. Ограничить WIP по статусам ожидания</strong>
              <p>p85 сокращается не ускорением разработки, а уменьшением очередей: review, test, waiting, release coordination.</p>
            </div>
            <div className="insight">
              <strong>5. Перейти к percentile forecast</strong>
              <p>Обещать сроки через p50/p85, а не среднее. Для текущего PB-потока p85 около {fmt(summary.stats.p85)} дней.</p>
            </div>
            <div className="insight">
              <strong>6. Привязать к продуктовым зонам</strong>
              <p>Для Bets отдельно смотреть core betting: checkout, ошибки, Cash Out, «Мои Пари». Fast Bets и микробеттинг не смешивать.</p>
            </div>
          </div>
        </section>
      </main>

      <div className="footer-actions">
        <button onClick={() => setSlide((x) => Math.max(0, x - 1))} aria-label="Previous">‹</button>
        <button onClick={() => setSlide((x) => Math.min(slides.length - 1, x + 1))} aria-label="Next">›</button>
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
