// lint-as: src/domain/tutor/fixture.ts
// expect: no-restricted-globals
export const load = (): Promise<Response> => fetch('/x');
