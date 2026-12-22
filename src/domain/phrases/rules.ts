// Phrase rule data types (DATA_MODEL §7 PhraseRules).
import type { Hour12, Minute } from '../types.ts';

export type RuleStatus = 'confirmed' | 'provisional';

export interface PhraseRow {
  readonly template: string;
  readonly status: RuleStatus;
  readonly note?: string;
}

export interface HourWord {
  readonly word: string;
  readonly status: RuleStatus;
  readonly note?: string;
}

export interface HePhraseRules {
  readonly lang: 'he';
  readonly rulesVersion: number;
  readonly hours: Readonly<Record<string, HourWord>>;
  readonly hoursWithLamed: Readonly<Record<string, string>>;
  readonly minuteNumbers: Readonly<Record<string, string>>;
  readonly minuteNumbersWithVav: Readonly<Record<string, string>>;
  readonly oClock: PhraseRow;
  readonly toFormFromMinute: number;
  readonly fixedMinutes: Readonly<Record<string, PhraseRow>>;
  readonly countUp: ReadonlyArray<{
    readonly from: Minute;
    readonly to: Minute;
    readonly row: PhraseRow;
  }>;
  readonly sentencePrefix: string;
  readonly forbidden: readonly string[];
}

export interface EnPhraseRules {
  readonly lang: 'en';
  readonly rulesVersion: number;
  readonly hours: Readonly<Record<string, string>>;
  readonly minuteNumbers: Readonly<Record<string, string>>;
}

export type PhraseRules = EnPhraseRules | HePhraseRules;

export interface PhraseStyle {
  readonly form?: 'phrase' | 'sentence';
  readonly niqqud?: boolean;
}

export type { Hour12 };
