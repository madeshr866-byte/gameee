import { useState } from 'react';
import { useCreateRoom, useJoinRoom } from '@workspace/api-client-react';

interface Props {
  onEnter: (playerName: string, roomCode: string, colorSeed: number) => void;
}

const BIOME_DESCRIPTIONS = [
  { emoji: '🌍', name: 'Africa', desc: 'Savannas, baobabs, lions & elephants' },
  { emoji: '🧊', name: 'Arctic', desc: 'Glaciers, volcanoes, aurora borealis' },
  { emoji: '🌿', name: 'Amazon', desc: 'Dense jungle, waterfalls, jaguars' },
  { emoji: '🏔️', name: 'Himalaya', desc: 'Soaring peaks, caves, snow leopards' },
  { emoji: '🏝️', name: 'Pacific', desc: 'Tropical islands, coral reefs, whales' },
  { emoji: '🌲', name: 'Europe', desc: 'Ancient forests, castles, wolves' },
  { emoji: '🦘', name: 'Australia', desc: 'Red outback, kangaroos, crocs' },
];

export default function LobbyScreen({ onEnter }: Props) {
  const [name, setName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [error, setError] = useState('');

  const createRoom = useCreateRoom({
    mutation: {
      onSuccess(room) {
        onEnter(name.trim(), room.code, Date.now());
      },
      onError() { setError('Could not create room. Try again.'); },
    },
  });
  const joinRoom = useJoinRoom({
    mutation: {
      onSuccess(result) {
        onEnter(name.trim(), result.room.code, Date.now());
      },
      onError() { setError('Room not found or full.'); },
    },
  });

  const handleCreate = () => {
    setError('');
    if (!name.trim()) { setError('Enter your name first.'); return; }
    createRoom.mutate({ data: { hostName: name.trim() } });
  };

  const handleJoin = () => {
    setError('');
    if (!name.trim()) { setError('Enter your name first.'); return; }
    if (!joinCode.trim()) { setError('Enter a room code.'); return; }
    joinRoom.mutate({ code: joinCode.trim().toUpperCase(), data: { playerName: name.trim() } });
  };

  const handleSolo = () => {
    if (!name.trim()) { setError('Enter your name first.'); return; }
    onEnter(name.trim(), '', Date.now());
  };

  return (
    <div style={{
      minHeight: '100vh', width: '100%',
      background: 'linear-gradient(160deg, #050a18 0%, #0a1828 40%, #0d1f0a 100%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'system-ui, -apple-system, sans-serif', color: '#fff', padding: 16,
    }}>
      {/* Title */}
      <div style={{ textAlign: 'center', marginBottom: 36 }}>
        <div style={{ fontSize: 42, fontWeight: 900, letterSpacing: -1, lineHeight: 1.1,
          background: 'linear-gradient(135deg, #44DD88 0%, #22AAFF 50%, #FF8833 100%)',
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          WILDS OF EARTH
        </div>
        <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.45)', marginTop: 6, letterSpacing: 3 }}>
          7 CONTINENTS · 1000+ SPECIES · EXPLORE TOGETHER
        </div>
      </div>

      {/* Biome pills */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginBottom: 32, maxWidth: 500 }}>
        {BIOME_DESCRIPTIONS.map(b => (
          <div key={b.name} style={{
            background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 20, padding: '4px 12px', fontSize: 12, cursor: 'default',
          }}>
            {b.emoji} {b.name}
          </div>
        ))}
      </div>

      {/* Card */}
      <div style={{
        background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
        borderRadius: 20, padding: 28, width: '100%', maxWidth: 400,
        backdropFilter: 'blur(12px)',
      }}>
        {/* Name */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', letterSpacing: 2, display: 'block', marginBottom: 6 }}>
            YOUR NAME
          </label>
          <input
            value={name} onChange={e => setName(e.target.value)} maxLength={24}
            placeholder="Explorer"
            style={{
              width: '100%', boxSizing: 'border-box',
              background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: 10, padding: '10px 14px', color: '#fff', fontSize: 15, outline: 'none',
            }}
          />
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', borderRadius: 10, overflow: 'hidden', marginBottom: 18, background: 'rgba(255,255,255,0.05)' }}>
          {(['create', 'join'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              flex: 1, padding: '9px 0', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600,
              background: tab === t ? 'rgba(255,255,255,0.12)' : 'transparent',
              color: tab === t ? '#fff' : 'rgba(255,255,255,0.4)',
              letterSpacing: 1,
            }}>
              {t === 'create' ? '+ CREATE' : '→ JOIN'}
            </button>
          ))}
        </div>

        {tab === 'join' && (
          <div style={{ marginBottom: 18 }}>
            <label style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', letterSpacing: 2, display: 'block', marginBottom: 6 }}>
              ROOM CODE
            </label>
            <input
              value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} maxLength={6}
              placeholder="XXXXXX"
              style={{
                width: '100%', boxSizing: 'border-box',
                background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)',
                borderRadius: 10, padding: '10px 14px', color: '#fff', fontSize: 22, fontWeight: 800,
                letterSpacing: 6, textAlign: 'center', outline: 'none',
              }}
            />
          </div>
        )}

        {error && (
          <div style={{ color: '#FF6644', fontSize: 12, marginBottom: 12, textAlign: 'center' }}>{error}</div>
        )}

        {/* Buttons */}
        <button
          onClick={tab === 'create' ? handleCreate : handleJoin}
          disabled={createRoom.isPending || joinRoom.isPending}
          style={{
            width: '100%', padding: '13px 0', borderRadius: 12, border: 'none', cursor: 'pointer',
            background: 'linear-gradient(135deg, #22AA55, #1188AA)', color: '#fff',
            fontSize: 15, fontWeight: 800, letterSpacing: 1,
            opacity: createRoom.isPending || joinRoom.isPending ? 0.6 : 1,
            marginBottom: 10,
          }}
        >
          {createRoom.isPending || joinRoom.isPending ? 'Loading…' : tab === 'create' ? '🌍 Create World' : '🚀 Join World'}
        </button>

        <button onClick={handleSolo} style={{
          width: '100%', padding: '10px 0', borderRadius: 12, border: '1px solid rgba(255,255,255,0.15)',
          cursor: 'pointer', background: 'transparent', color: 'rgba(255,255,255,0.5)', fontSize: 13,
        }}>
          Solo Explore (offline)
        </button>
      </div>

      <div style={{ marginTop: 24, fontSize: 11, color: 'rgba(255,255,255,0.25)', textAlign: 'center' }}>
        Mobile-first · Full realism · 7 biomes
      </div>
    </div>
  );
}
