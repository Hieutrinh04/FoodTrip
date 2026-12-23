import { Microphone } from '@phosphor-icons/react'
import { listenToGuest } from '../../lib/guideMic.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { introStory, narrationScript, stopStory } from '../../data/walkStories.js'
import { recordedNarration } from '../../lib/recordedTourNarrator.js'
import { guideReply, requestedStop } from '../../lib/walkLife.js'
import { GuideVoice } from '../../lib/guideVoice.js'
import { hasSupabase, supabase, supabaseConfig } from '../../lib/supabaseClient.js'
import { conversationHistory, redact } from '../../../supabase/functions/_shared/assistant/conversation.js'

export default function GuideChat({ input, landmark, scene, lang }) {
  const vi = lang === 'vi'
  const [reply, setReply] = useState(() => guideReply(landmark, lang, 'hello', 0))
  const [source, setSource] = useState('')
  const [mic,setMic]=useState('')
  const [heard,setHeard]=useState('')
  const draft=useRef('')
  const capture=useRef(null)
  const [pending, setPending] = useState(false)
  const [voice] = useState(()=>new GuideVoice(supabaseConfig))
  const [auto, setAuto] = useState(()=>{
    try { return localStorage.getItem('foodtrip.an.auto')!=='off' } catch { return true }
  })
  const autoRef=useRef(auto), signed=useRef(null), allowPlay=useRef(false)
  const [preparing,setPreparing]=useState(false)
  const [playing, setPlaying] = useState(false)
  const [warning, setWarning] = useState('')
  const [selected, setSelected] = useState('intro')
  const history = useRef([]), request = useRef(null), speech = useRef(null), textBox = useRef(null)
  const tracks = useMemo(() => [null, ...scene.spots].map(spot => {
    const id = spot?.id ?? 'intro'
    const story = spot ? stopStory(landmark.id, spot, 'vi') : introStory(landmark)
    const script = narrationScript(story, spot?.kind, 'vi')
    const audio = recordedNarration(landmark.id + ':' + id + ':vi', script)
    return { id, title: story?.title, text: script.slice(1).join(' '), src: audio?.src }
  }).filter(track => track.src), [landmark, scene])

  useEffect(() => {
    const controls = input.current
    controls.stopTourVoice?.()
    const stop = () => {
      allowPlay.current=false
      speech.current?.()
      voice.stop()
      if (capture.current && (document.hidden || capture.current.active)) capture.current.cancel()
    }
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    return () => {
      capture.current?.cancel()
      request.current?.abort()
      stop()
      voice.clear()
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [input,voice])
  useEffect(() => { if (textBox.current) textBox.current.scrollTop = 0 }, [reply, pending])

  function playAnswer() {
    const job=input.current.life
    if (!signed.current || !job || document.hidden) return
    speech.current?.()
    setWarning('')
    const stop=()=>{
      voice.stop()
      job.speaking=false
      setPreparing(false)
      setPlaying(false)
      speech.current=null
    }
    speech.current=stop
    voice.play(signed.current,status=>{
      if (status==='loading') return setPreparing(true)
      if (status==='playing') {
        job.speaking=true
        setPreparing(false)
        setPlaying(true)
        return
      }
      stop()
      if (status==='blocked') setWarning('Bấm Nghe lại để trình duyệt cho phép phát âm thanh.')
      if (status==='error') setWarning('Chưa tạo được giọng đọc. Hãy thử nghe lại hoặc chọn Thuyết minh.')
    })
  }

  function toggleAuto() {
    const next=!autoRef.current
    autoRef.current=next
    setAuto(next)
    try { localStorage.setItem('foodtrip.an.auto',next?'on':'off') } catch { /* session only */ }
    if (!next) {
      if (source==='AI') speech.current?.()
    } else if (pending) {
      allowPlay.current=true
      voice.unlock()
    } else if (source==='AI' && signed.current) {
      if (!voice.src) voice.unlock()
      playAnswer()
    }
  }

  function speak(track) {
    if (!track && signed.current && source==='AI') {
      if (!voice.src) voice.unlock()
      playAnswer()
      return
    }
    speech.current?.()
    const job = input.current.life
    if (!job) return
    const synth = window.speechSynthesis
    const deviceVoice = !track && synth?.getVoices().find(v => v.lang.toLowerCase().startsWith(vi?'vi':'en'))
    if (!track && (!deviceVoice || synth.speaking || !window.SpeechSynthesisUtterance)) {
      setWarning(vi?'Chưa có giọng đọc phù hợp. Bạn vẫn có thể nghe bản thuyết minh.':'No matching voice available. Try the recorded tour.')
      return
    }
    const audio = track ? new Audio(track.src) : new SpeechSynthesisUtterance(reply)
    const stop = () => {
      if (speech.current !== stop) return
      speech.current = null
      audio.onended = audio.onend = audio.onerror = null
      if (track) audio.pause()
      else synth.cancel()
      job.speaking = false
      setPlaying(false)
    }
    const fail = () => {
      if (speech.current !== stop) return
      stop()
      setWarning(vi?'Không phát được âm thanh. Thử lại nhé.':'Playback failed. Please retry.')
    }
    speech.current = stop
    job.speaking = true
    setPlaying(true)
    setWarning('')
    audio.onerror = fail
    if (track) {
      setReply(track.title+' · '+track.text)
      setSource('recording')
      history.current = [...history.current, {role:'assistant', text:track.text}].slice(-6)
      audio.onended = stop
      audio.play().catch(fail)
    } else {
      audio.voice = deviceVoice
      audio.lang = deviceVoice.lang
      audio.onend = stop
      synth.speak(audio)
    }
  }

  function respond(q, answer, type) {
    const job = input.current.life
    if (!job) return
    job.spoke = job.age
    history.current = [...history.current, {role:'user',text:q}, {role:'assistant',text:answer}].slice(-6)
    setReply(answer)
    setSource(type)
  }

  function listen() {
    const job=input.current.life
    if (!job || capture.current || request.current) return
    speech.current?.()
    voice.stop()
    if (autoRef.current) voice.unlock()
    setWarning('')
    setHeard('')
    setMic('opening')
    job.listening=true
    const finish=()=>{
      capture.current=null
      job.listening=false
      setMic('')
    }
    const turn=listenToGuest(supabaseConfig, state=>{
      capture.current.active=true
      job.listening=state==='listening'
      setMic(state)
    }, text=>{
      finish()
      if(input.current.life!==job || document.hidden || job.leaving)return
      setHeard(text)
      ask(text,false,true)
    }, message=>{
      finish()
      setWarning(message)
    })
    capture.current={send:turn.send,cancel:()=>{turn.cancel();finish()}}
  }

  async function ask(value, quick = false, spoken = false) {
    const job = input.current.life, q = value.trim()
    if (!job || !q || request.current || capture.current) return
    if (!spoken) setHeard('')
    speech.current?.()
    setWarning('')
    signed.current=null
    if (!spoken) voice.clear()
    allowPlay.current=vi && autoRef.current && !quick
    if (allowPlay.current && !spoken) voice.unlock()
    const stop = requestedStop(scene, q)
    if (stop && tracks.some(track=>track.id===stop.id)) setSelected(stop.id)
    const local = () => {
      const story = stop && stopStory(landmark.id, stop, lang)
      if (story) return story.title+' · '+story.story+' '+story.notice
      const answer = guideReply(landmark, lang, q, job.fact)
      if (/thú vị|fact/i.test(q)) job.fact++
      return answer
    }
    if (quick) return respond(q, local(), 'local')
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    const timer = setTimeout(() => controller.abort('timeout'), 18000)
    let result, ticket
    try {
      if (hasSupabase) {
        const {data, error} = await supabase.functions.invoke('walk-guide', {
          body:{placeId:landmark.id, lang, message:redact(q), history:conversationHistory(history.current)},
          signal:controller.signal,
        })
        if (!error && typeof data?.reply === 'string') {
          result=data.reply.trim()
          ticket=data.ticket
        }
      }
    } catch { /* Use the on-device story when offline. */ }
    finally { clearTimeout(timer); request.current = null }
    if (input.current.life !== job || (controller.signal.aborted && controller.signal.reason !== 'timeout')) return
    setPending(false)
    respond(q, result || local(), result ? 'AI' : 'offline')
    if (vi && result && ticket) {
      signed.current={...ticket,text:result}
      if (allowPlay.current && autoRef.current) playAnswer()
    }
  }

  return <>
    <p ref={textBox} className="guide-reply" aria-live="polite">
      <b>An · {landmark.name[lang]}</b> {source==='AI' && <small>AI</small>}<br/>
      {heard && <span className="an-heard">Bạn vừa hỏi “{heard}”<br/></span>}
      {pending ? (vi?'An đang trả lời…':'An is replying…') : reply}
    </p>
    {source==='offline' && !pending && <small>{vi?'AI tạm thời chưa phản hồi. An đang dùng tư liệu có sẵn.':'AI unavailable. Showing a local response.'}</small>}
    {mic ? <div className="an-listening">
      <strong role="status">{mic==='opening'?'Đang mở micro…':mic==='listening'?'An đang nghe…':'Đang nhận diện tiếng Việt…'}</strong>
      {mic==='listening' && <button type="button" onClick={()=>capture.current?.send()}>Gửi ngay</button>}
      <button type="button" onClick={()=>capture.current?.cancel()}>Huỷ</button>
    </div> : <>
    <div className="guide-choices">
      {(vi?['Giới thiệu','Lịch sử','Điều thú vị']:['About','History','Fun fact']).map(q =>
        <button key={q} disabled={pending} onClick={()=>ask(q,true)}>{q}</button>)}
    </div>
    <form onSubmit={e=>{
      e.preventDefault()
      const field=e.currentTarget.elements.namedItem('question')
      if (!field.value.trim() || pending) return
      ask(field.value)
      field.value=draft.current=''
    }}>
      {vi && <button className="an-mic" type="button" aria-label="Nói với An" title="Nói với An" aria-describedby="an-mic-help" disabled={pending} onClick={listen}><Microphone size={21} weight="fill"/></button>}
      <input name="question" defaultValue={draft.current} onChange={e=>{draft.current=e.target.value}} maxLength={500} placeholder={vi?'Hỏi An bằng tiếng Việt…':'Ask An…'} aria-label={vi?'Hỏi An':'Ask An'}/>
      <button disabled={pending}>{vi?'Gửi':'Send'}</button>
    </form>
    {vi && <small id="an-mic-help">Bấm micro để nói tối đa 20 giây. Khi bạn ngừng nói, FoodTrip gửi âm thanh tới Gemini để nhận diện.</small>}
    {tracks.length>0 && <div className="guide-recording">
      <select aria-label={vi?'Điểm thuyết minh':'Narration stop'} value={selected} disabled={pending} onChange={e=>{speech.current?.();setSelected(e.target.value)}}>
        {tracks.map(t=><option value={t.id} key={t.id}>{t.title}</option>)}
      </select>
      <button disabled={pending} onClick={()=>speak(tracks.find(t=>t.id===selected))}>{vi?'Thuyết minh':'Listen (VI)'}</button>
    </div>}
    {warning && <small role="status">{warning}</small>}
    {vi && <button className="an-auto" aria-pressed={auto} onClick={toggleAuto}>Tự đọc AI {auto?'bật':'tắt'}</button>}
    {preparing ? <button onClick={()=>speech.current?.()}>Đang tạo giọng · Dừng</button>
      : playing ? <button onClick={()=>speech.current?.()}>{vi?'Dừng nghe':'Stop audio'}</button>
      : source!=='recording' && !pending && <button onClick={()=>speak()}>{vi?(source==='AI'?'Nghe lại':'Đọc câu trả lời'):'Read aloud'}</button>}
    </>}
  </>
}
