// lint-as: src/domain/progress/fixture.ts
// expect: no-restricted-globals
export const read = (): string | null => localStorage.getItem('awl');
