import { useState } from 'react'
import atlas from './atlas.json'
import type { Bucket } from './analytics'
import type { Open } from './ReportParts'

export default function Atlas({ countries, open }: { countries: Bucket[]; open: Open }) {
  const [hover, set] = useState<Bucket>()
  const lookup = new Map(countries.map((c) => [c.name, c]))
  const current = hover ?? countries[0]
  return (
    <div className="ra-atlas">
      <svg
        viewBox="0 0 1000 490"
        role="group"
        aria-label="Production countries. Select a highlighted country to see its films."
      >
        {atlas.rows.map(({ names, path, x, y }) => {
          const b = names.map((n) => lookup.get(n)).find(Boolean)
          if (!b && !path) return null
          const fill = b
            ? 'rgba(250,201,123,' +
              (0.38 + 0.62 * Math.sqrt(b.items.length / countries[0].items.length)) +
              ')'
            : '#293b50'
          return (
            <g
              key={names[0]}
              fill={fill}
              {...(b
                ? {
                    role: 'button',
                    tabIndex: 0,
                    'aria-label': b.name + ' · ' + b.items.length,
                    onFocus: () => set(b),
                    onMouseEnter: () => set(b),
                    onClick: () => open(b),
                    onKeyDown: (e: React.KeyboardEvent) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        open(b)
                      }
                    },
                  }
                : {})}
            >
              {path ? <path d={path} /> : <circle cx={x} cy={y} r="4" />}
            </g>
          )
        })}
      </svg>
      {current && (
        <button onClick={() => open(current)}>
          {current.name} · {current.items.length} {current.items.length === 1 ? 'film' : 'films'} →
        </button>
      )}
      <p className="ra-caption">
        Brighter gold means more films. Co-productions count in each country. The list includes places missing
        from the map.
      </p>
    </div>
  )
}
