import sharp from "sharp";
import { writeFile, mkdir } from "node:fs/promises";
await mkdir("../desktop/icons", { recursive: true });
for (const size of [16, 32, 180, 192, 256, 512]) {
  const buffer = await sharp("public/brand/mark.svg")
    .resize(size)
    .png()
    .toBuffer();
  await writeFile("public/brand/" + size + ".png", buffer);
  if (size === 256) {
    await writeFile("../desktop/icons/icon.png", buffer);
    const header = Buffer.from(
      "00000100010000000000010020000000000016000000",
      "hex",
    );
    header.writeUInt32LE(buffer.length, 14);
    await writeFile(
      "../desktop/icons/icon.ico",
      Buffer.concat([header, buffer]),
    );
  }
}
await sharp(
  Buffer.from(
    `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse"><rect width="38" height="38" fill="#bd541f"/></pattern></defs><rect width="1200" height="630" fill="#eaece9"/><rect x="792" y="132" width="352" height="352" fill="url(#grid)"/><text x="70" y="315" font-size="110" font-family="sans-serif" font-weight="bold" fill="#252b2a">ChipForge</text><text x="75" y="388" font-family="sans-serif" font-size="36">An INT8 accelerator workbench</text></svg>`,
  ),
)
  .png()
  .toFile("public/brand/preview.png");
