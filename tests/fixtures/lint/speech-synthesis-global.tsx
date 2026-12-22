// lint-as: src/ui/components/Speak.tsx
// expect: no-restricted-globals
export const speak = (text: string): void =>
  speechSynthesis.speak(new SpeechSynthesisUtterance(text));
