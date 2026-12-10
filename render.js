// Everything that draws the board. These functions only read the game they are given and never change it.
//
// The game is passed in as a "view": {
//     stock, waste, tableau, faceDownCounts, foundationCounts,   (the piles)
//     moveCount, elapsedSeconds, showAutoFinish,                 (the status bar and the Auto complete button)
// }
// Clicks and drags on cards are not handled here: script.js listens on #game for them.
import {
    SUIT_ORDER, TABLEAU_COUNT, WASTE_PILE, FIRST_FOUNDATION_PILE,
    getFoundationTopCard, isTableauPile, isFoundationPile,
} from './cards.js'
import { createCardBackSvg, createRedoIcon, createSuitIcon, createCardFace } from './graphics.js'

const MAX_VISIBLE_WASTE_CARDS = 6
const DRAW_ANIMATION_DURATION_MS = 300
const DEFAULT_TRANSITION_DURATION = '0.6s'
const DEFAULT_TRANSITION_EASING = 'ease'

// ---------------------------------------------------------------------------
// DOM references (gameEl, stockEl and pileEls are exported so script.js can attach events)
// ---------------------------------------------------------------------------

export const gameEl = document.getElementById('game')
export const stockEl = document.getElementById('stock')
const wasteEl = document.getElementById('waste')
const tableauEls = [...document.getElementsByClassName('tableau')]
const foundationEls = SUIT_ORDER.map(suit => document.getElementById(suit))
// Indexed by pile number: 0-6 tableau, 7 waste, 8-11 foundations
export const pileEls = [...tableauEls, wasteEl, ...foundationEls]

const timeEl = document.getElementById('time-placeholder')
const moveCountEl = document.getElementById('movecount')
const autofinishBtn = document.getElementById('autofinish')
const solveBtn = document.getElementById('solver')
const helpBtn = document.getElementById('help')

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function createCardElement(card, pile, isDraggable) {
    const wrapper = document.createElement('div')
    wrapper.append(createCardFace(card))
    wrapper.classList.add('card')
    wrapper.id = `${card}-wrapper`
    wrapper.dataset.card = card
    wrapper.dataset.pile = pile
    wrapper.style.viewTransitionName = `card-${card}`
    wrapper.setAttribute('draggable', isDraggable)
    return wrapper
}

function renderStock(view) {
    const isStockEmpty = view.stock.length === 0
    stockEl.replaceChildren(isStockEmpty ? createRedoIcon() : createCardBackSvg())
}

// Only the last few waste cards are shown, fanned out. Only the top one can be picked up.
function renderWaste(view) {
    const visibleCards = view.waste.slice(-MAX_VISIBLE_WASTE_CARDS)
    const cardEls = visibleCards.map((card, index) =>
        createCardElement(card, WASTE_PILE, index === visibleCards.length - 1)
    )
    wasteEl.replaceChildren(...cardEls)
}

function renderFoundations(view) {
    SUIT_ORDER.forEach((suit, suitIndex) => {
        const pile = FIRST_FOUNDATION_PILE + suitIndex
        const topCard = getFoundationTopCard(view.foundationCounts, suitIndex)
        const contents = topCard === undefined ? createSuitIcon(suit) : createCardElement(topCard, pile, true)
        foundationEls[suitIndex].replaceChildren(contents)
    })
}

// Face-down cards are plain card backs. Each face-up card is nested inside the one above it.
function renderTableauColumn(view, column) {
    const faceDownBacks = Array.from({ length: view.faceDownCounts[column] }, createCardBackSvg)
    tableauEls[column].replaceChildren(...faceDownBacks)

    let parentEl = tableauEls[column]
    for (const card of view.tableau[column].slice(view.faceDownCounts[column])) {
        const cardEl = createCardElement(card, column, true)
        parentEl.append(cardEl)
        parentEl = cardEl
    }
}

export function renderTime(seconds) {
    const mins = String(Math.floor(seconds / 60)).padStart(2, '0')
    const secs = String(seconds % 60).padStart(2, '0')
    timeEl.textContent = `${mins}:${secs}`
}

// Timer, move counter and the Auto complete button
function renderStatus(view) {
    renderTime(view.elapsedSeconds)
    moveCountEl.textContent = `Moves: ${view.moveCount}`

    autofinishBtn.classList.toggle('hidden', !view.showAutoFinish)
    solveBtn.classList.toggle('hidden', view.showAutoFinish)
}

export function renderBoard(view) {
    renderStock(view)
    renderWaste(view)
    renderFoundations(view)
    renderStatus(view)
    for (let column = 0; column < TABLEAU_COUNT; column++) renderTableauColumn(view, column)
}

// A card's group in a view transition is painted in the order the browser captured it: cards that are only in the
// new state (entering) end up on top of everything, and the rest keep their old order. That puts entering waste
// cards over the rest of the waste and lets cards that slide across the tableau go under other columns. So the
// z-index of each group is set per transition: moving cards on top, then still cards, then entering cards.
// (The page background is the "root" group with no z-index, so entering cards stay above it.)
const Z_ENTERING = 0
const Z_STILL = 1
const Z_MOVING = 2
const stackingSheet = new CSSStyleSheet()
document.adoptedStyleSheets = [...document.adoptedStyleSheets, stackingSheet]

function getCardPositions() {
    const positions = new Map()
    for (const cardEl of document.querySelectorAll('.card')) {
        const { left, top } = cardEl.getBoundingClientRect()
        positions.set(cardEl.dataset.card, { left, top })
    }
    return positions
}

// oldPositions is getCardPositions() from before the board was redrawn. Call this once the new board is drawn.
// The rules stay in the sheet after the transition, which is fine: they are replaced at the next one.
function stackCards(oldPositions) {
    const rules = []
    for (const [card, { left, top }] of getCardPositions()) {
        const old = oldPositions.get(card)
        const hasMoved = old && (Math.abs(old.left - left) > 1 || Math.abs(old.top - top) > 1)
        const zIndex = !old ? Z_ENTERING : hasMoved ? Z_MOVING : Z_STILL
        rules.push(`::view-transition-group(card-${card}) { z-index: ${zIndex}; }`)
    }
    stackingSheet.replaceSync(rules.join('\n'))
}

// Redraws the board, optionally sliding the cards to their new places with a view transition.
// getView is a function returning the view. It is called when the DOM is actually updated, which with a view
// transition is a moment after this function is called, so the board always shows the latest game.
export async function updateBoard(getView, {
    animate = false,
    duration = DEFAULT_TRANSITION_DURATION,
    easing = DEFAULT_TRANSITION_EASING,
} = {}) {
    if (!animate || !document.startViewTransition) {
        renderBoard(getView())
        return
    }
    // style.css reads these for the sliding animation of every card (::view-transition-group)
    document.documentElement.style.setProperty('--vt-duration', duration)
    document.documentElement.style.setProperty('--vt-easing', easing)
    const oldPositions = getCardPositions()
    const transition = document.startViewTransition(() => {
        renderBoard(getView())
        stackCards(oldPositions)
    })
    try {
        await transition.finished
    } catch {
        // A skipped or interrupted transition still runs renderBoard, so there is nothing to recover
    }
}

// ---------------------------------------------------------------------------
// Animations
// ---------------------------------------------------------------------------

// The deal: every tableau card flies in from the stock, one after the other. Resolves when the last card lands.
export async function animateDeal(view) {
    renderStatus(view) // The move counter doesn't wait for the animation
    // Cards in the order they're dealt: row by row, then each column from that row onwards
    for (let column = 0; column < TABLEAU_COUNT; column++) renderTableauColumn(view, column)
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
}

// Slides a card that is already in the waste over from the stock
export async function animateDraw(card) {
    const wasteCard = document.getElementById(`${card}-wrapper`)
    const stockRect = stockEl.getBoundingClientRect()
    const targetRect = wasteCard.getBoundingClientRect()

    wasteCard.style.position = 'relative'
    wasteCard.style.zIndex = 100
    const dx = stockRect.left - targetRect.left
    const dy = stockRect.top - targetRect.top

    const animation = wasteCard.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
        { duration: DRAW_ANIMATION_DURATION_MS, fill: 'backwards' }
        // { duration: 1000, fill: 'backwards' }
    )

    animation.finished.then(() => {
        wasteCard.style.zIndex = ''
        wasteCard.style.position = ''
    })

    await animation.finished
}

// ---------------------------------------------------------------------------
// Hint highlighting (script.js decides what to highlight and for how long)
// ---------------------------------------------------------------------------

export function clearHighlights() {
    document.querySelectorAll('.hint').forEach(el => el.classList.remove('hint'))
}

export function highlightStock() {
    stockEl.classList.add('hint')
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
export function highlightPile(pile, card) {
    let targetEl
    if (isFoundationPile(pile)) {
        targetEl = pileEls[pile]
    } else if (card !== undefined && isTableauPile(pile)) {
        targetEl = document.getElementById(`${card}-wrapper`)
    }
    targetEl ??= getLastCardEl(pileEls[pile])
    targetEl.classList.add('hint')
}

