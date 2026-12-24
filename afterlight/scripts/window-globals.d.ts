// Types for the globals the game and its screenshot scripts hang on window.
// Types only: these are read and set at runtime by src/ and scripts/shot-scenes.mjs.
export {};

declare global {
  interface Window {
    film: any;
    step: any;
    present: any;
    scenes: any;
    measure: any;
    __dry: any;
  }
}
