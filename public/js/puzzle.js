/* Jigsaw-puzzle SVG generator: 3 x 2 pieces covering one pizza image */
(function () {
  const COLS = 3, ROWS = 2, S = 100;
  // tab directions for internal edges (1 = bump goes right/down)
  const V = [[1, -1], [-1, 1]];        // vertical edges: V[row][col] between col and col+1
  const H = [[-1, 1, -1]];             // horizontal edges: H[row][col] between row and row+1

  function edge(x0, y0, x1, y1, t) {
    if (!t) return `L${x1},${y1}`;
    const dx = x1 - x0, dy = y1 - y0, nx = -dy, ny = dx;
    const P = (a, b) => `${(x0 + dx * a + nx * b * t).toFixed(2)},${(y0 + dy * a + ny * b * t).toFixed(2)}`;
    return `L${P(.36, 0)} C${P(.42, 0)} ${P(.44, .07)} ${P(.40, .11)} C${P(.33, .19)} ${P(.39, .29)} ${P(.50, .29)} ` +
           `C${P(.61, .29)} ${P(.67, .19)} ${P(.60, .11)} C${P(.56, .07)} ${P(.58, 0)} ${P(.64, 0)} L${x1},${y1}`;
  }

  function piecePath(r, c) {
    const x = c * S, y = r * S;
    const top = r === 0 ? 0 : H[r - 1][c];
    const bottom = r === ROWS - 1 ? 0 : -H[r][c];
    const left = c === 0 ? 0 : V[r][c - 1];
    const right = c === COLS - 1 ? 0 : -V[r][c];
    return `M${x},${y} ` + edge(x, y, x + S, y, top) + " " + edge(x + S, y, x + S, y + S, right) + " " +
      edge(x + S, y + S, x, y + S, bottom) + " " + edge(x, y + S, x, y, left) + " Z";
  }

  // order in which pieces get filled
  const ORDER = [[0, 0], [0, 1], [0, 2], [1, 2], [1, 1], [1, 0]];

  window.renderPuzzle = function (count, opts = {}) {
    const uid = "pz" + Math.random().toString(36).slice(2, 7);
    const img = opts.img || "img/pepperoni.jpg";
    const filled = Math.max(0, Math.min(6, count));
    const animateIdx = opts.animateLast ? filled - 1 : -1;
    let pieces = "";
    ORDER.forEach(([r, c], i) => {
      const d = piecePath(r, c);
      if (i < filled) {
        pieces += `<path class="pz-piece pz-full${i === animateIdx ? " pz-new" : ""}" d="${d}" fill="url(#${uid})" style="animation-delay:${i === animateIdx ? (opts.delay || .3) : 0}s"/>`;
      } else {
        pieces += `<path class="pz-piece pz-empty" d="${d}"/>` +
          `<text class="pz-num" x="${c * S + S / 2}" y="${r * S + S / 2}">${i + 1}</text>`;
      }
    });
    return `<svg viewBox="-6 -6 ${COLS * S + 12} ${ROWS * S + 12}" xmlns="http://www.w3.org/2000/svg">
      <defs><pattern id="${uid}" patternUnits="userSpaceOnUse" width="${COLS * S}" height="${ROWS * S}">
        <image href="${img}" x="0" y="-50" width="${COLS * S}" height="${COLS * S}" preserveAspectRatio="xMidYMid slice"/>
      </pattern></defs>${pieces}</svg>`;
  };
})();
