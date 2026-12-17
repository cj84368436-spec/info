document.addEventListener('DOMContentLoaded', async () => {
  const hero = document.querySelector('.hero')
  const layers = [...hero.querySelectorAll('.mask-img')]
  const buttons = [...hero.querySelectorAll('.frames button')]
  const caption = hero.querySelector('.frames span')
  const indexLinks = [...document.querySelectorAll('.flow-index a')]
  const photos = [...document.querySelectorAll('.flow-photos figure')]
  const titles = ['공장 전경', '레이저 가공 예시', '절곡 설비', '용접 예시']
  let current = 0
  let trigger, lenis

  function paint(progress) {
    const position = progress * layers.length
    layers.forEach((layer, i) => {
      const amount = Math.min(1, Math.max(0, position - i))
      // Only the layer currently opening needs a new gradient on this frame.
      if (layer.dataset.amount === String(amount)) return
      layer.dataset.amount = amount
      const left = 50 - amount * 50
      const right = 50 + amount * 50
      const deg = 90 + amount * 40
      const mask = amount === 0 || amount === 1 ? 'none' :
        `linear-gradient(${deg}deg, black ${left}%, transparent ${left}%, transparent ${right}%, black ${right}%)`
      layer.style.visibility = amount === 1 ? 'hidden' : 'visible'
      layer.style.maskImage = mask
      layer.style.webkitMaskImage = mask
    })
    const visible = Math.round(position)
    if (visible === current) return
    current = visible
    buttons.forEach((button,i) => button.setAttribute('aria-pressed', i === current))
    caption.textContent = titles[current]
  }

  buttons.forEach((button,i) => button.addEventListener('click', () => {
    const progress = i / layers.length
    if (!trigger) return paint(progress)
    const y = trigger.start + (trigger.end - trigger.start) * progress
    if (lenis) lenis.scrollTo(y, {duration:.85})
    else window.scrollTo({top:y, behavior:'smooth'})
  }))

  // Keep the CDN as the primary source. Retry missing libraries from the static host.
  for (const [name, file] of [['gsap','gsap'], ['ScrollTrigger','ScrollTrigger'], ['Lenis','lenis']]) {
    if (window[name]) continue
    await new Promise(resolve => {
      const script = document.createElement('script')
      script.src = 'assets/vendor/' + file + '.min.js'
      script.onload = script.onerror = resolve
      document.head.append(script)
    })
  }
  if (!window.gsap || !window.ScrollTrigger || !window.Lenis) return
  gsap.registerPlugin(ScrollTrigger)
  ScrollTrigger.config({ignoreMobileResize:true})
  const media = gsap.matchMedia()
  media.add({
    desktop:'(min-width: 961px) and (pointer: fine)',
    short:'(max-height: 480px)',
    reduced:'(prefers-reduced-motion: reduce)',
    any:'all'
  }, context => {
    const {desktop, short, reduced} = context.conditions
    if (reduced || short) return
    // Native touch scrolling avoids a second layer of momentum on phones.
    const tick = time => lenis.raf(time * 1000)
    const modalObserver = new MutationObserver(() => {
      if (document.querySelector('dialog[open]')) lenis.stop()
      else lenis.start()
    })
    if (desktop) {
      lenis = new Lenis({lerp:.095, syncTouch:false})
      document.querySelectorAll('dialog').forEach(dialog =>
        modalObserver.observe(dialog, {attributes:true, attributeFilter:['open']}))
      lenis.on('scroll', ScrollTrigger.update)
      gsap.ticker.add(tick)
      gsap.ticker.lagSmoothing(0)
    }
    const state = {progress:0}
    const animation = gsap.to(state, {
      progress:1, ease:'none', paused:true,
      onUpdate:() => paint(state.progress)
    })
    trigger = ScrollTrigger.create({
      trigger:hero,
      start:'top top',
      end:() => '+=' + Math.round(hero.offsetHeight * (desktop ? 3 : 1.25)),
      pin:true, pinSpacing:true,
      scrub:desktop ? 1 : .22,
      animation,
      onLeave:scrollHeader, onEnterBack:scrollHeader,
      onRefresh:self => { paint(self.progress); scrollHeader() }
    })

    photos.forEach((figure,i) => {
      const active = () => indexLinks.forEach((link,j) => {
        if (i === j) link.setAttribute('aria-current','step')
        else link.removeAttribute('aria-current')
      })
      ScrollTrigger.create({
        trigger:figure, start:'top 60%', end:'bottom 35%',
        onEnter:active, onEnterBack:active
      })
      const print = figure.querySelector('.print')
      const timeline = gsap.timeline({
        scrollTrigger:{
          trigger:figure, start:'top 96%', end:desktop?'top 36%':'top 55%',
          scrub:desktop ? .8 : .18
        }
      })
      timeline.fromTo(print,{clipPath:'polygon(0 0, 0 0, 0 100%, 0 100%)'},
        {clipPath:'polygon(0 0, 100% 0, 76% 100%, 0 100%)',duration:.72,ease:'power1.in'},0)
        .to(print,{clipPath:'polygon(0 0, 100% 0, 100% 100%, 0 100%)',duration:.36,ease:'power2.out'})
        .fromTo(print.querySelector('img'),{scale:1.12},{scale:1,duration:1.15,ease:'power2.out'},0)
        .from(figure.querySelector('figcaption'),{y:26,opacity:0,duration:.55},.56)
    })
    document.querySelectorAll('.gallery button').forEach((button,i) => {
      gsap.from(button.querySelector('.print'),{
        clipPath:'inset(0 0 100% 0)',y:desktop ? 54 : 24,
        duration:desktop ? 1.16 : .75, delay:desktop ? (i%2)*.08 : 0,
        ease:'power3.out',scrollTrigger:{trigger:button,start:'top 97%',once:true}
      })
    })

    // A jump to a section must also interrupt a pending wheel interpolation.
    function jump(event) {
      const link = event.target.closest('a[href^="#"]')
      if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      const target = document.getElementById(link.hash.slice(1))
      if (!target || !lenis) return
      event.preventDefault()
      const offset = -parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)
      history.pushState(null,'',link.hash)
      lenis.scrollTo(target,{offset,duration:1.05,onComplete:() => {
        if (!target.hasAttribute('tabindex')) target.tabIndex=-1
        target.focus({preventScroll:true})
      }})
    }
    document.addEventListener('click',jump)
    const refresh = () => ScrollTrigger.refresh()
    document.querySelectorAll('details').forEach(item=>item.addEventListener('toggle',refresh))
    requestAnimationFrame(refresh)
    return () => {
      document.removeEventListener('click',jump)
      document.querySelectorAll('details').forEach(item=>item.removeEventListener('toggle',refresh))
      gsap.ticker.remove(tick)
      modalObserver.disconnect()
      lenis?.destroy()
      lenis = trigger = null
      paint(0)
      indexLinks.forEach(link => link.removeAttribute('aria-current'))
    }
  })
  // The browser may have followed a deep link before pinSpacing was added.
  const initialTarget = document.getElementById(location.hash.slice(1))
  if (trigger && initialTarget && !hero.contains(initialTarget)) {
    initialTarget.scrollIntoView({behavior:'instant'})
    ScrollTrigger.update()
    scrollHeader()
  }
  document.fonts.ready.then(() => ScrollTrigger.refresh())
})
