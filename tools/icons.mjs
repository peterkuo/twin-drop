// Minimalist falling twin-block icon for Twin Drop.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  for (let y = 0; y < n; y++) {
    const ny = (y + 0.5) / n;
    for (let x = 0; x < n; x++) {
      const nx = (x + 0.5) / n;
      let color = 0x1c2023;
      // Top falling twin pair (sage + ochre)
      if (nx > 0.36 && nx < 0.64 && ny > 0.14 && ny < 0.38) color = 0x49a078;
      else if (nx > 0.36 && nx < 0.64 && ny > 0.41 && ny < 0.65) color = 0xd99b26;
      // Bottom settled blocks
      else if (nx > 0.14 && nx < 0.38 && ny > 0.70 && ny < 0.88) color = 0xd9534f;
      else if (nx > 0.41 && nx < 0.65 && ny > 0.70 && ny < 0.88) color = 0x5c7fa3;
      else if (nx > 0.68 && nx < 0.88 && ny > 0.70 && ny < 0.88) color = 0xd99b26;
      data.writeUIntBE(color, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
