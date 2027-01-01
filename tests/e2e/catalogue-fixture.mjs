// Synthetic movie data for browser tests. No real requests or credentials.
import { createServer } from 'node:http'

const movie = (id, title, year) => ({id, title, release_date: year ? year + '-06-12' : '', poster_path: null})
const films = [movie(70002, 'Last Light', 2024), movie(70001, 'Last Light', 1997)]
const shelf = [films[0], ...['Night Train', 'Soft Focus', 'High Tide', 'The Orchard', 'On Reflection',
  'Stray Signals', 'Amber', 'Evergreen', 'The Copyist', 'Moonrise', 'Small Hours']
  .map((title, index) => movie(71001 + index, title, 2025 - index))]
const all = [...shelf, films[1]]
const many = Array.from({length: 62}, (_, i) => movie(74000 + i, 'Short ' + (i + 1), 2020))
let retry = false
let queries = 0
let offline = false

createServer((req, res) => {
  const { pathname, searchParams: params } = new URL(req.url, 'http://127.0.0.1')
  function reply(body, status = 200) {
    res.writeHead(status, {'Content-Type': 'application/json'})
    res.end(JSON.stringify(body))
  }
  if (pathname === '/health') return reply({queries})
  // The app may already have the film in PostgreSQL. Control this outage explicitly.
  if (req.method === 'PUT' && pathname === '/fixture/77003/availability') {
    const state = params.get('state')
    if (state !== 'online' && state !== 'offline') return reply({}, 400)
    offline = state === 'offline'
    return reply({offline})
  }
  if (req.headers.authorization !== 'Bearer fixture-only') return reply({}, 401)
  const artists = [{id:8101,name:'Jo Bell',known_for_department:'Directing'},
    {id:8102,name:'Mira Rose',known_for_department:'Acting'}]
  if (pathname === '/3/search/person') return reply({results:artists.filter(a =>
    a.name.toLowerCase().includes(params.get('query').toLowerCase()))})
  const artist = artists.find(a => pathname === '/3/person/' + a.id)
  if (artist) return reply({...artist, biography:'A filmmaker.', movie_credits:{
    crew:artist.id===8101?films.map(f=>({...f,job:'Director'})):[],cast:artist.id===8102?films:[]}})
  if (pathname === '/3/movie/popular') return reply({results:[shelf[1]]})
  if (pathname === '/3/discover/movie') return reply({results:shelf.slice(2).map(m=>({...m,backdrop_path:'/scene.jpg'})),total_pages:1})
  if (pathname === '/3/trending/movie/week') return reply({ results: shelf })
  if (pathname === '/3/search/movie') {
    queries++
    if (params.get('include_adult') !== 'false') return reply({}, 400)
    const title = params.get('query')
    if (title === 'Stalled') return
    if (title === 'Broken') return reply({unexpected: true})
    if (title === 'Retry' && !retry) { retry = true; return reply({}, 429) }
    if (title === 'Retry') retry = false
    if (title === 'Denied') return reply({message:'never forward this'}, 401)
    const page = Number(params.get('page'))
    const found = title === 'Short' ? many : title === 'Unknown' ? [] :
      title === 'Sparse' ? [{...movie(72001, 'Sparse'), poster_path: '/bad.jpg'}] :
      ['Last Light','Retry','Rock & Roll + ½?'].includes(title) ? films : []
    return reply({ page, total_pages: Math.ceil(found.length / 20), results: found.slice((page-1)*20,page*20) })
  }
  if (pathname === '/3/movie/77003') {
    if (offline) return reply({}, 503)
    return reply(movie(77003,'Island Cinema',2001))
  }
  if (pathname === '/3/movie/72001') return reply({...movie(72001,'Sparse'), runtime:0, overview:' '})
  const current = all.find(f => pathname === '/3/movie/' + f.id)
  if (!current) return reply({}, 404)
  if (params.get('append_to_response') === 'credits') return reply({...current,credits:{
    crew:[{...artists[0],job:'Director',profile_path:'/director.jpg'}],
    cast:[{...artists[1],profile_path:'/actor.jpg'}]}})
  if (params.get('append_to_response') !== 'credits,recommendations') return reply({},400)
  return reply({...current, vote_average:8.23,vote_count:617,original_language:'fr',production_countries:[{name:'Canada'}], poster_path:'/test.jpg', backdrop_path:'/scene.jpg', runtime:98, overview:'A projectionist returns to the coast for a final screening.',
    genres:[{name:'Drama'}], credits:{crew:[{id:8101,name:'Jo Bell',job:'Director'}],cast:[{id:8102,name:'Mira Rose',character:'Lou'}]},
    recommendations:{results:all.filter(item=>item.id !== current.id)}})
}).listen(4197, '127.0.0.1')
