// lint-as: src/application/narration.ts
// expect: no-eval
export const run = (code: string): unknown => eval(code);
