import { useState } from 'react'
import {
  dateLabel,
  decimal,
  inside,
  mean,
  scores,
  stamp,
  type Event,
  type Range,
  type Report,
} from './analytics'
import { Metrics, Section, Switch, type Open } from './ReportParts'
const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function Calendar({ r, range, open }: { r: Report; range: Range; open: Open }) {
  const years = [...new Set(r.events.map((e) => e.day.slice(0, 4)))].reverse()
  const [year, set] = useState(years[0])
  const [metric, select] = useState(0)
  const [focus, show] = useState('')
  const a = r.activity
  if (!year)
    return (
      <Section title="Viewing calendar">
        <p>Add a dated diary entry to see your calendar and monthly activity.</p>
      </Section>
    )
  const start = stamp(year + '-01-01')
  const days = new Map(a.days.map((d) => [d.name, d.items]))
  const monthGroups = new Map(a.months.map((m) => [m.name, m.items]))
  const dates = Array.from({ length: 366 }, (_, i) =>
    new Date(+start + i * 86400000).toISOString().slice(0, 10),
  ).filter((d) => d.startsWith(year))
  const offset = (start.getUTCDay() + 6) % 7
  function detail(name: string, items: Event[]) {
    open({ name, items: items.map((e) => e.film), values: items.map((e) => e.score) })
  }
  const metrics = names.map((name, i) => {
    const key = year + '-' + String(i + 1).padStart(2, '0')
    const items = monthGroups.get(key) ?? []
    const value =
      metric === 0
        ? items.length
        : metric === 1
          ? items.reduce((m, e) => m + (e.film.runtimeMinutes ?? 0), 0) / 60
          : mean(scores(items))
    return { name, items, value }
  })
  const peak = metric === 2 ? 10 : Math.max(1, ...metrics.map((v) => v.value ?? 0))
  const top = a.days[0],
    month = a.months[0]
  return (
    <>
      <Section
        title="Viewing calendar"
        aside={
          years.length > 1 ? (
            <select
              aria-label="Calendar year"
              value={year}
              onChange={(e) => {
                set(e.target.value)
                show('')
              }}
            >
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          ) : (
            <span>{year}</span>
          )
        }
      >
        <div className="ra-scroll">
          <div
            className="ra-heat"
            style={{
              gridTemplateColumns: 'repeat(' + Math.ceil((offset + dates.length) / 7) + ',minmax(0,1fr))',
            }}
          >
            {dates.map((d, i) => {
              const items = days.get(d) ?? [],
                n = items.length
              const label = dateLabel(d) + ' · ' + n + (n === 1 ? ' viewing' : ' viewings')
              const style = { gridColumn: 1 + Math.floor((i + offset) / 7), gridRow: 2 + ((i + offset) % 7) }
              return (
                <div key={d} style={{ display: 'contents' }}>
                  {d.endsWith('-01') && (
                    <small style={{ gridColumn: style.gridColumn, gridRow: 1 }}>
                      {names[Number(d.slice(5, 7)) - 1]}
                    </small>
                  )}
                  {n ? (
                    <button
                      style={style}
                      data-level={Math.min(3, n)}
                      aria-label={label}
                      title={label}
                      onMouseEnter={() => show(d)}
                      onFocus={() => show(d)}
                      onClick={() => detail(label, items)}
                    />
                  ) : (
                    <i style={{ ...style, opacity: inside(d, range) ? 1 : 0.2 }} />
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <div className="ra-key">
          Less <i />
          <i data-level="1" />
          <i data-level="2" />
          <i data-level="3" /> 3+ viewings
        </div>
        {focus ? (
          <div className="ra-hover">
            <b>{dateLabel(focus)}</b>
            {days.get(focus)?.map((e, i) => (
              <span key={i}>
                {e.film.posterUrl && <img alt="" src={e.film.posterUrl} referrerPolicy="no-referrer" />}
                {e.film.title} · {decimal(e.score)}
              </span>
            ))}
          </div>
        ) : (
          <p className="ra-caption">Select a gold square to revisit that day.</p>
        )}
      </Section>
      <Section
        title={'Monthly activity · ' + year}
        aside={<Switch options={['Viewings', 'Hours', 'Avg. rating']} value={metric} change={select} />}
      >
        <div className="ra-scroll">
          <div className="ra-bars">
            {metrics.map(({ name, items, value }) => (
              <button key={name} disabled={!items.length} onClick={() => detail(name + ' ' + year, items)}>
                <span>
                  {!items.length
                    ? ''
                    : metric === 0
                      ? value
                      : metric === 1 && !items.some((e) => e.film.runtimeMinutes)
                        ? '—'
                        : decimal(value)}
                </span>
                <i style={{ height: Math.max(1, (125 * (value ?? 0)) / peak) }} />
                {name}
              </button>
            ))}
          </div>
        </div>
        <p className="ra-caption">Dated viewings include rewatches. Averages use only scored entries.</p>
      </Section>
      <Section title="Personal records">
        <Metrics
          items={[
            [
              'Busiest month',
              month.name.slice(0, 4) +
                ' · ' +
                names[Number(month.name.slice(-2)) - 1] +
                ' (' +
                month.items.length +
                ')',
            ],
            [
              'Most in a day',
              <button onClick={() => detail(dateLabel(top.name), top.items)}>
                {dateLabel(top.name)} · {top.items.length}
              </button>,
            ],
            ['Longest streak', a.longest + (a.longest === 1 ? ' day' : ' days')],
            ['Favourite day', a.weekday],
          ]}
        />
      </Section>
    </>
  )
}
