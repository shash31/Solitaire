import { JSConfetti } from './confetti.js'
import { hint, moveForCard, solvable } from './solver.js'

// 0 - 12: Spades, 13-25: Hearts, 26-38: Clubs, 39-51: Diamonds
let deckpile = Array.from({ length: 52 }, (_, i) => i);
shuffle()
let stockpile = []
let foundation_cards = { clubs: 0, hearts: 0, spades: 0, diamonds: 0 } // Tracking latest foundation card
let tableaus = Array.from({ length: 7 }, (_) => []) // Tracking tableau stacks

const MAX_WASTE_CARDS = 6

const deck = document.getElementById('deck')
const flipped = document.getElementById('flipped')
const tableaudivs = document.getElementsByClassName('tableau')
const foundations = document.getElementsByClassName('card-container')

let seconds = 0;
let intervalId = null;

let movecount = 0;
// Moves can be represented as strings as two integers with - in middle representing the move from pile to pile
// (Pulling from deck can be just one integer -1)
let moves = []

let dealt = false

const SUITS = {
    hearts: { id: "heart", color: "#ea3323" },
    diamonds: { id: "diamond", color: "#ea3323" },
    spades: { id: "spade", color: "#222" },
    clubs: { id: "club", color: "#222" },
};

const faces = ['J', 'Q', 'K']
const suit_order = ['spades', 'hearts', 'clubs', 'diamonds']

const confetti = new JSConfetti()

deck.append(makeCard(-1))

function updateMoveCount() {
    movecount++
    document.getElementById('movecount').textContent = `Moves: ${movecount}`
}

function startTimer() {
    if (intervalId) return;
    intervalId = setInterval(() => {
        seconds++;
        const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
        const secs = String(seconds % 60).padStart(2, '0');
        document.getElementById('time-placeholder').textContent = `${mins}:${secs}`;
    }, 1000);
}

function stopTimer() {
    clearInterval(intervalId);
    intervalId = null;
}

document.getElementById('newgame').addEventListener('click', () => {
    // Clear visual divs
    deck.replaceChildren(makeCard(-1))
    flipped.replaceChildren()
    for (const foundation of foundations) {
        foundation.replaceChildren(suitIcon(foundation.id))
    }
    for (const tableau of tableaudivs) {
        tableau.replaceChildren()
    }

    // Clear state arrays
    deckpile = Array.from({ length: 52 }, (_, i) => i);
    shuffle()
    // while (!solvable(deckpile)) shuffle()
    stockpile = []
    foundation_cards = { clubs: 0, hearts: 0, spades: 0, diamonds: 0 } // Tracking latest foundation card
    tableaus = Array.from({ length: 7 }, (_) => []) // Tracking tableau stacks
    dealt = false
    movecount = 0
    moves = []
    stopTimer()
    document.getElementById('time-placeholder').textContent = "00:00";

    console.log('Reset everything')
    console.log(deckpile)
})

document.getElementById('undo').addEventListener('click', () => {
    if (moves.length == 0) return
    const lastMove = moves.pop()
    updateMoveCount()

    console.log('before')
    console.log('deck: ')
    console.log([...deckpile])
    console.log('stockpile: ', [...stockpile])
    console.log('tableaus: ', [...tableaus])
    console.log('foundations: ', { ...foundation_cards })
    console.log('moves: ')
    console.log([...moves])
    console.log('Last move: ', lastMove)
    // debugger;

    // Types of moves can be drawing from deck, recycling deck, tableau to foundation, foundation to tableau, 
    // waste to tableau, waste to foundation, tableau to tableau

    if (lastMove == '7') { // Drawing from deck
        if (moves.length == 0) { // undoing initial deal
            // Undoing dealTableaus()
            for (let i = 6; i >= 0; i--) {
                for (let j = 6; j >= i; j--) {
                    deckpile.push(tableaus[j].pop())
                }
            }
            dealt = false
            // Undoing visual tableaus
            for (const tableau of tableaudivs) {
                tableau.replaceChildren()
            }

            console.log('after')
            console.log('deck: ', [...deckpile])
            console.log('stockpile: ', [...stockpile])
            console.log('tableaus: ', [...tableaus])
            console.log('foundations: ', { ...foundation_cards })
            return
        }
        // Regular deal to waste
        // Updating state arrays
        deckpile.push(stockpile.pop())
        // Updating visually
        flipped.lastElementChild.remove()
        flipped.lastElementChild?.setAttribute('draggable', true)
        prependToWaste()

        if (deckpile.length == 1) { // Replacing redo svg with back of card
            deck.replaceChildren(makeCard(-1))
        }

        console.log('after')
        console.log('deck: ', [...deckpile])
        console.log('stockpile: ', [...stockpile])
        console.log('tableaus: ', [...tableaus])
        console.log('foundations: ', { ...foundation_cards })
        return
    }

    if (lastMove == 'R') {
        // Updating state arrays
        stockpile = deckpile.toReversed()
        deckpile.length = 0

        // Update visually
        add_redo_svg()
        for (let i = 0; i < MAX_WASTE_CARDS; i++) {
            const cardToAdd = stockpile[stockpile.length - 1 - i]
            flipped.prepend(makeDraggableCard(cardToAdd, 7))
        }

        return
    }

    const sourcePile = Number(lastMove.split('-')[0])
    const destPile = Number(lastMove.split('-')[1].split(';')[0]) // incase move is tableau to tableau and includes card moved info

    if (sourcePile == 7) { // From waste
        if (destPile < 7) { // To tableau
            // Updating state arrays
            stockpile.push(tableaus[destPile].pop())
            // Updating visually
            let newCard = tableaudivs[destPile].lastElementChild
            while (newCard.lastElementChild?.classList.contains('card')) {
                // Getting to bottom card
                newCard = newCard.lastElementChild
            }
            newCard.remove()
            newCard.dataset.pile = 7
            if (flipped.children.length >= MAX_WASTE_CARDS) flipped.firstElementChild.remove()
            flipped.lastElementChild?.setAttribute('draggable', false)
            flipped.append(newCard)

            console.log('after')
            console.log('deck: ', [...deckpile])
            console.log('stockpile: ', [...stockpile])
            console.log('tableaus: ', [...tableaus])
            console.log('foundations: ', { ...foundation_cards })
            return
        }

        // To foundation
        const suit = suit_order[destPile - 8]
        const card = ((destPile - 8) * 13) + foundation_cards[suit] - 1
        removeFromFoundation(suit, card, destPile)
        stockpile.push(card)

        if (flipped.children.length >= MAX_WASTE_CARDS) flipped.firstElementChild.remove()
        flipped.lastElementChild?.setAttribute('draggable', false)
        flipped.append(makeDraggableCard(card, 7))

        console.log('after')
        console.log('deck: ', [...deckpile])
        console.log('stockpile: ', [...stockpile])
        console.log('tableaus: ', [...tableaus])
        console.log('foundations: ', { ...foundation_cards })
        return
    }

    if (sourcePile < 7) { // From tableau
        if (destPile > 7) { // To foundation
            // Updating state arrays
            const suit = suit_order[destPile - 8]
            const card = ((destPile - 8) * 13) + foundation_cards[suit] - 1
            removeFromFoundation(suit, card, destPile)
            tableaus[sourcePile].push(card)

            // Updating visually
            undoFromTableau(sourcePile, card, makeDraggableCard(card, sourcePile))

            console.log('after')
            console.log('deck: ', [...deckpile])
            console.log('stockpile: ', [...stockpile])
            console.log('tableaus: ', [...tableaus])
            console.log('foundations: ', { ...foundation_cards })
            return
        }

        // To tableau
        // Find out which card was moved
        let movedCard = Number(lastMove.split(';')[1])
        // Finding out all cards that were moved
        let newpos
        for (newpos = tableaus[destPile].length - 1; newpos >= 0; newpos--) {
            if (tableaus[destPile][newpos] == movedCard) break
        }
        // Updating state arrays
        tableaus[sourcePile].push(...tableaus[destPile].splice(newpos))

        // Updating visually
        const wrapper = document.getElementById(`${movedCard}-wrapper`)
        wrapper.dataset.pile = sourcePile
        // Updating data-pile for all potential nested cards
        let nested = wrapper.lastElementChild
        while (nested.classList?.contains('card')) {
            nested.dataset.pile = sourcePile
            nested = nested.lastElementChild
        }
        // Attaching cards to source pile
        undoFromTableau(sourcePile, movedCard, wrapper)

        console.log('after')
        console.log('deck: ', [...deckpile])
        console.log('stockpile: ', [...stockpile])
        console.log('tableaus: ', [...tableaus])
        console.log('foundations: ', { ...foundation_cards })
        return
    }

    // From foundation to tableau (only possible move left)
    // Updating state arrays
    const suit = suit_order[sourcePile - 8]
    foundation_cards[suit]++
    tableaus[destPile].pop()
    let lastcard = tableaudivs[destPile].lastElementChild
    while (lastcard.lastElementChild?.classList.contains('card')) {
        lastcard = lastcard.lastElementChild
    }
    lastcard.dataset.pile = sourcePile
    for (const foundation of foundations) {
        if (foundation.id == suit) {
            foundation.replaceChildren(lastcard)
        }
    }

    console.log('after')
    console.log('deck: ', [...deckpile])
    console.log('stockpile: ', [...stockpile])
    console.log('tableaus: ', [...tableaus])
    console.log('foundations: ', { ...foundation_cards })
})

function undoFromTableau(pile, card, wrapper) {
    if (tableaudivs[pile].children.length != 0) {
        let lastcard = tableaudivs[pile].lastElementChild // From source pile
        while (lastcard.lastElementChild?.classList.contains('card')) {
            lastcard = lastcard.lastElementChild
        }

        // Check if card is stackable
        const lastcardno = lastcard.id.split('-')[0]
        const lastcardrank = lastcardno % 13
        const lastcardsuit = Math.floor(lastcardno / 13)
        const movedCardrank = card % 13
        const movedCardsuit = Math.floor(card / 13)
        let stackable = false
        if (lastcardrank == movedCardrank + 1) {
            if (Math.abs(lastcardsuit - movedCardsuit) % 2 != 0) stackable = true
        }

        if (!stackable) {
            // Undo reveal of new card
            lastcard.remove()
            tableaudivs[pile].append(makeCard(-1))
            tableaudivs[pile].append(wrapper)
        } else {
            lastcard.append(wrapper)
        }
    } else {
        tableaudivs[pile].append(wrapper)
    }
}

function removeFromFoundation(suit, card, pile) {
    foundation_cards[suit]--
    for (const foundation of foundations) {
        if (foundation.id == suit) {
            if (foundation_cards[suit] != 0) {
                foundation.replaceChildren(makeDraggableCard(card - 1, pile))
            } else {
                foundation.replaceChildren(suitIcon(suit))
            }
            break;
        }
    }
}

function shuffle() {
    for (let i = deckpile.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deckpile[i], deckpile[j]] = [deckpile[j], deckpile[i]];
    }
}

function dealTableaus() {
    for (let i = 0; i < 7; i++) {
        for (let j = i; j < 7; j++) {
            tableaus[j].push(deckpile.pop())
        }
    }
}

function getState() {
    const state = { waste: stockpile, tableau: [], foundation: [] }
    for (const suit of suit_order) {
        state['foundation'].push(foundation_cards[suit])
    }

    for (let i = 0; i < 7; i++) {
        state['tableau'].push([])
        if (tableaus[i].length == 0) continue

        const firstfaceupcard = Number(tableaudivs[i].lastElementChild.id.split('-')[0])
        let faceup = false
        for (const card of tableaus[i]) {
            if (card == firstfaceupcard) faceup = true

            state['tableau'][i].push(faceup ? card : -1)
        }
    }

    return state
}

document.getElementById('hint').addEventListener('click', () => {
    const state = getState()

    console.log('State: ')
    console.log(state)

    const viablemoves = hint(state)
    console.log('Viable moves: ', viablemoves)

    // Highlight move
    const move = viablemoves[0]
    if (move == '7') {
        deck.classList.add('hint')
    } else {
        const src = Number(move.split('-')[0])
        const dst = Number(move.split('-')[1].split(';')[0])
        if (move.includes(';')) {
            highlightHint(src, move.split(';')[1])
        } else {
            highlightHint(src)
        }
        setTimeout(() => highlightHint(dst), 250)
    }

    setTimeout(() => {
        document.querySelectorAll('.hint').forEach((e) => {
            e.classList.remove('hint')
        })
    }, 3000); // Hint lasts for 3 seconds

})

function highlightHint(col, card = undefined) {
    if (col < 7) {
        if (tableaudivs[col].children.length == 0) {
            tableaudivs[col].classList.add('hint')
            return
        }
        let lastCard = tableaudivs[col].lastElementChild
        if (card == lastCard.id.split('-')[0]) {
            lastCard.classList.add('hint')
            return
        }
        while (lastCard.lastElementChild?.classList.contains('card')) {
            lastCard = lastCard.lastElementChild
            if (card == lastCard.id.split('-')[0]) {
                lastCard.classList.add('hint')
                return
            }
        }
        lastCard.classList.add('hint')
    } else if (col == 7) {
        flipped.lastElementChild.classList.add('hint')
    } else {
        const f = suit_order[col - 8]
        for (const foundation of foundations) {
            if (foundation.id == f) foundation.classList.add('hint')
        }
    }
}

// Pip layouts as [x, y] in a 0-1 grid inside the pip area; flip lower half automatically
const PIPS = {
    1: [[.5, .5]],
    2: [[.5, .15], [.5, .85]],
    3: [[.5, .15], [.5, .5], [.5, .85]],
    4: [[.25, .15], [.75, .15], [.25, .85], [.75, .85]],
    5: [[.25, .15], [.75, .15], [.5, .5], [.25, .85], [.75, .85]],
    6: [[.25, .15], [.75, .15], [.25, .5], [.75, .5], [.25, .85], [.75, .85]],
    7: [[.25, .15], [.75, .15], [.5, .325], [.25, .5], [.75, .5], [.25, .85], [.75, .85]],
    8: [[.25, .15], [.75, .15], [.5, .325], [.25, .5], [.75, .5], [.5, .725], [.25, .85], [.75, .85]],
    9: [[.25, .15], [.75, .15], [.25, .36], [.75, .36], [.5, .5], [.25, .64], [.75, .64], [.25, .85], [.75, .85]],
    10: [[.25, .15], [.75, .15], [.5, .3], [.25, .38], [.75, .38], [.25, .6], [.75, .6], [.5, .7], [.25, .85], [.75, .85]]
};

function makeCard(number) {
    const rank = number % 13
    const suit = suit_order[Math.floor(number / 13)]
    if (rank >= 10) {
        const img = document.createElement('img')
        const face = faces[rank - 10]
        img.setAttribute('src', `assets/${face}${suit.charAt(0).toUpperCase()}.svg`)
        img.setAttribute('draggable', false) // For drag start and drop event complications (outer draggable div handles dragging)
        img.id = `${number}`
        return img
    }

    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 250 350");

    // if (number == -2) { // For tableaus (cropped version of back)
    //     svg.innerHTML = `<rect x="0" y="0" width="250" height="100" rx="16" fill="white" stroke="#333" stroke-width="2"/>`;
    //     svg.innerHTML += `<rect x="8" y="8" width="234" height="92" rx="16" fill="url(#cardback)" />`;
    //     return svg
    // }

    if (number == -1) { // back of card (for deck)
        svg.innerHTML = `<rect x="0" y="0" width="250" height="350" rx="16" fill="white" stroke="#333" stroke-width="2"/>`;
        svg.innerHTML += `<rect x="8" y="8" width="234" height="334" rx="16" fill="url(#cardback)"/>`;
        return svg
    }

    svg.id = `${number}`
    const { id, color } = SUITS[suit];

    let html = `<rect x="0" y="0" width="250" height="350" rx="16" fill="white" stroke="#333" stroke-width="2"/>`;

    html += `<g id="${rank + suit}">`
    if (rank == 0) {
        html += `<text x="12" y="40" font-size="40" fill="${color}">A</text>`;
    } else if (rank == 9) {
        html += `<text x="5" y="40" font-size="40" fill="${color}">10</text>`; // Have to offset x as 10 is two characters
    } else {
        html += `<text x="16" y="40" font-size="40" fill="${color}">${rank + 1}</text>`;
    }

    html += `<use href="#${id}" x="13" y="46" width="26" height="26" fill="${color}"/>`;
    html += `</g>`
    html += `<use href="#${rank + suit}" style="transform-box: fill-box; transform-origin: center; transform: translate(200px, 275px) rotate(180deg);"/>`

    if (rank < 10) {
        const layout = PIPS[rank + 1] ?? [];
        for (const [px, py] of layout) {
            const x = 30 + px * 190, y = 40 + py * 270;
            const flip = py > 0.5 ? `transform="rotate(180 ${x} ${y})"` : "";
            html += `<use href="#${id}" x="${x - 24}" y="${y - 24}" width="48" height="48" fill="${color}" ${flip}/>`;
        }
    }
    svg.innerHTML = html;
    return svg;
}

function add_redo_svg() {
    // Add cycle/redo symbol
    const redosvg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
    redosvg.setAttribute("viewBox", '0 0 100 100')
    redosvg.innerHTML = `<use href="#redo" x="25" y="25" height="50" width="50" opacity="0.7" />`
    deck.replaceChildren(redosvg)
}

deck.addEventListener('click', () => {
    if (!dealt) {
        console.log('Deck: ')
        console.log([...deckpile])
        dealTableaus()
        console.log('Deck: ')
        console.log([...deckpile])
        console.log([...tableaus])
        document.documentElement.style.setProperty('--vt-duration', '0.3s')
        for (let i = 0; i < 7; i++) {
            for (let j = 0; j < i; j++) {
                tableaudivs[i].append(makeCard(-1))
            }
            const lastCard = tableaus[i][i]
            tableaudivs[i].append(makeDraggableCard(lastCard, i))
        }
        animateDeal()
        dealt = true
        startTimer()
    } else {
        if (deckpile.length == 0) {
            // Recycle deck
            if (stockpile.length == 0) return // Nothing to recycle
            deckpile = stockpile.toReversed()
            stockpile.length = 0
            deck.replaceChildren(makeCard(-1))
            flipped.replaceChildren()
            moves.push('R')
            updateMoveCount()
            console.log('Moves: ', [...moves])
            return
        }

        console.log('dealing new card')
        const newCard = deckpile.pop()
        console.log(newCard)
        stockpile.push(newCard)
        if (flipped.children.length >= MAX_WASTE_CARDS) flipped.firstElementChild.remove()
        // Make previous card undraggable
        flipped.lastElementChild?.setAttribute('draggable', false)
        flipped.append(makeDraggableCard(newCard, 7)) // 7th pile is stockpile

        if (deckpile.length == 0) {
            add_redo_svg()
        }
    }

    moves.push('7')
    updateMoveCount()
    console.log('Moves: ', [...moves])
})

async function animateDeal() {
    // Cards in the order they're dealt: row i, then each column j >= i
    const cards = []
    for (let i = 0; i < 7; i++)
        for (let j = i; j < 7; j++)
            cards.push(tableaudivs[j].children[i])

    // Measure everything first, then animate
    const from = deck.getBoundingClientRect()
    const rects = cards.map(el => el.getBoundingClientRect())

    const finished = cards.map((el, i) => {
        el.style.position = 'relative'
        el.style.zIndex = 100 + i            // later cards fly on top
        const dx = from.left - rects[i].left
        const dy = from.top - rects[i].top
        const anim = el.animate(
            [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
            { duration: 350, delay: i * 60, easing: 'ease-out', fill: 'backwards' }
        )
        return anim.finished.then(() => {
            el.style.zIndex = ''
            el.style.position = ''
        })
    })
    await Promise.all(finished)
}

function makeDraggableCard(card, pile) {
    const wrapper = document.createElement('div')
    const svg = makeCard(card)
    wrapper.append(svg)
    wrapper.setAttribute('draggable', true)
    wrapper.classList.add('card')
    wrapper.id = `${card}-wrapper`
    wrapper.dataset.pile = pile
    wrapper.style.viewTransitionName = `card-${card}`
    wrapper.addEventListener('dragstart', (e) => {
        e.stopPropagation();
        console.log('dragging')
        e.dataTransfer.setData('text/plain', `${e.target.id} ${e.target.dataset.pile}`); // Also passing which pile it was sent from
        console.log(e.target)
        console.log(e.currentTarget)
        wrapper.style.opacity = '0.99';
    });
    wrapper.addEventListener('dragend', () => {
        wrapper.style.opacity = '1';
    });
    wrapper.addEventListener('click', () => {
        const card = Number(wrapper.id.split('-')[0])
        const col = wrapper.dataset.pile
        if (col == 7) {
            // If from waste make sure its latest card
            if (stockpile.at(-1) != card) return
        }
        console.log('clicked')
        let state = getState()
        console.log('Got state: ')
        console.log(state)
        console.log('card no in click listener, ', card)
        let stack = [card]
        const dst = moveForCard(card, col, state, wrapper.lastElementChild.classList.contains('card'))
        let transition;
        if (dst != -1) {
            console.log('possible to move to ', dst)
            document.documentElement.style.setProperty('--vt-duration', '0.6s')
            wrapper.dataset.pile = dst
            let ind;
            if (col < 7) { // Tableau
                for (ind = 0; ind < tableaus[col].length; ind++) {
                    if (tableaus[col][ind] == card) break
                }
                stack = tableaus[col].splice(ind)
                console.log('ind: ', ind)
                console.log(Boolean(ind))
                console.log(state['tableau'][col][ind - 1] == -1)
                console.log('stack: ', stack)
            }

            if (dst > 7) { // Foundation
                for (const foundation of foundations) {
                    if (foundation.id == suit_order[dst - 8]) {
                        foundation_cards[foundation.id]++
                        document.startViewTransition(() => {
                            foundation.replaceChildren(wrapper)

                            if (col < 7) { // from tableau
                                if (ind != 0 && state['tableau'][col][ind - 1] == -1) { // Reveal new card
                                    console.log('last element at starting column: ', tableaudivs[col].lastElementChild)
                                    tableaudivs[col].lastElementChild.remove()
                                    tableaudivs[col].append(makeDraggableCard(tableaus[col].at(-1), col))
                                }
                            }
                        })
                    }
                }
            } else { // Tableau
                let lastelem;
                if (tableaudivs[dst].children.length == 0) {
                    lastelem = tableaudivs[dst]
                } else {
                    lastelem = tableaudivs[dst].lastElementChild
                    while (lastelem.lastElementChild?.classList.contains('card')) {
                        lastelem = lastelem.lastElementChild
                    }
                }
                console.log('moving to tableau')
                console.log('last card: ', lastelem)
                document.startViewTransition(() => {
                    lastelem.append(wrapper)

                    if (col < 7) { // from tableau
                        if (ind != 0 && state['tableau'][col][ind - 1] == -1) { // Reveal new card
                            console.log('last element at starting column: ', tableaudivs[col].lastElementChild)
                            tableaudivs[col].lastElementChild.remove()
                            tableaudivs[col].append(makeDraggableCard(tableaus[col].at(-1), col))
                        }
                    }
                })
            }

            if (col == 7) { // Waste
                stockpile.pop()
                prependToWaste()
            } else if (col > 7) { // Foundation
                const suit = suit_order[Math.floor(card / 13)]
                foundation_cards[suit]--
                for (const foundation of foundations) {
                    if (foundation.id == suit) {
                        if (card % 13 == 0) { // Ace
                            foundation.replaceChildren(suitIcon(foundation.id))
                        } else {
                            foundation.replaceChildren(makeDraggableCard(card - 1, Math.floor(card / 13) + 8))
                        }
                    }
                }
            }

            if (dst < 7) {
                tableaus[dst] = tableaus[dst].concat(stack)
            }

            console.log('stockpile: ')
            console.log(stockpile)
            console.log('tableaus: ')
            console.log(tableaus)
            console.log('foundations: ')
            console.log(foundation_cards)
        }
    })

    return wrapper
}

function suitIcon(foundation_id) {
    // Adding dimmed svg of suit
    const dimmed_svg = document.createElementNS("http://www.w3.org/2000/svg", 'svg')
    dimmed_svg.setAttribute('viewBox', '0 0 100 100')
    dimmed_svg.innerHTML = `<use href="#${foundation_id.slice(0, -1)}" height="50" width="50" x="25" y="35" opacity="0.5"/>`
    return dimmed_svg
}

function prependToWaste() {
    if (stockpile.length >= MAX_WASTE_CARDS) {
        const newCard = makeDraggableCard(stockpile.at(-MAX_WASTE_CARDS), 7)
        newCard.setAttribute('draggable', false)
        flipped.prepend(newCard)
    }
}

for (const foundation of foundations) {
    foundation.append(suitIcon(foundation.id))

    foundation.addEventListener('dragover', (e) => { e.preventDefault() })
    foundation.addEventListener('drop', (e) => {
        e.preventDefault()
        const [id, pile] = e.dataTransfer.getData('text/plain').split(' ')
        console.log(id)
        console.log(pile)
        const wrapper = document.getElementById(id)
        if (wrapper.querySelector('.card')) return // only single cards go to foundations
        // Check if card can be placed here
        const card = id.split("-")[0]
        const suit = suit_order[Math.floor(card / 13)]
        if (suit == foundation.id) {
            console.log('Correct suit')
            const rank = card % 13
            const oldCard = foundation.firstElementChild
            if (!oldCard.id.includes('wrapper')) {
                console.log('No old card')
                if (rank != 0) return // Can only be ace if foundation is empty
            } else {
                const oldRank = oldCard.id.split("-")[0] % 13 // As old card will be in wrapper element
                if (oldRank != rank - 1) return
            }
        } else {
            return
        }

        wrapper.dataset.pile = 8 + suit_order.indexOf(suit) // Piles 8, 9, 10, 11 are the foundation piles
        foundation.replaceChildren(wrapper);

        // Card can be placed here
        // Update arrays
        // Flip latest card in original pile
        foundation_cards[foundation.id]++
        moves.push(`${pile}-${wrapper.dataset.pile}`)
        if (pile != 7) { // From tableau
            tableaus[pile].pop()
            const pilelength = tableaus[pile].length
            if (pilelength != 0) {
                let lastChild = tableaudivs[pile].lastElementChild
                console.log('placing card to foundation from tableau')
                console.log(lastChild)
                if (!lastChild.lastElementChild?.classList.contains('card')) {
                    lastChild.remove()
                    tableaudivs[pile].append(makeDraggableCard(tableaus[pile][pilelength - 1], pile))
                }
            }
        } else { // From stockpile
            stockpile.pop()
            flipped.lastElementChild?.setAttribute('draggable', true)
            prependToWaste() // Prepends cards to waste if needed
        }

        updateMoveCount()
        console.log('Moves: ', [...moves])

        // Check for win
        if (foundation_cards[foundation.id] == 13) {
            let won = true
            for (const suit of suit_order) {
                if (suit == foundation.id) continue
                if (foundation_cards[suit] != 13) {
                    won = false
                    break;
                }
            }
            if (won) {
                stopTimer()
                confetti.addConfetti()
            }
        }

        console.log(foundation_cards)
        console.log(tableaus)
    })
}

// Set tableaudivs as dropzones
for (let i = 0; i < 7; i++) {
    tableaudivs[i].addEventListener('dragover', (e) => { e.preventDefault() })
    tableaudivs[i].addEventListener('drop', (e) => {
        e.preventDefault()
        const [id, pile] = e.dataTransfer.getData('text/plain').split(' ')
        console.log(id)
        console.log(pile)
        console.log('in tableau dropzone')
        // Check if card can be placed here
        const card = id.split("-")[0]
        const rank = card % 13
        if (tableaus[i].length == 0) { // Card has to be king
            if (rank != 12) return
        } else {
            const oldCard = tableaus[i][tableaus[i].length - 1]
            const oldRank = oldCard % 13
            console.log('old card: ', oldCard)
            console.log('old rank: ', oldRank)
            console.log('rank: ', rank)
            if (rank != oldRank - 1) return
            const oldSuit = Math.floor(oldCard / 13)
            const suit = Math.floor(card / 13)
            console.log(oldSuit, suit)
            if (Math.abs(oldSuit - suit) % 2 == 0) return
        }

        console.log('droppable')
        // Wrap this draggable element around the previous'
        const wrapper = document.getElementById(id)
        wrapper.dataset.pile = i
        // Updating data-pile for all potential nested cards
        let nested = wrapper.lastElementChild
        while (nested.classList?.contains('card')) {
            nested.dataset.pile = i
            nested = nested.lastElementChild
        }
        if (tableaus[i].length == 0) {
            tableaudivs[i].append(wrapper)
        } else {
            let lastChild = tableaudivs[i].lastElementChild
            while (lastChild.lastElementChild?.classList.contains('card')) {
                lastChild = lastChild.lastElementChild
            }
            lastChild.append(wrapper)
        }

        // Card can be placed here so update arrays and previous pile
        moves.push(`${pile}-${i}`)
        if (pile < 7) { // From other tableau
            let lastcard;
            for (lastcard = tableaus[pile].length - 1; lastcard >= 0; lastcard--) { // Finding out how many cards are being dragged from other tableau
                if (tableaus[pile][lastcard] == card) break
            }
            // Make note of which card was moved for move history for undo button
            moves[moves.length - 1] = `${pile}-${i};${tableaus[pile][lastcard]}`
            console.log('tableau before: ')
            console.log([...tableaus[pile]])
            console.log('Card found in source pile at index: ', lastcard)
            tableaus[i].push(...tableaus[pile].splice(lastcard))
            console.log('tableau after: ')
            console.log([...tableaus[pile]])

            if (tableaus[pile].length != 0) {
                let lastchild = tableaudivs[pile].lastElementChild
                if (!lastchild.lastElementChild?.classList.contains('card')) {
                    lastchild.remove()
                    tableaudivs[pile].append(makeDraggableCard(tableaus[pile][tableaus[pile].length - 1], pile))
                }
            }

        } else if (pile == 7) {
            // From stockpile
            tableaus[i].push(stockpile.pop())
            flipped.lastElementChild?.setAttribute('draggable', true)
            prependToWaste() // Prepends cards to waste if needed
        } else { // From foundations
            const suit = suit_order[pile - 8]
            const cardno = ((pile - 8) * 13) + foundation_cards[suit] - 1
            removeFromFoundation(suit, cardno, pile)
            tableaus[i].push(cardno)
        }

        updateMoveCount()
        console.log('Moves: ', [...moves])
        console.log('Tableau states:')
        console.log([...tableaus])
    })
}
