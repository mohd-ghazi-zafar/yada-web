import { useState } from 'react';
import { DominoGame } from './components/DominoGame';
import { LudoGame } from './components/LudoGame';
import { ChessGame } from './components/ChessGame';

type GameId = 'DOMINO' | 'LUDO' | 'CHESS';

const GAMES: { id: GameId; title: string; description: string; art: string }[] = [
  {
    id: 'DOMINO',
    title: 'دومينو',
    description: 'طابق النقاط على طرفَي السلسلة',
    art: '/assets/domino_art.jpg',
  },
  {
    id: 'LUDO',
    title: 'لودو',
    description: 'اسبق خصمك إلى خانة الوصول',
    art: '/assets/ludo_art.jpg',
  },
  {
    id: 'CHESS',
    title: 'شطرنج',
    description: 'خطّط لنقلاتك حتى كش مات',
    art: '/assets/chess_art.jpg',
  },
];

export function App() {
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [withFriend, setWithFriend] = useState(false);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-badge">ي</div>
          <div>
            <h1>يادا</h1>
            <span>ألعاب كلاسيكية محلية</span>
          </div>
        </div>
        {activeGame && (
          <button type="button" className="btn btn-surface" onClick={() => setActiveGame(null)}>
            كل الألعاب
          </button>
        )}
      </header>

      {activeGame === null ? (
        <>
          <section className="lobby-hero">
            <h2>اختر لعبتك</h2>
            <p>دومينو، لودو، وشطرنج — العب ضد الكمبيوتر أو مع صديق على نفس الجهاز</p>
          </section>

          <div className="mode-toggle" role="tablist" aria-label="وضع اللعب">
            <button
              type="button"
              className={`mode-btn ${!withFriend ? 'active' : ''}`}
              onClick={() => setWithFriend(false)}
            >
              ضد الكمبيوتر
            </button>
            <button
              type="button"
              className={`mode-btn ${withFriend ? 'active' : ''}`}
              onClick={() => setWithFriend(true)}
            >
              مع صديق
            </button>
          </div>

          <section className="games-grid">
            {GAMES.map((g) => (
              <article key={g.id} className="game-card">
                <img src={g.art} alt={g.title} className="game-card-art" />
                <div className="game-card-body">
                  <h3>{g.title}</h3>
                  <p>{g.description}</p>
                  <div className="game-card-actions">
                    <button
                      type="button"
                      className="btn btn-gold"
                      onClick={() => setActiveGame(g.id)}
                    >
                      ابدأ اللعب
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        </>
      ) : activeGame === 'DOMINO' ? (
        <DominoGame withFriend={withFriend} onBack={() => setActiveGame(null)} />
      ) : activeGame === 'LUDO' ? (
        <LudoGame withFriend={withFriend} onBack={() => setActiveGame(null)} />
      ) : (
        <ChessGame withFriend={withFriend} onBack={() => setActiveGame(null)} />
      )}
    </div>
  );
}

export default App;
