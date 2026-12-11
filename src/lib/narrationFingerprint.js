/** Same text must always address the same recording; changed copy needs a
 * fresh recording rather than silently playing an older description. */
export function narrationFingerprint(chunks) {
  let hash=2166136261
  for(const char of chunks.join('\n')){
    for(let i=0;i<char.length;i++)hash=Math.imul(hash^char.charCodeAt(i),16777619)
  }
  return (hash>>>0).toString(16).padStart(8,'0')
}
