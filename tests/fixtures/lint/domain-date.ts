// lint-as: src/domain/time/fixture.ts
// expect: no-restricted-globals
export const now = (): number => new Date().getHours();
