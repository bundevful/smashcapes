import React, { createContext, useContext } from 'react';
import { Image } from 'react-native';
import { defaultGame, games } from '../shared/games.mjs';
import type { GameKey } from '../shared/games.mjs';

export const GameContext = createContext<GameKey>(defaultGame);
export const useGame = () => useContext(GameContext);

const logos = {
  ssbu: require('./assets/games/ssbu.png'),
  melee: require('./assets/games/melee.png'),
  pplus: require('./assets/games/pplus.png'),
  roa2: require('./assets/games/roa2.png'),
};

export function GameLogo({ game, width = 78, height = 27, decorative = false }: {
  game: GameKey; width?: number; height?: number; decorative?: boolean;
}) {
  return <Image source={logos[game]} accessibilityLabel={decorative ? undefined : games[game].name}
    accessible={!decorative} resizeMode="contain" style={{ width, height }} />;
}
