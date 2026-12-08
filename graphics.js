// Builds the SVG / image content of cards and pile icons.
// Nothing in here touches the game state or attaches event listeners.
import { SUIT_ORDER, getRank, getSuitIndex } from './cards.js'

const FACE_CARD_NAMES = { 10: 'J', 11: 'Q', 12: 'K' } // Ranks 10-12 use the image assets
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

function createSvg(viewBox, innerHTML) {
    const svg = document.createElementNS(SVG_NS, 'svg')
    svg.setAttribute('viewBox', viewBox)
    svg.innerHTML = innerHTML
    return svg
}

export function createCardBackSvg() {
    return createSvg('0 0 250 350', `
        <rect x="0" y="0" width="250" height="350" rx="16" fill="white" stroke="#333" stroke-width="2"/>
        <rect x="8" y="8" width="234" height="334" rx="16" fill="url(#cardback)"/>`)
}

export function createRedoIcon() {
    return createSvg('0 0 100 100', '<use href="#redo" x="25" y="25" height="50" width="50" opacity="0.7" />')
}

// Dimmed suit symbol shown on an empty foundation
export function createSuitIcon(suit) {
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

export function createCardFace(card) {
    return getRank(card) >= 10 ? createFaceCardImage(card) : createPipCardSvg(card)
}
