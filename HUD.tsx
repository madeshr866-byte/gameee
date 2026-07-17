import { useState, useRef, useCallback, useEffect } from 'react';
import type { GameState } from '../game/engine';
import type { GameEngine } from '../game/engine';

interface Props {
  state: GameState;
  engineRef: React.MutableRefObject<GameEngine | null>;
}

// All 7 continents in quest order
const QUEST_BIOMES = [
  { id: 'europe',    emoji: '🌲', name: 'Forest'   },
  { id: 'africa',    emoji: '🌍', name: 'Savanna'  },
  { id: 'arctic',    emoji: '🧊', name: 'Arctic'   },
  { id: 'amazon',    emoji: '🌿', name: 'Rainforest'},
  { id: 'pacific',   emoji: '🏝️', name: 'Pacific'  },
  { id: 'australia', emoji: '🦘', name: 'Outback'  },
  { id: 'asia',      emoji: '🏔️', name: 'Himalaya' },  // Tony's hiding place
];

export default function HUD({ state, engineRef }: Props) {
  const [chatInput, setChatInput] = useState('');
  const [cluePopup, setCluePopup] = useState<{ msg: string; visible: boolean }>({ msg: '', visible: false });
  const clueTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Show clue message popup when near a beacon
  useEffect(() => {
    if (state.nearClueMessage) {
      setCluePopup({ msg: state.nearClueMessage, visible: true });
    }
  }, [state.nearClueMessage]);

  const sendChat = useCallback(() => {
    if (!chatInput.trim() || !engineRef.current) return;
    engineRef.current.sendChat(chatInput.trim());
    setChatInput('');
  }, [chatInput, engineRef]);

  // ── Tony Found screen ───────────────────────────────────────────────────────
  if (state.tonyFound) {
    return <TonyFoundScreen playerName={state.x.toString()} />;
  }

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 10, fontFamily: 'system-ui, sans-serif' }}>

      {/* TOP-LEFT: Biome + coords */}
      <div style={{
        position: 'absolute', top: 12, left: 12,
        background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)',
        borderRadius: 12, padding: '8px 14px', color: '#fff',
        border: '1px solid rgba(255,255,255,0.12)',
      }}>
        <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: 1 }}>
          {state.biomeEmoji} {state.biomeName}
        </div>
        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.5)', marginTop: 2 }}>
          {Math.round(state.x)}, {Math.round(state.z)} · {state.fps}fps
        </div>
        {state.onHorse && (
          <div style={{ fontSize: 11, color: '#FFB830', marginTop: 3, fontWeight: 700 }}>🐎 Riding</div>
        )}
        {state.inCave && (
          <div style={{ fontSize: 11, color: '#88AAFF', marginTop: 3, fontWeight: 700 }}>🕳️ Underground</div>
        )}
      </div>

      {/* TOP-RIGHT: Stats + Quest tracker */}
      <div style={{
        position: 'absolute', top: 12, right: 12,
        display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end',
      }}>
        {/* Stat bars */}
        <div style={{
          background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)',
          borderRadius: 12, padding: '8px 14px', minWidth: 140,
          border: '1px solid rgba(255,255,255,0.12)',
        }}>
          <StatBar label="HP"      value={state.hp}      color="#44DD66" />
          <StatBar label="Food"    value={state.food}    color="#FFB830" />
          <StatBar label="Stamina" value={state.stamina} color="#44AAFF" />
        </div>

        {/* Quest tracker */}
        <QuestTracker
          biomesVisited={state.biomesVisited}
          cluesCollected={state.questClues}
          tonyVisible={state.questClues >= 6}
        />
      </div>

      {/* ONLINE PLAYERS */}
      {state.onlinePlayers.length > 0 && (
        <div style={{
          position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)',
          background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)',
          borderRadius: 10, padding: '6px 14px', color: '#fff',
          border: '1px solid rgba(255,255,255,0.12)', display: 'flex', gap: 10, alignItems: 'center',
        }}>
          <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.5)', marginRight: 4 }}>ONLINE</span>
          {state.onlinePlayers.map(p => (
            <span key={p.id} style={{ fontSize: 12, fontWeight: 700, color: `#${p.color.toString(16).padStart(6, '0')}` }}>
              {p.name}
            </span>
          ))}
        </div>
      )}

      {/* CLUE SIGNAL POPUP */}
      {cluePopup.visible && state.nearClueMessage && (
        <div style={{
          position: 'absolute', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          background: 'rgba(0,10,30,0.92)', border: '1px solid rgba(68,170,255,0.5)',
          borderRadius: 16, padding: '18px 28px', maxWidth: 340, textAlign: 'center',
          boxShadow: '0 0 40px rgba(68,170,255,0.3)',
          animation: 'fadeInScale .3s ease',
        }}>
          <div style={{ fontSize: 13, color: '#44AAFF', letterSpacing: 2, marginBottom: 6, fontWeight: 700 }}>
            📡 SIGNAL INTERCEPTED
          </div>
          <div style={{ fontSize: 14, color: '#ddeeff', lineHeight: 1.5 }}>
            {state.nearClueMessage}
          </div>
          <div style={{ marginTop: 12, fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>
            Press E to collect
          </div>
        </div>
      )}

      {/* TONY NEAR PROMPT */}
      {state.nearTony && state.questClues >= 6 && (
        <div style={{
          position: 'absolute', top: '40%', left: '50%', transform: 'translate(-50%, -50%)',
          background: 'rgba(30,10,0,0.95)', border: '2px solid rgba(255,170,0,0.7)',
          borderRadius: 16, padding: '18px 32px', textAlign: 'center',
          boxShadow: '0 0 60px rgba(255,100,0,0.5)',
          animation: 'fadeInScale .4s ease',
        }}>
          <div style={{ fontSize: 15, color: '#FFB830', fontWeight: 800, letterSpacing: 1, marginBottom: 8 }}>
            🔴 IRON MAN DETECTED
          </div>
          <div style={{ fontSize: 13, color: '#fff', marginBottom: 12 }}>
            "Took you long enough. I knew someone would find me."
          </div>
          <div style={{ fontSize: 11, color: 'rgba(255,180,0,0.7)', letterSpacing: 1 }}>
            Press E to greet Tony
          </div>
        </div>
      )}

      {/* CONTEXT PROMPTS — cave/campfire */}
      {state.nearCampfire && !state.inCave && (
        <Prompt text="🔥 Campfire nearby — press E to cook" />
      )}
      {state.nearCave && !state.inCave && (
        <Prompt text="🕳️ Cave entrance — press E to enter" />
      )}
      {state.inCave && (
        <Prompt text="🕳️ Underground — press E to exit" />
      )}

      {/* CONTROLS HINT */}
      <div style={{
        position: 'absolute', bottom: 12, left: '50%', transform: 'translateX(-50%)',
        background: 'rgba(0,0,0,0.45)', borderRadius: 20, padding: '4px 16px',
        fontSize: 10, color: 'rgba(255,255,255,0.45)', letterSpacing: 0.5,
        border: '1px solid rgba(255,255,255,0.08)',
      }}>
        WASD/Joystick · Shift=Run · F=Horse · E=Interact · Drag=Camera
      </div>

      {/* CHAT */}
      <div style={{ position: 'absolute', bottom: 40, left: 12, maxWidth: 300, pointerEvents: 'auto' }}>
        <div style={{ marginBottom: 6 }}>
          {state.chatMessages.slice(-5).map((m, i) => (
            <div key={i} style={{
              background: 'rgba(0,0,0,0.55)', borderRadius: 8, padding: '3px 10px',
              fontSize: 12, color: '#fff', marginBottom: 3,
              borderLeft: `3px solid #${m.id.slice(0, 6)}`,
            }}>
              <span style={{ fontWeight: 700, color: '#FFB830' }}>{m.name}: </span>{m.text}
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') sendChat(); e.stopPropagation(); }}
            placeholder="Chat…"
            maxLength={200}
            style={{
              background: 'rgba(0,0,0,0.6)', border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: 8, padding: '5px 10px', color: '#fff', fontSize: 12,
              outline: 'none', flex: 1,
            }}
          />
          <button onClick={sendChat} style={{
            background: 'rgba(255,180,0,0.7)', border: 'none', borderRadius: 8,
            color: '#000', fontWeight: 700, fontSize: 12, padding: '5px 12px', cursor: 'pointer',
          }}>Send</button>
        </div>
      </div>

      <style>{`
        @keyframes fadeInScale {
          from { opacity: 0; transform: translate(-50%, -50%) scale(0.92); }
          to   { opacity: 1; transform: translate(-50%, -50%) scale(1); }
        }
      `}</style>
    </div>
  );
}

// ── Quest Tracker ────────────────────────────────────────────────────────────
function QuestTracker({ biomesVisited, cluesCollected, tonyVisible }: {
  biomesVisited: string[];
  cluesCollected: number;
  tonyVisible: boolean;
}) {
  return (
    <div style={{
      background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)',
      borderRadius: 12, padding: '8px 12px',
      border: '1px solid rgba(255,255,255,0.12)',
    }}>
      <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)', letterSpacing: 2, marginBottom: 7, textAlign: 'right' }}>
        FIND TONY STARK
      </div>
      <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        {QUEST_BIOMES.map((b, i) => {
          const visited   = biomesVisited.includes(b.id);
          const isAsia    = b.id === 'asia';
          const hasClue   = !isAsia && i < cluesCollected + (biomesVisited.includes(b.id) ? 0 : 0);
          const clueGot   = !isAsia && cluesCollected > QUEST_BIOMES.filter((x, j) => j < i && x.id !== 'asia').length - 1 + (biomesVisited.includes(b.id) ? 1 : 0);
          // Simpler: colour by visited + clue collected
          const clueIndex = QUEST_BIOMES.filter(x => x.id !== 'asia').findIndex(x => x.id === b.id);
          const clueCollected = clueIndex !== -1 && clueIndex < cluesCollected;
          const isTonyBiome = isAsia;

          let bg = 'rgba(255,255,255,0.07)';
          let border = '1px solid rgba(255,255,255,0.1)';
          let opacity = 0.55;
          if (clueCollected) { bg = 'rgba(68,200,100,0.2)'; border = '1px solid #44CC66'; opacity = 1; }
          else if (visited && !isTonyBiome) { bg = 'rgba(68,150,255,0.15)'; border = '1px solid rgba(68,150,255,0.5)'; opacity = 0.85; }
          if (isTonyBiome && tonyVisible) { bg = 'rgba(255,120,0,0.25)'; border = '1px solid #FF8800'; opacity = 1; }

          return (
            <div key={b.id} title={b.name} style={{
              width: 28, height: 28, borderRadius: 7,
              background: bg, border, opacity,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 15, position: 'relative', transition: 'opacity .3s',
            }}>
              {b.emoji}
              {clueCollected && (
                <div style={{
                  position: 'absolute', top: -4, right: -4, width: 10, height: 10,
                  borderRadius: '50%', background: '#44CC66',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 7, color: '#fff', fontWeight: 900,
                }}>✓</div>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', marginTop: 6, textAlign: 'right' }}>
        {cluesCollected}/6 signals · {biomesVisited.filter(b => b !== 'ocean').length} continents
      </div>
    </div>
  );
}

// ── Helper components ────────────────────────────────────────────────────────
function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div style={{ marginBottom: 5 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
        <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.5)', letterSpacing: 1 }}>{label}</span>
        <span style={{ fontSize: 9, color, fontWeight: 700 }}>{Math.round(value)}</span>
      </div>
      <div style={{ height: 4, background: 'rgba(255,255,255,0.1)', borderRadius: 2, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${Math.max(0, Math.min(100, value))}%`, background: color, borderRadius: 2, transition: 'width .3s' }} />
      </div>
    </div>
  );
}

function Prompt({ text }: { text: string }) {
  return (
    <div style={{
      position: 'absolute', bottom: 70, left: '50%', transform: 'translateX(-50%)',
      background: 'rgba(0,0,0,0.75)', borderRadius: 12, padding: '8px 20px',
      fontSize: 13, color: '#fff', fontWeight: 600,
      border: '1px solid rgba(255,255,255,0.2)', whiteSpace: 'nowrap',
    }}>
      {text}
    </div>
  );
}

// ── Tony Found Celebration ───────────────────────────────────────────────────
function TonyFoundScreen(_props: { playerName: string }) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setPhase(1), 600);
    const t2 = setTimeout(() => setPhase(2), 1800);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  return (
    <div style={{
      position: 'absolute', inset: 0, zIndex: 100,
      background: 'rgba(0,0,0,0.85)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'system-ui, sans-serif',
      animation: 'fadeInFull .5s ease',
    }}>
      {/* Iron Man arc reactor glow */}
      <div style={{
        width: 120, height: 120, borderRadius: '50%',
        background: 'radial-gradient(circle, #88EEFF 0%, #44AACC 40%, #001122 100%)',
        boxShadow: '0 0 80px 20px rgba(68,200,255,0.6)',
        marginBottom: 32,
        animation: 'pulseGlow 1.5s ease-in-out infinite',
      }} />

      <div style={{
        fontSize: 13, letterSpacing: 6, color: '#FFB830', marginBottom: 12,
        opacity: phase >= 0 ? 1 : 0, transition: 'opacity .6s',
      }}>
        MISSION COMPLETE
      </div>

      <div style={{
        fontSize: 42, fontWeight: 900, color: '#fff', letterSpacing: -1, marginBottom: 8,
        textShadow: '0 0 40px rgba(255,170,0,0.8)',
        opacity: phase >= 1 ? 1 : 0, transform: phase >= 1 ? 'translateY(0)' : 'translateY(12px)',
        transition: 'all .6s ease',
      }}>
        YOU FOUND TONY
      </div>

      <div style={{
        fontSize: 16, color: 'rgba(255,255,255,0.6)', marginBottom: 10, fontStyle: 'italic',
        opacity: phase >= 1 ? 1 : 0, transition: 'opacity .6s .3s',
      }}>
        "I am Iron Man."
      </div>

      <div style={{
        display: 'flex', gap: 12, marginTop: 8,
        opacity: phase >= 2 ? 1 : 0, transition: 'opacity .6s',
      }}>
        {'🌍🌿🧊🏔️🏝️🌲🦘'.split('').map((e, i) => (
          <span key={i} style={{ fontSize: 22, animation: `bounce${i % 3} 1s ease ${i * 0.1}s infinite` }}>{e}</span>
        ))}
      </div>

      <div style={{
        marginTop: 40, fontSize: 13, color: 'rgba(255,255,255,0.3)',
        opacity: phase >= 2 ? 1 : 0, transition: 'opacity .6s',
      }}>
        All 7 continents explored · 6 signals recovered
      </div>

      <style>{`
        @keyframes fadeInFull { from { opacity:0 } to { opacity:1 } }
        @keyframes pulseGlow  { 0%,100% { transform:scale(1);   box-shadow:0 0 80px 20px rgba(68,200,255,0.6) }
                                50%     { transform:scale(1.08); box-shadow:0 0 120px 40px rgba(68,200,255,0.9) } }
        @keyframes bounce0 { 0%,100% { transform:translateY(0) } 50% { transform:translateY(-8px) } }
        @keyframes bounce1 { 0%,100% { transform:translateY(0) } 50% { transform:translateY(-5px) } }
        @keyframes bounce2 { 0%,100% { transform:translateY(0) } 50% { transform:translateY(-12px) } }
      `}</style>
    </div>
  );
}
