import { en } from '../i18n/en';
import type { ArtifactRecord } from './types';

/** Hooks and MCP servers often have no description field; give them a readable one. */
export function describeArtifact(item: ArtifactRecord): string {
  if (item.description) return item.description;
  if (item.kind === 'hook') return en.artifact.hookDescription(item.name);
  if (item.kind === 'mcp') return en.artifact.mcpDescription(item.name);
  return '';
}
