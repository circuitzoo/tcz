import type { GraphData } from '$lib/types.js';
import { applySandboxEdits, type SandboxEdit } from '$lib/data/sandbox-transforms.js';

self.onmessage = ({ data }: MessageEvent<{ id: number; base: GraphData; edits: SandboxEdit[] }>) => {
  const result = applySandboxEdits(data.base, data.edits, { proofMode: 'eager' });
  self.postMessage({ id: data.id, result });
};
