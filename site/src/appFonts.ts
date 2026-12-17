// The desktop app's welcome window can't reach Google Fonts (its CSP allows
// only its own files), so it carries the same faces under the same names.
import geist from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import plexItalic from "@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-italic.woff2?url";
import plex from "@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2?url";
import martian from "@fontsource-variable/martian-mono/files/martian-mono-latin-wght-normal.woff2?url";

const faces: [string, string, FontFaceDescriptors][] = [
  ["Geist", geist, { weight: "100 900" }],
  ["IBM Plex Sans", plex, { weight: "100 700" }],
  ["IBM Plex Sans", plexItalic, { weight: "100 700", style: "italic" }],
  ["Martian Mono", martian, { weight: "100 800" }],
];
for (const [family, url, descriptors] of faces) {
  document.fonts.add(new FontFace(family, `url(${url})`, descriptors));
}
