const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

// The words the script writes into the page, in the page's language (/pl/ is the Polish page)
const say = document.documentElement.lang === 'pl' ? {
  play: 'Odtwórz', pause: 'Pauza', soundOff: 'Dźwięk wył.', soundOn: 'Dźwięk wł.',
  sending: 'Wysyłanie…',
  sent: 'Dzięki, wiadomość jest w drodze. Wkrótce odpiszę e-mailem.',
  failed: 'Nie udało się wysłać. Spróbuj jeszcze raz albo napisz na artur.g.perec@gmail.com.',
} : {
  play: 'Play', pause: 'Pause', soundOff: 'Sound off', soundOn: 'Sound on',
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
  siteBar.querySelectorAll(`a[href="#${entry.target.id}"]`).forEach(link =>
    entry.isIntersecting ? link.setAttribute('aria-current', 'location') : link.removeAttribute('aria-current'))
}), { rootMargin: '-45% 0px -54% 0px' })
document.querySelectorAll('.project').forEach(project => watchProject.observe(project))

// The phone menu closes once a project is picked, or with Escape
siteMenu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => { siteMenu.open = false }))
siteMenu.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !siteMenu.open) return
  siteMenu.open = false
  siteMenu.querySelector('summary').focus()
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
    toggle.textContent = paused ? say.play : say.pause
    toggle.setAttribute('aria-pressed', String(paused))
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
    sound.textContent = video.muted ? say.soundOff : say.soundOn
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

// The hero's background follows the film: 0 is the overview, 1 to 5 the projects. The camera leaves the overview
// at 1.9 s and moves on every 5.29 s (OPEN and MOVE + STOP in the showreel's source)
showreel.addEventListener('timeupdate', () => {
  const place = Math.floor((showreel.currentTime - 1.9) / 5.29) + 1
  hero.dataset.film = place > 0 && place < 6 ? place : 0
})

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
  themeColor.content = inHero ? '#0a191a' : dark ? '#0e1518' : '#f7f9fa'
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
