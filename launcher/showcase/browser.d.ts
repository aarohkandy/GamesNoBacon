interface Window {
  beginGameMix(): number;
  endGameMix(): Promise<string>;
  __PARALLAX_TEST__: {
    game(): {
      phase: string;
      screen: string;
      pitch: number;
      yaw: number;
      remaining: number;
      armor: number;
      x: number;
      z: number;
    };
  };
}
