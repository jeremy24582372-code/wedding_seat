import './MetricRail.css';

export default function MetricRail({ metrics, label = '摘要統計' }) {
  return (
    <section className="metric-rail" aria-label={label}>
      {metrics.map(metric => (
        <div className={`metric-rail__item${metric.tone ? ` metric-rail__item--${metric.tone}` : ''}`} key={metric.label}>
          <span className="metric-rail__label">{metric.label}</span>
          <strong className="metric-rail__value">{metric.value}</strong>
          {metric.note ? <span className="metric-rail__note">{metric.note}</span> : null}
        </div>
      ))}
    </section>
  );
}
