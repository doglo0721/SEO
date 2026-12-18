const baccarat = (() => {
  const value = ([rank]) => rank === 'A' ? 1 : Number(rank) % 10 || 0;
  const total = hand => hand.reduce((sum, card) => sum + value(card), 0) % 10;

  function bankerDraws(score, third) {
    if (third === undefined) return score <= 5;
    if (score <= 2) return true;
    if (score === 3) return third !== 8;
    if (score === 4) return third >= 2 && third <= 7;
    if (score === 5) return third >= 4 && third <= 7;
    return score === 6 && (third === 6 || third === 7);
  }

  function deal(deck) {
    const player = [deck[0], deck[2]];
    const banker = [deck[1], deck[3]];
    let cursor = 4;
    const initialPlayer = total(player);
    const initialBanker = total(banker);
    if (initialPlayer < 8 && initialBanker < 8) {
      if (initialPlayer <= 5) player.push(deck[cursor++]);
      if (bankerDraws(initialBanker, player[2] ? value(player[2]) : undefined)) {
        banker.push(deck[cursor]);
      }
    }
    return {player, banker};
  }

  return {total, deal};
})();

if (typeof globalThis !== 'undefined') globalThis.mambaBaccarat = baccarat;
