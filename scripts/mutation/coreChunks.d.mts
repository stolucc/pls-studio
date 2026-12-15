export interface CoreChunk {
  name: string;
  file: string;
  lines?: [number, number];
}
export const CORE_CHUNKS: CoreChunk[];
export const CHUNK_TESTS: string;
export const chunkMutate: (chunk: CoreChunk) => string;
export const chunkDir: string;
