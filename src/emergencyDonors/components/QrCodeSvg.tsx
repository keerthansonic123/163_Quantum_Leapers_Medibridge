import React from 'react';

/**
 * Deterministic Version-2 (25x25) QR-style matrix SVG generator for Pledge IDs.
 * Uses proper 7x7 finder patterns, timing patterns, alignment pattern, and
 * deterministic payload encoding with zero external runtime dependencies.
 */
export function buildQrMatrix(text: string): boolean[][] {
  const size = 25;
  const grid: (boolean | null)[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => null)
  );

  const placeFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          grid[rr][cc] = false;
        } else if (
          r === 0 ||
          r === 6 ||
          c === 0 ||
          c === 6 ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4)
        ) {
          grid[rr][cc] = true;
        } else {
          grid[rr][cc] = false;
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Alignment pattern at (18, 18) for 25x25 QR
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
      grid[18 + r][18 + c] = dark;
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (grid[6][i] === null) grid[6][i] = i % 2 === 0;
    if (grid[i][6] === null) grid[i][6] = i % 2 === 0;
  }

  // Dark module
  grid[size - 8][8] = true;

  // Deterministic bit stream from pledge text
  const bytes = Array.from(text).map((ch) => ch.charCodeAt(0) & 0xff);
  const bits: boolean[] = [];
  // Length header + payload + checksum hash
  bits.push(false, true, false, false); // byte mode indicator
  const len = Math.min(255, bytes.length);
  for (let b = 7; b >= 0; b--) bits.push(((len >> b) & 1) === 1);
  for (const byte of bytes) {
    for (let b = 7; b >= 0; b--) bits.push(((byte >> b) & 1) === 1);
  }
  let hash = 2166136261;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  while (bits.length < 400) {
    hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
    for (let b = 31; b >= 0 && bits.length < 400; b--) {
      bits.push(((hash >> b) & 1) === 1);
    }
  }

  let bitIdx = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === null) {
        const bit = bits[bitIdx % bits.length];
        const mask = (r + c) % 2 === 0;
        grid[r][c] = bit !== mask;
        bitIdx += 1;
      }
    }
  }

  return grid.map((row) => row.map(Boolean));
}

export function renderQrSvgMarkup(value: string, pxSize: number = 120): string {
  const matrix = buildQrMatrix(value);
  const quiet = 2;
  const total = matrix.length + quiet * 2;
  const rects: string[] = [];
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix.length; c++) {
      if (matrix[r][c]) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#0F172A" />`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${pxSize}" height="${pxSize}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#FFFFFF"/>${rects.join('')}</svg>`;
}

interface QrCodeSvgProps {
  value: string;
  size?: number;
  label?: string;
}

export const QrCodeSvg: React.FC<QrCodeSvgProps> = ({ value, size = 128, label }) => {
  const matrix = buildQrMatrix(value);
  const quiet = 2;
  const total = matrix.length + quiet * 2;

  return (
    <svg
      role="img"
      aria-label={label || `QR code for ${value}`}
      viewBox={`0 0 ${total} ${total}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className="border border-slate-300 bg-white"
    >
      <rect width={total} height={total} fill="#FFFFFF" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect
              key={`${r}-${c}`}
              x={c + quiet}
              y={r + quiet}
              width={1}
              height={1}
              fill="#0F172A"
            />
          ) : null
        )
      )}
    </svg>
  );
};
