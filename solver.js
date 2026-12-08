import {
    SUIT_ORDER, CARDS_PER_SUIT, KING_RANK, TABLEAU_COUNT, WASTE_PILE, FIRST_FOUNDATION_PILE,
    getRank, getSuitIndex, areSuitsOppositeColor, canPlaceOnTableau, canPlaceOnFoundation,
} from './cards.js'

function isStackable(card, col, state) {
    return canPlaceOnTableau(card, state['tableau'][col].at(-1))
}

function isFunnyStackable(card, col, state) {
    // (5), (6)
    // If in this function, card is not directly stackable so no need to check for that
    // Check if card can be drawn from foundation to make it stackable
    const rank = getRank(card)
    if (rank == KING_RANK) return -1 // Not possible with kings
    if (rank == 0) return -1 // Aces should go in fountain already
    const suit = getSuitIndex(card)

    if (state['tableau'][col].length == 0) {
        // Funny stack can only work with queen for empty column
        if (rank != 11) return -1
        for (let s = 0; s < SUIT_ORDER.length; s++) {
            if (!areSuitsOppositeColor(s, suit)) continue // Has to be opposite color
            if (state['foundation'][s] == CARDS_PER_SUIT) return FIRST_FOUNDATION_PILE + s // Possible (rank in foundation array is one higher)
        }
    }
    if (rank == 11) return -1 // Can only be possible with queens on empty column

    const lastcard = state['tableau'][col].at(-1)
    const lastrank = getRank(lastcard)
    const lastsuit = getSuitIndex(lastcard)
    if (areSuitsOppositeColor(suit, lastsuit)) return -1 // Has to be same color for funny stack
    if (lastrank != rank + 2) return -1 // Has to be 2 higher
    for (let s = 0; s < SUIT_ORDER.length; s++) {
        if (!areSuitsOppositeColor(s, suit)) continue // Has to be opposite color
        if (state['foundation'][s] % CARDS_PER_SUIT == lastrank) return FIRST_FOUNDATION_PILE + s // Possible (rank in foundation array is one higher)
    }

    return -1;
}

function canGoInFountain(card, state) {
    if (canPlaceOnFoundation(card, state['foundation'])) return FIRST_FOUNDATION_PILE + getSuitIndex(card)
    return -1;
}

export function hint(state) {
    console.log('in solver.js; state: ')
    console.log(structuredClone(state))

    const viablemoves = []
    // Viable moves can be 
    // - card to foundation from waste (1)
    // - card to foundation from tableau (2)
    // - (Special case) Move card from tableau to other column to put card in foundation (7)
    // - card from tableau to other column to reveal unknown card (3)
    // - (Special case) Move card from foundation to tableau to stack card from other column in tableau revealing unknown card (6)
    // - card from waste to tableau (4)
    // - (Special case) Move card from foundation to tableau to stack card from waste (5)
    // - deal card from deck (8)

    // Priority should be unrevealing more of tableau then maybe taking more of waste then going to foundation (unsure)

    // (1)
    const wastecard = state['waste'].at(-1)
    const fpile = canGoInFountain(wastecard, state)
    if (fpile != -1) viablemoves.push(`${WASTE_PILE}-${fpile}`)

    // (2), (3), (4), (5), (6), (7)
    for (let i = 0; i < TABLEAU_COUNT; i++) {

        // Getting first known card
        let j = 0;
        while (state['tableau'][i][j] == -1) j++

        let lonecard = j == state['tableau'][i].length - 1
        const card = state['tableau'][i][j]
        const rank = getRank(card)
        if (lonecard) { // Check if lone card can go in fountain
            const f = canGoInFountain(card, state)
            if (f != -1) viablemoves.push(`${i}-${f}`) // (2)
            if (j == 0 && rank == KING_RANK) continue // If its a lone king and can't go on the fountain, no moves need to be made
        } else {
            // (2) Also check if bottom of stack can go in fountain
            const lastcard = state['tableau'][i].at(-1)
            const f = canGoInFountain(lastcard, state)
            if (f != -1) viablemoves.push(`${i}-${f}`)

            // (7)
            for (let remaining = j; remaining < state['tableau'][i].length - 1; remaining++) { // No need to check last card as already checked
                const mcard = state['tableau'][i][remaining]
                const fcol = canGoInFountain(mcard, state)
                if (fcol != -1) {
                    const cardbelow = state['tableau'][i][remaining + 1]
                    // Search other columns for same color same rank card
                    for (let others = 0; others < TABLEAU_COUNT; others++) {
                        if (others == i || state['tableau'][others].length == 0) continue
                        if (isStackable(cardbelow, others, state)) {
                            viablemoves.push(`${i}-${others};${cardbelow}`)
                            break
                        }
                    }
                }
            }
        }

        // (3), (6)
        // Check if card or stack can go on other column
        if (j == 0 && rank == KING_RANK) continue
        for (let k = 0; k < TABLEAU_COUNT; k++) {
            if (k == i) continue
            if (isStackable(card, k, state)) {
                viablemoves.push(`${i}-${k};${card}`) // (3)
            } else {
                const fcol = isFunnyStackable(card, k, state) // (6)
                if (fcol != -1) viablemoves.push(`${fcol}-${k}`)
            }
        }

        // (4), (5)
        if (isStackable(wastecard, i, state)) {
            viablemoves.push(`${WASTE_PILE}-${i}`) // (4)
        } else {
            const fcol = isFunnyStackable(wastecard, i, state) // (5)
            if (fcol != -1) viablemoves.push(`${fcol}-${i}`)
        }

        if (state['tableau'][i].length == 0) continue
    }

    // (8)
    viablemoves.push(String(WASTE_PILE))

    return viablemoves
}

function allPossibleMoves(state) {

}

function makeMove(move, state) {

}

export function solvable(deckpile) {
    // Solution is a search problem

    // DFS
}

export function moveForCard(card, col, state, stack = false) {
    // Function for clicking instead of drag and drop

    // First check if can go in fountain
    const f = canGoInFountain(card, state)
    if (f != -1) return f

    // Check if can go somewhere in tableau
    for (let i = 0; i < TABLEAU_COUNT; i++) {
        if (i == col) continue

        if (isStackable(card, i, state)) return i
    }

    return -1
}