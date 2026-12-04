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

// Work: the 49 video plays only while it is on screen, and the visitor can pause it or turn the sound on
const video = document.querySelector('.project-video video')
const videoToggle = document.querySelector('.video-toggle')
const videoSound = document.querySelector('.video-sound')
let videoPaused = reduceMotion
let videoVisible = false

// Phones get the vertical cut, so they get its poster too; only the one this screen needs is fetched
const phoneScreen = matchMedia('(max-width: 899px)').matches
video.poster = phoneScreen ? video.dataset.posterPhone : video.dataset.poster

function syncVideo() {
  if (videoVisible && !videoPaused) {
    video.preload = 'auto'
    video.play().catch(() => {})
  } else {
    video.pause()
  }
  videoToggle.textContent = videoPaused ? say.play : say.pause
  videoToggle.setAttribute('aria-pressed', String(videoPaused))
}

videoToggle.addEventListener('click', () => {
  videoPaused = !videoPaused
  syncVideo()
})

// Browsers only allow sound after a tap, so the video starts muted and this button unmutes it
videoSound.addEventListener('click', () => {
  video.muted = !video.muted
  videoSound.textContent = video.muted ? say.soundOff : say.soundOn
  videoSound.setAttribute('aria-pressed', String(!video.muted))
  if (!video.muted) videoPaused = false
  syncVideo()
})

// A video counts as watched only while most of it is on screen, so it pauses as soon as the visitor scrolls on
// to another section. Measured against the screen too, so a video taller than the screen can still play.
const VIEW_STEPS = [0, 0.2, 0.4, 0.6, 0.8, 1]
const mostlyOnScreen = entry =>
  entry.isIntersecting && entry.intersectionRect.height >= 0.6 * Math.min(entry.boundingClientRect.height, entry.rootBounds.height)

new IntersectionObserver(([entry]) => {
  videoVisible = mostlyOnScreen(entry)
  syncVideo()
}, { threshold: VIEW_STEPS }).observe(video)

// Hero: the film starts by itself once the page has loaded, muted, and plays only while it is on screen.
// Its poster is its first frame. Turning the sound on starts it from the top, and a click on the picture plays or pauses it.
const heroFilm = document.querySelector('.hero-film video')
const heroToggle = document.querySelector('.hero-toggle')
const heroSound = document.querySelector('.hero-sound')
let heroPaused = reduceMotion
let heroVisible = false

heroFilm.controls = false
heroToggle.parentElement.hidden = false
heroFilm.poster = phoneScreen ? heroFilm.dataset.posterPhone : heroFilm.dataset.poster

function syncHero() {
  if (heroVisible && !heroPaused) {
    heroFilm.preload = 'auto'
    heroFilm.play().catch(() => {})
  } else {
    heroFilm.pause()
  }
  heroToggle.textContent = heroPaused ? say.play : say.pause
  heroToggle.setAttribute('aria-pressed', String(heroPaused))
}

function toggleHero() {
  heroPaused = !heroPaused
  syncHero()
}

heroToggle.addEventListener('click', toggleHero)
heroFilm.addEventListener('click', toggleHero)

heroSound.addEventListener('click', () => {
  heroFilm.muted = !heroFilm.muted
  heroSound.textContent = heroFilm.muted ? say.soundOff : say.soundOn
  heroSound.setAttribute('aria-pressed', String(!heroFilm.muted))
  if (!heroFilm.muted) {
    heroFilm.currentTime = 0
    heroPaused = false
  }
  syncHero()
})

syncHero()
whenLoaded(() => new IntersectionObserver(([entry]) => {
  heroVisible = mostlyOnScreen(entry)
  syncHero()
}, { threshold: VIEW_STEPS }).observe(heroFilm))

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
  themeColor.content = dark ? '#0e1518' : '#f7f9fa' // the browser's own bars follow the page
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
