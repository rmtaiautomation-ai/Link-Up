import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

// Export the existing SVG geometry; keep components/Logo.tsx as the brand source.
const source = readFileSync("components/Logo.tsx", "utf8");
const svg = source.match(/<svg[\s\S]*?<\/svg>/)?.[0];
if (!svg) throw new Error("Existing Robots Helper logo was not found.");
const geometry = svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>"))
  .replaceAll('className="fill-accent-fg"', 'fill="#ffffff"')
  .replaceAll('className="fill-accent"', 'fill="#0066CC"')
  .replaceAll("var(--color-accent-fg)", "#ffffff")
  .replaceAll("strokeWidth", "stroke-width")
  .replaceAll("strokeLinecap", "stroke-linecap");
const artwork = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 44 44"><rect width="44" height="44" fill="#000000"/><g transform="translate(4 4)">${geometry}</g></svg>`);
mkdirSync("public/icons", { recursive: true });
for (const size of [192, 512]) {
  await sharp(artwork).resize(size, size).png().toFile(`public/icons/icon-${size}.png`);
}
await sharp(artwork).resize(180, 180).png().toFile("app/apple-icon.png");
const png = await sharp(artwork).resize(32, 32).png().toBuffer();
// One PNG-encoded 32px image in the standard ICO container.
const header = Buffer.alloc(22);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
header[6] = 32;
header[7] = 32;
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(png.length, 14);
header.writeUInt32LE(22, 18);
writeFileSync("app/favicon.ico", Buffer.concat([header, png]));
console.log("Exported 192px/512px PNG icons, 180px Apple icon and 32px favicon from the existing robot mark.");
