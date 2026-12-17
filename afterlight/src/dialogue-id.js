// 64-bit FNV-1a over one unambiguous UTF-8 pair. Do not normalize punctuation
// or whitespace. The exact on-screen wording is the recording's identity.
const encoder = new TextEncoder();

export function dialogueId(speaker, text) {
  let hash = 0xcbf29ce484222325n;
  for (const byte of encoder.encode(JSON.stringify([speaker, text]))) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, '0');
}
