// lint-as: src/infrastructure/audio/HtmlAudioNarrator.ts
// expect: no-restricted-properties
export const synth = (): SpeechSynthesis => window.speechSynthesis;
