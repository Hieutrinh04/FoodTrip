import GuideChat from './GuideChat.jsx'
import { useEffect, useMemo, useState } from 'react'
import { fixtures, paddle } from '../../lib/walkLife.js'

export default function LifePanel({ input, scene, landmark, lang, hidden }) {
  const items=useMemo(()=>fixtures(landmark.id,scene),[landmark.id,scene])
  const [mode,setMode]=useState('')
  const vi=lang==='vi'
  const names=vi?{door:'Mở cửa',sit:'Ngồi ghế',boat:'Lên thuyền',talk:'Trò chuyện với An'}:
    {door:'Open door',sit:'Sit down',boat:'Board boat',talk:'Talk to An'}
  useEffect(()=>{
    const c=input.current
    const finish=(failed=false)=>{
      c.life=null
      c.endFixture?.()
      setMode(failed?'error':'')
    }
    c.startLife=item=>{
      if (c.life || c.aerial || !c.walkToFixture) return
      c.life={...item,age:0,blend:0,phase:0,offset:0,strokes:0,fact:0}
      setMode('walking')
      c.walkToFixture(item)
    }
    c.fixtures=items
    c.finishLife=finish
    c.lifeLimit=()=>setMode('limit')
    c.lifeReady=()=>setMode(c.life.kind)
    c.leaveLife=()=>{
      if (!c.life?.active) return finish()
      c.life.leaving=true
      setMode('leaving')
    }
    return ()=>{delete c.fixtures; delete c.startLife; delete c.lifeReady; delete c.lifeLimit; delete c.finishLife; delete c.leaveLife; c.life=null}
  },[input,items,lang,landmark])
  const button=(label,onClick,key=label)=><button type="button" key={key} onClick={onClick}>{label}</button>
  return <div className="life-panel" data-mode={mode} hidden={hidden}>
    {!mode ? button(vi?'Tương tác':'Interact',()=>setMode('menu')) :
      <div className="life-menu">
        {mode==='menu' && items.map((item,i)=>button(names[item.kind]+(item.kind==='sit'?' '+i:''),()=>input.current.startLife(item),item.id))}
        {mode==='error' && <p>{vi?'Chưa tìm được đường. Thử lại gần hơn.':'No path. Try moving closer.'}</p>}
        {mode==='walking' && <strong>{vi?'Đang đi tới…':'Approaching…'}</strong>}
        {mode==='door' && <strong>{vi?'Đang mở cửa…':'Opening…'}</strong>}
        {mode==='leaving' && <strong>{vi?'Đang trở lại…':'Returning…'}</strong>}
        {mode==='limit' && <strong>{vi?'Đã đến cuối tuyến':'End of route'}</strong>}
        {mode==='boat' && button(vi?'Chèo một nhịp':'Paddle',()=>paddle(input.current.life))}
        {mode==='talk' && !hidden && <GuideChat input={input} landmark={landmark} scene={scene} lang={lang}/>}
        {mode!=='leaving' && button(mode==='boat'||mode==='limit'?(vi?'Về bến':'Dock'):mode==='sit'?(vi?'Đứng lên':'Stand up'):mode==='walking'?(vi?'Dừng':'Stop'):(vi?'Đóng':'Close'),()=>input.current.life?input.current.leaveLife():setMode(''))}
      </div>}
  </div>
}
