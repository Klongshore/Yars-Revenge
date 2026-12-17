#!/usr/bin/env node
/*
 * Inlines style.css and the js/ scripts into one self-contained HTML file,
 * handy for sharing the game as a single page.
 * Usage: node tools/build-single.js [output-path]
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function buildSingle() {
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, href) => {
    const css = fs.readFileSync(path.join(ROOT, href), 'utf8');
    return '<style>\n' + css + '</style>';
  });
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => {
    const js = fs.readFileSync(path.join(ROOT, src), 'utf8').replace(/<\/script/gi, '<\\/script');
    return '<script>\n' + js + '</script>';
  });
  return html;
}

if (require.main === module) {
  const out = process.argv[2] || path.join(ROOT, 'dist', 'bramblewing.html');
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, buildSingle());
  console.log('Wrote ' + out);
}

module.exports = { buildSingle };
