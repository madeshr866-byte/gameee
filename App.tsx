import { useRef, useState, useCallback } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import LobbyScreen from './components/LobbyScreen';
import GameCanvas from './components/GameCanvas';
import HUD from './components/HUD';
import type { GameState } from './game/engine';
import type { GameEngine } from './game/engine';

const queryClient = new QueryClient();

function Game() {
  const [screen, setScreen] = useState<'lobby' | 'game'>('lobby');
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [colorSeed, setColorSeed] = useState(0);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const handleEnter = useCallback((name: string, code: string, seed: number) => {
    setPlayerName(name);
    setRoomCode(code);
    setColorSeed(seed);
    setScreen('game');
  }, []);

  const handleStateChange = useCallback((s: GameState) => {
    setGameState(s);
  }, []);

  if (screen === 'lobby') {
    return <LobbyScreen onEnter={handleEnter} />;
  }

  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden', background: '#050a18', position: 'relative' }}>
      <GameCanvas
        playerName={playerName}
        roomCode={roomCode}
        colorSeed={colorSeed}
        onStateChange={handleStateChange}
        engineRef={engineRef}
      />
      {gameState && (
        <HUD state={gameState} engineRef={engineRef} />
      )}
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Game />
    </QueryClientProvider>
  );
}
