# Classical Chess — Kindle Colorsoft edition

A traditional two-player chess game for touchscreens and E Ink displays. It uses static 2D Staunton-style pieces, tap-to-move controls, a high-contrast board and no movement animations.

## Important: Kindle browser compatibility

This edition is built to work with older browser engines. The chess rules and interface scripts use ES5-compatible JavaScript. The board uses positioned squares and a percentage-based square shape instead of depending on newer CSS Grid or `aspect-ratio` support.

The Kindle Colorsoft browser supports JavaScript, but JavaScript can be disabled from the browser menu. If the page loads but the board is still empty, open the browser menu, choose **Browser Settings**, and make sure **Disable JavaScript** is turned off. Amazon's Kindle Colorsoft guide lists JavaScript as a browser setting and confirms that the browser supports JavaScript and SSL.

## Put it on your website

1. Unzip this download on your computer.
2. Open the `classical-chess` folder inside it.
3. Upload the contents of that folder to the same website folder where your current chess page is hosted. Replace the existing `index.html`, `styles.css`, `app.js` and `engine.js` with these updated versions.
4. Upload the whole `assets` folder too, keeping the `assets/pieces` folder and all 12 SVG files together.
5. Keep the `tests` folder if you want the included test files; it is not needed for normal play.
6. On the Kindle, reload the website. If it still shows the old page, close that browser tab and open the website again.

Do not upload only the ZIP file. The individual website files and `assets` folder need to be present on the website.

## Playing on the Kindle

1. Connect the Kindle to Wi-Fi and open its Web Browser.
2. Visit the website address where you uploaded the chess files.
3. Tap a piece once, then tap one of its legal destination squares.
4. White moves first. Two people take turns using the same device.

Tap a selected piece again to deselect it. You can edit the two player names, choose a clock time or leave the clock off, view standard move notation, offer or accept a draw, resign, restart, or start a new game. The Fullscreen control expands the board area only. If the browser does not provide the Fullscreen API, the page uses its board-focus layout instead.

## Standard chess rules

The bundled offline rules engine handles legal piece movement, check, checkmate, stalemate, castling on both sides, en passant, promotion to queen/rook/bishop/knight, threefold and fivefold repetition, fifty-move and seventy-five-move draw thresholds, and insufficient material. The game includes standard algebraic move history.

## Project files

```text
classical-chess/
├── index.html
├── styles.css
├── app.js
├── engine.js
├── README.md
├── START-HERE.txt
├── tests/
│   ├── engine-test.js
│   └── kindle-app-test.js
└── assets/
    └── pieces/
        ├── white-king.svg
        ├── white-queen.svg
        ├── white-rook.svg
        ├── white-bishop.svg
        ├── white-knight.svg
        ├── white-pawn.svg
        ├── black-king.svg
        ├── black-queen.svg
        ├── black-rook.svg
        ├── black-bishop.svg
        ├── black-knight.svg
        └── black-pawn.svg
```

## Local tests

With Node.js installed, run these from the `classical-chess` folder:

```bash
node tests/engine-test.js
node tests/kindle-app-test.js
```

The website has no external libraries, fonts, APIs, analytics, database or online chess service. All game logic runs in the browser. The hosted page must be downloaded by the Kindle over Wi-Fi, but moves are processed locally on the device.

This is a traditional local chess game, not a certified tournament arbiter or official FIDE clock.
