const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

// The words the script writes into the page, in the page's language (/pl/ is the Polish page)
const say = document.documentElement.lang === 'pl' ? {
  play: 'Odtwórz', pause: 'Pauza', enlarge: 'Powiększ', close: 'Zamknij',
  sending: 'Wysyłanie…',
  sent: 'Dzięki, wiadomość jest w drodze. Wkrótce odpiszę e-mailem.',
  failed: 'Nie udało się wysłać. Spróbuj jeszcze raz albo napisz na artur.g.perec@gmail.com.',
} : {
  play: 'Play', pause: 'Pause', enlarge: 'Enlarge', close: 'Close',
  sending: 'Sending…',
  sent: 'Thanks, your message is on its way. I’ll reply by email soon.',
  failed: 'That didn’t go through. Please try again, or email me at artur.g.perec@gmail.com.',
}

function whenLoaded(run) {
  if (document.readyState === 'complete') run()
  else addEventListener('load', run, { once: true })
}

requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('is-ready')))

// Site bar: it slides in once the hero (which has its own nav) is behind, and marks the project being read
const siteBar = document.querySelector('.site-bar')
const siteMenu = siteBar.querySelector('.site-bar-menu')

// It reads where the hero really is rather than trusting the observer's entry, which can be stale during a reload
const hero = document.querySelector('.hero')
new IntersectionObserver(() => {
  const past = hero.getBoundingClientRect().bottom <= siteBar.offsetHeight
  siteBar.classList.toggle('is-shown', past)
  if (!past) siteMenu.open = false
  drawTheme()
}, { rootMargin: `-${siteBar.offsetHeight}px 0px 0px 0px`, threshold: [0, .05, .1] }).observe(hero)

const watchProject = new IntersectionObserver(entries => entries.forEach(entry => {
  siteBar.querySelectorAll(`ul a[href="#${entry.target.id}"]`).forEach(link =>
    entry.isIntersecting ? link.setAttribute('aria-current', 'location') : link.removeAttribute('aria-current'))
}), { rootMargin: '-45% 0px -54% 0px' })
document.querySelectorAll('.project, #about').forEach(part => watchProject.observe(part))

// Over a coloured section the bar takes the colour of the part right under it, and gives it back to the page after it
const toned = document.querySelectorAll('#work .work-title, #work .project, .letter-head, .letter-body')
const under = new Set()
function drawTone() {
  const part = [...under].pop()
  siteBar.classList.toggle('is-toned', Boolean(part))
  if (part) {
    const style = getComputedStyle(part)
    siteBar.style.setProperty('--tone', style.getPropertyValue('--bar') || style.getPropertyValue('--c')) // --bar: where a changing colour is heading
    siteBar.style.setProperty('--tone-accent', style.getPropertyValue('--accent'))
  }
  drawTheme()
}
const watchTone = new IntersectionObserver(entries => {
  entries.forEach(entry => under[entry.isIntersecting ? 'add' : 'delete'](entry.target))
  drawTone()
}, { rootMargin: '-8% 0px -91% 0px' })
document.querySelector('.temps').addEventListener('change', drawTone) // Dozelight's section changes colour with the mode
toned.forEach(part => watchTone.observe(part))

// The phone menu closes once a project is picked, or with Escape
siteMenu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => { siteMenu.open = false }))
siteMenu.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !siteMenu.open) return
  siteMenu.open = false
  siteMenu.querySelector('summary').focus()
})

// A click on a project's picture opens it as large as the screen allows; a click, the cross or Escape closes it
const viewer = document.createElement('dialog')
viewer.className = 'viewer'
viewer.innerHTML = `<span class="viewer-picture"><img alt=""></span><button class="viewer-close" type="button" aria-label="${say.close}" title="${say.close}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 3 10 10m0-10L3 13"/></svg></button>`
viewer.addEventListener('click', () => viewer.close())
document.body.append(viewer)

document.querySelectorAll('.shots img').forEach(img => {
  const shot = document.createElement('button')
  shot.type = 'button'
  shot.className = 'shot'
  shot.title = say.enlarge
  shot.setAttribute('aria-label', `${say.enlarge}: ${img.alt}`)
  const picture = document.createElement('span')
  picture.className = 'shot-picture'
  const live = 'live' in img.dataset // tinted by the mode picked in Dozelight's demo, here and in the viewer
  picture.classList.toggle('is-live', live)
  img.replaceWith(shot)
  picture.append(img)
  shot.append(picture)
  shot.insertAdjacentHTML('beforeend', '<span class="shot-icon"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2H14v4.5M14 2 9 7M6.5 14H2V9.5M2 14l5-5"/></svg></span>')
  shot.addEventListener('click', () => {
    const large = viewer.querySelector('img')
    large.width = img.getAttribute('width')
    large.height = img.getAttribute('height')
    large.alt = img.alt
    large.src = img.srcset.split(',').pop().trim().split(' ')[0] // the largest file
    viewer.setAttribute('aria-label', img.alt)
    viewer.style.setProperty('--ratio', img.getAttribute('width') / img.getAttribute('height'))
    viewer.style.setProperty('--c', getComputedStyle(shot).getPropertyValue('--c'))
    viewer.querySelector('.viewer-picture').classList.toggle('is-live', live)
    viewer.showModal()
    viewer.scrollTo(0, 0)
  })
})

// Phones get the vertical cuts, so they get their posters too; only the one this screen needs is fetched
const phoneScreen = matchMedia('(max-width: 899px)').matches

// A video counts as watched only while most of it is on screen, so it pauses as soon as the visitor scrolls on
// to another section. Measured against the screen too, so a video taller than the screen can still play.
const VIEW_STEPS = [0, 0.2, 0.4, 0.6, 0.8, 1]
const mostlyOnScreen = entry =>
  entry.isIntersecting && entry.intersectionRect.height >= 0.6 * Math.min(entry.boundingClientRect.height, entry.rootBounds.height)

// One player for each film: it plays only while on screen, the button and a click on the picture pause it,
// and the sound button (where there is one) unmutes it. Films marked data-restart start from the top with sound.
function player(video, toggle, sound, { startAfterLoad = false } = {}) {
  let paused = reduceMotion
  let visible = false
  video.controls = false
  toggle.parentElement.hidden = false
  video.poster = phoneScreen ? video.dataset.posterPhone : video.dataset.poster

  function sync() {
    if (visible && !paused) {
      video.preload = 'auto'
      video.play().catch(() => {})
    } else {
      video.pause()
    }
    toggle.classList.toggle('is-paused', paused) // shows the play icon
    toggle.title = paused ? say.play : say.pause
    toggle.setAttribute('aria-label', toggle.title)
  }

  function flip() {
    paused = !paused
    sync()
  }

  toggle.addEventListener('click', flip)
  video.addEventListener('click', flip)

  // Browsers only allow sound after a tap, so the film starts muted and this button unmutes it
  sound?.addEventListener('click', () => {
    video.muted = !video.muted
    sound.setAttribute('aria-pressed', String(!video.muted))
    if (!video.muted) {
      if ('restart' in video.dataset) video.currentTime = 0
      paused = false
    }
    sync()
  })

  sync()
  const watch = () => new IntersectionObserver(([entry]) => {
    visible = mostlyOnScreen(entry)
    sync()
  }, { threshold: VIEW_STEPS }).observe(video)
  if (startAfterLoad) whenLoaded(watch)
  else watch()
}

// Hero: the showreel, without sound, starts by itself once the page has loaded. Its poster is its first frame.
const showreel = document.querySelector('.hero-film video')
player(showreel, document.querySelector('.hero-toggle'), null, { startAfterLoad: true })

// The hero's background follows the film, frame by frame: the colours of its edges (as a browser paints them) for the
// overview, the five projects and the overview again. The camera first moves at 1.9 s, then every 5.29 s, for 1.15 s
// (OPEN, MOVE + STOP and MOVE in the showreel's source, which mixes its colours the same way).
const FILM = [[10, 25, 26], [26, 25, 16], [31, 17, 18], [26, 26, 17], [17, 22, 35], [30, 24, 14], [10, 25, 26]]
let filmColour = ''
function followFilm() {
  const t = Math.max(0, showreel.currentTime - 1.9)
  const i = Math.min(5, Math.floor(t / 5.29))
  const x = Math.min(1, (t - i * 5.29) / 1.15)
  const k = x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2
  const colour = `rgb(${FILM[i].map((v, n) => Math.round(v + (FILM[i + 1][n] - v) * k))})`
  if (colour !== filmColour) hero.style.setProperty('--film', filmColour = colour)
}
if ('requestVideoFrameCallback' in showreel) {
  const next = () => showreel.requestVideoFrameCallback(() => { followFilm(); next() })
  next()
} else showreel.addEventListener('timeupdate', followFilm)

// Work and Video production: the 49 trailer and the film, each with its own buttons
document.querySelectorAll('.project-video').forEach(media =>
  player(media.querySelector('video'), media.querySelector('.video-toggle'), media.querySelector('.video-sound')))

// Entrances: the parts of each section rise in turn as the section arrives
const groups = new Map()
document.querySelectorAll('[data-rise]').forEach(el => {
  const group = el.closest('article, section, .hero') || document.body
  if (!groups.has(group)) groups.set(group, [])
  const list = groups.get(group)
  el.style.setProperty('--i', list.length)
  list.push(el)
})

const observer = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (!entry.isIntersecting) return
    entry.target.classList.add('in')
    observer.unobserve(entry.target)
  })
}, { rootMargin: '0px 0px -10% 0px' })

document.querySelectorAll('[data-rise]').forEach(el => observer.observe(el))

// Contact: send the message through Web3Forms without leaving the page
const form = document.querySelector('.ask')
const formNote = document.querySelector('#ask-note')
const formButton = form.querySelector('.ask-send')
const askText = document.querySelector('#ask-text')
const askEmail = document.querySelector('#ask-email')
const askNext = form.querySelector('.ask-next')

// First the message, then the email: the arrow down (or Enter) opens the email row
function setFormOpen(open) {
  form.classList.toggle('is-open', open)
  askNext.setAttribute('aria-expanded', String(open))
}

function openEmail() {
  if (!askText.value.trim()) return askText.reportValidity()
  setFormOpen(true)
  askEmail.focus()
}

askText.addEventListener('input', () => form.classList.toggle('has-text', askText.value.trim() !== ''))
askText.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || form.classList.contains('is-open')) return
  event.preventDefault()
  openEmail()
})
askNext.addEventListener('click', openEmail)

form.addEventListener('submit', async event => {
  event.preventDefault()
  formButton.disabled = true
  formNote.textContent = say.sending
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new FormData(form),
    })
    const result = await response.json()
    if (!result.success) throw new Error(result.message)
    form.reset()
    form.classList.remove('has-text')
    setFormOpen(false)
    formNote.textContent = say.sent
  } catch {
    formNote.textContent = say.failed
  } finally {
    formButton.disabled = false
  }
})

// Switching language keeps the place: both pages share their ids, so the link notes the element
// in the middle of the screen and how far from the top it sits, and the other page scrolls to match.
// Without storage the link falls back to that element's #id.
const placeKey = 'lang-switch-place'
const placeMarks = () => [...document.querySelectorAll('body [id]')].filter(el => el.getClientRects().length)

document.querySelectorAll('a[hreflang]').forEach(link => link.addEventListener('click', () => {
  if (scrollY < 1) return
  const mark = placeMarks().filter(el => el.getBoundingClientRect().top <= innerHeight / 2).pop()
  if (!mark) return
  try {
    sessionStorage.setItem(placeKey, JSON.stringify({ id: mark.id, top: mark.getBoundingClientRect().top, at: Date.now() }))
  } catch {
    link.hash = mark.id
  }
}))

try {
  const place = JSON.parse(sessionStorage.getItem(placeKey))
  sessionStorage.removeItem(placeKey)
  const mark = place && Date.now() - place.at < 30000 && document.getElementById(place.id)
  if (mark) {
    const goTo = () => scrollTo({ top: scrollY + mark.getBoundingClientRect().top - place.top, behavior: 'instant' })
    goTo()
    // Pictures above may still change the layout as they load; follow them unless the visitor has scrolled
    const settled = scrollY
    addEventListener('load', () => { if (Math.abs(scrollY - settled) < 2) goTo() }, { once: true })
  }
} catch {}

// Theme: everyone starts in light; the button switches to dark and back, and the pick is remembered on this device
const root = document.documentElement
const themeButtons = document.querySelectorAll('.theme-switch')
const themeColor = document.querySelector('meta[name="theme-color"]')

function drawTheme() {
  const dark = root.dataset.theme === 'dark'
  themeButtons.forEach(button => button.setAttribute('aria-pressed', String(dark)))
  // the browser's own bars follow what is at the top: the dark hero, then the page
  const inHero = !siteBar.classList.contains('is-shown')
  const tone = siteBar.classList.contains('is-toned') && siteBar.style.getPropertyValue('--tone').trim()
  themeColor.content = inHero ? '#0a191a' : tone || (dark ? '#0e1518' : '#f7f9fa')
}

themeButtons.forEach(button => {
  button.hidden = false
  button.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
    try { localStorage.setItem('theme', root.dataset.theme) } catch {}
    drawTheme()
  })
})

drawTheme()
