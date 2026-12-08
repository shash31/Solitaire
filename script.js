import {
    SUIT_ORDER, CARDS_PER_SUIT, KING_RANK, TABLEAU_COUNT, WASTE_PILE, FIRST_FOUNDATION_PILE,
    getRank, getSuitIndex, canPlaceOnTableau, canPlaceOnFoundation,
} from './cards.js'
import { hint, moveForCard, solvable } from './solver.js'
import { JSConfetti } from './confetti.js'

// Game state variables
let stock
let waste
let foundationCounts = { clubs: 0, hearts: 0, spades: 0, diamonds: 0 } // Tracking latest foundation card
let tableau = Array.from({ length: 7 }, (_) => []) // Tracking tableau stacks
let faceDownCounts
let moveCount
let history = [] // Moves can be represented as strings as two integers with - in middle representing the move from pile to pile
let isDealt
let isWon
let isBusy
let elapsedSeconds
let timerIntervalId = null
let hintTimeoutIds = []

// For debugging
function printState() {
    console.log('PRINTING CURRENT STATE FOR DEBUGGING')
    console.log('Stock:')
    console.log(structuredClone(stock))
    console.log()
    console.log('Waste: ')
    console.log(structuredClone(waste))
    console.log()
    console.log('Foundation counts: ')
    console.log(structuredClone(foundationCounts))
    console.log()
    console.log('Tableau: ')
    console.log(structuredClone(tableau))
    console.log()
    console.log('Face down counts: ')
    console.log(structuredClone(faceDownCounts))
    console.log()
    console.log('Move history: ')
    console.log(structuredClone(history))
    console.log()
    console.log('Move count: ', structuredClone(moveCount))
    console.log('Dealt: ' + isDealt + '; Won: ' + isWon + '; Busy: ' + isBusy)
    console.log()
}

// Constants
const MAX_VISIBLE_WASTE_CARDS = 6
const FACE_CARD_NAMES = { 10: 'J', 11: 'Q', 12: 'K' } // Ranks 10-12 use the image assets
const HINT_DURATION_MS = 3000
const HINT_DESTINATION_DELAY_MS = 250
const MOVE_TRANSITION_DURATION = '0.6s'
const DRAW_ANIMATION_DURATION_MS = 300
const AUTOFINISH_TRANSITION_DURATION = '0.25s'
const AUTOFINISH_DRAW_DELAY_MS = 40
const DRAW_MOVE = String(WASTE_PILE)
const RECYCLE_MOVE = 'R'
const SUIT_STYLES = {
    hearts: { id: "heart", color: "#ea3323" },
    diamonds: { id: "diamond", color: "#ea3323" },
    spades: { id: "spade", color: "#222" },
    clubs: { id: "club", color: "#222" },
};
const SVG_NS = 'http://www.w3.org/2000/svg'
// Pip layouts as [x, y] in a 0-1 grid inside the pip area; the lower half is flipped automatically
const PIP_LAYOUTS = {
    1: [[.5, .5]],
    2: [[.5, .15], [.5, .85]],
    3: [[.5, .15], [.5, .5], [.5, .85]],
    4: [[.25, .15], [.75, .15], [.25, .85], [.75, .85]],
    5: [[.25, .15], [.75, .15], [.5, .5], [.25, .85], [.75, .85]],
    6: [[.25, .15], [.75, .15], [.25, .5], [.75, .5], [.25, .85], [.75, .85]],
    7: [[.25, .15], [.75, .15], [.5, .325], [.25, .5], [.75, .5], [.25, .85], [.75, .85]],
    8: [[.25, .15], [.75, .15], [.5, .325], [.25, .5], [.75, .5], [.5, .725], [.25, .85], [.75, .85]],
    9: [[.25, .15], [.75, .15], [.25, .36], [.75, .36], [.5, .5], [.25, .64], [.75, .64], [.25, .85], [.75, .85]],
    10: [[.25, .15], [.75, .15], [.5, .3], [.25, .38], [.75, .38], [.25, .6], [.75, .6], [.5, .7], [.25, .85], [.75, .85]],
}

// ---------------------------------------------------------------------------
// DOM references
// ---------------------------------------------------------------------------

const stockEl = document.getElementById('stock')
const wasteEl = document.getElementById('waste')
const tableauEls = [...document.getElementsByClassName('tableau')]
const foundationEls = SUIT_ORDER.map(suit => document.getElementById(suit))
// Indexed by pile number: 0-6 tableau, 7 waste, 8-11 foundations
const pileEls = [...tableauEls, wasteEl, ...foundationEls]

const timeEl = document.getElementById('time-placeholder')
const moveCountEl = document.getElementById('movecount')
const bestTimeEl = document.getElementById('besttime')
const newGameBtn = document.getElementById('newgame')
const undoBtn = document.getElementById('undo')
const hintBtn = document.getElementById('hint')
const autofinishBtn = document.getElementById('autofinish')
const helpBtn = document.getElementById('help')

const confetti = new JSConfetti()

// Attaching event listeners
newGameBtn.addEventListener('click', newGame)
undoBtn.addEventListener('click', undo)
stockEl.addEventListener('click', handleStockClick)
pileEls.forEach((pile) => { pile.addEventListener('dragover', (e) => { e.preventDefault() }) })
pileEls.forEach((pile, ind) => { pile.addEventListener('drop', handleCardDrop) })
hintBtn.addEventListener('click', showHint)
autofinishBtn.addEventListener('click', autofinish)

newGame()

function initialState() {
    stopTimer()
    stock = Array.from({ length: 52 }, (_, i) => i); // Should be named stock
    shuffle()
    waste = []
    foundationCounts = SUIT_ORDER.map(() => 0) // Cards on each foundation, indexed like SUIT_ORDER
    tableau = Array.from({ length: 7 }, (_) => []) // Tracking tableau stacks
    faceDownCounts = Array(7).fill(0)
    isDealt = false
    moveCount = 0
    history = []
    elapsedSeconds = 0;
    document.getElementById('time-placeholder').textContent = "00:00";
    isWon = false
    isBusy = false // true when animation is running
}

function shuffle() {
    for (let i = stock.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [stock[i], stock[j]] = [stock[j], stock[i]];
    }
}

function dealTableau() {
    for (let row = 0; row < TABLEAU_COUNT; row++) {
        for (let column = row; column < TABLEAU_COUNT; column++) {
            tableau[column].push(stock.pop())
        }
    }
    faceDownCounts = tableau.map((_, column) => column)
    isDealt = true
    history.push({ move: DRAW_MOVE, revealed: false })
    moveCount++
}

function undoTableauDeal() {
    for (let row = TABLEAU_COUNT - 1; row >= 0; row--) {
        for (let column = TABLEAU_COUNT - 1; column >= row; column--) {
            stock.push(tableau[column].pop())
        }
    }
    faceDownCounts.fill(0)
    isDealt = false
}

function canMoveCard(card, sourcePile, destPile) {
    if (sourcePile === destPile) return false
    if (destPile == WASTE_PILE) return false

    let multipleCards = false
    if (isTableauPile(sourcePile)) {
        multipleCards = tableau[sourcePile].at(-1) !== card
    }

    if (isFoundationPile(destPile)) {
        const isRightFoundation = destPile == FIRST_FOUNDATION_PILE + getSuitIndex(card)
        return !multipleCards && isRightFoundation && canPlaceOnFoundation(card, foundationCounts)
    }

    return canPlaceOnTableau(card, tableau[destPile].at(-1))
}

function handleMove(card, sourcePile, destPile) {
    if (canMoveCard(card, sourcePile, destPile)) {
        console.log('BEFORE')
        printState()
        let revealed = false
        if (isTableauPile(sourcePile)) {
            let ind = tableau[sourcePile].indexOf(card)
            if (ind == faceDownCounts[sourcePile] && ind != 0) { // Reveal new card
                revealed = true
                faceDownCounts[sourcePile]--
            }
            if (isTableauPile(destPile)) {
                tableau[destPile].push(...tableau[sourcePile].splice(ind))
            } else { // Must be foundation pile
                tableau[sourcePile].pop()
                incrementFountain(getSuitIndex(card))
            }
        } else if (sourcePile == WASTE_PILE) {
            waste.pop()
            if (isTableauPile(destPile)) {
                tableau[destPile].push(card)
            } else {
                incrementFountain(getSuitIndex(card))
            }
        } else { // Source pile must be one of the foundations
            foundationCounts[getSuitIndex(card)]--
            tableau[destPile].push(card) // Destination pile can only be a tableau column
        }
        moveCount++
        history.push({ move: formatMove(sourcePile, destPile, card), revealed: revealed })
        console.log('AFTER')
        printState()
    }
}

function incrementFountain(suit) {
    foundationCounts[suit]++
    isWon = isGameWon()
    if (isWon) {
        stopTimer()
        confetti.addConfetti()
    }
}

// Draws a card from the stock to the waste, or moves the whole waste back to the stock if the stock is empty.
// Returns false if there was nothing to do.
function drawFromStock() {
    if (stock.length === 0) {
        if (waste.length === 0) return false
        stock = waste.toReversed()
        waste = []
        history.push({ move: RECYCLE_MOVE, revealed: false })
    } else {
        waste.push(stock.pop())
        history.push({ move: DRAW_MOVE, revealed: false })
    }
    moveCount++
    return true
}

// True once every tableau card is face up (empty columns are fine)
function canAutoFinish() {
    return isDealt && !isWon && faceDownCounts.every(count => count === 0)
}

// The game in the format solver.js expects. Face-down cards are -1.
function getState() {
    return {
        waste: [...waste],
        tableau: tableau.map((column, columnIndex) =>
            column.map((card, index) => (index < faceDownCounts[columnIndex] ? -1 : card))
        ),
        foundation: [...foundationCounts],
    }
}

// ---------------------------------------------------------------------------
// Game rules and state changes (no DOM in this section)
// ---------------------------------------------------------------------------

function isTableauPile(pile) {
    return pile < TABLEAU_COUNT
}

function isFoundationPile(pile) {
    return pile >= FIRST_FOUNDATION_PILE
}

function getFoundationTopCard(pile) {
    const suitIndex = pile - FIRST_FOUNDATION_PILE
    const count = foundationCounts[suitIndex]
    return count === 0 ? undefined : suitIndex * CARDS_PER_SUIT + count - 1
}

function getTopCard(pile) {
    if (isTableauPile(pile)) return tableau[pile].at(-1)
    if (pile === WASTE_PILE) return waste.at(-1)
    return getFoundationTopCard(pile)
}

// Position of a card in a tableau column (-1 if it isn't there or is still face down)
function getFaceUpIndex(column, card) {
    const index = tableau[column].indexOf(card)
    return index >= faceDownCounts[column] ? index : -1
}

// ---------------------------------------------------------------------------
// Move strings
// ---------------------------------------------------------------------------

function formatMove(sourcePile, destPile, card) {
    const isTableauToTableau = isTableauPile(sourcePile) && isTableauPile(destPile)
    return isTableauToTableau ? `${sourcePile}-${destPile};${card}` : `${sourcePile}-${destPile}`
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

function isGameWon() {
    return foundationCounts.every(count => count === CARDS_PER_SUIT)
}

// The next card that can go straight to a foundation, if any: { sourcePile, destPile, card }
function findFoundationMove() {
    const sourcePiles = [WASTE_PILE, ...tableau.keys()]
    for (const sourcePile of sourcePiles) {
        const card = getTopCard(sourcePile)
        if (canPlaceOnFoundation(card, foundationCounts)) {
            return { card, sourcePile, destPile: FIRST_FOUNDATION_PILE + getSuitIndex(card) }
        }
    }
    return null
}

// ---------------------------------------------------------------------------
// Timer and winning
// ---------------------------------------------------------------------------

function startTimer() {
    if (timerIntervalId) return
    timerIntervalId = setInterval(() => {
        elapsedSeconds++
        const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
        const secs = String(elapsedSeconds % 60).padStart(2, '0');
        timeEl.textContent = `${mins}:${secs}`;
    }, 1000)
}

function stopTimer() {
    clearInterval(timerIntervalId)
    timerIntervalId = null
}

// ---------------------------------------------------------------------------
// Card/SVG graphics
// ---------------------------------------------------------------------------

function createSvg(viewBox, innerHTML) {
    const svg = document.createElementNS(SVG_NS, 'svg')
    svg.setAttribute('viewBox', viewBox)
    svg.innerHTML = innerHTML
    return svg
}

function createCardBackSvg() {
    return createSvg('0 0 250 350', `
        <rect x="0" y="0" width="250" height="350" rx="16" fill="white" stroke="#333" stroke-width="2"/>
        <rect x="8" y="8" width="234" height="334" rx="16" fill="url(#cardback)"/>`)
}

function createRedoIcon() {
    return createSvg('0 0 100 100', '<use href="#redo" x="25" y="25" height="50" width="50" opacity="0.7" />')
}

// Dimmed suit symbol shown on an empty foundation
function createSuitIcon(suit) {
    return createSvg('0 0 100 100', `<use href="#${SUIT_STYLES[suit]['id']}" height="50" width="50" x="25" y="35" opacity="0.5"/>`)
}

// J, Q and K use image assets
function createFaceCardImage(card) {
    const img = document.createElement('img')
    const faceName = FACE_CARD_NAMES[getRank(card)]
    const suitLetter = SUIT_ORDER[getSuitIndex(card)].charAt(0).toUpperCase()
    img.setAttribute('src', `assets/${faceName}${suitLetter}.svg`)
    img.setAttribute('draggable', false) // The outer draggable wrapper handles dragging
    return img
}

function createRankLabel(rank, color) {
    if (rank === 0) return `<text x="12" y="40" font-size="40" fill="${color}">A</text>`
    if (rank === 9) return `<text x="5" y="40" font-size="40" fill="${color}">10</text>` // x is offset as 10 is two characters
    return `<text x="16" y="40" font-size="40" fill="${color}">${rank + 1}</text>`
}

// Ace to 10 are drawn as an svg with the corner label and the pips
function createPipCardSvg(card) {
    const rank = getRank(card)
    const suit = SUIT_ORDER[getSuitIndex(card)]
    const { id: symbolId, color } = SUIT_STYLES[suit]
    const cornerId = `${rank}${suit}`

    let html = `<rect x="0" y="0" width="250" height="350" rx="16" fill="white" stroke="#333" stroke-width="2"/>`
    html += `<g id="${cornerId}">${createRankLabel(rank, color)}`
    html += `<use href="#${symbolId}" x="13" y="46" width="26" height="26" fill="${color}"/></g>`
    html += `<use href="#${cornerId}" style="transform-box: fill-box; transform-origin: center; transform: translate(200px, 275px) rotate(180deg);"/>`

    for (const [pipX, pipY] of PIP_LAYOUTS[rank + 1]) {
        const x = 30 + pipX * 190
        const y = 40 + pipY * 270
        const flip = pipY > 0.5 ? `transform="rotate(180 ${x} ${y})"` : ''
        html += `<use href="#${symbolId}" x="${x - 24}" y="${y - 24}" width="48" height="48" fill="${color}" ${flip}/>`
    }

    return createSvg('0 0 250 350', html)
}

function createCardFace(card) {
    return getRank(card) >= 10 ? createFaceCardImage(card) : createPipCardSvg(card)
}

function createCardElement(card, pile, isDraggable) {
    const wrapper = document.createElement('div')
    wrapper.append(createCardFace(card))
    wrapper.classList.add('card')
    wrapper.id = `${card}-wrapper`
    wrapper.dataset.card = card
    wrapper.dataset.pile = pile
    wrapper.style.viewTransitionName = `card-${card}`
    wrapper.setAttribute('draggable', isDraggable)
    wrapper.addEventListener('dragstart', handleCardDragStart)
    wrapper.addEventListener('click', handleCardClick)
    return wrapper
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderStock() {
    const isStockEmpty = stock.length === 0
    stockEl.replaceChildren(isStockEmpty ? createRedoIcon() : createCardBackSvg())
}

// Only the last few waste cards are shown, fanned out. Only the top one can be picked up.
function renderWaste() {
    const visibleCards = waste.slice(-MAX_VISIBLE_WASTE_CARDS)
    const cardEls = visibleCards.map((card, index) =>
        createCardElement(card, WASTE_PILE, index === visibleCards.length - 1)
    )
    wasteEl.replaceChildren(...cardEls)
}

function renderFoundations() {
    SUIT_ORDER.forEach((suit, suitIndex) => {
        const pile = FIRST_FOUNDATION_PILE + suitIndex
        const topCard = getFoundationTopCard(pile)
        const contents = topCard === undefined ? createSuitIcon(suit) : createCardElement(topCard, pile, true)
        foundationEls[suitIndex].replaceChildren(contents)
    })
}

// Face-down cards are plain card backs. Each face-up card is nested inside the one above it.
function renderTableauColumn(column) {
    const faceDownBacks = Array.from({ length: faceDownCounts[column] }, createCardBackSvg)
    tableauEls[column].replaceChildren(...faceDownBacks)

    let parentEl = tableauEls[column]
    for (const card of tableau[column].slice(faceDownCounts[column])) {
        const cardEl = createCardElement(card, column, true)
        parentEl.append(cardEl)
        parentEl = cardEl
    }
}

function renderBoard() {
    renderStock()
    renderWaste()
    renderFoundations()
    renderStatus()
    for (let column = 0; column < TABLEAU_COUNT; column++) renderTableauColumn(column)
}

// Redraws the board, optionally sliding the cards to their new places with a view transition.
// Rendering only depends on `game`, so it is safe if a second update starts before the first one finishes.
async function updateBoard({ animate = false, duration = MOVE_TRANSITION_DURATION } = {}) {
    if (!animate || !document.startViewTransition) {
        renderBoard()
        return
    }
    document.documentElement.style.setProperty('--vt-duration', duration)
    const transition = document.startViewTransition(renderBoard)
    try {
        await transition.finished
    } catch {
        // A skipped or interrupted transition still runs renderBoard, so there is nothing to recover
    }
}

// Move counter and the Auto complete button
function renderStatus() {
    moveCountEl.textContent = `Moves: ${moveCount}`

    const showAutoFinish = canAutoFinish() && !isBusy
    autofinishBtn.classList.toggle('hidden', !showAutoFinish)
    helpBtn.classList.toggle('auto', showAutoFinish)
}

// The deal: every tableau card flies in from the stock, one after the other
async function animateDeal() {
    isBusy = true
    // Cards in the order they're dealt: row by row, then each column from that row onwards
    for (let column = 0; column < TABLEAU_COUNT; column++) renderTableauColumn(column)
    const dealtEls = []
    for (let row = 0; row < TABLEAU_COUNT; row++) {
        for (let column = row; column < TABLEAU_COUNT; column++) {
            dealtEls.push(tableauEls[column].children[row])
        }
    }

    // Measure everything first, then animate
    const stockRect = stockEl.getBoundingClientRect()
    const targetRects = dealtEls.map(el => el.getBoundingClientRect())

    const animations = dealtEls.map((el, index) => {
        el.style.position = 'relative'
        el.style.zIndex = 100 - index
        const dx = stockRect.left - targetRects[index].left
        const dy = stockRect.top - targetRects[index].top
        const animation = el.animate(
            [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
            { duration: 500, delay: index * 60, easing: 'ease-out', fill: 'backwards' }
        )
        return animation.finished.then(() => {
            el.style.zIndex = ''
            el.style.position = ''
        })
    })
    await Promise.all(animations)
    isBusy = false
}

async function animateDraw() {
    const wasteCard = document.getElementById(`${waste.at(-1)}-wrapper`)
    const stockRect = stockEl.getBoundingClientRect()
    const targetRect = wasteCard.getBoundingClientRect()

    wasteCard.style.position = 'relative'
    wasteCard.style.zIndex = 100
    const dx = stockRect.left - targetRect.left
    const dy = stockRect.top - targetRect.top

    const animation = wasteCard.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
        { duration: DRAW_ANIMATION_DURATION_MS, fill: 'backwards' }
    )

    animation.finished.then(() => {
        wasteCard.style.zIndex = ''
        wasteCard.style.position = ''
    })

    await animation.finished
}

// ---------------------------------------------------------------------------
// Event listeners
// ---------------------------------------------------------------------------

function newGame() {
    initialState()
    renderBoard()
}

function undo() {
    if (history.length == 0 || isBusy || isWon) return

    console.log('BEFORE UNDO')
    printState()

    const { move: lastmove, revealed: revealed } = history.pop()
    moveCount++

    if (lastmove == DRAW_MOVE) {
        if (history.length == 0) {
            undoTableauDeal()
        } else {
            stock.push(waste.pop())
        }
    } else if (lastmove == RECYCLE_MOVE) {
        waste = stock.toReversed()
        stock = []
    } else {
        const { sourcePile: srcPile, destPile: dstPile, card: card } = parseMove(lastmove)

        if (isFoundationPile(dstPile)) {
            const suit_ind = dstPile - FIRST_FOUNDATION_PILE
            if (srcPile == WASTE_PILE) {
                waste.push(suit_ind * CARDS_PER_SUIT + --foundationCounts[suit_ind])
            } else { // Must be tableau
                tableau[srcPile].push(suit_ind * CARDS_PER_SUIT + --foundationCounts[suit_ind])
            }
        } else { // Dest pile must be tableau
            if (isFoundationPile(srcPile)) {
                foundationCounts[dstPile - FIRST_FOUNDATION_PILE]++
                tableau[dstPile].pop()
            } else if (srcPile == WASTE_PILE) {
                waste.push(tableau[dstPile].pop())
            } else { // Must be tableau
                const ind = tableau[dstPile].indexOf(card)
                tableau[srcPile].push(...tableau[dstPile].splice(ind))
            }
        }

        if (revealed) faceDownCounts[srcPile]++
    }

    console.log('AFTER UNDO')
    printState()

    updateBoard({ animate: true, duration: MOVE_TRANSITION_DURATION })
}

function handleStockClick() {
    if (isBusy) return
    if (!isDealt) {
        dealTableau()
        animateDeal()
        startTimer()
        printState()
    } else {
        drawFromStock()
        renderBoard()
        if (waste.length != 0) animateDraw() // In case move was a recycle
    }
}

function handleCardDrop(e) {
    if (isBusy) return
    e.stopPropagation()
    e.preventDefault()
    console.log('dropping')
    console.log(e.currentTarget)
    const cardId = e.dataTransfer.getData('text/plain')
    const card = Number(cardId.split('-')[0])
    const srcPile = document.getElementById(cardId).dataset.pile
    const dstPile = e.currentTarget.dataset.pile
    console.log(cardId)
    console.log(srcPile)
    console.log(dstPile)

    handleMove(card, srcPile, dstPile)
    renderBoard() // Render board for card drops instead of animation
}

function handleCardDragStart(e) {
    if (isBusy) return
    e.stopPropagation()
    console.log('dragging')
    console.log(e.target)
    e.dataTransfer.setData('text/plain', e.target.id)
}

function handleCardClick(e) {
    if (isBusy) return
    e.stopPropagation()
    console.log('CLICKING')
    console.log(e.currentTarget)
    const card = Number(e.currentTarget.id.split('-')[0])
    const cardSrcPile = Number(e.currentTarget.dataset.pile)
    const possibleMoves = hint(getState())
    console.log('Possible moves: ', possibleMoves)
    for (const move of possibleMoves) {
        if (move == DRAW_MOVE || move == RECYCLE_MOVE) continue

        const { sourcePile: srcPile, destPile: dstPile, card: moveCard } = parseMove(move)
        console.log(srcPile, dstPile, moveCard)
        if (srcPile == cardSrcPile) {
            if (moveCard) {
                if (moveCard == card) {
                    console.log('compatible move: ', move)
                    handleMove(card, srcPile, dstPile)
                    updateBoard({ animate: true, duration: MOVE_TRANSITION_DURATION })
                    return
                }
            } else {
                console.log(getTopCard(cardSrcPile))
                console.log(card)
                if (getTopCard(cardSrcPile) == card) { // Make sure card being clicked is at bottom
                    console.log('compatible move: ', move)
                    handleMove(card, srcPile, dstPile)
                    updateBoard({ animate: true, duration: MOVE_TRANSITION_DURATION })
                    return
                }
            }
        }
    }
}

async function autofinish() {
    isBusy = true
    while (!isWon) {
        const { card, sourcePile, destPile } = findFoundationMove()
        if (card == null && sourcePile == null && destPile == null) {
            handleStockClick()
        } else {
            handleMove(card, sourcePile, destPile)
            await updateBoard({ animate: true, duration: AUTOFINISH_TRANSITION_DURATION })
        }
    }
}

// ---------------------------------------------------------------------------
// Hints
// ---------------------------------------------------------------------------

function clearHints() {
    hintTimeoutIds.forEach(clearTimeout)
    hintTimeoutIds = []
    document.querySelectorAll('.hint').forEach(el => el.classList.remove('hint'))
}

// The element of the card at the bottom of a column's nested stack (or the pile itself if it's empty)
function getLastCardEl(pileEl) {
    let cardEl = pileEl.lastElementChild
    if (!cardEl) return pileEl
    while (cardEl.lastElementChild?.classList.contains('card')) {
        cardEl = cardEl.lastElementChild
    }
    return cardEl
}

// card is optional: highlights that card in the column instead of the last one
function highlightPile(pile, card) {
    let targetEl
    if (isFoundationPile(pile)) {
        targetEl = pileEls[pile]
    } else if (card !== undefined && isTableauPile(pile)) {
        targetEl = document.getElementById(`${card}-wrapper`)
    }
    targetEl ??= getLastCardEl(pileEls[pile])
    targetEl.classList.add('hint')
}

function showHint() {
    clearHints()
    const [move] = hint(getState())
    if (move === DRAW_MOVE) {
        stockEl.classList.add('hint')
    } else {
        const { sourcePile, destPile, card } = parseMove(move)
        highlightPile(sourcePile, card)
        hintTimeoutIds.push(setTimeout(() => highlightPile(destPile), HINT_DESTINATION_DELAY_MS))
    }
    hintTimeoutIds.push(setTimeout(clearHints, HINT_DURATION_MS))
}
