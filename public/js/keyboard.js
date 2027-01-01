// @ts-check

/** Match the visible top-left 3×3 and extra cells to booth-keyboard labels. */
export function keyboardKeysForGrid(cols, rows) {
  const keys = Array(cols * rows).fill("");
  const extras = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const index = row * cols + col;
      if (row < 3 && col < 3) keys[index] = String(row * 3 + col + 1);
      else extras.push(index);
    }
  }
  for (const [index, cell] of extras.entries()) keys[cell] = "QWERTYU"[index] || "";
  return keys;
}