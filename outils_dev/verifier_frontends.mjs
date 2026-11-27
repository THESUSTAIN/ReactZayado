#!/usr/bin/env node
// Garde-fou de la séparation des frontends (docs/architecture/SEPARATION-FRONTENDS.md) :
//  - chaque application n'importe que ses propres fichiers, ses dépendances npm et les paquets frontend/paquets ;
//  - les paquets n'importent aucune interface (ni React, ni composant, ni fichier d'une application) ;
//  - aucune application n'importe une autre application.
// Usage : node outils_dev/verifier_frontends.mjs   (code 1 en cas de violation)
import fs from "node:fs";
import path from "node:path";

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const FRONT = path.join(RACINE, "frontend");
const PAQUETS = path.join(FRONT, "paquets");
const APPLIS = ["zayado-frontend", "zayado-admin", "zayado-entreprise"].filter((a) => fs.existsSync(path.join(FRONT, a, "src")));
const EXT = [".tsx", ".ts", ".jsx", ".js", ".mjs", ".css"];
const RX = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s+['"]([^'"]+)['"]|@import\s+['"]([^'"]+)['"]/gm;

function fichiers(dossier) {
  const sortie = [];
  for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
    if (["node_modules", "dist", ".tmp"].includes(e.name)) continue;
    const p = path.join(dossier, e.name);
    if (e.isDirectory()) sortie.push(...fichiers(p));
    else if (EXT.includes(path.extname(e.name))) sortie.push(p);
  }
  return sortie;
}

const dans = (p, d) => p === d || p.startsWith(d + path.sep);
const violations = [];

function verifier(fichier, racineAutorisee, estPaquet, alias) {
  const src = fs.readFileSync(fichier, "utf8");
  for (const m of src.matchAll(RX)) {
    const spec = m[1] || m[2] || m[3] || m[4];
    let cible = null;
    if (spec.startsWith("@zayado/")) {
      const nom = spec.slice("@zayado/".length);
      if (!fs.existsSync(path.join(PAQUETS, nom))) violations.push(`${fichier} : paquet inconnu ${spec}`);
      continue;
    }
    if (spec.startsWith("@/") && alias) cible = path.join(alias, spec.slice(2));
    else if (spec.startsWith(".")) cible = path.resolve(path.dirname(fichier), spec);
    if (cible === null) {
      if (estPaquet && !spec.startsWith("node:") && !(/\.test\.ts$/.test(fichier) && spec === "vitest")) violations.push(`${path.relative(RACINE, fichier)} : un paquet commun n'importe aucune bibliothèque (${spec})`);
      continue;
    }
    const autorise = dans(cible, racineAutorisee) || (!estPaquet && dans(cible, PAQUETS)) || (estPaquet && dans(cible, PAQUETS));
    if (!autorise) violations.push(`${path.relative(RACINE, fichier)} : import hors de son application → ${path.relative(RACINE, cible)}`);
  }
  if (estPaquet && /\.(tsx|jsx|css)$/.test(fichier)) violations.push(`${path.relative(RACINE, fichier)} : un paquet commun ne contient aucune interface`);
}

for (const appli of APPLIS) {
  const racine = path.join(FRONT, appli);
  for (const f of fichiers(path.join(racine, "src"))) verifier(f, racine, false, path.join(racine, "src"));
}
for (const p of fs.existsSync(PAQUETS) ? fs.readdirSync(PAQUETS) : []) {
  const d = path.join(PAQUETS, p);
  if (fs.statSync(d).isDirectory()) for (const f of fichiers(d)) verifier(f, d, true, null);
}

if (violations.length) {
  console.error(`Séparation des frontends : ${violations.length} violation(s)\n` + violations.join("\n"));
  process.exit(1);
}
console.log(`Séparation des frontends : OK (${APPLIS.join(", ")} ; paquets sans interface)`);
