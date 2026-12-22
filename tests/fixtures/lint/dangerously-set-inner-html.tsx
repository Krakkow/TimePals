// lint-as: src/ui/components/Rich.tsx
// expect: no-restricted-syntax
export function Rich({ html }: { html: string }) {
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
