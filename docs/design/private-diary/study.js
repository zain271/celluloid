// CEL-14 design fixture. No real accounts or sensitive data.
const stage = document.querySelector('#stage')
const nav = document.querySelector('#nav')
const films = [
  { year: 2024, time: 98, genre: 'Drama', mood: 'Dreamlike', title: 'Last Light' },
  { year: 1997, time: 116, genre: 'Mystery', mood: 'Unsettling', title: 'Last Light' }
]
const key = 'celluloid.study.14'
const fresh = () => ({ page: 'login', query: '', records: [], next: 1, film: 0 })
let state = fresh()
try {
  state = JSON.parse(sessionStorage.getItem(key)) || state
} catch { /* The study still works in memory if storage is disabled. */ }

function action(name, text, style = '', id = '') {
  return `<button type="button" class="${style}" data-action="${name}" data-id="${id}">${text}</button>`
}
function today() {
  const date = new Date()
  return new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
function art(index) {
  return `<div aria-hidden="true" class="art ${index ? 'old' : ''}"></div>`
}
function login() {
  nav.innerHTML = ''
  stage.innerHTML = `<section class="panel split">
    <div class="art"><span>Last Light, 2024</span></div>
    <form id="login" class="pad">
      <p class="eyebrow">Your film diary</p>
      <h1>Welcome back.</h1>
      <p>Sign in to log a film or revisit a screening.</p>
      <label for="email">Email</label>
      <input id="email" readonly value="mira@example.test">
      <label for="pass">Password</label>
      <input id="pass" readonly value="••••••••••••">
      <button class="primary wide">Sign in as Mira →</button>
      <small>Demo account · No credentials needed</small>
    </form></section>`
}
function search() {
  stage.innerHTML = `<p class="eyebrow">01 &nbsp; / &nbsp; Find a film</p>
    <h1>What did you watch?</h1>
    <form class="search" id="search">
      <input type="search" id="query" aria-label="Film title" placeholder="Try Last Light" maxlength="80">
      <button class="primary">Search</button>
    </form>
    <div id="results" aria-live="polite"></div>`
  const field = document.querySelector('#query')
  field.value = state.query
  field.oninput = results
  results()
}
function results() {
  state.query = document.querySelector('#query').value
  const q = state.query.trim().toLowerCase()
  const matches = films.map((film,i) => {
    if (!(film.title + ' ' + film.year).toLowerCase().includes(q)) return ''
    return `<button class="film" data-action="pick" data-id="${i}">
      <span class="art ${i ? 'old' : ''}"></span>
      <span class="row"><b>${film.title}</b>${film.year} ↗</span>
      <small>${film.genre} · ${film.time} min · ${film.mood}</small></button>`
  }).filter(Boolean)
  document.querySelector('#results').innerHTML = matches.length ?
    `<small>${q ? matches.length + ' found' : 'Sample releases'} · Select a release</small>
    <div class="results">${matches.join('')}</div>` :
    `<h2>No films found</h2><p>Check the title or try the sample film.</p>${action('clear','Try Last Light')}`
}
function details() {
  const f = films[state.film]
  stage.innerHTML = `<section class="panel split">${art(state.film)}
    <div class="pad"><p class="eyebrow">02 &nbsp; / &nbsp; ${f.year} release</p>
    <h1>${f.title}</h1><p>${f.genre} · ${f.time} min · ${f.mood}</p>
    <p>${state.film ? 'An anonymous photograph draws a detective back to a vanished lakeside village.' :
    'A projectionist returns to the coast for the final screening at her family’s cinema.'}</p>
    ${action('new','＋ Log Film','primary wide')}
    ${action('search','← Back to results','link')}</div></section>`
}
function tint(value, node) {
  const n = Number(value)
  const stops = [[0,129,29,62],[1,129,29,62],[3,173,55,66],[5,250,148,68],
    [7,231,216,88],[8.5,153,220,118],[9.6,61,233,136],[9.9,61,233,136],[10,255,218,117]]
  node.style.cssText = ''
  if (!valid(value) || value === '') return
  const i = stops.findIndex(s => n <= s[0]) || 1
  const a = stops[i-1], b = stops[i]
  const rgb = a.slice(1).map((v,j) => Math.round(v + (b[j+1]-v)*(n-a[0])/(b[0]-a[0])))
  node.style.background = 'rgb(' + rgb.join(',') + ')'
  const light = rgb.reduce((sum,v,j) => sum + [0.2126,0.7152,0.0722][j] * ((v/255+0.055)/1.055)**2.4,0)
  node.style.color = light < 0.179 ? 'white' : 'black'
  node.style.padding = '6px 12px'
  node.style.borderRadius = '8px'
  if (n === 10) node.style.boxShadow = '0 0 20px #ffda7566'
}
function valid(value) {
  return value === '' || /^(?:[0-9](?:[.][0-9])?|10(?:[.]0)?)$/.test(value)
}
function editor() {
  const entry = state.records.find(x => x.id === state.edit)
  const f = films[state.film]
  stage.innerHTML = `<form class="panel pad editor" id="editor" novalidate>
    <p class="eyebrow">${entry ? 'Edit viewing · No. ' + entry.id : '03 &nbsp; / &nbsp; Log Film'}</p>
    <h1>${f.title} (${f.year})</h1>
    <span class="lock">Private · Only you can see this</span>
    <label for="date">Date watched</label>
    <input type="date" id="date" required value="${entry?.date || today()}">
    <label for="score">Quick rating · Optional</label>
    <div class="row"><input id="score" inputmode="decimal" aria-describedby="hint"
      value="${entry?.rating ?? ''}" placeholder="8.9"> / 10 ${action('unrate','Clear','link')}</div>
    <small id="hint">Use 0 to 10 with up to one decimal place.</small>
    <label class="check"><input type="checkbox" id="fail"> Demo · Fail the next save</label>
    <div role="alert" id="error"></div>
    <div class="actions">${action('cancel','Cancel')}
      <button class="primary">${entry ? 'Save changes' : 'Save viewing'}</button>
    </div></form>`
  const score = document.querySelector('#score')
  score.oninput = () => {
    tint(score.value,score)
    score.removeAttribute('aria-invalid')
    document.querySelector('#error').textContent = ''
  }
  score.oninput()
}
function save() {
  const date = document.querySelector('#date')
  const score = document.querySelector('#score')
  const fail = document.querySelector('#fail')
  const error = document.querySelector('#error')
  function warn(node, message) {
    error.textContent = message
    node.setAttribute('aria-invalid','true')
    node.setAttribute('aria-describedby', node === score ? 'hint error' : 'error')
    node.focus()
  }
  for (const field of [date,score]) field.removeAttribute('aria-invalid')
  if (!date.value) return warn(date,'Choose a valid viewing date.')
  if (!valid(score.value)) return warn(score,'Enter 0 to 10 in tenths, or clear the score.')
  if (fail.checked) {
    fail.checked = false
    error.textContent = 'Couldn’t save. Your draft is here. Try saving again.'
    return
  }
  const data = { film: state.film, date:date.value,
    rating: score.value === '' ? '' : Number(score.value).toFixed(1) }
  const record = state.records.find(x => x.id === state.edit)
  if (record) Object.assign(record,data)
  else state.records.push({id:state.next++,...data})
  render('diary', record ? 'Changes saved.' : 'Private viewing saved.')
}
function diary(message) {
  stage.innerHTML = `<p class="eyebrow">Library &nbsp; / &nbsp; Mira</p>
    <div class="spread"><h1>My diary</h1>${action('search','＋ Log Film','primary')}</div>
    <p role="status">${message}</p>
    <p>${state.records.length} viewing${state.records.length===1?'':'s'} · Private</p>
    <div id="entries"></div>
    ${state.records.length ? action('visitor','View as another member →','link') :
    '<p>Log your first film to start your diary.</p>'}`
  const target = document.querySelector('#entries')
  for (const x of [...state.records].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)) {
    const f = films[x.film]
    const item = document.createElement('article')
    item.className = 'entry'
    item.innerHTML = `${art(x.film)}<div class="info">
      <small>No. ${x.id} · ${x.date}</small><b>${f.title} (${f.year})</b>
      <small><span class="lock">Private</span></small></div>
      <output>${x.rating || 'Unrated'}</output>${action('edit','Edit','',x.id)}`
    tint(x.rating,item.querySelector('output'))
    target.append(item)
  }
}
function visitor() {
  nav.innerHTML = ''
  stage.innerHTML = `<section class="panel pad editor">
    <p class="eyebrow">Visitor preview · Member B</p>
    <h1>Mira</h1><p>@mira</p>
    <p class="lock">This profile is private.</p>
    ${action('diary','Exit preview','wide')}</section>`
}
function render(page,message='') {
  state.page = page
  try { sessionStorage.setItem(key,JSON.stringify(state)) } catch { /* In-memory fallback */ }
  nav.innerHTML = action('search','Search') + action('diary','Library') + action('login','Sign out')
  nav.querySelector('[data-action="'+(page==='diary'?'diary':'search')+'"]').setAttribute('aria-current','page')
  const screens = {login,search,details,editor,diary,visitor}
  screens[page](message)
  const heading = stage.querySelector('h1')
  heading.tabIndex = -1
  heading.focus()
  window.scrollTo(0,0)
}
document.addEventListener('submit',e => {
  e.preventDefault()
  if (e.target.id === 'login') render('search')
  if (e.target.id === 'search') results()
  if (e.target.id === 'editor') save()
})
document.addEventListener('click',e => {
  const button = e.target.closest('button[data-action]')
  if (!button) return
  const id = Number(button.dataset.id)
  switch (button.dataset.action) {
    case 'reset': state = fresh(); return render('login')
    case 'pick': state.film = id; return render('details')
    case 'new': state.edit = null; return render('editor')
    case 'edit':
      state.edit = id
      state.film = state.records.find(x => x.id === id).film
      return render('editor')
    case 'cancel': return render(state.edit ? 'diary' : 'details')
    case 'clear': state.query = 'Last Light'; render('search'); return document.querySelector('#query').focus()
    case 'unrate': {
      const field = document.querySelector('#score')
      field.value = ''
      field.oninput()
      return field.focus()
    }
    default: render(button.dataset.action)
  }
})
render(state.page)
