// Hand-written Hebrew golden tables G-H0 to G-H7 (TASK-051; BR-4H; PRD §11.1; UD-11 to
// UD-13; AC-046 to AC-048; TEST_STRATEGY §7.1). Written by hand, never generated, and
// independent of the engine and of content/data/phrases/he.json.
//
// Columns: time | plain | vowelled | status | vowelled review | basis
// - plain: the BR-4H phrase. For CONFIRMED rows this is the user's text (UD-11, UD-13).
// - vowelled: the niqqud form (UD-12, DM-A6). All approved by the reviewer in R1 (2026-12-22);
//   a changed cell goes back to `needs-review` until the reviewer approves it again.
//   Stripping the niqqud must give exactly the plain text.
// - status: `confirmed` or `provisional` per DATA_MODEL §7 / C-12. A row is provisional if
//   its minute rule or any hour word it uses is provisional.
// - basis: the reasons. Provisional tokens are ':00', 'P-a', 'P-b', 'P-c' (PRD §11.1, OQ-13);
//   `user-row` marks the user's own rows; the others cite the decision.
//
// LOCKED (G-H0, and the asymmetry pair in G-H3): changing a CONFIRMED plain text needs a new
// user decision. The 3:25 "עשרים וחמש" / 3:35 "עשרים וחמישה" asymmetry is the user's usage
// and must never be "normalized". The review sheet is docs/review/R1-hebrew-golden.md.
import { parseHeSet } from './table.ts';

/** G-H0: the user's 9 rows, copied exactly from PRD §11.1 / AC-046. CONFIRMED and LOCKED. */
const G_H0_SOURCE = `
3:05 | שלוש וחמישה | שָׁלוֹשׁ וְחֲמִישָּׁה | confirmed | approved | UD-13 user-row R1
3:10 | שלוש ועשרה | שָׁלוֹשׁ וְעֲשָׂרָה | confirmed | approved | UD-13 user-row R1
3:15 | שלוש ורבע | שָׁלוֹשׁ וָרֶבַע | confirmed | approved | UD-11 user-row R1
3:25 | שלוש עשרים וחמש | שָׁלוֹשׁ עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 user-row R1
3:35 | עשרים וחמישה לארבע | עֶשְׂרִים וְחֲמִישָּׁה לְאַרְבַּע | confirmed | approved | UD-11 user-row R1
3:40 | עשרים לארבע | עֶשְׂרִים לְאַרְבַּע | confirmed | approved | UD-11 user-row R1
3:45 | רבע לארבע | רֶבַע לְאַרְבַּע | confirmed | approved | UD-11 user-row R1
3:50 | עשרה לארבע | עֲשָׂרָה לְאַרְבַּע | confirmed | approved | UD-11 UD-13 user-row R1
3:55 | חמישה לארבע | חֲמִישָּׁה לְאַרְבַּע | confirmed | approved | UD-11 UD-13 user-row R1
`;

/**
 * G-H1: the same 9 patterns for all 12 hours (108 rows), incl. the wraps 11:35-11:55 and
 * 12:35-12:55. Past rows use hour h; "to" rows use only the next hour. So hours 1, 2 and 12
 * are P-c on the past side, and the "to" rows of 11, 12 and 1 (into 12, 1 and 2) are P-c.
 */
const G_H1_SOURCE = `
# hour 1 (to-side names 2)
1:05 | אחת וחמישה | אַחַת וְחֲמִישָּׁה | confirmed | approved | R1
1:10 | אחת ועשרה | אַחַת וְעֲשָׂרָה | confirmed | approved | R1
1:15 | אחת ורבע | אַחַת וָרֶבַע | confirmed | approved | R1
1:25 | אחת עשרים וחמש | אַחַת עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | R1
1:35 | עשרים וחמישה לשתיים | עֶשְׂרִים וְחֲמִישָּׁה לִשְׁתַּיִים | confirmed | approved | R1
1:40 | עשרים לשתיים | עֶשְׂרִים לִשְׁתַּיִים | confirmed | approved | R1
1:45 | רבע לשתיים | רֶבַע לִשְׁתַּיִים | confirmed | approved | R1
1:50 | עשרה לשתיים | עֲשָׂרָה לִשְׁתַּיִים | confirmed | approved | R1
1:55 | חמישה לשתיים | חֲמִישָּׁה לִשְׁתַּיִים | confirmed | approved | R1
# hour 2 (to-side names 3)
2:05 | שתיים וחמישה | שְׁתַּיִים וְחֲמִישָּׁה | confirmed | approved | R1
2:10 | שתיים ועשרה | שְׁתַּיִים וְעֲשָׂרָה | confirmed | approved | R1
2:15 | שתיים ורבע | שְׁתַּיִים וָרֶבַע | confirmed | approved | R1
2:25 | שתיים עשרים וחמש | שְׁתַּיִים עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | R1
2:35 | עשרים וחמישה לשלוש | עֶשְׂרִים וְחֲמִישָּׁה לְשָׁלוֹשׁ | confirmed | approved | UD-11 derived R1
2:40 | עשרים לשלוש | עֶשְׂרִים לְשָׁלוֹשׁ | confirmed | approved | UD-11 derived R1
2:45 | רבע לשלוש | רֶבַע לְשָׁלוֹשׁ | confirmed | approved | UD-11 derived R1
2:50 | עשרה לשלוש | עֲשָׂרָה לְשָׁלוֹשׁ | confirmed | approved | UD-11 UD-13 derived R1
2:55 | חמישה לשלוש | חֲמִישָּׁה לְשָׁלוֹשׁ | confirmed | approved | UD-11 UD-13 derived R1
# hour 3 (the user's rows, identical to G-H0)
3:05 | שלוש וחמישה | שָׁלוֹשׁ וְחֲמִישָּׁה | confirmed | approved | UD-13 user-row R1
3:10 | שלוש ועשרה | שָׁלוֹשׁ וְעֲשָׂרָה | confirmed | approved | UD-13 user-row R1
3:15 | שלוש ורבע | שָׁלוֹשׁ וָרֶבַע | confirmed | approved | UD-11 user-row R1
3:25 | שלוש עשרים וחמש | שָׁלוֹשׁ עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 user-row R1
3:35 | עשרים וחמישה לארבע | עֶשְׂרִים וְחֲמִישָּׁה לְאַרְבַּע | confirmed | approved | UD-11 user-row R1
3:40 | עשרים לארבע | עֶשְׂרִים לְאַרְבַּע | confirmed | approved | UD-11 user-row R1
3:45 | רבע לארבע | רֶבַע לְאַרְבַּע | confirmed | approved | UD-11 user-row R1
3:50 | עשרה לארבע | עֲשָׂרָה לְאַרְבַּע | confirmed | approved | UD-11 UD-13 user-row R1
3:55 | חמישה לארבע | חֲמִישָּׁה לְאַרְבַּע | confirmed | approved | UD-11 UD-13 user-row R1
# hour 4
4:05 | ארבע וחמישה | אַרְבַּע וְחֲמִישָּׁה | confirmed | approved | UD-13 derived R1
4:10 | ארבע ועשרה | אַרְבַּע וְעֲשָׂרָה | confirmed | approved | UD-13 derived R1
4:15 | ארבע ורבע | אַרְבַּע וָרֶבַע | confirmed | approved | UD-11 derived R1
4:25 | ארבע עשרים וחמש | אַרְבַּע עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
4:35 | עשרים וחמישה לחמש | עֶשְׂרִים וְחֲמִישָּׁה לְחָמֵשׁ | confirmed | approved | UD-11 derived R1
4:40 | עשרים לחמש | עֶשְׂרִים לְחָמֵשׁ | confirmed | approved | UD-11 derived R1
4:45 | רבע לחמש | רֶבַע לְחָמֵשׁ | confirmed | approved | UD-11 derived R1
4:50 | עשרה לחמש | עֲשָׂרָה לְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
4:55 | חמישה לחמש | חֲמִישָּׁה לְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
# hour 5
5:05 | חמש וחמישה | חָמֵשׁ וְחֲמִישָּׁה | confirmed | approved | UD-13 derived R1
5:10 | חמש ועשרה | חָמֵשׁ וְעֲשָׂרָה | confirmed | approved | UD-13 derived R1
5:15 | חמש ורבע | חָמֵשׁ וָרֶבַע | confirmed | approved | UD-11 derived R1
5:25 | חמש עשרים וחמש | חָמֵשׁ עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
5:35 | עשרים וחמישה לשש | עֶשְׂרִים וְחֲמִישָּׁה לְשֵׁשׁ | confirmed | approved | UD-11 derived R1
5:40 | עשרים לשש | עֶשְׂרִים לְשֵׁשׁ | confirmed | approved | UD-11 derived R1
5:45 | רבע לשש | רֶבַע לְשֵׁשׁ | confirmed | approved | UD-11 derived R1
5:50 | עשרה לשש | עֲשָׂרָה לְשֵׁשׁ | confirmed | approved | UD-11 UD-13 derived R1
5:55 | חמישה לשש | חֲמִישָּׁה לְשֵׁשׁ | confirmed | approved | UD-11 UD-13 derived R1
# hour 6
6:05 | שש וחמישה | שֵׁשׁ וְחֲמִישָּׁה | confirmed | approved | UD-13 derived R1
6:10 | שש ועשרה | שֵׁשׁ וְעֲשָׂרָה | confirmed | approved | UD-13 derived R1
6:15 | שש ורבע | שֵׁשׁ וָרֶבַע | confirmed | approved | UD-11 derived R1
6:25 | שש עשרים וחמש | שֵׁשׁ עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
6:35 | עשרים וחמישה לשבע | עֶשְׂרִים וְחֲמִישָּׁה לְשֶׁבַע | confirmed | approved | UD-11 derived R1
6:40 | עשרים לשבע | עֶשְׂרִים לְשֶׁבַע | confirmed | approved | UD-11 derived R1
6:45 | רבע לשבע | רֶבַע לְשֶׁבַע | confirmed | approved | UD-11 derived R1
6:50 | עשרה לשבע | עֲשָׂרָה לְשֶׁבַע | confirmed | approved | UD-11 UD-13 derived R1
6:55 | חמישה לשבע | חֲמִישָּׁה לְשֶׁבַע | confirmed | approved | UD-11 UD-13 derived R1
# hour 7
7:05 | שבע וחמישה | שֶׁבַע וְחֲמִישָּׁה | confirmed | approved | UD-13 derived R1
7:10 | שבע ועשרה | שֶׁבַע וְעֲשָׂרָה | confirmed | approved | UD-13 derived R1
7:15 | שבע ורבע | שֶׁבַע וָרֶבַע | confirmed | approved | UD-11 derived R1
7:25 | שבע עשרים וחמש | שֶׁבַע עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
7:35 | עשרים וחמישה לשמונה | עֶשְׂרִים וְחֲמִישָּׁה לִשְׁמוֹנֶה | confirmed | approved | UD-11 derived R1
7:40 | עשרים לשמונה | עֶשְׂרִים לִשְׁמוֹנֶה | confirmed | approved | UD-11 derived R1
7:45 | רבע לשמונה | רֶבַע לִשְׁמוֹנֶה | confirmed | approved | UD-11 derived R1
7:50 | עשרה לשמונה | עֲשָׂרָה לִשְׁמוֹנֶה | confirmed | approved | UD-11 UD-13 derived R1
7:55 | חמישה לשמונה | חֲמִישָּׁה לִשְׁמוֹנֶה | confirmed | approved | UD-11 UD-13 derived R1
# hour 8
8:05 | שמונה וחמישה | שְׁמוֹנֶה וְחֲמִישָּׁה | confirmed | approved | UD-13 derived R1
8:10 | שמונה ועשרה | שְׁמוֹנֶה וְעֲשָׂרָה | confirmed | approved | UD-13 derived R1
8:15 | שמונה ורבע | שְׁמוֹנֶה וָרֶבַע | confirmed | approved | UD-11 derived R1
8:25 | שמונה עשרים וחמש | שְׁמוֹנֶה עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
8:35 | עשרים וחמישה לתשע | עֶשְׂרִים וְחֲמִישָּׁה לְתֵשַׁע | confirmed | approved | UD-11 derived R1
8:40 | עשרים לתשע | עֶשְׂרִים לְתֵשַׁע | confirmed | approved | UD-11 derived R1
8:45 | רבע לתשע | רֶבַע לְתֵשַׁע | confirmed | approved | UD-11 derived R1
8:50 | עשרה לתשע | עֲשָׂרָה לְתֵשַׁע | confirmed | approved | UD-11 UD-13 derived R1
8:55 | חמישה לתשע | חֲמִישָּׁה לְתֵשַׁע | confirmed | approved | UD-11 UD-13 derived R1
# hour 9
9:05 | תשע וחמישה | תֵּשַׁע וְחֲמִישָּׁה | confirmed | approved | UD-13 derived R1
9:10 | תשע ועשרה | תֵּשַׁע וְעֲשָׂרָה | confirmed | approved | UD-13 derived R1
9:15 | תשע ורבע | תֵּשַׁע וָרֶבַע | confirmed | approved | UD-11 derived R1
9:25 | תשע עשרים וחמש | תֵּשַׁע עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
9:35 | עשרים וחמישה לעשר | עֶשְׂרִים וְחֲמִישָּׁה לְעֶשֶׂר | confirmed | approved | UD-11 derived R1
9:40 | עשרים לעשר | עֶשְׂרִים לְעֶשֶׂר | confirmed | approved | UD-11 derived R1
9:45 | רבע לעשר | רֶבַע לְעֶשֶׂר | confirmed | approved | UD-11 derived R1
9:50 | עשרה לעשר | עֲשָׂרָה לְעֶשֶׂר | confirmed | approved | UD-11 UD-13 derived R1
9:55 | חמישה לעשר | חֲמִישָּׁה לְעֶשֶׂר | confirmed | approved | UD-11 UD-13 derived R1
# hour 10
10:05 | עשר וחמישה | עֶשֶׂר וְחֲמִישָּׁה | confirmed | approved | UD-13 derived R1
10:10 | עשר ועשרה | עֶשֶׂר וְעֲשָׂרָה | confirmed | approved | UD-13 derived R1
10:15 | עשר ורבע | עֶשֶׂר וָרֶבַע | confirmed | approved | UD-11 derived R1
10:25 | עשר עשרים וחמש | עֶשֶׂר עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
10:35 | עשרים וחמישה לאחת עשרה | עֶשְׂרִים וְחֲמִישָּׁה לְאַחַת עֶשְׂרֵה | confirmed | approved | UD-11 derived R1
10:40 | עשרים לאחת עשרה | עֶשְׂרִים לְאַחַת עֶשְׂרֵה | confirmed | approved | UD-11 derived R1
10:45 | רבע לאחת עשרה | רֶבַע לְאַחַת עֶשְׂרֵה | confirmed | approved | UD-11 derived R1
10:50 | עשרה לאחת עשרה | עֲשָׂרָה לְאַחַת עֶשְׂרֵה | confirmed | approved | UD-11 UD-13 derived R1
10:55 | חמישה לאחת עשרה | חֲמִישָּׁה לְאַחַת עֶשְׂרֵה | confirmed | approved | UD-11 UD-13 derived R1
# hour 11 (to-side names 12)
11:05 | אחת עשרה וחמישה | אַחַת עֶשְׂרֵה וְחֲמִישָּׁה | confirmed | approved | UD-13 derived R1
11:10 | אחת עשרה ועשרה | אַחַת עֶשְׂרֵה וְעֲשָׂרָה | confirmed | approved | UD-13 derived R1
11:15 | אחת עשרה ורבע | אַחַת עֶשְׂרֵה וָרֶבַע | confirmed | approved | UD-11 derived R1
11:25 | אחת עשרה עשרים וחמש | אַחַת עֶשְׂרֵה עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
11:35 | עשרים וחמישה לשתים עשרה | עֶשְׂרִים וְחֲמִישָּׁה לִשְׁתֵּים עֶשְׂרֵה | confirmed | approved | R1
11:40 | עשרים לשתים עשרה | עֶשְׂרִים לִשְׁתֵּים עֶשְׂרֵה | confirmed | approved | R1
11:45 | רבע לשתים עשרה | רֶבַע לִשְׁתֵּים עֶשְׂרֵה | confirmed | approved | R1
11:50 | עשרה לשתים עשרה | עֲשָׂרָה לִשְׁתֵּים עֶשְׂרֵה | confirmed | approved | R1
11:55 | חמישה לשתים עשרה | חֲמִישָּׁה לִשְׁתֵּים עֶשְׂרֵה | confirmed | approved | R1
# hour 12 (to-side wraps to 1)
12:05 | שתים עשרה וחמישה | שְׁתֵּים עֶשְׂרֵה וְחֲמִישָּׁה | confirmed | approved | R1
12:10 | שתים עשרה ועשרה | שְׁתֵּים עֶשְׂרֵה וְעֲשָׂרָה | confirmed | approved | R1
12:15 | שתים עשרה ורבע | שְׁתֵּים עֶשְׂרֵה וָרֶבַע | confirmed | approved | R1
12:25 | שתים עשרה עשרים וחמש | שְׁתֵּים עֶשְׂרֵה עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | R1
12:35 | עשרים וחמישה לאחת | עֶשְׂרִים וְחֲמִישָּׁה לְאַחַת | confirmed | approved | R1
12:40 | עשרים לאחת | עֶשְׂרִים לְאַחַת | confirmed | approved | R1
12:45 | רבע לאחת | רֶבַע לְאַחַת | confirmed | approved | R1
12:50 | עשרה לאחת | עֲשָׂרָה לְאַחַת | confirmed | approved | R1
12:55 | חמישה לאחת | חֲמִישָּׁה לְאַחַת | confirmed | approved | R1
`;

/** G-H2: :00 for all hours (provisional: "שלוש" vs "שלוש בדיוק") and :30 "וחצי" (UD-11). */
const G_H2_SOURCE = `
1:00 | אחת | אַחַת | confirmed | approved | R1
2:00 | שתיים | שְׁתַּיִים | confirmed | approved | R1
3:00 | שלוש | שָׁלוֹשׁ | confirmed | approved | R1
4:00 | ארבע | אַרְבַּע | confirmed | approved | R1
5:00 | חמש | חָמֵשׁ | confirmed | approved | R1
6:00 | שש | שֵׁשׁ | confirmed | approved | R1
7:00 | שבע | שֶׁבַע | confirmed | approved | R1
8:00 | שמונה | שְׁמוֹנֶה | confirmed | approved | R1
9:00 | תשע | תֵּשַׁע | confirmed | approved | R1
10:00 | עשר | עֶשֶׂר | confirmed | approved | R1
11:00 | אחת עשרה | אַחַת עֶשְׂרֵה | confirmed | approved | R1
12:00 | שתים עשרה | שְׁתֵּים עֶשְׂרֵה | confirmed | approved | R1
1:30 | אחת וחצי | אַחַת וָחֵצִי | confirmed | approved | R1
2:30 | שתיים וחצי | שְׁתַּיִים וָחֵצִי | confirmed | approved | R1
3:30 | שלוש וחצי | שָׁלוֹשׁ וָחֵצִי | confirmed | approved | UD-11 locked-rule R1
4:30 | ארבע וחצי | אַרְבַּע וָחֵצִי | confirmed | approved | UD-11 R1
5:30 | חמש וחצי | חָמֵשׁ וָחֵצִי | confirmed | approved | UD-11 R1
6:30 | שש וחצי | שֵׁשׁ וָחֵצִי | confirmed | approved | UD-11 R1
7:30 | שבע וחצי | שֶׁבַע וָחֵצִי | confirmed | approved | UD-11 R1
8:30 | שמונה וחצי | שְׁמוֹנֶה וָחֵצִי | confirmed | approved | UD-11 R1
9:30 | תשע וחצי | תֵּשַׁע וָחֵצִי | confirmed | approved | UD-11 R1
10:30 | עשר וחצי | עֶשֶׂר וָחֵצִי | confirmed | approved | UD-11 R1
11:30 | אחת עשרה וחצי | אַחַת עֶשְׂרֵה וָחֵצִי | confirmed | approved | UD-11 R1
12:30 | שתים עשרה וחצי | שְׁתֵּים עֶשְׂרֵה וָחֵצִי | confirmed | approved | R1
`;

/**
 * G-H3: the asymmetry pair for all 12 hours. LOCKED: :25 is "<hour> עשרים וחמש" (no "ו"
 * before עשרים, feminine חמש) and :35 is "עשרים וחמישה ל<hour+1>" (masculine חמישה).
 * Never "normalize" one to match the other. Hours 1, 2, 12 (and "to" into 1, 2, 12) are P-c.
 */
const G_H3_SOURCE = `
1:25 | אחת עשרים וחמש | אַחַת עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | R1
1:35 | עשרים וחמישה לשתיים | עֶשְׂרִים וְחֲמִישָּׁה לִשְׁתַּיִים | confirmed | approved | R1
2:25 | שתיים עשרים וחמש | שְׁתַּיִים עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | R1
2:35 | עשרים וחמישה לשלוש | עֶשְׂרִים וְחֲמִישָּׁה לְשָׁלוֹשׁ | confirmed | approved | UD-11 derived R1
3:25 | שלוש עשרים וחמש | שָׁלוֹשׁ עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 user-row R1
3:35 | עשרים וחמישה לארבע | עֶשְׂרִים וְחֲמִישָּׁה לְאַרְבַּע | confirmed | approved | UD-11 user-row R1
4:25 | ארבע עשרים וחמש | אַרְבַּע עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
4:35 | עשרים וחמישה לחמש | עֶשְׂרִים וְחֲמִישָּׁה לְחָמֵשׁ | confirmed | approved | UD-11 derived R1
5:25 | חמש עשרים וחמש | חָמֵשׁ עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
5:35 | עשרים וחמישה לשש | עֶשְׂרִים וְחֲמִישָּׁה לְשֵׁשׁ | confirmed | approved | UD-11 derived R1
6:25 | שש עשרים וחמש | שֵׁשׁ עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
6:35 | עשרים וחמישה לשבע | עֶשְׂרִים וְחֲמִישָּׁה לְשֶׁבַע | confirmed | approved | UD-11 derived R1
7:25 | שבע עשרים וחמש | שֶׁבַע עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
7:35 | עשרים וחמישה לשמונה | עֶשְׂרִים וְחֲמִישָּׁה לִשְׁמוֹנֶה | confirmed | approved | UD-11 derived R1
8:25 | שמונה עשרים וחמש | שְׁמוֹנֶה עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
8:35 | עשרים וחמישה לתשע | עֶשְׂרִים וְחֲמִישָּׁה לְתֵשַׁע | confirmed | approved | UD-11 derived R1
9:25 | תשע עשרים וחמש | תֵּשַׁע עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
9:35 | עשרים וחמישה לעשר | עֶשְׂרִים וְחֲמִישָּׁה לְעֶשֶׂר | confirmed | approved | UD-11 derived R1
10:25 | עשר עשרים וחמש | עֶשֶׂר עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
10:35 | עשרים וחמישה לאחת עשרה | עֶשְׂרִים וְחֲמִישָּׁה לְאַחַת עֶשְׂרֵה | confirmed | approved | UD-11 derived R1
11:25 | אחת עשרה עשרים וחמש | אַחַת עֶשְׂרֵה עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 UD-13 derived R1
11:35 | עשרים וחמישה לשתים עשרה | עֶשְׂרִים וְחֲמִישָּׁה לִשְׁתֵּים עֶשְׂרֵה | confirmed | approved | R1
12:25 | שתים עשרה עשרים וחמש | שְׁתֵּים עֶשְׂרֵה עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | R1
12:35 | עשרים וחמישה לאחת | עֶשְׂרִים וְחֲמִישָּׁה לְאַחַת | confirmed | approved | R1
`;

/** G-H4: :20 for all hours, "ועשרים" with "ו" (P-a; alternative "שלוש עשרים"). */
const G_H4_SOURCE = `
1:20 | אחת ועשרים | אַחַת וְעֶשְׂרִים | confirmed | approved | R1
2:20 | שתיים ועשרים | שְׁתַּיִים וְעֶשְׂרִים | confirmed | approved | R1
3:20 | שלוש ועשרים | שָׁלוֹשׁ וְעֶשְׂרִים | confirmed | approved | R1
4:20 | ארבע ועשרים | אַרְבַּע וְעֶשְׂרִים | confirmed | approved | R1
5:20 | חמש ועשרים | חָמֵשׁ וְעֶשְׂרִים | confirmed | approved | R1
6:20 | שש ועשרים | שֵׁשׁ וְעֶשְׂרִים | confirmed | approved | R1
7:20 | שבע ועשרים | שֶׁבַע וְעֶשְׂרִים | confirmed | approved | R1
8:20 | שמונה ועשרים | שְׁמוֹנֶה וְעֶשְׂרִים | confirmed | approved | R1
9:20 | תשע ועשרים | תֵּשַׁע וְעֶשְׂרִים | confirmed | approved | R1
10:20 | עשר ועשרים | עֶשֶׂר וְעֶשְׂרִים | confirmed | approved | R1
11:20 | אחת עשרה ועשרים | אַחַת עֶשְׂרֵה וְעֶשְׂרִים | confirmed | approved | R1
12:20 | שתים עשרה ועשרים | שְׁתֵּים עֶשְׂרֵה וְעֶשְׂרִים | confirmed | approved | R1
`;

/**
 * G-H5: every minute that is not a multiple of five, at h = 3 (P-b, 48 rows).
 * 1-19: "<hour> ו<count> דקות", 1 = "ודקה", 2 = "ושתי דקות" (P-b1, P-b3).
 * 21-59: count up, "<hour> <tens> ו<unit>", no "דקות", never "ל..." (P-b2). 3:58 replaces the
 * withdrawn draft "שתי דקות לארבע".
 */
const G_H5_SOURCE = `
3:01 | שלוש ודקה | שָׁלוֹשׁ וְדַקָּה | confirmed | approved | R1
3:02 | שלוש ושתי דקות | שָׁלוֹשׁ וּשְׁתֵּי דַּקּוֹת | confirmed | approved | R1
3:03 | שלוש ושלוש דקות | שָׁלוֹשׁ וְשָׁלוֹשׁ דַּקּוֹת | confirmed | approved | R1
3:04 | שלוש וארבע דקות | שָׁלוֹשׁ וְאַרְבַּע דַּקּוֹת | confirmed | approved | R1
3:06 | שלוש ושש דקות | שָׁלוֹשׁ וְשֵׁשׁ דַּקּוֹת | confirmed | approved | R1
3:07 | שלוש ושבע דקות | שָׁלוֹשׁ וְשֶׁבַע דַּקּוֹת | confirmed | approved | R1
3:08 | שלוש ושמונה דקות | שָׁלוֹשׁ וּשְׁמוֹנֶה דַּקּוֹת | confirmed | approved | R1
3:09 | שלוש ותשע דקות | שָׁלוֹשׁ וְתֵשַׁע דַּקּוֹת | confirmed | approved | R1
3:11 | שלוש ואחת עשרה דקות | שָׁלוֹשׁ וְאַחַת עֶשְׂרֵה דַּקּוֹת | confirmed | approved | R1
3:12 | שלוש ושתים עשרה דקות | שָׁלוֹשׁ וּשְׁתֵּים עֶשְׂרֵה דַּקּוֹת | confirmed | approved | R1
3:13 | שלוש ושלוש עשרה דקות | שָׁלוֹשׁ וּשְׁלוֹשׁ עֶשְׂרֵה דַּקּוֹת | confirmed | approved | R1
3:14 | שלוש וארבע עשרה דקות | שָׁלוֹשׁ וְאַרְבַּע עֶשְׂרֵה דַּקּוֹת | confirmed | approved | R1
3:16 | שלוש ושש עשרה דקות | שָׁלוֹשׁ וְשֵׁשׁ עֶשְׂרֵה דַּקּוֹת | confirmed | approved | R1
3:17 | שלוש ושבע עשרה דקות | שָׁלוֹשׁ וּשְׁבַע עֶשְׂרֵה דַּקּוֹת | confirmed | approved | R1
3:18 | שלוש ושמונה עשרה דקות | שָׁלוֹשׁ וּשְׁמוֹנֶה עֶשְׂרֵה דַּקּוֹת | confirmed | approved | R1
3:19 | שלוש ותשע עשרה דקות | שָׁלוֹשׁ וּתְשַׁע עֶשְׂרֵה דַּקּוֹת | confirmed | approved | R1
3:21 | שלוש עשרים ואחת | שָׁלוֹשׁ עֶשְׂרִים וְאַחַת | confirmed | approved | R1
3:22 | שלוש עשרים ושתיים | שָׁלוֹשׁ עֶשְׂרִים וּשְׁתַּיִים | confirmed | approved | R1
3:23 | שלוש עשרים ושלוש | שָׁלוֹשׁ עֶשְׂרִים וְשָׁלוֹשׁ | confirmed | approved | R1
3:24 | שלוש עשרים וארבע | שָׁלוֹשׁ עֶשְׂרִים וְאַרְבַּע | confirmed | approved | R1
3:26 | שלוש עשרים ושש | שָׁלוֹשׁ עֶשְׂרִים וְשֵׁשׁ | confirmed | approved | R1
3:27 | שלוש עשרים ושבע | שָׁלוֹשׁ עֶשְׂרִים וְשֶׁבַע | confirmed | approved | R1
3:28 | שלוש עשרים ושמונה | שָׁלוֹשׁ עֶשְׂרִים וּשְׁמוֹנֶה | confirmed | approved | R1
3:29 | שלוש עשרים ותשע | שָׁלוֹשׁ עֶשְׂרִים וְתֵשַׁע | confirmed | approved | R1
3:31 | שלוש שלושים ואחת | שָׁלוֹשׁ שְׁלוֹשִׁים וְאַחַת | confirmed | approved | R1
3:32 | שלוש שלושים ושתיים | שָׁלוֹשׁ שְׁלוֹשִׁים וּשְׁתַּיִים | confirmed | approved | R1
3:33 | שלוש שלושים ושלוש | שָׁלוֹשׁ שְׁלוֹשִׁים וְשָׁלוֹשׁ | confirmed | approved | R1
3:34 | שלוש שלושים וארבע | שָׁלוֹשׁ שְׁלוֹשִׁים וְאַרְבַּע | confirmed | approved | R1
3:36 | שלוש שלושים ושש | שָׁלוֹשׁ שְׁלוֹשִׁים וְשֵׁשׁ | confirmed | approved | R1
3:37 | שלוש שלושים ושבע | שָׁלוֹשׁ שְׁלוֹשִׁים וְשֶׁבַע | confirmed | approved | R1
3:38 | שלוש שלושים ושמונה | שָׁלוֹשׁ שְׁלוֹשִׁים וּשְׁמוֹנֶה | confirmed | approved | R1
3:39 | שלוש שלושים ותשע | שָׁלוֹשׁ שְׁלוֹשִׁים וְתֵשַׁע | confirmed | approved | R1
3:41 | שלוש ארבעים ואחת | שָׁלוֹשׁ אַרְבָּעִים וְאַחַת | confirmed | approved | R1
3:42 | שלוש ארבעים ושתיים | שָׁלוֹשׁ אַרְבָּעִים וּשְׁתַּיִים | confirmed | approved | R1
3:43 | שלוש ארבעים ושלוש | שָׁלוֹשׁ אַרְבָּעִים וְשָׁלוֹשׁ | confirmed | approved | R1
3:44 | שלוש ארבעים וארבע | שָׁלוֹשׁ אַרְבָּעִים וְאַרְבַּע | confirmed | approved | R1
3:46 | שלוש ארבעים ושש | שָׁלוֹשׁ אַרְבָּעִים וְשֵׁשׁ | confirmed | approved | R1
3:47 | שלוש ארבעים ושבע | שָׁלוֹשׁ אַרְבָּעִים וְשֶׁבַע | confirmed | approved | R1
3:48 | שלוש ארבעים ושמונה | שָׁלוֹשׁ אַרְבָּעִים וּשְׁמוֹנֶה | confirmed | approved | R1
3:49 | שלוש ארבעים ותשע | שָׁלוֹשׁ אַרְבָּעִים וְתֵשַׁע | confirmed | approved | R1
3:51 | שלוש חמישים ואחת | שָׁלוֹשׁ חֲמִישִּׁים וְאַחַת | confirmed | approved | R1
3:52 | שלוש חמישים ושתיים | שָׁלוֹשׁ חֲמִישִּׁים וּשְׁתַּיִים | confirmed | approved | R1
3:53 | שלוש חמישים ושלוש | שָׁלוֹשׁ חֲמִישִּׁים וְשָׁלוֹשׁ | confirmed | approved | R1
3:54 | שלוש חמישים וארבע | שָׁלוֹשׁ חֲמִישִּׁים וְאַרְבַּע | confirmed | approved | R1
3:56 | שלוש חמישים ושש | שָׁלוֹשׁ חֲמִישִּׁים וְשֵׁשׁ | confirmed | approved | R1
3:57 | שלוש חמישים ושבע | שָׁלוֹשׁ חֲמִישִּׁים וְשֶׁבַע | confirmed | approved | R1
3:58 | שלוש חמישים ושמונה | שָׁלוֹשׁ חֲמִישִּׁים וּשְׁמוֹנֶה | confirmed | approved | R1
3:59 | שלוש חמישים ותשע | שָׁלוֹשׁ חֲמִישִּׁים וְתֵשַׁע | confirmed | approved | R1
`;

/**
 * G-H6: hours 1, 2 and 12 with the count-up minutes (P-b and P-c, 21 rows). Their
 * multiple-of-five rows are already in G-H1 (:05-:55), G-H2 (:00, :30) and G-H4 (:20), so
 * the four sets together hold hours 1, 2 and 12 in every pattern.
 */
const G_H6_SOURCE = `
1:01 | אחת ודקה | אַחַת וְדַקָּה | confirmed | approved | R1
1:02 | אחת ושתי דקות | אַחַת וּשְׁתֵּי דַּקּוֹת | confirmed | approved | R1
1:07 | אחת ושבע דקות | אַחַת וְשֶׁבַע דַּקּוֹת | confirmed | approved | R1
1:12 | אחת ושתים עשרה דקות | אַחַת וּשְׁתֵּים עֶשְׂרֵה דַּקּוֹת | confirmed | approved | R1
1:22 | אחת עשרים ושתיים | אַחַת עֶשְׂרִים וּשְׁתַּיִים | confirmed | approved | R1
1:38 | אחת שלושים ושמונה | אַחַת שְׁלוֹשִׁים וּשְׁמוֹנֶה | confirmed | approved | R1
1:59 | אחת חמישים ותשע | אַחַת חֲמִישִּׁים וְתֵשַׁע | confirmed | approved | R1
2:01 | שתיים ודקה | שְׁתַּיִים וְדַקָּה | confirmed | approved | R1
2:02 | שתיים ושתי דקות | שְׁתַּיִים וּשְׁתֵּי דַּקּוֹת | confirmed | approved | R1
2:07 | שתיים ושבע דקות | שְׁתַּיִים וְשֶׁבַע דַּקּוֹת | confirmed | approved | R1
2:12 | שתיים ושתים עשרה דקות | שְׁתַּיִים וּשְׁתֵּים עֶשְׂרֵה דַּקּוֹת | confirmed | approved | R1
2:22 | שתיים עשרים ושתיים | שְׁתַּיִים עֶשְׂרִים וּשְׁתַּיִים | confirmed | approved | R1
2:38 | שתיים שלושים ושמונה | שְׁתַּיִים שְׁלוֹשִׁים וּשְׁמוֹנֶה | confirmed | approved | R1
2:59 | שתיים חמישים ותשע | שְׁתַּיִים חֲמִישִּׁים וְתֵשַׁע | confirmed | approved | R1
12:01 | שתים עשרה ודקה | שְׁתֵּים עֶשְׂרֵה וְדַקָּה | confirmed | approved | R1
12:02 | שתים עשרה ושתי דקות | שְׁתֵּים עֶשְׂרֵה וּשְׁתֵּי דַּקּוֹת | confirmed | approved | R1
12:07 | שתים עשרה ושבע דקות | שְׁתֵּים עֶשְׂרֵה וְשֶׁבַע דַּקּוֹת | confirmed | approved | R1
12:12 | שתים עשרה ושתים עשרה דקות | שְׁתֵּים עֶשְׂרֵה וּשְׁתֵּים עֶשְׂרֵה דַּקּוֹת | confirmed | approved | R1
12:22 | שתים עשרה עשרים ושתיים | שְׁתֵּים עֶשְׂרֵה עֶשְׂרִים וּשְׁתַּיִים | confirmed | approved | R1
12:38 | שתים עשרה שלושים ושמונה | שְׁתֵּים עֶשְׂרֵה שְׁלוֹשִׁים וּשְׁמוֹנֶה | confirmed | approved | R1
12:59 | שתים עשרה חמישים ותשע | שְׁתֵּים עֶשְׂרֵה חֲמִישִּׁים וְתֵשַׁע | confirmed | approved | R1
`;

/**
 * G-H7: the sentence form "השעה ..." (PRD §11.1 decision 7, AC-046) with a vowelled / TTS
 * sample per pattern. The status is the status of the phrase it wraps (the prefix itself has
 * no status field in DATA_MODEL §7). Its vowelling is signed by the user (TEST_STRATEGY §7.1).
 */
const G_H7_SOURCE = `
3:00 | השעה שלוש | הַשָּׁעָה שָׁלוֹשׁ | confirmed | approved | sentence R1
3:05 | השעה שלוש וחמישה | הַשָּׁעָה שָׁלוֹשׁ וְחֲמִישָּׁה | confirmed | approved | UD-13 sentence R1
3:10 | השעה שלוש ועשרה | הַשָּׁעָה שָׁלוֹשׁ וְעֲשָׂרָה | confirmed | approved | UD-13 sentence R1
3:15 | השעה שלוש ורבע | הַשָּׁעָה שָׁלוֹשׁ וָרֶבַע | confirmed | approved | UD-11 sentence R1
3:20 | השעה שלוש ועשרים | הַשָּׁעָה שָׁלוֹשׁ וְעֶשְׂרִים | confirmed | approved | sentence R1
3:25 | השעה שלוש עשרים וחמש | הַשָּׁעָה שָׁלוֹשׁ עֶשְׂרִים וְחָמֵשׁ | confirmed | approved | UD-11 sentence R1
3:30 | השעה שלוש וחצי | הַשָּׁעָה שָׁלוֹשׁ וָחֵצִי | confirmed | approved | UD-11 sentence R1
3:35 | השעה עשרים וחמישה לארבע | הַשָּׁעָה עֶשְׂרִים וְחֲמִישָּׁה לְאַרְבַּע | confirmed | approved | UD-11 sentence R1
3:40 | השעה עשרים לארבע | הַשָּׁעָה עֶשְׂרִים לְאַרְבַּע | confirmed | approved | UD-11 sentence R1
3:45 | השעה רבע לארבע | הַשָּׁעָה רֶבַע לְאַרְבַּע | confirmed | approved | UD-11 sentence R1
3:50 | השעה עשרה לארבע | הַשָּׁעָה עֲשָׂרָה לְאַרְבַּע | confirmed | approved | UD-11 sentence R1
3:55 | השעה חמישה לארבע | הַשָּׁעָה חֲמִישָּׁה לְאַרְבַּע | confirmed | approved | UD-11 sentence R1
3:01 | השעה שלוש ודקה | הַשָּׁעָה שָׁלוֹשׁ וְדַקָּה | confirmed | approved | sentence R1
3:02 | השעה שלוש ושתי דקות | הַשָּׁעָה שָׁלוֹשׁ וּשְׁתֵּי דַּקּוֹת | confirmed | approved | sentence R1
3:07 | השעה שלוש ושבע דקות | הַשָּׁעָה שָׁלוֹשׁ וְשֶׁבַע דַּקּוֹת | confirmed | approved | sentence R1
3:12 | השעה שלוש ושתים עשרה דקות | הַשָּׁעָה שָׁלוֹשׁ וּשְׁתֵּים עֶשְׂרֵה דַּקּוֹת | confirmed | approved | sentence R1
3:38 | השעה שלוש שלושים ושמונה | הַשָּׁעָה שָׁלוֹשׁ שְׁלוֹשִׁים וּשְׁמוֹנֶה | confirmed | approved | sentence R1
12:45 | השעה רבע לאחת | הַשָּׁעָה רֶבַע לְאַחַת | confirmed | approved | sentence R1
`;

export const G_H0 = parseHeSet('G-H0', G_H0_SOURCE);
export const G_H1 = parseHeSet('G-H1', G_H1_SOURCE);
export const G_H2 = parseHeSet('G-H2', G_H2_SOURCE);
export const G_H3 = parseHeSet('G-H3', G_H3_SOURCE);
export const G_H4 = parseHeSet('G-H4', G_H4_SOURCE);
export const G_H5 = parseHeSet('G-H5', G_H5_SOURCE);
export const G_H6 = parseHeSet('G-H6', G_H6_SOURCE);
export const G_H7 = parseHeSet('G-H7', G_H7_SOURCE);

/** Every phrase-form row (G-H0 to G-H6). G-H7 holds sentences and is kept apart. */
export const HE_PHRASE_ROWS = [...G_H0, ...G_H1, ...G_H2, ...G_H3, ...G_H4, ...G_H5, ...G_H6];

/** The sentence-form rows (G-H7). */
export const HE_SENTENCE_ROWS = G_H7;
