import { useEffect, useRef, useCallback } from 'react';
import { GameEngine, type GameState } from '../game/engine';

interface Props {
  playerName: string;
  roomCode: string;
  colorSeed: number;
  onStateChange: (s: GameState) => void;
  engineRef: React.MutableRefObject<GameEngine | null>;
}

export default function GameCanvas({ playerName, roomCode, colorSeed, onStateChange, engineRef }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new GameEngine(containerRef.current, playerName, roomCode, colorSeed);
    engineRef.current = engine;
    engine.init();
    const unsub = engine.onState(onStateChange);
    return () => {
      unsub();
      engine.dispose();
      engineRef.current = null;
    };
  }, [playerName, roomCode, colorSeed]);  // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', position: 'absolute', inset: 0, touchAction: 'none', userSelect: 'none' }}
    />
  );
}
