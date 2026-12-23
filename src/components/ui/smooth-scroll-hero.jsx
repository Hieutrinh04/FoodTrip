import { useEffect, useRef, useState } from 'react'
import { useMotionPreference } from '../../motion/MotionPreference.jsx'
import { lightEffects } from '../../lib/motionPreference.js'

function SmoothScrollHeroBackground({ scrollHeight, desktopVideo, mobileImage, poster }) {
  const { effective } = useMotionPreference()
  const videoRef = useRef(null)
  const [desktop, setDesktop] = useState(false)
  const showVideo = desktop && effective === 'on'

  useEffect(() => {
    if (lightEffects()) return
    const query = window.matchMedia('(min-width: 768px) and (hover: hover) and (pointer: fine)')
    const update = () => setDesktop(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const pauseWhenHidden = () => { if (document.hidden) video.pause() }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) video.pause()
    })
    observer.observe(video)
    document.addEventListener('visibilitychange', pauseWhenHidden)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', pauseWhenHidden)
    }
  }, [showVideo])

  return (
    <div className="absolute inset-0 overflow-hidden bg-black" aria-hidden="true">
      <div className="ft-hero-media absolute inset-0" style={{ '--hero-range': (scrollHeight + 500) + 'px' }}>
        {showVideo ? (
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            src={desktopVideo}
            poster={poster}
            onMouseEnter={event => event.currentTarget.play().catch(() => {})}
            onMouseLeave={event => event.currentTarget.pause()}
            loop muted playsInline preload="none"
          />
        ) : (
          <img className="h-full w-full object-cover" src={mobileImage} alt="" />
        )}
      </div>
    </div>
  )
}

const SmoothScrollHero = ({
  scrollHeight = 1500,
  desktopVideo,
  mobileImage,
  poster,
  children,
}) => {
  return (
    <div className="relative isolate overflow-hidden rounded-3xl">
      <div className="relative">
        <SmoothScrollHeroBackground
          scrollHeight={scrollHeight}
          desktopVideo={desktopVideo}
          mobileImage={mobileImage}
          poster={poster}
        />
        {children && (
          <div className="pointer-events-none relative z-10 flex min-h-[288px] items-center bg-gradient-to-r from-black/80 via-black/45 to-black/25 sm:via-black/35 sm:to-transparent sm:min-h-[320px] md:min-h-[360px]">
            {children}
          </div>
        )}
      </div>
    </div>
  )
}

export default SmoothScrollHero
