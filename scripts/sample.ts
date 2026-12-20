/** Draw an original, dimensionally consistent teaching part at 6.2 drawing units/mm.
 * Only the final raster goes to the recognition pipeline. */
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'
const paths: string[] = []
const add = (s: string) => paths.push(s)
const path = (d: string, extra = '') => add(`<path d="${d}" ${extra}/>`)
const text = (x: number, y: number, s: string, size = 26, opts = '') =>
  add(
    `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" stroke="none" fill="#152331" ${opts}>${s}</text>`,
  )
const rect = (x: number, y: number, w: number, h: number, extra = '') =>
  add(`<rect x="${x}" y="${y}" width="${w}" height="${h}" ${extra}/>`)
const circle = (x: number, y: number, r: number, w = 3) =>
  add(`<circle cx="${x}" cy="${y}" r="${r}" stroke-width="${w}"/>`)
const dash = 'stroke-dasharray="29 7 5 7" stroke-width="1.45"'
const arrow = 'marker-start="url(#a)" marker-end="url(#a)"'
const leader = 'marker-start="url(#a)"'
const thick = 'stroke-width="3.8"'

add(`<svg xmlns="http://www.w3.org/2000/svg" width="2520" height="1680" viewBox="0 0 1680 1120">
<defs>
 <marker id="a" orient="auto-start-reverse" markerWidth="20" markerHeight="12" refX="18" refY="6" markerUnits="userSpaceOnUse"><path fill="#152331" d="M0 2 L19 6 0 10Z"/></marker>
 <pattern id="h" width="13" height="13" patternUnits="userSpaceOnUse"><path d="M-2 2L2 -2 M0 13L13 0 M11 15L15 11" fill="none" stroke="#475768" stroke-width="1.3"/></pattern>
</defs><rect width="1680" height="1120" fill="white"/>
<g fill="none" stroke="#192633" stroke-width="1.8" font-family="Arial, Helvetica, sans-serif">`)
rect(20, 20, 1640, 1080, 'stroke-width="1.25"')
rect(49, 49, 1582, 1022, 'stroke-width="2.8"')
for (let i = 0; i < 6; i++) {
  const x = 49 + (1582 * i) / 6
  if (i) path(`M${x} 20v29 M${x} 1071v29`)
  for (const y of [42, 1093]) text(x + 1582 / 12, y, String(i + 1), 20)
}
for (let i = 0; i < 4; i++) {
  const y = 49 + (1022 * i) / 4
  if (i) path(`M20 ${y}h29 M1631 ${y}h29`)
  for (const x of [34, 1645]) text(x, y + 135, 'ABCD'[i], 20)
}
// Front view, 120 × 84 mounting flange, concentric locating boss and through bore.
rect(246, 260, 744, 520.8, 'rx="86.8" stroke-width="4.5"')
rect(252.2, 266.2, 731.6, 508.4, 'rx="80.6" stroke-width="1.65"')
for (const r of [210.8, 204.6, 130.2, 124]) circle(618, 520.4, r, [210.8, 124].includes(r) ? 4 : 1.9)
for (const x of [332.8, 903.2])
  for (const y of [346.8, 694]) {
    circle(x, y, 31, 3.6)
    circle(x, y, 35.65, 1.65)
    path(`M${x - 61} ${y}h122 M${x} ${y - 61}v122`, dash)
  }
path('M205 520.4H1050 M618 242V828', dash)
path('M610 247H662 M610 804H662', 'marker-end="url(#a)" stroke-width="3"')
text(688, 255, 'A', 24)
text(688, 813, 'A', 24)
// Section A-A.
path(
  'M1270 260H1356.8L1363 266.2V309.6H1406.4L1412.6 315.8V390.2L1406.4 396.4H1263.8V266.2Z',
  'fill="url(#h)" ' + thick,
)
path(
  'M1270 260H1356.8L1363 266.2V309.6H1406.4L1412.6 315.8V390.2L1406.4 396.4H1263.8V266.2Z',
  'transform="translate(0 1040.8) scale(1 -1)" fill="url(#h)" ' + thick,
)
path('M1263.8 396.4V644.4 M1406.4 396.4V644.4 M1412.6 390.2V650.6', thick)
path('M1180 520.4H1515', dash)
text(1338, 575, 'A – A', 25)
// Dimension lines and callouts.
path('M246 335V117 M990 335V117 M332.8 300V202 M903.2 300V202')
path('M246 132H990 M332.8 218H903.2', arrow)
text(618, 119, '120 ±0.20', 32)
text(618, 205, '92 ±0.10', 32)
path('M319 260H122 M319 780.8H122')
path('M142 260V780.8', arrow)
rect(60, 491, 165, 58, 'fill="white" stroke="none"')
text(142, 531, '84 ±0.15', 31)
path('M726 459L800 416H1208', leader)
text(1105, 403, 'Ø40 ±0.02', 32)
path('M799 628L828 646H1208', leader)
text(1105, 633, 'Ø68 ±0.05', 32)
path('M312 717L177 868H431', leader)
text(313, 855, '4× Ø10 ±0.05', 32)
path('M964.6 755.4L1073 864H854', leader)
text(952, 851, 'R14 ±0.20', 32)
path('M1263.8 261V198 M1363 258V198 M1263.8 783V879 M1412.6 661V879')
path('M1263.8 205H1363 M1263.8 864H1412.6', arrow)
text(1314, 192, '16 ±0.10', 32)
text(1338, 851, '24 ±0.10', 32)
// Title block and drawing notes.
path('M49 944H1631 M819 944V1071', 'stroke-width="2.6"')
path('M819 1008H1631 M1279 944V1071 M1446 1008V1071 M1049 1008V1071')
text(169, 989, 'GENERAL NOTES', 21, 'font-weight="700"')
text(381, 1036, 'DEBURR ALL EDGES   /   DIMENSIONS IN MILLIMETERS', 20)
text(1049, 987, 'BEARING FLANGE', 32, 'font-weight="bold" letter-spacing="2"')
text(1455, 987, 'OB – 104', 36, 'font-weight="bold" letter-spacing="3"')
text(934, 1048, 'MAT.   AL 6061', 21)
text(1164, 1048, 'FINISH   CNC', 21)
text(1362, 1048, 'REV   A', 21)
text(1539, 1048, 'SIZE   A3', 21)
add('</g></svg>')
const svg = Buffer.from(paths.join('\n'))
await writeFile('public/OB-104.png', await sharp(svg).png().toBuffer())
