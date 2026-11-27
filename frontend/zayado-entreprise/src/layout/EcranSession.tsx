import type { ReactNode } from "react";

/** Écran d'attente, de refus ou d'information de l'application Entreprise. */
export function EcranSession({ titre, children, testid, integre = false }: { titre: string; children?: ReactNode; testid: string; integre?: boolean }) {
  return (
    <div className={`${integre ? "min-h-[70vh]" : "pro-sombre min-h-screen"} flex flex-col items-center justify-center gap-2 px-6 text-center text-offwhite`} data-testid={testid}>
      <img src="/logo-app.png" alt="Zayado" className="mb-4 h-12 w-12 object-contain" />
      <h1 className="text-xl font-semibold">{titre}</h1>
      <div className="max-w-md text-sm text-[#a8b6d1]">{children}</div>
    </div>
  );
}
