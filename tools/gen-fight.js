// The "player fights" feature icon (32 × 32): a raised fist. Run: node tools/gen-fight.js
const fs = require('fs');
const path = require('path');
const P = require('./pixel');
const { Image, px, rect, hline, outline } = P;
const i = new Image(32, 32);
rect(i, 9, 8, 14, 12, 'f'); // fingers and palm
for (let k = 0; k < 4; k++) { rect(i, 9 + k * 3.5 | 0, 6, 3, 4, 'f'); hline(i, 9 + k * 3.5 | 0, 6, 3, 'e'); }
for (let y = 9; y < 14; y += 4) hline(i, 9, y, 14, 'U');
rect(i, 5, 12, 5, 6, 'f'); hline(i, 5, 12, 5, 'e'); // thumb
rect(i, 11, 20, 10, 8, 'B'); hline(i, 11, 20, 10, 'c'); rect(i, 11, 26, 10, 2, 'b'); // sleeve
[[4, 4], [27, 5], [26, 14], [3, 22]].forEach(([x, y]) => { px(i, x, y, 'Y'); px(i, x + 1, y, 'y'); px(i, x, y + 1, 'y'); });
outline(i, 'K');
fs.writeFileSync(path.join(__dirname, '..', 'src', 'editor', 'features', 'player-fights.png'), i.toPNG());
console.log('Player fights icon');
