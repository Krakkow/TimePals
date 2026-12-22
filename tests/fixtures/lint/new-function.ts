// lint-as: src/application/narration.ts
// expect: no-new-func
export const compile = (code: string): unknown => new Function(code);
