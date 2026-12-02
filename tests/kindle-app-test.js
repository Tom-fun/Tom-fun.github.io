/* Lightweight DOM smoke test for the browser UI without a full browser. */
var fs = require('fs');
var vm = require('vm');
var path = require('path');
var root = path.join(__dirname, '..');
var ids = [
  'boardGrid','promotionDialog','blackName','whiteName','timeControl','customMinutes','blackClock','whiteClock',
  'drawResponse','resultPanel','offerDraw','resignGame','resultTitle','resultDescription','gameStatus','turnText',
  'turnStatus','whitePlayerCard','blackPlayerCard','customTimeWrap','moveHistory','moveCount','historySummary',
  'moveTableWrap','drawMessage','promotionOptions','newGame','restartGame','acceptDraw','declineDraw',
  'fullscreenButton','boardColumn','boardFullscreenExit','cancelPromotion'
];
function Element(tag, id) {
  this.tagName = tag || 'div'; this.id = id || ''; this.children = []; this.parentNode = null;
  this.className = ''; this.style = {}; this.attributes = {}; this.listeners = {};
  this.hidden = false; this.disabled = false; this.value = ''; this.textContent = '';
  this.scrollHeight = 100; this.scrollTop = 0; this.draggable = true;
}
Element.prototype.appendChild = function (child) {
  if (child.isFragment) {
    while (child.children.length) this.appendChild(child.children.shift());
    return child;
  }
  child.parentNode = this; this.children.push(child); return child;
};
Element.prototype.removeChild = function (child) {
  var i = this.children.indexOf(child); if (i >= 0) this.children.splice(i, 1); child.parentNode = null; return child;
};
Object.defineProperty(Element.prototype, 'firstChild', { get: function () { return this.children.length ? this.children[0] : null; } });
Element.prototype.setAttribute = function (name, value) { this.attributes[name] = String(value); };
Element.prototype.getAttribute = function (name) { return this.attributes[name] || null; };
Element.prototype.addEventListener = function (name, fn) { this.listeners[name] = fn; };
Element.prototype.getElementsByTagName = function (tag) {
  var out = [];
  function walk(node) { for (var i = 0; i < node.children.length; i++) { var child = node.children[i]; if (child.tagName === tag) out.push(child); walk(child); } }
  walk(this); return out;
};
var elements = {};
for (var i = 0; i < ids.length; i++) elements[ids[i]] = new Element('div', ids[i]);
elements.blackName.value = 'Player 2'; elements.whiteName.value = 'Player 1';
elements.timeControl.value = '0';
elements.turnStatus.appendChild(new Element('span'));
elements.turnStatus.appendChild(new Element('span'));
elements.fullscreenButton.appendChild(new Element('span'));
elements.fullscreenButton.appendChild(new Element('span'));
var documentMock = {
  fullscreenElement: null,
  getElementById: function (id) { if (!elements[id]) elements[id] = new Element('div', id); return elements[id]; },
  createElement: function (tag) { return new Element(tag); },
  createTextNode: function (text) { var e = new Element('#text'); e.textContent = text; return e; },
  createDocumentFragment: function () { var e = new Element('#fragment'); e.isFragment = true; return e; },
  addEventListener: function () {}
};
var windowMock = {
  ChessEngine: require(path.join(root, 'engine.js')),
  setInterval: function () { return 1; }, clearInterval: function () {},
  confirm: function () { return false; }
};
var context = { window: windowMock, document: documentMock, console: console, isFinite: isFinite, Math: Math, Date: Date, Number: Number, String: String, Object: Object };
vm.runInNewContext(fs.readFileSync(path.join(root, 'app.js'), 'utf8'), context, { filename: 'app.js' });
var board = elements.boardGrid;
if (board.children.length !== 64) throw new Error('Expected 64 rendered squares, got ' + board.children.length);
function tap(squareName) {
  for (var i = 0; i < board.children.length; i++) {
    if (board.children[i].getAttribute('data-square') === squareName) {
      board.listeners.click({ target: board.children[i] }); return;
    }
  }
  throw new Error('Missing board square ' + squareName);
}
tap('e2'); tap('e4');
if (board.children.length !== 64) throw new Error('Board lost squares after move');
if (elements.moveCount.textContent !== '1') throw new Error('Move history did not update after e2-e4');
tap('e7'); tap('e5');
if (elements.moveCount.textContent !== '2') throw new Error('Move history did not update after e7-e5');
if (elements.turnText.textContent !== 'White to move') throw new Error('Turn indicator did not alternate correctly');
console.log('PASS Kindle UI initialization: 64 squares rendered');
console.log('PASS two-tap gameplay and move-history update');
