import { Link } from 'react-router-dom'

// Idea → Draft → Ready → Planned → Published, with a bar sized against the biggest stage.
function PipelineStrip({ stages }) {
  const max = Math.max(1, ...stages.map((stage) => stage.count))
  return (
    <section aria-labelledby="pipeline-heading" className="mb-6">
      <h2 id="pipeline-heading" className="mb-3 text-lg font-semibold text-ink">Content pipeline</h2>
      <ol className="mp-pipeline">
        {stages.map((stage, index) => (
          <li key={stage.key}>
            <Link to={stage.to} className="mp-pipeline__stage lift" data-stage={stage.key}>
              <span className="mp-pipeline__step">{index + 1}</span>
              <span className="mp-pipeline__count">{stage.count}</span>
              <span className="mp-pipeline__label">{stage.label}</span>
              <span className="mp-pipeline__bar" aria-hidden="true">
                <span style={{ width: `${Math.round((stage.count / max) * 100)}%` }} />
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default PipelineStrip
