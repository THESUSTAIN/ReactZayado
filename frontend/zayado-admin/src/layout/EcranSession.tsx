import type { ReactNode } from "react";

/** Écran d'attente ou de refus de l'administration (avant l'affichage de la console). */
export function EcranSession({ titre, children, testid }: { titre: string; children?: ReactNode; testid: string }) {
  return (
    <div className="pro-sombre flex min-h-screen flex-col items-center justify-center gap-2 px-6 text-center text-offwhite" data-testid={testid}>
      <img src="/logo-app.png" alt="Zayado" className="mb-4 h-12 w-12 object-contain" />
      <h1 className="text-xl font-semibold">{titre}</h1>
      <div className="max-w-md text-sm text-[#a8b6d1]">{children}</div>
    </div>
  );
}
