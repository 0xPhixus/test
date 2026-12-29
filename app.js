"use strict";
const JOURS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const page = document.getElementById("page"), onglets = document.getElementById("onglets");

const coffre = {
  lire(c) { try { return JSON.parse(localStorage.getItem("planning." + c)); } catch { return null; } },
  ecrire(c, v) { try { localStorage.setItem("planning." + c, JSON.stringify(v)); } catch { /* stockage plein ou bloqué */ } },
  effacer(c) { try { localStorage.removeItem("planning." + c); } catch { /* idem */ } },
};
let acces = coffre.lire("acces"), donnees = coffre.lire("donnees");
let vue = "cours", jour = debutJour(new Date()), enCours = false, message = "";

/* Construit un élément ; le texte passe toujours par textContent. */
function el(nom, props = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v == null) continue;
    if (k === "clic") e.addEventListener("click", v);
    else if (k === "style") for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...enfants.flat().filter(x => x != null && x !== false && x !== ""));
  return e;
}
function debutJour(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function plus(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
function cle(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
function lundi(d) { return plus(d, -((d.getDay() + 6) % 7)); }
function versDate(t) { const [a, m, j, h, mi] = t.split(/[-T:]/).map(Number); return new Date(a, m - 1, j, h || 0, mi || 0); }
function heure(d) { return d.getHours() + "h" + (d.getMinutes() ? String(d.getMinutes()).padStart(2, "0") : ""); }
function quantieme(d) { return d.getDate() === 1 ? "1er" : d.getDate(); }
function dateLongue(d) { return `${JOURS[d.getDay()]} ${quantieme(d)} ${MOIS[d.getMonth()]}`; }
function ecart(d) { return Math.round((debutJour(d) - debutJour(new Date())) / 864e5); }
function delai(d) { const n = ecart(d); return n === 0 ? "aujourd’hui" : n === 1 ? "demain" : `dans ${n} jours`; }
function coursDu(d) { const k = cle(d); return donnees.cours.filter(c => c.debut.startsWith(k)); }
function salle(s) { return /^\d+$/.test(s) ? "Salle " + s : s; }
function nombre(t) { const n = parseFloat(String(t).replace(",", ".")); return Number.isFinite(n) ? n : null; }

/* ---------- données ---------- */
async function actualiser() {
  if (!acces || enCours) return;
  enCours = true; dessiner();
  try {
    const r = await fetch(`https://api.github.com/repos/${acces.depot}/contents/donnees.json?ref=donnees`, {
      headers: { Authorization: "Bearer " + acces.cle, Accept: "application/vnd.github.raw+json" }, cache: "no-store",
    });
    if (r.status === 401) message = "Clé refusée ou expirée. Crée-en une nouvelle sur GitHub, puis change-la ici.";
    else if (r.status === 403 || r.status === 404) message = "Dépôt introuvable avec cette clé. Vérifie le nom et l’accès en lecture (Contents).";
    else if (!r.ok) message = `GitHub ne répond pas correctement (erreur ${r.status}). Réessaie plus tard.`;
    else {
      const d = await r.json();
      if (!Array.isArray(d.cours) || !Array.isArray(d.notes)) throw new Error("format");
      donnees = d; message = ""; coffre.ecrire("donnees", d);
    }
  } catch (e) {
    message = e instanceof TypeError ? "Pas de connexion. Tu vois les dernières données enregistrées." : "Données illisibles. Réessaie après le prochain scan.";
  }
  enCours = false; dessiner();
}

function pied() {
  const maj = new Date(donnees.maj), n = -ecart(maj), vieux = Date.now() - maj > 24 * 36e5;
  const quand = n === 0 ? "aujourd’hui" : n === 1 ? "hier" : `le ${quantieme(maj)} ${MOIS[maj.getMonth()]}`;
  return el("footer", { class: "pied" },
    el("p", { class: vieux && "alerte" }, `Dernier scan réussi ${quand} à ${heure(maj)}.` + (vieux ? " Le bot est peut-être en panne." : "")),
    message && el("p", { class: "alerte", role: "status" }, message),
    el("button", { type: "button", class: "lien", clic: actualiser, disabled: enCours }, enCours ? "Actualisation…" : "Actualiser"),
    el("button", { type: "button", class: "lien", clic: reglages }, "Changer la clé"));
}

/* ---------- cours ---------- */
function vueCours() {
  const lun = lundi(jour), liste = coursDu(jour), auj = cle(new Date());
  const nb = coursDu(plus(lun, 5)).length || jour.getDay() === 6 ? 6 : 5;
  const jours = Array.from({ length: nb }, (_, i) => {
    const d = plus(lun, i), cs = coursDu(d), ep = cs.some(c => c.epreuve);
    return el("button", { type: "button", class: cle(d) === auj && "auj", "aria-pressed": String(cle(d) === cle(jour)),
      "aria-label": dateLongue(d) + (ep ? ", épreuve" : cs.length ? "" : ", pas de cours"), clic: () => aller(d) },
      JOURS[d.getDay()].slice(0, 3), el("b", {}, String(d.getDate())), cs.length > 0 && el("i", { class: ep && "ep" }));
  });
  return [
    el("h1", {}, dateLongue(jour)),
    el("div", { class: "semaine" },
      el("button", { type: "button", class: "fleche", "aria-label": "Semaine précédente", clic: () => aller(plus(lun, -7)) }, "‹"),
      el("div", { class: "jours" }, jours),
      el("button", { type: "button", class: "fleche", "aria-label": "Semaine suivante", clic: () => aller(plus(lun, 7)) }, "›")),
    liste.length ? grille(liste) : jourVide(),
    cle(jour) !== auj && liste.length > 0 && el("div", { class: "pied" }, el("button", { type: "button", class: "lien", clic: () => aller(new Date()) }, "Revenir à aujourd’hui")),
  ];
}
function aller(d) { jour = debutJour(d); dessiner(); }

function jourVide() {
  const suivant = donnees.cours.find(c => c.debut > cle(jour) + "T99");
  const d = suivant && versDate(suivant.debut);
  return el("section", { class: "feuille vide" },
    el("p", {}, "Pas de cours ce jour-là."),
    d ? [el("p", { class: "doux" }, `Prochain cours : ${suivant.matiere}, ${dateLongue(d).toLowerCase()} à ${heure(d)}.`),
      el("button", { type: "button", class: "bouton", clic: () => aller(d) }, `Voir le ${quantieme(d)} ${MOIS[d.getMonth()]}`)]
      : el("p", { class: "doux" }, "Aucun cours à venir dans le planning."));
}

function grille(liste) {
  const pos = d => d.getHours() + d.getMinutes() / 60;
  const cs = liste.map(c => ({ ...c, a: pos(versDate(c.debut)), b: pos(versDate(c.fin)) })).sort((x, y) => x.a - y.a);
  const h0 = Math.min(7, Math.floor(cs[0].a)), h1 = Math.max(20, Math.ceil(Math.max(...cs.map(c => c.b))) + 1);
  const fins = [];  // colonnes, si deux cours se chevauchent
  for (const c of cs) { c.col = fins.findIndex(f => f <= c.a); if (c.col < 0) c.col = fins.length; fins[c.col] = c.b; }
  const n = fins.length, largeur = `(100% - var(--marge) - 14px) / ${n}`;
  const g = el("section", { class: "feuille grille", style: { "--n": h1 - h0 } });
  for (let h = h0; h < h1; h++) g.append(el("span", { class: "heure", style: { top: `calc(${h - h0} * var(--h))` } }, h + "h"));
  for (const c of cs) {
    g.append(el("article", { class: "bloc" + (c.epreuve ? " ep" : "") + (c.b - c.a < .75 ? " court" : ""),
      style: { top: `calc(${c.a - h0} * var(--h) + 2px)`, height: `calc(${c.b - c.a} * var(--h) - 3px)`, left: `calc(var(--marge) + 6px + ${c.col} * ${largeur})`, width: `calc(${largeur} - 4px)` } },
      el("h2", {}, c.matiere), el("p", {}, [salle(c.salle), c.type].filter(Boolean).join(", ")),
      el("p", {}, `${heure(versDate(c.debut))} à ${heure(versDate(c.fin))}`), c.info && el("p", {}, c.info)));
  }
  const ici = pos(new Date());
  if (cle(jour) === cle(new Date()) && ici >= h0 && ici <= h1) g.append(el("div", { class: "maintenant", role: "img", "aria-label": "Maintenant", style: { top: `calc(${ici - h0} * var(--h))` } }));
  return g;
}

/* ---------- épreuves ---------- */
function vueEpreuves() {
  const ici = new Date(), liste = donnees.cours.filter(c => c.epreuve && versDate(c.fin) > ici), sortie = [];
  let mois = null, feuille;
  for (const c of liste) {
    const d = versDate(c.debut);
    if (d.getMonth() !== mois) {
      mois = d.getMonth(); feuille = el("section", { class: "feuille" });
      sortie.push(el("h2", { class: "mois" }, MOIS[mois][0].toUpperCase() + MOIS[mois].slice(1)), feuille);
    }
    feuille.append(el("article", { class: "rang" },
      el("div", { class: "m" }, JOURS[d.getDay()].slice(0, 3), el("b", {}, String(d.getDate()))),
      el("div", { class: "c" }, el("h2", {}, c.matiere),
        el("p", {}, `${heure(d)} à ${heure(versDate(c.fin))}, ${salle(c.salle).replace(/^Salle/, "salle") || "salle à préciser"}` + (c.type && c.type !== "Examen" ? `, ${c.type.toLowerCase()}` : "")),
        c.info && el("p", {}, c.info), el("p", { class: "delai" }, delai(d)))));
  }
  return [el("h1", {}, "Épreuves à venir"), sortie.length ? sortie : el("section", { class: "feuille vide" }, el("p", {}, "Aucune épreuve prévue dans le planning."))];
}

/* ---------- notes ---------- */
function vueNotes() {
  const tri = t => (t || "").split("/").reverse().join("");
  const liste = [...donnees.notes].sort((a, b) => tri(b.date).localeCompare(tri(a.date)));
  const pct = n => Math.max(0, Math.min(100, n * 5)) + "%";
  return [el("h1", {}, "Mes notes"), el("section", { class: "feuille" }, liste.length ? liste.map(n => {
    const moi = nombre(n.note), moy = nombre(n.classe), mi = nombre(n.min), ma = nombre(n.max);
    const surVingt = [moi, moy, mi, ma].every(x => x != null && x >= 0 && x <= 20);
    const d = n.date && versDate(n.date.split("/").reverse().join("-"));
    return el("article", { class: "rang note" }, el("div", { class: "m" }, el("b", {}, n.note)),
      el("div", { class: "c" }, el("h2", {}, n.matiere),
        surVingt && el("div", { class: "echelle", role: "img", "aria-label": `Ta note ${n.note}, moyenne ${n.classe}, de ${n.min} à ${n.max}` },
          el("span", { class: "etendue", style: { left: pct(mi), width: `calc(${pct(ma)} - ${pct(mi)})` } }),
          el("span", { class: "moy", style: { left: pct(moy) } }), el("span", { class: "moi", style: { left: pct(moi) } })),
        n.classe && el("p", {}, `Moyenne ${n.classe}, de ${n.min} à ${n.max}`),
        d && el("p", {}, `Épreuve du ${quantieme(d)} ${MOIS[d.getMonth()]}`)));
  }) : el("div", { class: "vide" }, el("p", {}, "Aucune note publiée pour l’instant.")))];
}

/* ---------- réglages ---------- */
function reglages() {
  onglets.hidden = true;
  const proprietaire = location.hostname.endsWith(".github.io") ? location.hostname.split(".")[0] : "";
  const depot = el("input", { id: "depot", name: "username", autocomplete: "username", autocapitalize: "off", autocorrect: "off", spellcheck: "false", required: true, placeholder: "pseudo/nom-du-depot", value: acces?.depot || (proprietaire && proprietaire + "/") });
  const jeton = el("input", { id: "cle", name: "password", type: "password", autocomplete: "current-password", required: true, placeholder: "github_pat_…" });
  const erreur = el("p", { class: "alerte", role: "alert" });
  const f = el("form", { novalidate: true },
    navigator.standalone === false && el("p", { class: "alerte" }, "Tu es dans Safari. Ouvre plutôt l’app depuis son icône : la clé enregistrée ici n’y sera pas."),
    el("p", { class: "doux" }, "Colle ta clé GitHub en lecture seule. Elle reste sur cet iPhone et n’est envoyée qu’à GitHub."),
    el("label", {}, "Dépôt privé", depot), el("label", {}, "Clé", jeton), erreur,
    el("button", { type: "submit", class: "bouton" }, "Ouvrir mon planning"),
    donnees && acces && el("button", { type: "button", class: "lien", clic: () => { saisie = false; dessiner(); } }, "Annuler"),
    acces && el("button", { type: "button", class: "lien rouge", clic: oublier }, "Effacer la clé et les données de cet iPhone"));
  f.addEventListener("submit", async ev => {
    ev.preventDefault();
    const d = depot.value.trim().replace(/^https:\/\/github\.com\//, "").replace(/\/$/, ""), k = jeton.value.trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(d)) { erreur.textContent = "Écris le dépôt sous la forme pseudo/nom-du-depot."; return; }
    if (!/^[\w-]{20,}$/.test(k)) { erreur.textContent = "Cette clé est incomplète. Copie-la en entier depuis GitHub."; return; }
    const avant = acces; acces = { depot: d, cle: k }; message = "";
    const bouton = f.querySelector("[type=submit]"); bouton.disabled = true; bouton.textContent = "Connexion…";
    await actualiser();
    if (message) { erreur.textContent = message; acces = avant; message = ""; bouton.disabled = false; bouton.textContent = "Ouvrir mon planning"; return; }
    coffre.ecrire("acces", acces);
    navigator.storage?.persist?.().catch(() => {});
    if (coffre.lire("acces")?.cle !== k) message = "La clé n’a pas pu être enregistrée. Désactive la navigation privée, sinon il faudra la remettre.";
    vue = "cours"; saisie = false; dessiner();
  });
  saisie = true;
  page.replaceChildren(el("h1", {}, "Planning"), f);
}
let saisie = false;
function oublier() { coffre.effacer("acces"); coffre.effacer("donnees"); acces = donnees = null; reglages(); }

/* ---------- affichage ---------- */
function dessiner() {
  if (saisie) return;  // le formulaire de la clé reste affiché
  if (!acces) return reglages();
  onglets.hidden = !donnees;
  if (!donnees) {
    page.replaceChildren(el("h1", {}, "Planning"), el("div", { class: "pied" }, el("p", { class: message && "alerte" }, message || "Chargement…"),
      el("button", { type: "button", class: "lien", clic: actualiser }, "Réessayer"), el("button", { type: "button", class: "lien", clic: reglages }, "Changer la clé")));
    return;
  }
  for (const b of onglets.children) b.dataset.vue === vue ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
  page.replaceChildren(...{ cours: vueCours, epreuves: vueEpreuves, notes: vueNotes }[vue]().flat().filter(Boolean), pied());
}

onglets.addEventListener("click", e => {
  const v = e.target.dataset?.vue; if (!v) return;
  if (v === "cours" && vue === "cours") jour = debutJour(new Date());
  vue = v; dessiner(); scrollTo(0, 0);
});
let depart = null;
page.addEventListener("touchstart", e => { depart = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
page.addEventListener("touchend", e => {
  if (!depart || vue !== "cours" || saisie || !donnees) return;
  const dx = e.changedTouches[0].clientX - depart[0], dy = e.changedTouches[0].clientY - depart[1];
  if (Math.abs(dx) < 60 || Math.abs(dy) > 45) return;
  let d = plus(jour, dx < 0 ? 1 : -1);
  while (d.getDay() === 0 || (d.getDay() === 6 && !coursDu(d).length)) d = plus(d, dx < 0 ? 1 : -1);
  aller(d);
}, { passive: true });
let vuLe = cle(new Date());
document.addEventListener("visibilitychange", () => {
  if (document.hidden || saisie) return;
  if (vuLe !== cle(new Date())) { vuLe = cle(new Date()); jour = debutJour(new Date()); }
  actualiser();
});
setInterval(() => { if (!document.hidden && vue === "cours" && !saisie && donnees) dessiner(); }, 60000);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
dessiner(); actualiser();
