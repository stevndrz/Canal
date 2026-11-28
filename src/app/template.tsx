/**
 * Fundido al cambiar de sección. En `template.tsx` porque Next lo remonta en cada
 * navegación; CSS y no View Transitions, que no existe en las teles viejas.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="app-fade">{children}</div>;
}
