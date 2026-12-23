/* Twenty-One: the trump cards. What each one does is in rules.js, by id.
   face: what is on its tile (a number, or '@' for the icon in art.js). odds: how often it turns up. stays: it lies on the table until the round ends. */
(function (root) {
  const LL = root.LL = root.LL || {};
  const card = (id, face, name, kind, odds, tell, more) => Object.assign({ id, face, name, kind, odds, tell, stays: false }, more || {});
  const number = n => card('d' + n, String(n), 'Draw ' + n, 'draw', 4, 'Take the ' + n + ' from the deck. If it is not there, nothing happens.', { n });
  const target = n => card('g' + n, String(n), 'Go for ' + n, 'goal', 4, 'The target becomes ' + n + ' for both players until another target card is used.', { goal: n, stays: true });

  LL.GEAR = [
    number(2), number(3), number(4), number(5), number(6), number(7),
    card('best', '@', 'Perfect Draw', 'draw', 4, 'Draw the best possible card from the deck.'),
    card('hide', '@', 'Hush', 'draw', 5, 'Draw a card face down. Your opponent can\u2019t see it.'),
    card('back', '@', 'Return', 'table', 5, 'Put the last card you drew back in the deck.'),
    card('toss', '@', 'Remove', 'table', 5, 'Put the last card your opponent drew back in the deck.'),
    card('swap', '@', 'Exchange', 'table', 4, 'Swap your last card with your opponent\u2019s last card.'),
    card('fresh', '@', 'Refresh', 'table', 4, 'Put all your cards back in the deck and draw two new ones.'),
    card('push', '@', 'Disservice', 'table', 3, 'Your opponent has to draw a card.'),
    target(17), target(24), target(27),
    card('s1', '+1', 'One Up', 'stake', 5, 'The bet goes up by 1.', { stake: 1, stays: true }),
    card('s2', '+2', 'Two Up', 'stake', 4, 'The bet goes up by 2.', { stake: 2, stays: true }),
    card('risk', '+1', 'Bloodshed', 'stake', 4, 'The bet goes up by 1, and you draw a trump card.', { stake: 1, stays: true, mine: 1 }),
    card('c1', '\u22121', 'Shield', 'save', 5, 'If you lose this round, you lose 1 less.', { save: 1, stays: true }),
    card('c2', '\u22122', 'Shield Plus', 'save', 4, 'If you lose this round, you lose 2 less.', { save: 2, stays: true }),
    card('spare', '@', 'Bless', 'save', 2, 'Nobody can die this round. Whoever should die is left with 1.', { stays: true }),
    card('snip', '@', 'Destroy', 'table', 4, 'Destroy the last trump card your opponent put on the table.'),
    card('snap', '@', 'Reincarnation', 'table', 3, 'Destroy your opponent\u2019s last trump card, and draw a trump card.', { mine: 1 }),
    card('gift', '@', 'Friendship', 'table', 3, 'Both players draw two trump cards.', { mine: 2, theirs: 2 })
  ];
  LL.GEAR_BY_ID = {};
  LL.GEAR.forEach(g => { LL.GEAR_BY_ID[g.id] = g; });

  // What a small sign in the corner says when two trumps share a picture (+1 of One Up and of Bloodshed).
  LL.gearMark = g => g.id === 'risk' ? '\u2605' : '';
  if (typeof module !== 'undefined') module.exports = LL;
})(typeof globalThis !== 'undefined' ? globalThis : this);
