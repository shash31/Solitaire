import {
    SUIT_ORDER, CARDS_PER_SUIT, TABLEAU_COUNT, WASTE_PILE, FIRST_FOUNDATION_PILE,
    getSuitIndex, isTableauPile, isFoundationPile, getFoundationTopCard,
    canPlaceOnTableau, canPlaceOnFoundation,
} from './cards.js'
import { hint, moveForCard, solution, solvable } from './solver.js'
import { JSConfetti } from './confetti.js'
import {
    gameEl, stockEl, pileEls,
    renderBoard, renderTime, updateBoard, animateDeal, animateDraw,
    clearHighlights, highlightStock, highlightPile,
} from './render.js'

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
const HINT_DURATION_MS = 3000
const HINT_DESTINATION_DELAY_MS = 250
const MOVE_TRANSITION_DURATION = '0.6s'
const AUTOFINISH_TRANSITION_DURATION = '0.15s'
const AUTOFINISH_TRANSITION_EASING = 'ease-in'
const AUTOFINISH_DRAW_DELAY_MS = 40
const DRAW_MOVE = String(WASTE_PILE)
const RECYCLE_MOVE = 'R'

// ---------------------------------------------------------------------------
// DOM references (the board itself is in render.js)
// ---------------------------------------------------------------------------

const newGameBtn = document.getElementById('newgame')
const undoBtn = document.getElementById('undo')
const hintBtn = document.getElementById('hint')
const autofinishBtn = document.getElementById('autofinish')
const solveBtn = document.getElementById('solver')

const confetti = new JSConfetti()

// Attaching event listeners
newGameBtn.addEventListener('click', newGame)
undoBtn.addEventListener('click', undo)
stockEl.addEventListener('click', () => handleStockClick()) // Not passed directly: the click event would count as autosolve
pileEls.forEach((pile) => { pile.addEventListener('dragover', (e) => { e.preventDefault() }) })
pileEls.forEach((pile, ind) => { pile.addEventListener('drop', handleCardDrop) })
// The cards are created again on every render, so clicks and drags are caught once on the board
gameEl.addEventListener('click', handleCardClick)
gameEl.addEventListener('dragstart', handleCardDragStart)
hintBtn.addEventListener('click', showHint)
autofinishBtn.addEventListener('click', autofinish)
solveBtn.addEventListener('click', solve)

newGame()

function initialState() {
    stopTimer()
    stock = Array.from({ length: 52 }, (_, i) => i); // Should be named stock
    shuffle()
    console.log('Initial stock:')
    console.log([...stock])
    waste = []
    foundationCounts = SUIT_ORDER.map(() => 0) // Cards on each foundation, indexed like SUIT_ORDER
    tableau = Array.from({ length: 7 }, (_) => []) // Tracking tableau stacks
    faceDownCounts = Array(7).fill(0)
    isDealt = false
    moveCount = 0
    history = []
    elapsedSeconds = 0;
    isWon = false
    isBusy = false // true when animation is running
}

function alwaysSolvable() {
    // Making sure shuffle is always solvable
    dealTableau()
    solution.length = 0
    while (!solvable(getState(false))) {
        initialState()
        dealTableau()
        solution.length = 0
    }
    undoTableauDeal()
    moveCount--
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
        if (getFaceUpIndex(sourcePile, card) === -1) return false
        multipleCards = tableau[sourcePile].at(-1) !== card
    }

    if (isFoundationPile(destPile)) {
        const isRightFoundation = destPile == FIRST_FOUNDATION_PILE + getSuitIndex(card)
        return !multipleCards && isRightFoundation && canPlaceOnFoundation(card, foundationCounts)
    }

    return canPlaceOnTableau(card, tableau[destPile].at(-1))
}

// Returns true if the move was made
function handleMove(card, sourcePile, destPile) {
    if (canMoveCard(card, sourcePile, destPile)) {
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
        return true
    }
    return false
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
function getState(forHint = true) {
    let state = {
        waste: waste.at(-1),
        tableau: tableau.map((column, columnIndex) =>
            column.map((card, index) => (index < faceDownCounts[columnIndex] ? -1 : card))
        ),
        foundation: [...foundationCounts],
    }
    if (!forHint) { // For solution, we send it with entire stock and waste (order doesn't matter much) and moves for the solution
        state['waste'] = stock.concat(waste)
        state['tableau'] = tableau.map(col => col.slice())
        state['faceDownCounts'] = faceDownCounts.slice()
        state['moves'] = []
        console.log(state)
    }

    return state
}

// ---------------------------------------------------------------------------
// Game rules and state changes (no DOM in this section)
// ---------------------------------------------------------------------------

function getTopCard(pile) {
    if (isTableauPile(pile)) return tableau[pile].at(-1)
    if (pile === WASTE_PILE) return waste.at(-1)
    return getFoundationTopCard(foundationCounts, pile - FIRST_FOUNDATION_PILE)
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
        renderTime(elapsedSeconds)
    }, 1000)
}

function stopTimer() {
    clearInterval(timerIntervalId)
    timerIntervalId = null
}

// ---------------------------------------------------------------------------
// Rendering (the drawing itself is in render.js)
// ---------------------------------------------------------------------------

// Everything render.js needs to draw the current game.
// updateBoard calls this when it updates the DOM, so a view transition always ends up showing the latest game.
function getView() {
    return {
        stock, waste, tableau, faceDownCounts, foundationCounts,
        moveCount, elapsedSeconds,
        showAutoFinish: canAutoFinish() && !isBusy,
    }
}

function redraw() {
    renderBoard(getView())
}

// The deal. Cards can't be moved until the last one has landed.
async function dealWithAnimation() {
    isBusy = true
    await animateDeal(getView())
    isBusy = false
}

// ---------------------------------------------------------------------------
// Event listeners
// ---------------------------------------------------------------------------

function newGame() {
    if (isBusy) return
    initialState()
    alwaysSolvable()
    redraw()
}

function undo() {
    if (history.length == 0 || isBusy || isWon) return

    // console.log('BEFORE UNDO')
    // printState()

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

    // console.log('AFTER UNDO')
    // printState()

    updateBoard(getView, { animate: true, duration: MOVE_TRANSITION_DURATION })
}

async function handleStockClick(autosolve = false) {
    if (isBusy && !autosolve) return
    // console.log('clicked stock')
    if (!isDealt) {
        dealTableau()
        await dealWithAnimation()
        startTimer()
        printState()
    } else {
        drawFromStock()
        redraw()
        if (waste.length != 0) await animateDraw(waste.at(-1)) // In case move was a recycle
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
    redraw() // Render board for card drops instead of animation
}

// Listens on #game for every card. closest() finds the innermost card, which matters because
// the face-up cards of a column are nested inside each other.
function handleCardDragStart(e) {
    const cardEl = e.target.closest('.card')
    if (!cardEl) return
    if (isBusy) return
    console.log('dragging')
    console.log(cardEl)
    e.dataTransfer.setData('text/plain', cardEl.id)
}

function handleCardClick(e) {
    const cardEl = e.target.closest('.card')
    if (!cardEl) return
    if (isBusy) return
    const card = Number(cardEl.dataset.card)
    const cardSrcPile = Number(cardEl.dataset.pile)
    const multiple = card != getTopCard(cardSrcPile)
    const possibleMove = moveForCard(card, cardSrcPile, getState(), multiple)

    if (possibleMove != -1) {
        handleMove(card, cardSrcPile, possibleMove)
        updateBoard(getView, { animate: true, duration: MOVE_TRANSITION_DURATION })
    }
}

async function autofinish() {
    isBusy = true
    while (!isWon) {
        const fmove = findFoundationMove()
        if (fmove == null) {
            drawFromStock()
            redraw()
            if (waste.length != 0) await animateDraw(waste.at(-1)) // In case move was a recycle
        } else {
            const { card, sourcePile, destPile } = fmove
            handleMove(card, sourcePile, destPile)
            await updateBoard(getView, {
                animate: true,
                duration: AUTOFINISH_TRANSITION_DURATION,
                easing: AUTOFINISH_TRANSITION_EASING,
            })
        }
    }
}

let stop = false

async function solve() {
    if (isBusy) return
    stop = false
    if (!isDealt) { // Deal on screen first, so the board always shows the state the solver is given
        dealTableau()
        await dealWithAnimation() // Leaves isBusy false again
        startTimer()
    }
    isBusy = true
    solution.length = 0
    const isSolvable = solvable(getState(false))
    console.log('Solvable: ', isSolvable)
    console.log('Solution: ', solution)

    for (const move of isSolvable ? solution : []) {
        if (stop) break
        const { sourcePile, destPile, card } = parseMove(move)
        if (sourcePile == WASTE_PILE) {
            // Turn over the stock until the card is on top of the waste (the solver treats the whole stock as reachable)
            let drawsLeft = stock.length + waste.length + 1
            while (waste.at(-1) != card && drawsLeft-- > 0) {
                await handleStockClick(true)
            }
        }
        if (!handleMove(card, sourcePile, destPile)) {
            console.log('Solver move was rejected, stopping: ', move)
            redraw() // Show the real state
            break
        }
        await updateBoard(getView, {
            animate: true,
            duration: AUTOFINISH_TRANSITION_DURATION,
            easing: AUTOFINISH_TRANSITION_EASING
        })
    }
    isBusy = false
    redraw() // Brings the Solve / Auto complete buttons back, and the board up to date whatever way the loop ended
}

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') stop = true
});

// ---------------------------------------------------------------------------
// Hints
// ---------------------------------------------------------------------------

function clearHints() {
    hintTimeoutIds.forEach(clearTimeout)
    hintTimeoutIds = []
    clearHighlights()
}

function showHint() {
    clearHints()
    const [move] = hint(getState())
    if (move === DRAW_MOVE) {
        highlightStock()
    } else {
        const { sourcePile, destPile, card } = parseMove(move)
        highlightPile(sourcePile, card)
        hintTimeoutIds.push(setTimeout(() => highlightPile(destPile), HINT_DESTINATION_DELAY_MS))
    }
    hintTimeoutIds.push(setTimeout(clearHints, HINT_DURATION_MS))
}
