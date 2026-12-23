const utf8 = new TextEncoder()

export function wav(pcm, rate=24000) {
  const bytes = new Uint8Array(44+pcm.length)
  const view = new DataView(bytes.buffer)
  bytes.set(utf8.encode('RIFF'),0)
  bytes.set(utf8.encode('WAVEfmt '),8)
  bytes.set(utf8.encode('data'),36)
  for(const [offset,value] of [[4,pcm.length+36],[16,16],[24,rate],[28,rate*2],[40,pcm.length]]) view.setUint32(offset,value,true)
  for(const [offset,value] of [[20,1],[22,1],[32,2],[34,16]]) view.setUint16(offset,value,true)
  bytes.set(pcm,44)
  return bytes
}
