import { useState } from 'react'
import { aspects } from './weights'
import { scoreColour } from './viewing'
import { decimal, group, mean, scores, type Report, type Movie } from './analytics'
import { Cards, Metrics, Score, Section, Switch, type Open } from './ReportParts'

function Trend({ r, open }: { r: Report; open: Open }) {
  const points = r.activity.months
    .filter((m) => scores(m.items).length)
    .sort((a, b) => a.name.localeCompare(b.name))
  if (!points.length) return null
  const width = Math.max(500, points.length * 44)
  const first = points[0].name
  const month = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5))
  const span = month(points.at(-1)!.name) - month(first)
  const coords = points.map((p) => ({
    x: span ? 32 + ((width - 64) * (month(p.name) - month(first))) / span : width / 2,
    y: 160 - mean(scores(p.items))! * 14,
    p,
  }))
  return (
    <Section title="Ratings over time">
      <div className="ra-scroll">
        <svg
          style={{ minWidth: width }}
          viewBox={'0 0 ' + width + ' 202'}
          aria-label="Average diary rating by month"
        >
          {[0, 5, 10].map((n) => (
            <g key={n}>
              <path d={'M24 ' + (160 - 14 * n) + 'H' + width} stroke="var(--line)" />
              <text x="0" y={164 - 14 * n}>
                {n}
              </text>
            </g>
          ))}
          <polyline
            fill="none"
            stroke="var(--gold)"
            strokeWidth="2"
            points={coords.map((c) => c.x + ',' + c.y).join(' ')}
          />
          {coords.map(({ x, y, p }, i) => {
            const values = scores(p.items)
            const label = p.name + ' · ' + decimal(mean(values)) + ' (' + values.length + ' rated)'
            const select = () =>
              open({ name: label, items: p.items.map((e) => e.film), values: p.items.map((e) => e.score) })
            return (
              <g
                key={p.name}
                role="button"
                tabIndex={0}
                aria-label={label}
                onClick={select}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    select()
                  }
                }}
              >
                <title>{label}</title>
                <circle cx={x} cy={y} r={12} fill="transparent" />
                <circle cx={x} cy={y} r="5" fill="var(--gold)" />
                {(i === 0 ||
                  i === coords.length - 1 ||
                  (x - coords[i - 1].x > 74 && coords[i + 1].x - x > 74)) && (
                  <text x={x} y={188} textAnchor="middle">
                    {p.name}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>
      <p className="ra-caption">
        Each point averages rated diary entries in a month. Months without ratings have no point.
      </p>
    </Section>
  )
}
function AspectChart({ r, open }: { r: Report; open: Open }) {
  const [tab, set] = useState(0)
  const axes = aspects.map(([key, label]) => {
    const films = r.films
      .filter((f) => f.aspects?.[key] != null)
      .sort((a, b) => b.aspects![key]! - a.aspects![key]!)
    return { key, label, films, value: mean(films.map((f) => f.aspects![key]!)) }
  })
  if (!axes.some((a) => a.films.length))
    return (
      <Section title="Your six aspects">
        <p>Rate a film using Breakdown to explore individual aspects.</p>
      </Section>
    )
  const point = (i: number, n: number) => [
    150 + Math.sin((i * Math.PI) / 3) * n,
    150 - Math.cos((i * Math.PI) / 3) * n,
  ]
  const current = axes[tab]
  const complete = axes.every((a) => a.value !== null)
  return (
    <>
      <Section title="Your six aspects">
        <div className="ra-radar">
          <svg viewBox="0 0 300 300" aria-hidden="true">
            {[24, 48, 72, 96, 120].map((n) => (
              <polygon
                key={n}
                points={axes.map((_, i) => point(i, n)).join(' ')}
                fill="none"
                stroke="#40526a"
              />
            ))}
            {complete && (
              <polygon
                fill="#efc98935"
                stroke="var(--gold)"
                strokeWidth="2"
                points={axes.map((a, i) => point(i, a.value! * 12)).join(' ')}
              />
            )}
            {axes.map((a, i) => {
              const [x, y] = point(i, (a.value ?? 0) * 12),
                [u, v] = point(i, 138)
              return (
                <g key={a.key}>
                  <path d={'M150 150L' + point(i, 120)} stroke="#50647d" />
                  {a.value != null && (
                    <>
                      <path d={'M150 150L' + x + ' ' + y} stroke="var(--gold)" />
                      <circle cx={x} cy={y} r="4" fill="var(--gold)" />
                    </>
                  )}
                  <text x={u} y={v + 4} textAnchor="middle">
                    {'0' + (i + 1)}
                  </text>
                </g>
              )
            })}
          </svg>
          <div>
            {axes.map((a, i) => (
              <div className="ra-axis" key={a.key}>
                <small>0{i + 1}</small>
                {a.label}
                <span>
                  <Score value={a.value} /> · {a.films.length} rated
                </span>
              </div>
            ))}
            <p className="ra-caption">Each spoke runs from 0 to 10. Skipped aspects have no point.</p>
          </div>
        </div>
      </Section>
      <Section title="Best in each aspect">
        <Switch options={axes.map((a) => a.label)} value={tab} change={set} />
        {current.films.length ? (
          <>
            <Cards
              films={current.films.slice(0, 5)}
              caption={(f) => <Score value={f.aspects![current.key]!} />}
            />
            {current.films.length > 5 && (
              <button
                onClick={() =>
                  open({
                    name: current.label,
                    items: current.films,
                    values: current.films.map((f) => f.aspects![current.key]!),
                  })
                }
              >
                See all →
              </button>
            )}
          </>
        ) : (
          <p>No scores for this aspect yet.</p>
        )}
      </Section>
    </>
  )
}
function Contrast({ r }: { r: Report }) {
  const labels = ['Cinematography', 'Personal impact', 'Most consistent', 'Widest spread']
  const [which, set] = useState(0)
  const rows = r.rated
    .flatMap((f) => {
      const entries = aspects
        .filter(([key]) => f.aspects?.[key] != null)
        .map(([key, label]) => ({ key, label, n: f.aspects![key]! }))
        .sort((a, b) => a.n - b.n)
      const a = entries[0],
        b = entries.at(-1)!
      if (which >= 2)
        return entries.length === 6
          ? [{ f, gap: b.n - a.n, text: a.label + ' ' + a.n + ' · ' + b.label + ' ' + b.n }]
          : []
      const focus = which === 0 ? f.aspects?.cinematography : f.aspects?.impact
      const others = entries.filter((e) => ['direction', 'cinematography', 'sound'].includes(e.key))
      const ref = which === 0 ? f.score : others.length === 3 ? mean(others.map((e) => e.n)) : null
      return focus != null && ref != null && focus >= 8 && focus - ref >= 1
        ? [{ f, gap: focus - ref, text: decimal(focus) + ' vs ' + decimal(ref) }]
        : []
    })
    .sort((a, b) => (which === 2 ? a.gap - b.gap : b.gap - a.gap))
  return (
    <Section title="Contrasts">
      <Switch options={labels} value={which} change={set} />
      <p className="ra-caption">
        {
          [
            'Cinematography scored at least 8 and a point above the overall rating.',
            'Personal Impact scored at least 8 and a point above the average of direction, cinematography and sound.',
            'Smallest distance between the highest and lowest scores across all six aspects.',
            'Largest distance between the highest and lowest scores across all six aspects.',
          ][which]
        }
      </p>
      {rows.length ? (
        <Cards films={rows.slice(0, 5).map((i) => i.f)} caption={(_, i) => rows[i].text} />
      ) : (
        <p>No matching films yet.</p>
      )}
    </Section>
  )
}
export function RatingReport({ r, open }: { r: Report; open: Open }) {
  const [low, set] = useState(0)
  const s = r.stats,
    peak = Math.max(1, ...s.bins.map((b) => b.length))
  const order: Movie[] = low ? [...r.rated].reverse() : r.rated
  return (
    <>
      {r.rated.length ? (
        <>
          <Section title="Rating distribution" aside={<span>{r.rated.length} rated</span>}>
            <Metrics
              items={[
                ['Average', decimal(s.average)],
                ['Median', decimal(s.median)],
                ['Most common', s.mode],
                ['8 or higher', s.high],
                ['Perfect scores', s.perfect],
              ]}
            />
            <div className="ra-scroll">
              <div className="ra-bars ra-bins">
                {s.bins.map((bin, i) => {
                  const name = i === 20 ? '10' : (i / 2).toFixed(1) + '–' + (i / 2 + 0.4).toFixed(1)
                  const label = group(bin, (v) => [v.toFixed(1)])
                    .map((b) => b.name + ' × ' + b.items.length)
                    .join(' · ')
                  return (
                    <button
                      key={i}
                      title={label}
                      aria-label={name + ' · ' + bin.length + ' films'}
                      disabled={!bin.length}
                      onClick={() =>
                        open({ name: label, items: r.rated.filter((f) => Math.floor(f.score! * 2) === i) })
                      }
                    >
                      <span>{bin.length || ''}</span>
                      <i
                        style={{
                          height: Math.max(1, (140 * bin.length) / peak),
                          background: scoreColour(i / 2),
                        }}
                      />
                      {i / 2}
                    </button>
                  )
                })}
              </div>
            </div>
            <p className="ra-caption">
              Select a half-point interval for exact counts. Perfect tens stand alone.
            </p>
          </Section>
          <Trend r={r} open={open} />
          <Section
            title="Rated films"
            aside={<Switch options={['Highest', 'Lowest']} value={low} change={set} />}
          >
            <Cards films={order.slice(0, 5)} />
            {order.length > 5 && (
              <button onClick={() => open({ name: 'Rated films', items: order })}>See all →</button>
            )}
          </Section>
        </>
      ) : (
        <p>Your first rating will start this chart.</p>
      )}
      <AspectChart r={r} open={open} />
      <Contrast r={r} />
    </>
  )
}
