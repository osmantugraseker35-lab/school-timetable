import { rows, type Side } from './sheet.ts';
import type { Doc } from './types.ts';

/** Her öğretmene ya da sınıfa dağıtılacak tek tek programlar. */
export function PrintSheets({ doc: { okul: school, program }, side }: { doc: Doc; side: Side }) {
  return (
    <div className="tek-tek">
      {rows(school, program, side).map((row) => {
        const blocks = row.segments.flatMap((segment) => segment.blocks.map((item) => item.block));
        return (
          <section key={row.id}>
            <h2>{row.name}</h2>
            <table>
              <thead>
                <tr>
                  <td />
                  {school.gunler.map((day) => (
                    <th key={day}>{day}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: school.saat }, (_, hour) => (
                  <tr key={hour} className={hour === school.ogle ? 'ogle' : undefined}>
                    <th>{hour + 1}</th>
                    {school.gunler.map((day, at) => {
                      const slot = at * school.saat + hour;
                      const block = blocks.find((item) => slot >= item.yer && slot < item.yer + item.boy);
                      const course = block && school.dersler[block.ders]!;
                      return (
                        <td key={day}>
                          {course && (
                            <>
                              <b>{side === 'ogretmenler' ? course.siniflar.join('+') : course.ad}</b>
                              <small>{side === 'ogretmenler' ? course.ad : course.ogretmenler.join(', ')}</small>
                            </>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}
