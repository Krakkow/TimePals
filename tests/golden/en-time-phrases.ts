// Hand-written English golden tables G-E1 to G-E6 (TASK-050; BR-4; AC-045; EDGE-01/02;
// TEST_STRATEGY §7.1). Written by hand from BR-4 and AC-045, never generated.
//
// Columns: time | phrase. Every AC-045 row is in one of these sets (checked by
// tests/unit/golden/en-golden.test.ts). Invalid input (`{ h: 0, m: 0 }` and friends) is not a
// table row: it is a RangeError, see INVALID_TIMES in tests/reference/time.ts. A typed "0:00"
// is parsed to 12:00 first (BR-10, EDGE-05, TASK-058), so its phrase is the 12:00 row.
import { parseEnSet } from './table.ts';

/** G-E1: the named forms: o'clock, quarter past, half past, quarter to. */
const G_E1_SOURCE = `
12:00 | twelve o'clock
1:00  | one o'clock
3:00  | three o'clock
3:15  | quarter past three
12:15 | quarter past twelve
3:30  | half past three
6:30  | half past six
12:30 | half past twelve
3:45  | quarter to four
9:45  | quarter to ten
`;

/** G-E2: five-minute steps, past side (no "minutes"). */
const G_E2_SOURCE = `
3:05  | five past three
3:10  | ten past three
3:20  | twenty past three
3:25  | twenty-five past three
12:05 | five past twelve
11:25 | twenty-five past eleven
`;

/** G-E3: five-minute steps, to side (no "minutes"). */
const G_E3_SOURCE = `
3:35  | twenty-five to four
3:40  | twenty to four
3:50  | ten to four
3:55  | five to four
7:40  | twenty to eight
`;

/** G-E4: other minutes, past side: "one minute" vs "minutes". */
const G_E4_SOURCE = `
3:01  | one minute past three
3:02  | two minutes past three
3:07  | seven minutes past three
3:14  | fourteen minutes past three
3:16  | sixteen minutes past three
3:21  | twenty-one minutes past three
3:29  | twenty-nine minutes past three
12:01 | one minute past twelve
`;

/** G-E5: other minutes, to side (from :31, BR-4; Hebrew differs on purpose, UD-11). */
const G_E5_SOURCE = `
3:31  | twenty-nine minutes to four
3:34  | twenty-six minutes to four
3:44  | sixteen minutes to four
3:46  | fourteen minutes to four
3:58  | two minutes to four
3:59  | one minute to four
`;

/** G-E6: hour wraps and hour 12 (EDGE-01, EDGE-02): "to" names H+1, and 12 wraps to 1. */
const G_E6_SOURCE = `
11:45 | quarter to twelve
11:59 | one minute to twelve
12:31 | twenty-nine minutes to one
12:35 | twenty-five to one
12:45 | quarter to one
12:55 | five to one
12:59 | one minute to one
`;

export const G_E1 = parseEnSet('G-E1', G_E1_SOURCE);
export const G_E2 = parseEnSet('G-E2', G_E2_SOURCE);
export const G_E3 = parseEnSet('G-E3', G_E3_SOURCE);
export const G_E4 = parseEnSet('G-E4', G_E4_SOURCE);
export const G_E5 = parseEnSet('G-E5', G_E5_SOURCE);
export const G_E6 = parseEnSet('G-E6', G_E6_SOURCE);

export const EN_ROWS = [...G_E1, ...G_E2, ...G_E3, ...G_E4, ...G_E5, ...G_E6];

/** AC-045, copied from ACCEPTANCE_CRITERIA.md: every row must appear in G-E1 to G-E6. */
const AC045_SOURCE = `
12:00 | twelve o'clock
3:00  | three o'clock
3:01  | one minute past three
3:05  | five past three
3:07  | seven minutes past three
3:15  | quarter past three
3:20  | twenty past three
3:25  | twenty-five past three
3:29  | twenty-nine minutes past three
3:30  | half past three
3:31  | twenty-nine minutes to four
3:35  | twenty-five to four
3:45  | quarter to four
3:50  | ten to four
3:58  | two minutes to four
3:59  | one minute to four
11:45 | quarter to twelve
12:30 | half past twelve
12:45 | quarter to one
12:59 | one minute to one
`;

export const AC045_ROWS = parseEnSet('AC-045', AC045_SOURCE);
