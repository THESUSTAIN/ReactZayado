import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Map } from "lucide-react";
import { Sidebar } from "@/zy/components/kairos/Sidebar";
import { Header } from "@/zy/components/kairos/Header";
import { fetchRoadmapPublique } from "@/zy/lib/kairosApi";

/**
 * AUT-13 (tests du 10/12/2026) : « Voir la roadmap » menait à une page inexistante. Cette page affiche la roadmap
 * publique du cockpit (gérée par l'administration, GET /api/roadmap : seuls les éléments visibles).
 */
const STATUTS = { done: ["Disponible", "text-emerald-300"], in_progress: ["En cours", "text-gold"], planned: ["Prévu", "text-offwhite/60"] };

export default function Roadmap() {
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [erreur, setErreur] = useState(false);
  useEffect(() => { fetchRoadmapPublique().then((d) => setItems(d.items || [])).catch(() => setErreur(true)); }, []);
  const trimestres = [...new Set((items || []).map((x) => x.quarter))];

  return (
    <div className="min-h-screen">
      <Sidebar />
      <div className="lg:pl-[96px]">
        <Header title="Roadmap" subtitle="Ce qui arrive dans le cockpit." />
        <main className="mx-auto max-w-3xl px-4 pb-24 pt-4 sm:px-6" data-testid="roadmap">
          <button onClick={() => navigate(-1)} className="mb-4 inline-flex items-center gap-1.5 text-sm text-offwhite/60 hover:text-offwhite"><ArrowLeft size={15} /> Retour</button>
          {erreur ? <p className="text-sm text-offwhite/60">La roadmap n'est pas disponible pour le moment.</p> : null}
          {items === null && !erreur ? <p className="text-sm text-offwhite/60">Chargement…</p> : null}
          {items && !items.length ? <p className="text-sm text-offwhite/60">Aucune nouveauté annoncée pour l'instant.</p> : null}
          {trimestres.map((q) => (
            <section key={q} className="mb-6">
              <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.18em] text-gold"><Map size={15} /> {q}</h2>
              <ul className="space-y-2">
                {items.filter((x) => x.quarter === q).map((x) => {
                  const [lib, cls] = STATUTS[x.status] || STATUTS.planned;
                  return (
                    <li key={x.id} className="glass rounded-2xl p-4">
                      <div className="flex items-start gap-3">
                        <p className="flex-1 text-[14px] font-semibold text-white">{x.title}</p>
                        <span className={`shrink-0 text-[12px] ${cls}`}>{lib}</span>
                      </div>
                      {x.desc ? <p className="mt-1 text-[13px] text-offwhite/65">{x.desc}</p> : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </main>
      </div>
    </div>
  );
}
