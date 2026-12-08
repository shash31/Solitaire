// Shared card maths and pile numbering, used by script.js and solver.js.
//
// Cards are numbers 0-51: 0-12 Spades, 13-25 Hearts, 26-38 Clubs, 39-51 Diamonds.
// Within a suit, rank 0 is the Ace and rank 12 is the King.
export const SUIT_ORDER = ['spades', 'hearts', 'clubs', 'diamonds']
export const CARDS_PER_SUIT = 13
export const KING_RANK = 12

// Piles are numbered so moves can be written as strings like '3-8' (see formatMove in script.js):
// 0-6 tableau columns, 7 waste, 8-11 foundations (in SUIT_ORDER).
export const TABLEAU_COUNT = 7
export const WASTE_PILE = 7
export const FIRST_FOUNDATION_PILE = 8

export function isTableauPile(pile) {
    return pile < TABLEAU_COUNT
}

export function isFoundationPile(pile) {
    return pile >= FIRST_FOUNDATION_PILE
}

// The card on top of a foundation (undefined if it is empty). foundationCounts is indexed like SUIT_ORDER.
export function getFoundationTopCard(foundationCounts, suitIndex) {
    const count = foundationCounts[suitIndex]
    return count === 0 ? undefined : suitIndex * CARDS_PER_SUIT + count - 1
}

export function getRank(card) {
    return card % CARDS_PER_SUIT
}

export function getSuitIndex(card) {
    return Math.floor(card / CARDS_PER_SUIT)
}

// Hearts (1) and Diamonds (3) are red, Spades (0) and Clubs (2) are black
export function areSuitsOppositeColor(suitIndexA, suitIndexB) {
    return suitIndexA % 2 !== suitIndexB % 2
}

export function isOppositeColor(cardA, cardB) {
    return areSuitsOppositeColor(getSuitIndex(cardA), getSuitIndex(cardB))
}

// topCard is the last card of the destination column (undefined if the column is empty)
export function canPlaceOnTableau(card, topCard) {
    if (card === undefined) return false
    if (topCard === undefined) return getRank(card) === KING_RANK
    return isOppositeColor(card, topCard) && getRank(card) === getRank(topCard) - 1
}

// foundationCounts[suitIndex] is how many cards are on that foundation,
// which is also the rank of the next card it needs
export function canPlaceOnFoundation(card, foundationCounts) {
    if (card === undefined) return false
    return getRank(card) === foundationCounts[getSuitIndex(card)]
}
