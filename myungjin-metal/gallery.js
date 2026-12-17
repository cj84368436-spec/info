const specimens = [...document.querySelectorAll('.object img')]
const profiles = [...document.querySelectorAll('.profiles button')]
profiles.forEach((button, i) => button.onclick = () => {
  profiles.forEach((item, j) => {
    item.setAttribute('aria-pressed', i === j)
    specimens[j].hidden = i !== j
  })
  if (!reduce.matches && !document.querySelector('.object.live')) specimens[i].animate([
    {opacity:.1,transform:'translateY(12px) rotate(-4deg) scale(.94)'},
    {opacity:1,transform:'none'}
  ],{duration:680,easing:'cubic-bezier(.18,.74,.21,1)'})
})

document.querySelectorAll('.rail').forEach(rail => {
  const track = rail.querySelector('.gallery')
  const [back, next] = rail.querySelectorAll('.paging button')
  const count = rail.querySelector('output')
  const stride = () => track.children[1].offsetLeft - track.children[0].offsetLeft
  function sync() {
    const first = Math.round(track.scrollLeft / stride())
    back.disabled = track.scrollLeft < 1
    next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1
    const total = track.children.length
    const last = next.disabled ? total : first + 1
    count.value = last + ' / ' + total
  }
  function move(direction) {
    track.scrollBy({left:direction * stride(),behavior:reduce.matches?'instant':'smooth'})
  }
  back.onclick = () => move(-1)
  next.onclick = () => move(1)
  track.addEventListener('scroll',sync)
  new ResizeObserver(sync).observe(track)
  sync()
})

document.addEventListener('DOMContentLoaded', async () => {
  const indexLinks = [...document.querySelectorAll('.flow-index a')]
  const photos = [...document.querySelectorAll('.flow-photos figure')]
  let lenis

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
    gsap.to('.identity h1 b',{xPercent:i=>i ? 9 : -12,ease:'none',
      scrollTrigger:{trigger:'.cover',start:'top top',end:'bottom top',scrub:.65}})
    gsap.to('.object',{
      yPercent: desktop ? -8 : -4, rotation:desktop ? 6 : 3, ease:'none',
      scrollTrigger:{trigger:'.cover',start:'top top',end:'bottom top',scrub:.65}
    })
    gsap.fromTo('.plant',{clipPath:'inset(0 12% 0 12%)'},
      {clipPath:'inset(0 0% 0 0%)',ease:'none',
       scrollTrigger:{trigger:'.plant',start:'top bottom',end:'top 10%',scrub:.45}})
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
    // A jump to a section must also interrupt a pending wheel interpolation.
    function jump(event) {
      const link = event.target.closest('a[href^="#"]')
      if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      const target = document.getElementById(link.hash.slice(1))
      if (!target || !lenis || link.closest('dialog')) return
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
      lenis = null
      indexLinks.forEach(link => link.removeAttribute('aria-current'))
    }
  })
  document.fonts.ready.then(() => ScrollTrigger.refresh())
})
