// AC-046 example table, copied from ACCEPTANCE_CRITERIA.md (TASK-051). Every row must appear
// with the same plain text in the golden sets and come out of the reference model.
//
// Columns: time | phrase | AC-046 status label. The AC labels (CONFIRMED, CONSISTENT, P-a,
// P-b, P-c) are not the golden-file status: the golden file uses confirmed / provisional per
// DATA_MODEL §7 (C-12), so a CONSISTENT row such as 3:00 or 11:45 is provisional there. This
// mismatch is reported in the TASK-051 hand-off; it is not resolved here.
import { parsePipeRows, parseTimeText } from './table.ts';

const AC046_SOURCE = `
3:05  | שלוש וחמישה | CONFIRMED
3:10  | שלוש ועשרה | CONFIRMED
3:15  | שלוש ורבע | CONFIRMED
3:25  | שלוש עשרים וחמש | CONFIRMED
3:35  | עשרים וחמישה לארבע | CONFIRMED
3:40  | עשרים לארבע | CONFIRMED
3:45  | רבע לארבע | CONFIRMED
3:50  | עשרה לארבע | CONFIRMED
3:55  | חמישה לארבע | CONFIRMED
3:30  | שלוש וחצי | CONSISTENT
3:00  | שלוש | CONSISTENT
11:30 | אחת עשרה וחצי | CONSISTENT
11:45 | רבע לשתים עשרה | CONSISTENT
10:45 | רבע לאחת עשרה | CONSISTENT
12:30 | שתים עשרה וחצי | CONSISTENT
3:20  | שלוש ועשרים | P-a
3:01  | שלוש ודקה | P-b
3:02  | שלוש ושתי דקות | P-b
3:07  | שלוש ושבע דקות | P-b
3:11  | שלוש ואחת עשרה דקות | P-b
3:12  | שלוש ושתים עשרה דקות | P-b
3:22  | שלוש עשרים ושתיים | P-b
3:29  | שלוש עשרים ותשע | P-b
3:31  | שלוש שלושים ואחת | P-b
3:38  | שלוש שלושים ושמונה | P-b
3:48  | שלוש ארבעים ושמונה | P-b
3:58  | שלוש חמישים ושמונה | P-b
3:59  | שלוש חמישים ותשע | P-b
12:00 | שתים עשרה | P-c
1:00  | אחת | P-c
2:00  | שתיים | P-c
1:05  | אחת וחמישה | P-c
1:25  | אחת עשרים וחמש | P-c
2:15  | שתיים ורבע | P-c
1:45  | רבע לשתיים | P-c
1:50  | עשרה לשתיים | P-c
12:45 | רבע לאחת | P-c
1:02  | אחת ושתי דקות | P-b P-c
12:25 | שתים עשרה עשרים וחמש | P-c
12:59 | שתים עשרה חמישים ותשע | P-b P-c
`;

export interface Ac046Row {
  readonly time: string;
  readonly h: number;
  readonly m: number;
  readonly plain: string;
  readonly acLabel: string;
}

function toRow(cells: readonly string[]): Ac046Row {
  const [time = '', plain = '', acLabel = ''] = cells;
  return { time, ...parseTimeText('AC-046', time), plain, acLabel };
}

const AC046_CELLS = parsePipeRows('AC-046', AC046_SOURCE, 3);

export const AC046_ROWS: readonly Ac046Row[] = AC046_CELLS.map(toRow);
