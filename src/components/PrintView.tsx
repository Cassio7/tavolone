import { memo } from 'react';
import { SEAT_R, seatLayout, tableGeometry, tableHalfExtent } from '../geometry';
import { menuColorOf, menuNameOf, textOn, unseatedPeople } from '../summary';
import type { Person, State, Table } from '../types';
import { initials, seatLabel, shortName } from './seatText';

const LABEL_MARGIN = 90; // spazio in cm per i nomi attorno ai tavoli

/** Area che contiene tutti i tavoli: la sala vuota attorno sprecherebbe foglio. */
function planViewBox(tables: Table[]): string {
  const boxes = tables.map((t) => ({ t, ...tableHalfExtent(t) }));
  const left = Math.min(...boxes.map((b) => b.t.x - b.hw)) - LABEL_MARGIN;
  const top = Math.min(...boxes.map((b) => b.t.y - b.hh)) - LABEL_MARGIN;
  const right = Math.max(...boxes.map((b) => b.t.x + b.hw)) + LABEL_MARGIN;
  const bottom = Math.max(...boxes.map((b) => b.t.y + b.hh)) + LABEL_MARGIN;
  return `${left} ${top} ${right - left} ${bottom - top}`;
}

/** Visibile solo in stampa: pianta, elenco per tavolo e segnaposto da ritagliare. */
export const PrintView = memo(function PrintView({ state }: { state: State }) {
  if (!state.tables.length) return null;
  const people = new Map(state.people.map((p) => [p.id, p]));
  const tables = state.tables.map((t) => ({
    table: t,
    seats: (state.seating[t.id] ?? []).map((id) => (id ? people.get(id) : undefined)),
  }));
  const cards = tables.flatMap(({ table, seats }) =>
    seats.flatMap((person, i) => (person ? [{ table, person, seat: i + 1 }] : [])),
  );
  const waiting = unseatedPeople(state);
  const dot = (p: Person) => <span className="dot" style={{ background: menuColorOf(state, p) }} />;

  return (
    <div className="print-view">
      <h2>Disposizione dei tavoli</h2>
      <svg className="print-plan" viewBox={planViewBox(state.tables)}>
        {tables.map(({ table: t, seats }) => {
          const g = tableGeometry(t.shape, t.seats);
          return (
            <g key={t.id} className="tbl">
              <g className="tbl-body" transform={`translate(${t.x} ${t.y}) rotate(${t.rotation})`}>
                {t.shape === 'round' ? (
                  <circle r={g.width / 2} />
                ) : (
                  <rect x={-g.width / 2} y={-g.height / 2} width={g.width} height={g.height} rx={8} />
                )}
              </g>
              <text className="tbl-name" x={t.x} y={t.y}>
                {t.name}
              </text>
              {seatLayout(t).map(({ pos, normal }, i) => {
                const person = seats[i];
                return (
                  <g key={i} className={'seat ' + (person ? 'taken' : 'free')}>
                    <circle cx={pos.x} cy={pos.y} r={SEAT_R} style={person ? { fill: menuColorOf(state, person) } : undefined} />
                    <text className="seat-txt" x={pos.x} y={pos.y} style={person ? { fill: textOn(menuColorOf(state, person)) } : undefined}>
                      {person ? initials(person.name) : i + 1}
                    </text>
                    {person && (
                      <text className="seat-label" {...seatLabel(pos, normal)}>
                        {shortName(person.name)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>

      <div className="print-tables">
        {tables.map(({ table, seats }) => (
          <section key={table.id}>
            <h3>{table.name}</h3>
            <ul>
              {seats.map((p, i) => (
                <li key={i}>
                  <b>{i + 1}</b>
                  {p ? (
                    <>
                      {dot(p)}
                      <span>
                        {p.name} <small>{menuNameOf(state, p)}</small>
                      </span>
                    </>
                  ) : (
                    <small>libero</small>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {waiting.length > 0 && <p>Da sistemare: {waiting.map((p) => p.name).join(', ')}</p>}

      {cards.length > 0 && (
        <div className="print-cards">
          {cards.map(({ table, person, seat }) => (
            <div key={person.id} className="place-card">
              <strong>{person.name}</strong>
              <span>
                {table.name} · posto {seat}
              </span>
              <span className="place-menu">
                {dot(person)}
                {menuNameOf(state, person)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
