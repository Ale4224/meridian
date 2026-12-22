/* Inlines src/ into dist/index.html (open it anywhere) and dist/meridian.html (fragment for publishing). */
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), r = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const head = `<title>Meridian</title>
<meta name="claude:search" content="Meridian is a browser incremental game about an orrery. You buy orbiting bodies, choose gears that set how often each one crosses a line, and earn light when several cross on the same beat. Prestiging records your rhythm onto a disc that plays along with the next run. Dark green enamel watch-dial look, with generated music. Also: idle game, clicker, rhythm, planets.">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Alegreya+Sans:wght@400;700&family=Federo&display=swap">
<style>
${r('style.css')}</style>`;
const body = `${r('body.html')}<script>\n${r('engine.js')}</script>\n<script>\n${r('audio.js')}</script>\n<script>\n${r('ui.js')}</script>\n`;
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/meridian.html'), head + '\n' + body);
fs.writeFileSync(path.join(root, 'dist/index.html'), `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n<style>body{margin:0}[hidden]{display:none!important}</style>\n${head}\n</head>\n<body>\n${body}</body>\n</html>\n`);
console.log('built', fs.statSync(path.join(root, 'dist/index.html')).size, 'bytes');
