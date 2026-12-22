/** Affichage des problèmes de niveaux ; sur GitHub Actions, en annotations sur le fichier de la zone. */
import type { LevelIssue } from '../game/levelCheck';

const onGitHub = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.GITHUB_ACTIONS === 'true';

export function report(issues: readonly LevelIssue[]): void {
  for (const i of issues) {
    const line = `${i.zone} : ${i.message}`;
    if (onGitHub) console.log(`::${i.severity} file=src/zones/${i.zone}.json,title=Niveaux::${line}`);
    else (i.severity === 'error' ? console.error : console.warn)(`[niveaux] ${i.severity === 'error' ? 'ERREUR' : 'avertissement'} ${line}`);
  }
}
