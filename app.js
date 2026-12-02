/* Classical Chess touch interface — ES5-compatible for the Kindle browser. */
(function () {
  'use strict';
  var ChessGame = window.ChessEngine.ChessGame;
  function byId(id) { return document.getElementById(id); }
  function addClass(el, name) {
    if (!el) return;
    if ((' ' + el.className + ' ').indexOf(' ' + name + ' ') === -1) el.className = el.className ? el.className + ' ' + name : name;
  }
  function removeClass(el, name) {
    if (!el) return;
    el.className = (' ' + el.className + ' ').replace(' ' + name + ' ', ' ').replace(/^\s+|\s+$/g, '').replace(/\s+/g, ' ');
  }
  function setClass(el, name, enabled) { if (enabled) addClass(el, name); else removeClass(el, name); }

  var pieceNames = { k: 'King', q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight', p: 'Pawn' };
  function pieceAsset(color, type) { return 'assets/pieces/' + (color === 'w' ? 'white' : 'black') + '-' + pieceNames[type].toLowerCase() + '.svg'; }

  var game = new ChessGame();
  var selectedSquare = null;
  var pendingPromotion = null;
  var drawOffer = null;
  var finished = false;
  var timerHandle = null;
  var lastTick = new Date().getTime();
  var clockSettings = { baseMs: 0, remaining: { w: null, b: null } };
  var boardGrid = byId('boardGrid');
  var promotionDialog = byId('promotionDialog');

  function getPlayerName(color) {
    var raw = byId(color === 'w' ? 'whiteName' : 'blackName').value.replace(/^\s+|\s+$/g, '');
    return raw || (color === 'w' ? 'White' : 'Black');
  }
  function chosenMinutes() {
    var value = byId('timeControl').value;
    if (value === 'custom') {
      var n = Number(byId('customMinutes').value);
      if (!isFinite(n)) n = 10;
      return Math.max(1, Math.min(180, Math.floor(n)));
    }
    return Number(value) || 0;
  }
  function setupClocks() {
    var minutes = chosenMinutes(), ms = minutes * 60 * 1000;
    clockSettings = { baseMs: ms, remaining: { w: ms || null, b: ms || null } };
    lastTick = new Date().getTime();
    updateClocks();
  }
  function formatClock(ms) {
    if (ms === null || typeof ms === 'undefined') return '—:——';
    var seconds = Math.max(0, Math.ceil(ms / 1000));
    var mins = Math.floor(seconds / 60), secs = seconds % 60;
    return (mins < 10 ? '0' : '') + mins + ':' + (secs < 10 ? '0' : '') + secs;
  }
  function updateClocks() {
    var colors = ['w', 'b'];
    for (var i = 0; i < colors.length; i++) {
      var color = colors[i];
      var el = byId(color === 'w' ? 'whiteClock' : 'blackClock');
      el.textContent = formatClock(clockSettings.remaining[color]);
      setClass(el, 'low-time', clockSettings.remaining[color] !== null && clockSettings.remaining[color] <= 30000);
    }
  }
  function tickClock() {
    if (finished || !clockSettings.baseMs) { lastTick = new Date().getTime(); return; }
    var now = new Date().getTime();
    var elapsed = Math.max(0, now - lastTick);
    lastTick = now;
    var color = game.turn();
    clockSettings.remaining[color] -= elapsed;
    if (clockSettings.remaining[color] <= 0) {
      clockSettings.remaining[color] = 0;
      updateClocks();
      handleFlagFall(color);
      return;
    }
    updateClocks();
  }
  function handleFlagFall(color) {
    if (finished) return;
    var winner = opposite(color), winnerName = getPlayerName(winner);
    if (game.insufficientMaterial()) finishGame('½–½', 'Draw on time', 'The player who still had time does not have sufficient material to checkmate.');
    else finishGame(winner === 'w' ? '1–0' : '0–1', winnerName + ' wins on time', getPlayerName(color) + ' ran out of time.');
  }
  function opposite(color) { return color === 'w' ? 'b' : 'w'; }
  function startTicker() {
    if (timerHandle) window.clearInterval(timerHandle);
    timerHandle = null;
    if (clockSettings.baseMs) timerHandle = window.setInterval(tickClock, 1000);
  }
  function clearSelection() { selectedSquare = null; }

  function resetGame() {
    game.reset();
    clearSelection();
    pendingPromotion = null;
    drawOffer = null;
    finished = false;
    byId('drawResponse').hidden = true;
    byId('resultPanel').hidden = true;
    byId('offerDraw').disabled = false;
    byId('resignGame').disabled = false;
    setupClocks();
    lastTick = new Date().getTime();
    renderBoard();
    renderHistory();
    updateStatus();
    updatePlayerCards();
    updateDrawControls();
    startTicker();
    promotionDialog.hidden = true;
  }
  function finishGame(score, title, description) {
    if (finished) return;
    finished = true;
    if (timerHandle) { window.clearInterval(timerHandle); timerHandle = null; }
    drawOffer = null;
    byId('drawResponse').hidden = true;
    byId('resultPanel').hidden = false;
    byId('resultTitle').textContent = title;
    byId('resultDescription').textContent = description + '  ' + score;
    byId('gameStatus').textContent = title;
    byId('turnText').textContent = score;
    byId('turnStatus').getElementsByTagName('span')[0].style.background = '#c7aa79';
    byId('offerDraw').disabled = true;
    byId('resignGame').disabled = true;
    updatePlayerCards();
    renderBoard();
    updateDrawControls();
  }
  function checkForGameEnd() {
    var side = game.turn(), legal = game.legalMoves();
    if (!legal.length) {
      if (game.inCheck(side)) {
        var winner = opposite(side), name = getPlayerName(winner);
        finishGame(winner === 'w' ? '1–0' : '0–1', name + ' wins by checkmate', getPlayerName(side) + ' is checkmated.');
      } else finishGame('½–½', 'Draw by stalemate', 'The player to move has no legal move and is not in check.');
      return true;
    }
    if (game.insufficientMaterial()) { finishGame('½–½', 'Draw by insufficient material', 'Neither player has enough material to deliver checkmate.'); return true; }
    if (game.repetitionCount() >= 5) { finishGame('½–½', 'Draw by fivefold repetition', 'The same position has occurred five times.'); return true; }
    if (game.repetitionCount() >= 3) { finishGame('½–½', 'Draw by threefold repetition', 'The same position has occurred three times.'); return true; }
    if (game.halfmoveClock() >= 150) { finishGame('½–½', 'Draw by the 75-move rule', 'Seventy-five moves have passed without a pawn move or capture.'); return true; }
    if (game.halfmoveClock() >= 100) { finishGame('½–½', 'Draw by the 50-move rule', 'Fifty moves have passed without a pawn move or capture.'); return true; }
    return false;
  }

  function renderBoard() {
    var selectedMoves = selectedSquare === null ? [] : game.moves(selectedSquare);
    var moveTargets = {};
    for (var m = 0; m < selectedMoves.length; m++) moveTargets[selectedMoves[m].toSquare] = selectedMoves[m];
    var board = game.board();
    var checkSquare = -1;
    if (game.inCheck()) {
      for (var q = 0; q < board.length; q++) if (board[q] && board[q].type === 'k' && board[q].color === game.turn()) { checkSquare = q; break; }
    }
    var last = game.history.length ? game.history[game.history.length - 1] : null;
    var frag = document.createDocumentFragment();
    for (var r = 0; r < 8; r++) {
      for (var c = 0; c < 8; c++) {
        var squareIndex = r * 8 + c;
        var name = String.fromCharCode(97 + c) + (8 - r);
        var square = document.createElement('button');
        square.type = 'button';
        square.className = 'square ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
        square.style.left = (c * 12.5) + '%';
        square.style.top = (r * 12.5) + '%';
        square.setAttribute('data-square', name);
        square.setAttribute('role', 'gridcell');
        var p = board[squareIndex];
        square.setAttribute('aria-label', name + (p ? ', ' + (p.color === 'w' ? 'White' : 'Black') + ' ' + pieceNames[p.type] : ''));
        if (selectedSquare === name) addClass(square, 'selected');
        if (last && (last.fromSquare === name || last.toSquare === name)) addClass(square, 'last-move');
        if (last && last.captured && last.toSquare === name) addClass(square, 'capture-square');
        if (squareIndex === checkSquare) addClass(square, 'in-check');
        var move = moveTargets[name];
        if (move) addClass(square, move.captured ? 'legal-capture' : 'legal-target');
        if (c === 0) {
          var rank = document.createElement('span'); rank.className = 'coordinate rank'; rank.appendChild(document.createTextNode(String(8 - r))); square.appendChild(rank);
        }
        if (r === 7) {
          var file = document.createElement('span'); file.className = 'coordinate file'; file.appendChild(document.createTextNode(String.fromCharCode(97 + c))); square.appendChild(file);
        }
        if (p) {
          var image = document.createElement('img');
          image.className = 'piece';
          image.src = pieceAsset(p.color, p.type);
          image.alt = (p.color === 'w' ? 'White' : 'Black') + ' ' + pieceNames[p.type];
          image.draggable = false;
          square.appendChild(image);
        }
        frag.appendChild(square);
      }
    }
    while (boardGrid.firstChild) boardGrid.removeChild(boardGrid.firstChild);
    boardGrid.appendChild(frag);
  }
  function renderHistory() {
    var tbody = byId('moveHistory');
    while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
    var history = game.history;
    if (!history.length) {
      var tr = document.createElement('tr'); tr.className = 'empty-history';
      var td = document.createElement('td'); td.colSpan = 3; td.appendChild(document.createTextNode('Your moves will appear here.')); tr.appendChild(td); tbody.appendChild(tr);
    } else {
      for (var i = 0; i < history.length; i += 2) {
        tr = document.createElement('tr');
        if (i + 2 >= history.length) addClass(tr, 'latest-row');
        var number = document.createElement('td'); number.appendChild(document.createTextNode(String(Math.floor(i / 2) + 1))); tr.appendChild(number);
        var white = document.createElement('td'); white.appendChild(document.createTextNode(history[i].san)); tr.appendChild(white);
        var black = document.createElement('td'); black.appendChild(document.createTextNode(history[i + 1] ? history[i + 1].san : '—')); tr.appendChild(black);
        tbody.appendChild(tr);
      }
    }
    byId('moveCount').textContent = String(history.length);
    var fullMoves = Math.ceil(history.length / 2);
    byId('historySummary').textContent = history.length === 0 ? 'No moves yet' : fullMoves + ' ' + (fullMoves === 1 ? 'move' : 'moves') + ' played';
    var wrap = byId('moveTableWrap');
    wrap.scrollTop = wrap.scrollHeight;
  }
  function updateStatus() {
    if (finished) return;
    var color = game.turn(), label = color === 'w' ? 'White' : 'Black';
    var checked = game.inCheck(color);
    byId('turnText').textContent = checked ? label + ' is in check' : label + ' to move';
    byId('turnStatus').getElementsByTagName('span')[0].style.background = checked ? '#d97962' : (color === 'w' ? '#e4d4b5' : '#68716d');
    byId('gameStatus').textContent = checked ? 'Check' : 'Game in progress';
  }
  function updatePlayerCards() {
    setClass(byId('whitePlayerCard'), 'active', !finished && game.turn() === 'w');
    setClass(byId('blackPlayerCard'), 'active', !finished && game.turn() === 'b');
  }
  function updateDrawControls() {
    var button = byId('offerDraw');
    button.disabled = finished || !!drawOffer;
    var awaitingReply = !!drawOffer && game.turn() !== drawOffer.color && game.history.length > drawOffer.offeredAtPly;
    if (awaitingReply) {
      byId('drawResponse').hidden = false;
      byId('drawMessage').textContent = getPlayerName(drawOffer.color) + ' offers a draw.';
    } else byId('drawResponse').hidden = true;
  }
  function completeMove(from, to, promotion) {
    var move = game.move(from, to, promotion || 'q');
    if (!move) return false;
    clearSelection();
    if (drawOffer && move.color !== drawOffer.color) drawOffer = null;
    lastTick = new Date().getTime();
    renderBoard();
    renderHistory();
    var ended = checkForGameEnd();
    if (!ended) { updateStatus(); updatePlayerCards(); }
    updateDrawControls();
    updateClocks();
    return true;
  }
  function openPromotion(from, to, color) {
    pendingPromotion = { from: from, to: to };
    var options = byId('promotionOptions');
    while (options.firstChild) options.removeChild(options.firstChild);
    var types = ['q', 'r', 'b', 'n'];
    for (var i = 0; i < types.length; i++) (function (type) {
      var button = document.createElement('button'); button.type = 'button'; button.className = 'promotion-choice';
      var img = document.createElement('img'); img.src = pieceAsset(color, type); img.alt = '';
      var label = document.createElement('span'); label.appendChild(document.createTextNode(pieceNames[type]));
      button.appendChild(img); button.appendChild(label);
      button.addEventListener('click', function () {
        var pending = pendingPromotion; pendingPromotion = null; promotionDialog.hidden = true;
        if (pending) completeMove(pending.from, pending.to, type);
      });
      options.appendChild(button);
    }(types[i]));
    promotionDialog.hidden = false;
  }
  function tryMove(from, to) {
    if (finished) return;
    var candidates = game.moves(from), matches = [];
    for (var i = 0; i < candidates.length; i++) if (candidates[i].toSquare === to) matches.push(candidates[i]);
    if (!matches.length) return;
    for (i = 0; i < matches.length; i++) {
      if (matches[i].promotion) {
        var p = game.pieceAt(from); openPromotion(from, to, p ? p.color : game.turn()); return;
      }
    }
    completeMove(from, to);
  }
  function onSquareClick(name) {
    if (finished) return;
    var target = game.pieceAt(name);
    if (selectedSquare === null) {
      if (target && target.color === game.turn()) { selectedSquare = name; renderBoard(); }
      return;
    }
    if (selectedSquare === name) { clearSelection(); renderBoard(); return; }
    if (target && target.color === game.turn()) { selectedSquare = name; renderBoard(); return; }
    var from = selectedSquare, moves = game.moves(from), found = false;
    for (var i = 0; i < moves.length; i++) if (moves[i].toSquare === name) found = true;
    if (found) tryMove(from, name);
    else { clearSelection(); renderBoard(); }
  }

  boardGrid.addEventListener('click', function (event) {
    var target = event.target;
    while (target && target !== boardGrid && !(target.className && (' ' + target.className + ' ').indexOf(' square ') !== -1)) target = target.parentNode;
    if (target && target !== boardGrid) onSquareClick(target.getAttribute('data-square'));
  });
  byId('newGame').addEventListener('click', function () { resetGame(); });
  byId('restartGame').addEventListener('click', function () { resetGame(); });
  byId('offerDraw').addEventListener('click', function () {
    if (finished || drawOffer) return;
    drawOffer = { color: game.turn(), offeredAtPly: game.history.length };
    updateDrawControls();
  });
  byId('acceptDraw').addEventListener('click', function () {
    if (!drawOffer || finished) return;
    finishGame('½–½', 'Draw by agreement', 'Both players have agreed to a draw.');
  });
  byId('declineDraw').addEventListener('click', function () { drawOffer = null; updateDrawControls(); });
  byId('resignGame').addEventListener('click', function () {
    if (finished) return;
    var resigning = game.turn(), name = getPlayerName(resigning);
    if (!window.confirm(name + ', resign this game?')) return;
    var winner = opposite(resigning);
    finishGame(winner === 'w' ? '1–0' : '0–1', getPlayerName(winner) + ' wins by resignation', name + ' resigned.');
  });

  var boardColumn = byId('boardColumn');
  function syncFullscreenButton() {
    var active = (document.fullscreenElement === boardColumn) || ((' ' + boardColumn.className + ' ').indexOf(' board-focused ') !== -1);
    byId('fullscreenButton').getElementsByTagName('span')[1].textContent = active ? 'Exit fullscreen' : 'Fullscreen';
    byId('fullscreenButton').getElementsByTagName('span')[0].textContent = active ? '×' : '⛶';
  }
  function exitBoardFullscreen() {
    if (document.fullscreenElement === boardColumn && document.exitFullscreen) {
      try { document.exitFullscreen(); } catch (ignore) {}
    }
    removeClass(boardColumn, 'board-focused');
    syncFullscreenButton();
  }
  byId('fullscreenButton').addEventListener('click', function () {
    var active = (document.fullscreenElement === boardColumn) || ((' ' + boardColumn.className + ' ').indexOf(' board-focused ') !== -1);
    if (active) { exitBoardFullscreen(); return; }
    if (boardColumn.requestFullscreen) {
      try { boardColumn.requestFullscreen(); } catch (ignore) { addClass(boardColumn, 'board-focused'); }
    } else addClass(boardColumn, 'board-focused');
    syncFullscreenButton();
  });
  byId('boardFullscreenExit').addEventListener('click', function () { exitBoardFullscreen(); });
  if (document.addEventListener) document.addEventListener('fullscreenchange', syncFullscreenButton, false);
  byId('cancelPromotion').addEventListener('click', function () {
    pendingPromotion = null; promotionDialog.hidden = true; clearSelection(); renderBoard();
  });
  byId('timeControl').addEventListener('change', function () {
    byId('customTimeWrap').hidden = byId('timeControl').value !== 'custom';
    resetGame();
  });
  byId('customMinutes').addEventListener('change', function () { resetGame(); });
  byId('whiteName').addEventListener('change', function () { if (!finished) updateStatus(); });
  byId('blackName').addEventListener('change', function () { if (!finished) updateStatus(); });

  resetGame();
}());
