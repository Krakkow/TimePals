// lint-as: src/ui/components/Counter.tsx
// expect: react-hooks/rules-of-hooks
import { useState } from 'react';

export function Counter({ on }: { on: boolean }) {
  if (on) {
    const [count] = useState(0);
    return <span>{count}</span>;
  }
  return null;
}
