/** "2026-12-20T10:00:00+02:00" → "2026-12-20"; null stays null. */
export function formatDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^\d{4}-\d{2}-\d{2}/.exec(value);
  return match ? match[0] : value;
}

export const shortSha = (sha: string) => sha.slice(0, 7);

/** GitHub blob URL of a plugin's README, used to resolve relative links inside it. */
export function readmeUrl(pluginGithubUrl: string): string {
  return `${pluginGithubUrl.replace('/tree/', '/blob/')}/README.md`;
}

export function compatibilityUrl(pluginGithubUrl: string): string {
  return `${pluginGithubUrl.replace('/tree/', '/blob/')}/COMPATIBILITY.md`;
}

/** URL of a file inside a component's directory on GitHub (for skill scripts and references). */
export function siblingUrl(fileUrl: string, relative: string): string {
  return new URL(relative.split('/').map(encodeURIComponent).join('/'), fileUrl).href;
}
