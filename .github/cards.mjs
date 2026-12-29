import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
const icons = JSON.parse(readFileSync(new URL('icons.json', import.meta.url)))
const out = process.argv[2]
if (!out) throw Error('Provide the destination directory')
const query = `query($after:String) {
 user(login:"noz1m") {
   followers { totalCount }
   pullRequests { totalCount }
   repositories(first:50, after:$after, privacy:PUBLIC, isFork:false, ownerAffiliations:OWNER) {
     pageInfo { hasNextPage endCursor }
     nodes { stargazerCount languages(first:100) { edges { size node { name color } } } }
   }
 }
}`
const repos = []
let user, after
do {
  const args = ['api','graphql','-f','query='+query]
  if (after) args.push('-f','after='+after)
  user = JSON.parse(execFileSync('gh',args,{encoding:'utf8',maxBuffer:8388608})).data.user
  repos.push(...user.repositories.nodes)
  const page = user.repositories.pageInfo
  after = page.hasNextPage && page.endCursor
} while (after)

const lang = new Map()
let bytes = 0
for (const repo of repos) {
  for (const {node,size} of repo.languages.edges) {
    const item = lang.get(node.name) ?? {name:node.name,color:node.color||'#9198a1',size:0}
    item.size += size
    bytes += size
    lang.set(node.name,item)
  }
}
const list = [...lang.values()].sort((a,b)=>b.size-a.size || a.name.localeCompare(b.name))
// Mirror the same signed-out calendar that visitors see below pinned repositories.
const source = execFileSync('curl', ['-fsSL','--retry','3','--max-time','30',
  'https://github.com/users/noz1m/contributions'], {encoding:'utf8',maxBuffer:4000000})
const title=source.match(/id="js-contribution-activity-description"[^>]*>\s*([\d,]+)\s+contributions?/i)
const weeks=[]
for (const [tag] of source.matchAll(/<td\b[^>]*data-date="[^"]+"[^>]*>/g)) {
  const i=Number(tag.match(/data-ix="(\d+)"/)?.[1])
  const date=tag.match(/data-date="(\d{4}-\d\d-\d\d)"/)?.[1]
  const level=Number(tag.match(/data-level="([0-4])"/)?.[1])
  if(!date || !Number.isInteger(i) || i>54 || !Number.isInteger(level)) throw Error('Unexpected calendar markup')
  weeks[i] ??= {contributionDays:[]}
  weeks[i].contributionDays.push({date,level})
}
if(!title || weeks.flatMap(w=>w.contributionDays).length < 365 || !list.length) throw Error('Incomplete response')
const cal={weeks,totalContributions:title[1]}
const esc = x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const text = (x,y,s,size=15,weight=400,anchor='start',color='#f0f6fc') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${color}">${esc(s)}</text>`
const dim = (x,y,s,anchor='start')=>text(x,y,s,14,400,anchor,'#a9b4bf')
const box = (x,y,w,h,r=8,fill='#0d1117',stroke='#3d444d')=>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`
function save(name,w,h,parts) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Arial,Helvetica,sans-serif">`
  writeFileSync(out+'/'+name+'.svg',[svg,...parts,'</svg>',''].join('\n'))
}

const colors=['#151b23','#033a16','#196c2e','#2ea043','#56d364']
const activity=[]
function drawCalendar(mobile) {
  const w=mobile?360:900, x0=mobile?10:56, dx=(w-x0-(mobile?10:23))/weeks.length
  const y0=mobile?61:82, dy=mobile?7:15, size=mobile?5:12
  const parts=[box(0,0,w,mobile?148:247,8,'#0d1117','none'),
    text(mobile?10:15,mobile?22:26,cal.totalContributions+' contributions in the last year',mobile?15:19),
    box(1,mobile?34:42,w-2,mobile?112:203)]
  weeks.forEach(({contributionDays:days},i)=>{
    const x=+(x0+i*dx).toFixed(2)
    const d=new Date(days[0].date+'T00:00:00Z')
    if (d.getUTCDate()<=7 && i<weeks.length-1 && (!mobile || d.getUTCMonth()%2===0))
      parts.push(dim(x,y0-8,d.toLocaleString('en-US',{month:'short',timeZone:'UTC'})))
    for (const {date,level} of days) {
      const row=new Date(date+'T00:00:00Z').getUTCDay()
      parts.push(box(x,y0+row*dy,size,size,mobile?1:2,colors[level],mobile?'none':'#242c35'))
    }
  })
  if (!mobile) {
    ;['Mon','Wed','Fri'].forEach((name,i)=>parts.push(dim(15,108+30*i,name)))
    parts.push(dim(16,223,'Learn how we count contributions'))
  }
  const y=mobile?134:223
  parts.push(dim(w-175,y,'Less'),dim(w-52,y,'More'))
  colors.forEach((c,i)=>parts.push(box(w-138+i*16,y-11,12,12,2,c,'#242c35')))
  save(mobile?'calendar-mobile':'calendar',w,mobile?148:247,parts)
}
drawCalendar(false)
drawCalendar(true)
const h = 70 + Math.ceil(list.length/3)*34
activity.push(box(1,1,898,h),text(22,33,'Languages',17,600),dim(874,33,repos.length+' public repositories · excluding forks','end'))
list.forEach(({name,size,color},i)=>{
  const x = 22+i%3*296, y = 70+Math.floor(i/3)*34, share = size*100/bytes
  activity.push(`<circle cx="${x+6}" cy="${y-5}" r="6" fill="${color}" stroke="#ffffff" stroke-opacity=".16"/>`,
    text(x+20,y,name,15,600),dim(x+254,y,share<0.1?'<0.1%':share.toFixed(1)+'%','end'))
})
save('languages',900,3+h,activity)
const numbers = [repos.length,repos.reduce((a,r)=>a+r.stargazerCount,0),user.pullRequests.totalCount,user.followers.totalCount]
const metrics = [box(1,1,798,108)]
;['Repositories','Stars','Pull requests','Followers'].forEach((label,i)=>{
  const x=100+i*200
  if(i) metrics.push(`<path d="M${x-100} 18v74" stroke="#30363d"/>`)
  metrics.push(icons[i].replace('<svg ',`<svg x="${x-13}" y="12" `),text(x,66,numbers[i],22,600,'middle'),dim(x,90,label,'middle'))
})
save('metrics',800,110,metrics)

// Phone-sized cards keep all languages and the complete contribution history.
const rows = Math.ceil(list.length/2)
const phone = []
phone.push(box(1,1,358,73+rows*31),text(14,27,'Languages',16,600),
  dim(14,49,repos.length+' public repositories · excluding forks'))
list.forEach(({name,size,color},i)=>{
  const x = 14+i%2*174, y = 79+Math.floor(i/2)*31, share = size*100/bytes
  phone.push(`<circle cx="${x+5}" cy="${y-5}" r="5" fill="${color}" stroke="#ffffff" stroke-opacity=".16"/>`,
    text(x+15,y,name,name.length>13?11:14,600),dim(x+158,y,share<0.1?'<0.1%':share.toFixed(1)+'%','end'))
})
save('languages-mobile',360,76+rows*31,phone)
const small = [box(1,1,358,160)]
;['Repositories','Stars','Pull requests','Followers'].forEach((label,i)=>{
  const x=90+i%2*180, y=30+Math.floor(i/2)*77
  small.push(icons[i].replace('<svg ',`<svg x="${x-30}" y="${y-13}" `),
    text(x+5,y+7,numbers[i],20,600),dim(x,y+31,label,'middle'))
})
save('metrics-mobile',360,162,small)
