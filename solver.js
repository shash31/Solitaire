function isStackable(card, col, state) {
    const rank1 = card % 13
    if (state['tableau'][col].length == 0) {
        if (rank1 == 12) return true;
    }
    const suit1 = Math.floor(card / 13)

    const card2 = state['tableau'][col].at(-1)
    const rank2 = card2 % 13
    const suit2 = Math.floor(card2 / 13)
    if (Math.abs(suit1 - suit2) % 2 != 0) {
        if (rank1 == rank2 - 1) return true;
    }
    return false;
}

function isFunnyStackable(card, col, state) {
    // (5), (6)
    // If in this function, card is not directly stackable so no need to check for that
    // Check if card can be drawn from foundation to make it stackable
    const rank = card % 13
    if (rank == 12) return -1 // Not possible with kings
    if (rank == 0) return -1 // Aces should go in fountain already
    const suit = Math.floor(card / 13)

    if (state['tableau'][col].length == 0) {
        // Funny stack can only work with queen for empty column
        if (rank != 11) return -1
        for (let s = 0; s < 4; s++) {
            if (Math.abs(s - suit) % 2 == 0) continue // Has to be opposite color
            if (state['foundation'][s] == 13) return s + 8 // Possible (rank in foundation array is one higher)
        }
    }
    if (rank == 11) return -1 // Can only be possible with queens on empty column

    const lastcard = state['tableau'][col].at(-1)
    const lastrank = lastcard % 13
    const lastsuit = Math.floor(lastcard / 13)
    if (Math.abs(suit - lastsuit) % 2 != 0) return -1 // Has to be same color for funny stack
    if (lastrank != rank + 2) return -1 // Has to be 2 higher
    for (let s = 0; s < 4; s++) {
        if (Math.abs(s - suit) % 2 == 0) continue // Has to be opposite color
        if (state['foundation'][s] % 13 == lastrank) return s + 8 // Possible (rank in foundation array is one higher)
    }

    return -1;
}

function canGoInFountain(card, state) {
    const rank = card % 13
    const suit = Math.floor(card / 13)
    if (rank == state['foundation'][suit]) return suit + 8;
    return -1;
}

export function hint(state) {
    console.log('in solver.js; state: ')
    console.log(structuredClone(state))

    const viablemoves = []
    // Viable moves can be 
    // - card to foundation from waste (1)
    // - card to foundation from tableau (2)
    // - card from tableau to other column to reveal unknown card (3)
    // - card from waste to tableau (4)
    // - (Special case) Move card from foundation to tableau to stack card from waste (5)
    // - (Special case) Move card from foundation to tableau to stack card from other column in tableau revealing unknown card (6)
    // - (Special case) Move card from tableau to other column to put card in foundation (7)
    // - deal card from deck (8)

    // Priority should be unrevealing more of tableau then maybe taking more of waste then going to foundation (unsure)

    // (1)
    const wastecard = state['waste'].at(-1)
    const fpile = canGoInFountain(wastecard, state)
    if (fpile != -1) viablemoves.push(`7-${fpile}`)

    // (2), (3), (4), (5), (6), (7)
    for (let i = 0; i < 7; i++) {

        // (4), (5)
        if (isStackable(wastecard, i, state)) {
            viablemoves.push(`7-${i}`) // (4)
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
        const rank = card % 13
        const suit = Math.floor(card / 13)
        if (lonecard) { // Check if lone card can go in fountain
            const f = canGoInFountain(card, state)
            if (f != -1) viablemoves.push(`${i}-${f}`) // (2)
            if (j == 0 && rank == 12) continue // If its a lone king and can't go on the fountain, no moves need to be made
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
                    for (let others = 0; others < 7; others++) {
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
        if (j == 0 && rank == 12) continue
        for (let k = 0; k < 7; k++) {
            if (k == i) continue
            if (isStackable(card, k, state)) {
                viablemoves.push(`${i}-${k};${card}`) // (3)
            } else {
                const fcol = isFunnyStackable(card, k, state) // (6)
                if (fcol != -1) viablemoves.push(`${fcol}-${k}`)
            }
        }
    }

    // (8)
    viablemoves.push('7')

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

export function moveForCard(card, col, state, stack=false) {
    // Function for clicking instead of drag and drop
    
    // First check if can go in fountain
    const f = canGoInFountain(card, state)
    if (f != -1) return f

    // Check if can go somewhere in tableau
    for (let i = 0; i < 7; i++) {
        if (i == col) continue

        if (isStackable(card, i, state)) return i
    }

    return -1
}