// Extracts what the SVG renderer needs from the bundled font files into src/render/fonts/: for each face
// and weight, the outline and advance width of every character drawn, the tabular figures and the
// kerning pairs. The same reader extracts a theme's fonts when validate checks them; astrolabe's are
// extracted once here, so that nothing parses them at run time. Run after changing assets/fonts/:
//   pnpm extract:fonts
import { readFileSync, writeFileSync } from "node:fs";
import { glyphDataOf, readFont } from "../src/themes/glyph-data.js";

const FACES = [
  {
    family: "Inter",
    file: (weight: number) => `inter-latin-${weight}-normal.woff`,
    weights: [400, 500, 600, 700],
    output: "inter.json",
    copyright: "Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter)",
    license: "SIL Open Font License, Version 1.1; see assets/fonts/OFL.txt",
    source: "@fontsource/inter 5.3.0, latin subset",
  },
  {
    family: "Geist Mono",
    file: (weight: number) => `geist-mono-latin-${weight}-normal.woff2`,
    weights: [400, 500],
    output: "geist-mono.json",
    copyright: "Copyright 2023 Vercel, in collaboration with basement.studio",
    license: "SIL Open Font License, Version 1.1; see assets/fonts/OFL-Geist.txt",
    source: "geist 1.9.2, latin subset",
  },
];

for (const { family, file, weights, output, copyright, license, source } of FACES) {
  const data = glyphDataOf(weights.map((weight) => [weight, readFont(readFileSync(`assets/fonts/${file(weight)}`))]));
  const path = `src/render/fonts/${output}`;

  writeFileSync(path, `${JSON.stringify({ family, copyright, license, source, ...data })}\n`);

  for (const [weight, glyphs] of Object.entries(data.weights))
    console.log(
      `${family} ${weight}: ${Object.keys(glyphs.glyphs).length} glyphs, ${Object.keys(glyphs.tabular).length} tabular, ${Object.keys(glyphs.kerning).length} kerning pairs`,
    );

  console.log(`wrote ${path}`);
}
