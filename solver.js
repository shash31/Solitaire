import {
    SUIT_ORDER, CARDS_PER_SUIT, KING_RANK, TABLEAU_COUNT, WASTE_PILE, FIRST_FOUNDATION_PILE,
    getRank, getSuitIndex, areSuitsOppositeColor, canPlaceOnTableau, canPlaceOnFoundation,
    isFoundationPile,
    isTableauPile,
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
    const viablemoves = []
    // Viable moves can be 
    // - card from tableau to other column to reveal unknown card (3)
    // - (Special case) Move card from foundation to tableau to stack card from other column in tableau revealing unknown card (6)
    // - card from waste to tableau (4)
    // - (Special case) Move card from foundation to tableau to stack card from waste (5)
    // - card to foundation from waste (1)
    // - card to foundation from tableau (2)
    // - (Special case) Move card from tableau to other column to put card in foundation (7)
    // - deal card from deck (8)

    // Priority should be unrevealing more of tableau then maybe taking more of waste then going to foundation (unsure)

    // (1)
    const wastecard = state['waste']
    const fpile = canGoInFountain(wastecard, state)
    if (fpile != -1) viablemoves.push(`${WASTE_PILE}-${fpile}`)

    // (2), (3), (4), (5), (6), (7)
    for (let i = 0; i < TABLEAU_COUNT; i++) {
        // (4), (5)
        if (isStackable(wastecard, i, state)) {
            viablemoves.push(`${WASTE_PILE}-${i}`) // (4)
        } else {
            const fcol = isFunnyStackable(wastecard, i, state) // (5)
            if (fcol != -1) viablemoves.push(`${fcol}-${i}`)
        }

        if (state['tableau'][i].length == 0) continue

        // Getting first known card
        let j = 0;
        while (state['tableau'][i][j] == -1) j++

        let lonecard = j == state['tableau'][i].length - 1
        const card = state['tableau'][i][j]
        const rank = getRank(card)

        // (3), (6)
        // Check if card or stack can go on other column
        if (!(j == 0 && rank == KING_RANK)) {
            for (let k = 0; k < TABLEAU_COUNT; k++) {
                if (k == i) continue
                if (isStackable(card, k, state)) {
                    viablemoves.push(`${i}-${k};${card}`) // (3)
                } else {
                    const fcol = isFunnyStackable(card, k, state) // (6)
                    if (fcol != -1) viablemoves.push(`${fcol}-${k}`)
                }
            }
        }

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
                        if (isStackable(cardbelow, others, state)) viablemoves.push(`${i}-${others};${cardbelow}`)
                    }
                }
            }
        }
    }

    // (8)
    viablemoves.push(String(WASTE_PILE))
    console.log('done with hint')
    return viablemoves
}

export function allMoves(state) {
    let allMoves = []
    for (let i = 0; i < 12; i++) { // 12 total piles
        if (isTableauPile(i)) {
            if (state['tableau'][i].length == 0) continue
            let ind = state['faceDownCounts'][i]
            for (let j = ind; j < state['tableau'][i].length; j++) {
                allMoves.push(...allMovesForCard(state['tableau'][i][j], i, state, j != state['tableau'][i].length - 1))
            }
        } else if (i == WASTE_PILE) {
            for (const card of state['waste']) {
                allMoves.push(...allMovesForCard(card, WASTE_PILE, state, false))
            }
        } else {
            const suit_ind = i - FIRST_FOUNDATION_PILE
            if (state['foundation'][suit_ind] == 0) continue
            const card = suit_ind * CARDS_PER_SUIT + state['foundation'][suit_ind] - 1
            allMoves.push(...allMovesForCard(card, i, state, false))
        }
    }

    // console.log('all moves: ', allMoves)
    allMoves = new Set(allMoves)

    return allMoves
}

export const hasSameSortedElements = (a, b) => {
    if (a.length !== b.length) return false;
    const sortedA = [...a].sort();
    const sortedB = [...b].sort();
    return sortedA.every((val, index) => val === sortedB[index]);
};

export function makeMove(move, state) {
    let { sourcePile, destPile, card } = parseMove(move)
    if (sourcePile == WASTE_PILE) {
        state['waste'] = state['waste'].filter(c => c != card)
        if (isFoundationPile(destPile)) {
            state['foundation'][destPile - FIRST_FOUNDATION_PILE]++
        } else { // Has to be tableau
            state['tableau'][destPile].push(card)
        }
    } else if (isTableauPile(sourcePile)) {
        const ind = state['tableau'][sourcePile].indexOf(card)
        if (ind == state['faceDownCounts'][sourcePile] && ind != 0) state['faceDownCounts'][sourcePile]--
        if (isFoundationPile(destPile)) {
            state['foundation'][destPile - FIRST_FOUNDATION_PILE]++
            state['tableau'][sourcePile].pop()
        } else { // Has to be other tableau column
            state['tableau'][destPile].push(...state['tableau'][sourcePile].splice(ind))
        }
    } else { // source has to be foundation pile and destination has to be tableau
        state['foundation'][sourcePile - FIRST_FOUNDATION_PILE]--
        state['tableau'][destPile].push(card)
    }
    state['moves'].push(move)

    return state
}

// Returns { sourcePile, destPile, card }; card is undefined unless the move names it
function parseMove(move) {
    const [route, cardText] = move.split(';')
    const [sourceText, destText] = route.split('-')
    return {
        sourcePile: Number(sourceText),
        destPile: Number(destText),
        card: cardText === undefined ? undefined : Number(cardText),
    }
}


function sortedMoves(state) {
    const moves = allMoves(state)
    function priority(sourcePile, destPile, card) {
        // Priority of moves (for now):
        // - Revealing moves
        // - Everything else
        // 

        if (isTableauPile(sourcePile)) {
            let ind = state['tableau'][sourcePile].indexOf(card)
            if (ind != 0) {
                if (ind == state['faceDownCounts'][sourcePile]) {
                    // revealing move
                    return 100
                }
            }
        }

        return 0
    }

    function isSafeToFoundation(card) {
        const rank = getRank(card)
        if (rank < 2) return true
        const suit = getSuitIndex(card)
        let safe = true
        for (let f = 0; f < 4; f++) {
            if (areSuitsOppositeColor(suit, f)) {
                if (state['foundation'][f] < rank - 1) {
                    safe = false
                    break;
                }
            }
        }
        return safe
    }

    // const scored = moves.map(m => [priority(m), m])
    const scored = []
    for (const m of moves) {
        let { sourcePile, destPile, card } = parseMove(m)
        if (isFoundationPile(destPile) && isSafeToFoundation(card)) return [m] // No need to branch on safe foundation move just make it
        scored.push([priority(sourcePile, destPile, card), m])
    }
    scored.sort((a, b) => b[0] - a[0])
    return scored.map(([, m]) => m)
}

const ch = n => String.fromCharCode(48 + n)   // works for 0..51 and for counts

export function stateKey(state) {
    const cols = state['tableau'].map((col, i) => {
        const up = col.slice(state['faceDownCounts'][i])      // face-up cards only
        return ch(state['faceDownCounts'][i]) + up.map(ch).join('')
    })
    cols.sort()
    return cols.join('|') + '#' + state['foundation'].map(ch).join('') + '#' + state['waste'].map(ch).join('')
}

function checkWin(state) {
    return state['foundation'].every(c => c == 13)
}

export const solution = []
export function solvable(state, visited = new Set(), metrics = { nodes: 0 }) {
    // Solution is a search problem
    // DFS
    metrics['nodes']++
    // console.log(structuredClone(state))

    if (checkWin(state)) return true

    if (metrics['nodes'] > 100000) { console.log(metrics['nodes']); console.log('node limit exceeded'); return false }

    const key = stateKey(state)
    if (visited.has(key)) return false
    visited.add(key)

    const moves = sortedMoves(state)
    let copiedState
    let found = false
    for (const move of moves) {
        copiedState = {
            waste: state['waste'].slice(),
            tableau: state['tableau'].map(col => col.slice()),
            faceDownCounts: state['faceDownCounts'].slice(),
            foundation: state['foundation'].slice(),
            moves: state['moves'].slice()
        }
        copiedState = makeMove(move, copiedState)
        solution.push(move)
        if (solvable(copiedState, visited, metrics)) {
            found = true
            break
        }
        solution.pop()
    }

    return found
}

function allMovesForCard(card, col, state, stack = false) {
    const allMoves = []

    // First check if can go in fountain
    if (!stack) {
        const f = canGoInFountain(card, state)
        if (f != -1) allMoves.push(`${col}-${f};${card}`)
    }

    // Check if can go somewhere in tableau
    for (let i = 0; i < TABLEAU_COUNT; i++) {
        if (i == col) continue

        if (isStackable(card, i, state)) allMoves.push(`${col}-${i};${card}`)
    }

    return allMoves
}

export function moveForCard(card, col, state, stack = false) {
    // Function for clicking instead of drag and drop

    // First check if can go in fountain
    if (!stack) {
        const f = canGoInFountain(card, state)
        if (f != -1) return f
    }

    // Check if can go somewhere in tableau
    for (let i = 0; i < TABLEAU_COUNT; i++) {
        if (i == col) continue

        if (isStackable(card, i, state)) return i
    }

    return -1
}