// 0 - 12: Spades, 13-25: Hearts, 26-38: Clubs, 39-51: Diamonds
let deckpile = Array.from({ length: 52 }, (_, i) => i);
const stockpile = []
const foundation_cards = { clubs: 0, hearts: 0, spades: 0, diamonds: 0 } // Tracking latest foundation card
const tableaus = Array.from({ length: 7 }, (_) => []) // Tracking tableau stacks
console.log(deckpile)

function shuffle() {
    for (let i = deckpile.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deckpile[i], deckpile[j]] = [deckpile[j], deckpile[i]];
    }
}

console.log('shuffling')
shuffle()
console.log(deckpile)

function dealTableaus() {
    for (let i = 0; i < 7; i++) {
        for (let j = i; j < 7; j++) {
            tableaus[j].push(deckpile.pop())
        }
    }
}

const SUITS = {
    hearts: { id: "heart", color: "#c0392b" },
    diamonds: { id: "diamond", color: "#c0392b" },
    spades: { id: "spade", color: "#222" },
    clubs: { id: "club", color: "#222" },
};

const faces = ['J', 'Q', 'K']
const suit_order = ['spades', 'hearts', 'clubs', 'diamonds']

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
    10: [[.25, .15], [.75, .15], [.5, .325], [.25, .36], [.75, .36], [.25, .64], [.75, .64], [.5, .725], [.25, .85], [.75, .85]]
};

function makeCard(number) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 250 350");
    // svg.setAttribute('width', 150)
    // svg.setAttribute('height', 35)

    if (number == -1) { // back of card
        svg.innerHTML = `<rect width="250" height="350" rx="16" fill="url(#cardback)" stroke="#333" stroke-width="2"/>`;
        return svg
    }

    svg.id = `${number}`
    const rank = number % 13
    const suit = suit_order[Math.floor(number / 13)]
    const { id, color } = SUITS[suit];

    let html = `<rect width="250" height="350" rx="16" fill="white" stroke="#333" stroke-width="2"/>`;

    html += `<g id="${rank + suit}">`
    if (rank >= 10) {
        html += `<text x="12" y="40" font-size="40" fill="${color}">${faces[rank - 10]}</text>`;
    } else {
        if (rank == 0) {
            html += `<text x="12" y="40" font-size="40" fill="${color}">A</text>`;
        } else if (rank == 9) {
            html += `<text x="5" y="40" font-size="40" fill="${color}">10</text>`;
        } else {
            html += `<text x="16" y="40" font-size="40" fill="${color}">${rank + 1}</text>`;
        }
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

const deck = document.getElementById('deck')
const flipped = document.getElementById('flipped')
const tableaudivs = document.getElementsByClassName('tableau')
const foundations = document.getElementsByClassName('card-container')

deck.append(makeCard(-1))
let dealt = false

deck.addEventListener('click', () => {
    if (!dealt) {
        dealTableaus()
        console.log(tableaus)
        for (let i = 0; i < 7; i++) {
            for (let j = 0; j < i; j++) {
                // Back card SVGs
                const backsvg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
                backsvg.setAttribute("viewBox", "0 0 250 100");

                backsvg.innerHTML = `<rect width="250" height="100" rx="16" fill="url(#cardback)" stroke="#333" stroke-width="2"/>`;
                tableaudivs[i].append(backsvg)
            }
            const lastCard = tableaus[i][i]
            tableaudivs[i].append(makeDraggableCard(lastCard, i))
        }
        dealt = true
    } else {
        if (deckpile.length == 0) {
            // Recycle deck
            deckpile = stockpile.toReversed()
            stockpile.length = 0
            deck.replaceChildren(makeCard(-1))
            flipped.replaceChildren()
            return
        }

        console.log('dealing new card')
        const newCard = deckpile.pop()
        console.log(newCard)
        stockpile.push(newCard)
        if (flipped.children.length > 6) flipped.firstElementChild.remove()
        // Make previous card undraggable
        flipped.lastElementChild?.setAttribute('draggable', false)
        flipped.append(makeDraggableCard(newCard, 7)) // 7th pile is stockpile

        if (deckpile.length == 0) {
            // Add cycle/redo symbol
            const redosvg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
            redosvg.setAttribute("viewBox", '0 0 100 100')
            redosvg.innerHTML = `<use href="#redo" x="25" y="25" height="50" width="50" opacity="0.7" />`
            deck.replaceChildren(redosvg)
        }
    }
})

function makeDraggableCard(card, pile) {
    const wrapper = document.createElement('div')
    const svg = makeCard(card)
    wrapper.append(svg)
    wrapper.setAttribute('draggable', true)
    wrapper.classList.add('card')
    wrapper.id = `${card}-wrapper`
    wrapper.dataset.pile = pile
    wrapper.addEventListener('dragstart', (e) => {
        console.log('dragging')
        e.dataTransfer.setData('text/plain', `${e.target.id} ${e.target.dataset.pile}`); // Also passing which pile it was sent from
        console.log(e.target)
        wrapper.style.opacity = '0.99';
    });
    wrapper.addEventListener('dragend', () => {
        wrapper.style.opacity = '1';
    });

    return wrapper
}

function suitIcon(foundation_id) {
    // Adding dimmed svg of suit
    const dimmed_svg = document.createElementNS("http://www.w3.org/2000/svg", 'svg')
    dimmed_svg.setAttribute('viewBox', '0 0 100 100')
    dimmed_svg.innerHTML = `<use href="#${foundation_id.slice(0, -1)}" height="50" width="50" x="25" y="35" opacity="0.5"/>`
    return dimmed_svg
}

for (const foundation of foundations) {
    foundation.append(suitIcon(foundation.id))

    foundation.addEventListener('dragover', (e) => { e.preventDefault() })
    foundation.addEventListener('drop', (e) => {
        e.preventDefault()
        const [id, pile] = e.dataTransfer.getData('text/plain').split(' ')
        console.log(id)
        console.log(pile)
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

        const wrapper = document.getElementById(id)
        wrapper.dataset.pile = 8 + suit_order.indexOf(suit) // Piles 8, 9, 10, 11 are the foundation piles
        foundation.replaceChildren(wrapper);

        // Card can be placed here
        // Update arrays
        // Flip latest card in original pile
        foundation_cards[foundation.id]++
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
            if (Math.abs(oldSuit - suit) == 2) return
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
        if (pile < 7) { // From other tableau
            let lastcard;
            for (lastcard = tableaus[pile].length - 1; lastcard >= 0; lastcard--) { // Finding out how many cards are being dragged from other tableau
                if (tableaus[pile][lastcard] == card) break
            }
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
        } else { // From foundations
            const suit = suit_order[pile - 8]
            foundation_cards[suit]--
            tableaus[i].push(((pile-8)*13)+foundation_cards[suit])
            if (foundation_cards[suit] != 0) {
                for (const foundation of foundations) {
                    if (foundation.id == suit) {
                        foundation.replaceChildren(makeDraggableCard(card - 1, pile))
                        break;
                    }
                }
            } else {
                for (const foundation of foundations) {
                    if (foundation.id == suit) {
                        foundation.replaceChildren(suitIcon(suit))
                        break;
                    }
                }
            }
        }

        console.log('Tableau states:')
        console.log([...tableaus])
    })
}

