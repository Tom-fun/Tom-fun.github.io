/*
 * Classical Chess rules engine — ES5-compatible build for the Kindle browser.
 * Implements legal chess movement, castling, en passant, promotion, SAN,
 * check/checkmate/stalemate, repetition, insufficient material and move counts.
 */
(function (root) {
  'use strict';

  var FILES = 'abcdefgh';
  var PROMOTIONS = ['q', 'r', 'b', 'n'];
  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  var KNIGHT_STEPS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  var KING_STEPS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  var BISHOP_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];
  var ROOK_DIRS = [[-1,0],[1,0],[0,-1],[0,1]];

  function opposite(c) { return c === 'w' ? 'b' : 'w'; }
  function onBoard(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
  function idx(r, c) { return r * 8 + c; }
  function rc(i) { return [Math.floor(i / 8), i % 8]; }
  function squareName(i) { var pos = rc(i); return FILES.charAt(pos[1]) + (8 - pos[0]); }
  function squareIndex(name) {
    if (typeof name !== 'string' || !/^[a-h][1-8]$/.test(name)) return -1;
    return idx(8 - Number(name.charAt(1)), FILES.indexOf(name.charAt(0)));
  }
  function contains(list, value) { return list.indexOf(value) !== -1; }
  function cloneState(s) {
    var board = [], i;
    for (i = 0; i < 64; i++) {
      board[i] = s.board[i] ? { type: s.board[i].type, color: s.board[i].color } : null;
    }
    return {
      board: board,
      turn: s.turn,
      castle: { w: { K: s.castle.w.K, Q: s.castle.w.Q }, b: { K: s.castle.b.K, Q: s.castle.b.Q } },
      ep: s.ep,
      halfmove: s.halfmove,
      fullmove: s.fullmove
    };
  }

  function fromFen(fen) {
    fen = fen || START_FEN;
    var parts = fen.replace(/^\s+|\s+$/g, '').split(/\s+/);
    if (parts.length !== 6) throw new Error('Invalid FEN: expected six fields.');
    var rows = parts[0].split('/');
    if (rows.length !== 8) throw new Error('Invalid FEN board.');
    var board = [], i;
    for (i = 0; i < 64; i++) board[i] = null;
    for (var r = 0; r < 8; r++) {
      var c = 0, row = rows[r];
      for (var j = 0; j < row.length; j++) {
        var ch = row.charAt(j);
        if (/^[1-8]$/.test(ch)) c += Number(ch);
        else {
          var type = ch.toLowerCase();
          if ('prnbqk'.indexOf(type) === -1 || c > 7) throw new Error('Invalid FEN piece.');
          board[idx(r, c)] = { type: type, color: ch === ch.toUpperCase() ? 'w' : 'b' };
          c++;
        }
      }
      if (c !== 8) throw new Error('Invalid FEN rank.');
    }
    var rights = parts[2] === '-' ? '' : parts[2];
    return {
      board: board,
      turn: parts[1],
      castle: {
        w: { K: rights.indexOf('K') !== -1, Q: rights.indexOf('Q') !== -1 },
        b: { K: rights.indexOf('k') !== -1, Q: rights.indexOf('q') !== -1 }
      },
      ep: parts[3] === '-' ? null : squareIndex(parts[3]),
      halfmove: Number(parts[4]),
      fullmove: Number(parts[5])
    };
  }

  function toFen(s) {
    var rows = [];
    for (var r = 0; r < 8; r++) {
      var row = '', empty = 0;
      for (var c = 0; c < 8; c++) {
        var p = s.board[idx(r, c)];
        if (!p) empty++;
        else {
          if (empty) { row += empty; empty = 0; }
          row += p.color === 'w' ? p.type.toUpperCase() : p.type;
        }
      }
      if (empty) row += empty;
      rows.push(row);
    }
    var rights = '';
    if (s.castle.w.K) rights += 'K';
    if (s.castle.w.Q) rights += 'Q';
    if (s.castle.b.K) rights += 'k';
    if (s.castle.b.Q) rights += 'q';
    return rows.join('/') + ' ' + s.turn + ' ' + (rights || '-') + ' ' + (s.ep === null ? '-' : squareName(s.ep)) + ' ' + s.halfmove + ' ' + s.fullmove;
  }

  function kingSquare(s, color) {
    for (var i = 0; i < 64; i++) {
      var p = s.board[i];
      if (p && p.type === 'k' && p.color === color) return i;
    }
    return -1;
  }

  function attacked(s, target, byColor) {
    var pos = rc(target), tr = pos[0], tc = pos[1];
    var pawnSourceRow = tr - (byColor === 'w' ? -1 : 1);
    for (var dc = -1; dc <= 1; dc += 2) {
      var pc = tc - dc;
      if (onBoard(pawnSourceRow, pc)) {
        var pawn = s.board[idx(pawnSourceRow, pc)];
        if (pawn && pawn.color === byColor && pawn.type === 'p') return true;
      }
    }
    for (var n = 0; n < KNIGHT_STEPS.length; n++) {
      var nr = tr + KNIGHT_STEPS[n][0], nc = tc + KNIGHT_STEPS[n][1];
      if (onBoard(nr, nc)) {
        var knight = s.board[idx(nr, nc)];
        if (knight && knight.color === byColor && knight.type === 'n') return true;
      }
    }
    for (var k = 0; k < KING_STEPS.length; k++) {
      nr = tr + KING_STEPS[k][0]; nc = tc + KING_STEPS[k][1];
      if (onBoard(nr, nc)) {
        var king = s.board[idx(nr, nc)];
        if (king && king.color === byColor && king.type === 'k') return true;
      }
    }
    var raySets = [
      { dirs: BISHOP_DIRS, types: ['b', 'q'] },
      { dirs: ROOK_DIRS, types: ['r', 'q'] }
    ];
    for (var setNo = 0; setNo < raySets.length; setNo++) {
      var dirs = raySets[setNo].dirs, types = raySets[setNo].types;
      for (var d = 0; d < dirs.length; d++) {
        var rr = tr + dirs[d][0], cc = tc + dirs[d][1];
        while (onBoard(rr, cc)) {
          var piece = s.board[idx(rr, cc)];
          if (piece) {
            if (piece.color === byColor && contains(types, piece.type)) return true;
            break;
          }
          rr += dirs[d][0]; cc += dirs[d][1];
        }
      }
    }
    return false;
  }

  function inCheck(s, color) {
    color = color || s.turn;
    var king = kingSquare(s, color);
    return king < 0 || attacked(s, king, opposite(color));
  }

  function makeMove(from, to, piece, extra) {
    var move = { from: from, to: to, piece: piece.type, color: piece.color, captured: null, flags: [], promotion: null };
    if (extra) for (var key in extra) if (Object.prototype.hasOwnProperty.call(extra, key)) move[key] = extra[key];
    return move;
  }

  function pseudoMoves(s, onlyFrom) {
    var moves = [], start = onlyFrom === null || typeof onlyFrom === 'undefined' ? 0 : onlyFrom;
    var end = onlyFrom === null || typeof onlyFrom === 'undefined' ? 64 : onlyFrom + 1;
    var side = s.turn;
    for (var from = start; from < end; from++) {
      var p = s.board[from];
      if (!p || p.color !== side) continue;
      var pos = rc(from), r = pos[0], c = pos[1];
      if (p.type === 'p') {
        var dir = side === 'w' ? -1 : 1;
        var home = side === 'w' ? 6 : 1;
        var last = side === 'w' ? 0 : 7;
        var oneR = r + dir;
        if (onBoard(oneR, c) && !s.board[idx(oneR, c)]) {
          var to = idx(oneR, c);
          if (oneR === last) {
            for (var pr = 0; pr < PROMOTIONS.length; pr++) moves.push(makeMove(from, to, p, { promotion: PROMOTIONS[pr], flags: ['promotion'] }));
          } else {
            moves.push(makeMove(from, to, p));
            var twoR = r + 2 * dir;
            if (r === home && !s.board[idx(twoR, c)]) moves.push(makeMove(from, idx(twoR, c), p, { flags: ['double'] }));
          }
        }
        for (var step = -1; step <= 1; step += 2) {
          var nr = r + dir, nc = c + step;
          if (!onBoard(nr, nc)) continue;
          to = idx(nr, nc);
          var target = s.board[to];
          if (target && target.color !== side && target.type !== 'k') {
            if (nr === last) {
              for (pr = 0; pr < PROMOTIONS.length; pr++) moves.push(makeMove(from, to, p, { captured: target.type, promotion: PROMOTIONS[pr], flags: ['capture', 'promotion'] }));
            } else moves.push(makeMove(from, to, p, { captured: target.type, flags: ['capture'] }));
          } else if (s.ep === to) moves.push(makeMove(from, to, p, { captured: 'p', flags: ['capture', 'enpassant'] }));
        }
      } else if (p.type === 'n' || p.type === 'k') {
        var steps = p.type === 'n' ? KNIGHT_STEPS : KING_STEPS;
        for (var st = 0; st < steps.length; st++) {
          nr = r + steps[st][0]; nc = c + steps[st][1];
          if (!onBoard(nr, nc)) continue;
          to = idx(nr, nc);
          var t = s.board[to];
          if (!t || (t.color !== side && t.type !== 'k')) moves.push(makeMove(from, to, p, t ? { captured: t.type, flags: ['capture'] } : null));
        }
        if (p.type === 'k' && from === (side === 'w' ? 60 : 4) && !inCheck(s, side)) {
          var homeRow = side === 'w' ? 7 : 0;
          var rights = s.castle[side], enemy = opposite(side);
          var rook = s.board[idx(homeRow, 7)];
          if (rights.K && rook && rook.type === 'r' && rook.color === side &&
              !s.board[idx(homeRow, 5)] && !s.board[idx(homeRow, 6)] &&
              !attacked(s, idx(homeRow, 5), enemy) && !attacked(s, idx(homeRow, 6), enemy)) {
            moves.push(makeMove(from, idx(homeRow, 6), p, { flags: ['castleK'] }));
          }
          rook = s.board[idx(homeRow, 0)];
          if (rights.Q && rook && rook.type === 'r' && rook.color === side &&
              !s.board[idx(homeRow, 1)] && !s.board[idx(homeRow, 2)] && !s.board[idx(homeRow, 3)] &&
              !attacked(s, idx(homeRow, 3), enemy) && !attacked(s, idx(homeRow, 2), enemy)) {
            moves.push(makeMove(from, idx(homeRow, 2), p, { flags: ['castleQ'] }));
          }
        }
      } else {
        var dirs;
        if (p.type === 'b') dirs = BISHOP_DIRS;
        else if (p.type === 'r') dirs = ROOK_DIRS;
        else dirs = BISHOP_DIRS.concat(ROOK_DIRS);
        for (var di = 0; di < dirs.length; di++) {
          nr = r + dirs[di][0]; nc = c + dirs[di][1];
          while (onBoard(nr, nc)) {
            to = idx(nr, nc);
            var targetPiece = s.board[to];
            if (!targetPiece) moves.push(makeMove(from, to, p));
            else {
              if (targetPiece.color !== side && targetPiece.type !== 'k') moves.push(makeMove(from, to, p, { captured: targetPiece.type, flags: ['capture'] }));
              break;
            }
            nr += dirs[di][0]; nc += dirs[di][1];
          }
        }
      }
    }
    return moves;
  }

  function applyRaw(s, m) {
    var p = s.board[m.from], color = p.color, oldTurn = s.turn;
    s.board[m.from] = null;
    if (contains(m.flags, 'enpassant')) s.board[m.to + (color === 'w' ? 8 : -8)] = null;
    s.board[m.to] = m.promotion ? { type: m.promotion, color: color } : p;
    var row;
    if (contains(m.flags, 'castleK')) {
      row = color === 'w' ? 7 : 0;
      s.board[idx(row, 5)] = s.board[idx(row, 7)]; s.board[idx(row, 7)] = null;
    }
    if (contains(m.flags, 'castleQ')) {
      row = color === 'w' ? 7 : 0;
      s.board[idx(row, 3)] = s.board[idx(row, 0)]; s.board[idx(row, 0)] = null;
    }
    if (p.type === 'k') { s.castle[color].K = false; s.castle[color].Q = false; }
    var rookHomes = [
      { sq: 63, color: 'w', side: 'K' }, { sq: 56, color: 'w', side: 'Q' },
      { sq: 7, color: 'b', side: 'K' }, { sq: 0, color: 'b', side: 'Q' }
    ];
    for (var i = 0; i < rookHomes.length; i++) {
      var home = rookHomes[i];
      if (m.from === home.sq || (m.to === home.sq && m.captured === 'r')) s.castle[home.color][home.side] = false;
    }
    s.ep = contains(m.flags, 'double') ? (m.from + m.to) / 2 : null;
    s.halfmove = p.type === 'p' || m.captured ? 0 : s.halfmove + 1;
    if (oldTurn === 'b') s.fullmove++;
    s.turn = opposite(oldTurn);
  }

  function legalMoves(s, onlyFrom) {
    var list = pseudoMoves(s, onlyFrom), legal = [];
    for (var i = 0; i < list.length; i++) {
      var test = cloneState(s);
      applyRaw(test, list[i]);
      if (!inCheck(test, list[i].color)) legal.push(list[i]);
    }
    return legal;
  }

  function sanFor(s, m, legalBefore) {
    if (contains(m.flags, 'castleK')) return 'O-O';
    if (contains(m.flags, 'castleQ')) return 'O-O-O';
    var p = s.board[m.from], capture = !!m.captured, san = '';
    if (p.type !== 'p') {
      san += p.type.toUpperCase();
      var competitors = [];
      for (var i = 0; i < legalBefore.length; i++) {
        var candidate = legalBefore[i];
        if (candidate.from !== m.from && candidate.to === m.to && candidate.piece === m.piece) competitors.push(candidate);
      }
      if (competitors.length) {
        var pos = rc(m.from), r = pos[0], c = pos[1], sameFile = false, sameRank = false;
        for (i = 0; i < competitors.length; i++) {
          var other = rc(competitors[i].from);
          if (other[1] === c) sameFile = true;
          if (other[0] === r) sameRank = true;
        }
        if (!sameFile) san += FILES.charAt(c);
        else if (!sameRank) san += (8 - r);
        else san += FILES.charAt(c) + (8 - r);
      }
    } else if (capture) san += FILES.charAt(rc(m.from)[1]);
    if (capture) san += 'x';
    san += squareName(m.to);
    if (m.promotion) san += '=' + m.promotion.toUpperCase();
    var next = cloneState(s);
    applyRaw(next, m);
    if (inCheck(next, next.turn)) san += legalMoves(next).length === 0 ? '#' : '+';
    return san;
  }

  function insufficientMaterial(s) {
    var pieces = [];
    for (var i = 0; i < 64; i++) {
      var p = s.board[i];
      if (p && p.type !== 'k') pieces.push({ type: p.type, sq: i });
    }
    if (pieces.length === 0) return true;
    if (pieces.length === 1 && (pieces[0].type === 'b' || pieces[0].type === 'n')) return true;
    var bishopsOnly = true;
    for (i = 0; i < pieces.length; i++) if (pieces[i].type !== 'b') bishopsOnly = false;
    if (bishopsOnly) {
      var firstColor = (rc(pieces[0].sq)[0] + rc(pieces[0].sq)[1]) % 2;
      for (i = 1; i < pieces.length; i++) {
        var pos = rc(pieces[i].sq);
        if ((pos[0] + pos[1]) % 2 !== firstColor) return false;
      }
      return true;
    }
    return false;
  }

  function repetitionKey(s) {
    var ep = '-';
    if (s.ep !== null) {
      var possible = legalMoves(s), validEp = false;
      for (var i = 0; i < possible.length; i++) if (contains(possible[i].flags, 'enpassant')) validEp = true;
      if (validEp) ep = squareName(s.ep);
    }
    var rights = '';
    if (s.castle.w.K) rights += 'K';
    if (s.castle.w.Q) rights += 'Q';
    if (s.castle.b.K) rights += 'k';
    if (s.castle.b.Q) rights += 'q';
    var noEp = cloneState(s); noEp.ep = null;
    var placement = toFen(noEp).split(' ')[0];
    return placement + ' ' + s.turn + ' ' + (rights || '-') + ' ' + ep;
  }

  function ChessGame(fen) { this.reset(fen || START_FEN); }
  ChessGame.prototype.reset = function (fen) {
    this.state = fromFen(fen || START_FEN);
    this.history = [];
    this.positions = {};
    this.positions[repetitionKey(this.state)] = 1;
  };
  ChessGame.prototype.turn = function () { return this.state.turn; };
  ChessGame.prototype.fen = function () { return toFen(this.state); };
  ChessGame.prototype.board = function () {
    var result = [];
    for (var i = 0; i < 64; i++) {
      var p = this.state.board[i];
      result.push(p ? { type: p.type, color: p.color } : null);
    }
    return result;
  };
  ChessGame.prototype.pieceAt = function (square) {
    var i = typeof square === 'number' ? square : squareIndex(square), p = this.state.board[i];
    return p ? { type: p.type, color: p.color } : null;
  };
  ChessGame.prototype.moves = function (from) {
    var sq = from === null || typeof from === 'undefined' ? null : (typeof from === 'number' ? from : squareIndex(from));
    var raw = legalMoves(this.state, sq), result = [];
    for (var i = 0; i < raw.length; i++) {
      var item = {}, key;
      for (key in raw[i]) if (Object.prototype.hasOwnProperty.call(raw[i], key)) item[key] = raw[i][key];
      item.fromSquare = squareName(raw[i].from);
      item.toSquare = squareName(raw[i].to);
      result.push(item);
    }
    return result;
  };
  ChessGame.prototype.inCheck = function (color) { return inCheck(this.state, color || this.state.turn); };
  ChessGame.prototype.move = function (from, to, promotion) {
    var a = typeof from === 'number' ? from : squareIndex(from);
    var b = typeof to === 'number' ? to : squareIndex(to);
    var legal = legalMoves(this.state, a), choices = [];
    for (var i = 0; i < legal.length; i++) if (legal[i].to === b) choices.push(legal[i]);
    if (!choices.length) return null;
    promotion = promotion || 'q';
    var chosen = null;
    for (i = 0; i < choices.length; i++) if (choices[i].promotion === promotion) chosen = choices[i];
    if (!chosen) for (i = 0; i < choices.length; i++) if (!choices[i].promotion) chosen = choices[i];
    if (!chosen) return null;
    var san = sanFor(this.state, chosen, legalMoves(this.state));
    var beforeFen = this.fen(), record = {}, key;
    for (key in chosen) if (Object.prototype.hasOwnProperty.call(chosen, key)) record[key] = chosen[key];
    record.san = san;
    record.fromSquare = squareName(chosen.from);
    record.toSquare = squareName(chosen.to);
    record.beforeFen = beforeFen;
    applyRaw(this.state, chosen);
    record.fen = this.fen();
    this.history.push(record);
    key = repetitionKey(this.state);
    this.positions[key] = (this.positions[key] || 0) + 1;
    return record;
  };
  ChessGame.prototype.repetitionCount = function () { return this.positions[repetitionKey(this.state)] || 0; };
  ChessGame.prototype.insufficientMaterial = function () { return insufficientMaterial(this.state); };
  ChessGame.prototype.halfmoveClock = function () { return this.state.halfmove; };
  ChessGame.prototype.isCheckmate = function () { return inCheck(this.state, this.state.turn) && legalMoves(this.state).length === 0; };
  ChessGame.prototype.isStalemate = function () { return !inCheck(this.state, this.state.turn) && legalMoves(this.state).length === 0; };
  ChessGame.prototype.isDraw = function () { return this.isStalemate() || this.insufficientMaterial() || this.repetitionCount() >= 3 || this.state.halfmove >= 100; };
  ChessGame.prototype.legalMoves = function () { return this.moves(null); };
  ChessGame.prototype.pgn = function () {
    var out = [];
    for (var i = 0; i < this.history.length; i += 2) {
      out.push((Math.floor(i / 2) + 1) + '. ' + this.history[i].san + (this.history[i + 1] ? ' ' + this.history[i + 1].san : ''));
    }
    return out.join(' ');
  };

  var api = { ChessGame: ChessGame, START_FEN: START_FEN, squareName: squareName, squareIndex: squareIndex, opposite: opposite };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ChessEngine = api;
}(typeof window !== 'undefined' ? window : this));
