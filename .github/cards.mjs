import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
const icons = JSON.parse(readFileSync(new URL('icons.json', import.meta.url)))
const out = process.argv[2]
if (!out) throw Error('Provide the destination directory')
const query = `query($after:String) {
 user(login:"noz1m") {
   followers { totalCount }
   pullRequests { totalCount }
   contributionsCollection { contributionCalendar {
     totalContributions weeks { contributionDays { date contributionLevel } }
   } }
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
const cal = user.contributionsCollection.contributionCalendar
if (!list.length || cal.weeks.length < 52) throw Error('Incomplete response')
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

const colors = {NONE:'#161b22',FIRST_QUARTILE:'#0e4429',SECOND_QUARTILE:'#006d32',THIRD_QUARTILE:'#26a641',FOURTH_QUARTILE:'#39d353'}
const activity = [box(1,1,898,233),text(22,32,cal.totalContributions+' contributions in the last year',17,600),dim(874,32,'noz1m','end')]
const step = 808 / cal.weeks.length
cal.weeks.forEach(({contributionDays:days},i)=>{
  const x = Math.round(67 + i*step)
  const date = new Date(days[0].date+'T00:00:00Z')
  if (date.getUTCDate()<=7 && i < cal.weeks.length-1)
    activity.push(dim(x,63,date.toLocaleString('en-US',{month:'short',timeZone:'UTC'})))
  for (const day of days) {
    const row = new Date(day.date).getUTCDay()
    activity.push(box(x,74+row*15,12,12,2,colors[day.contributionLevel],'#242c35'))
  }
})
;['Mon','Wed','Fri'].forEach((s,i)=>activity.push(dim(20,100+30*i,s)))
activity.push(dim(708,213,'Less'),dim(842,213,'More'))
Object.values(colors).forEach((c,i)=>activity.push(box(748+i*17,201,13,13,2,c,'#242c35')))
const h = 70 + Math.ceil(list.length/3)*34
activity.push(box(1,249,898,h),text(22,281,'Languages',17,600),dim(874,281,repos.length+' public repositories · excluding forks','end'))
list.forEach(({name,size,color},i)=>{
  const x = 22+i%3*296, y = 318+Math.floor(i/3)*34, share = size*100/bytes
  activity.push(`<circle cx="${x+6}" cy="${y-5}" r="6" fill="${color}" stroke="#ffffff" stroke-opacity=".16"/>`,
    text(x+20,y,name,15,600),dim(x+254,y,share<0.1?'<0.1%':share.toFixed(1)+'%','end'))
})
save('activity',900,251+h,activity)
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
const phone = [box(1,1,358,125),text(14,25,cal.totalContributions+' contributions in the last year',15,600)]
const dx = 332 / cal.weeks.length
cal.weeks.forEach(({contributionDays:days},i)=>{
  for (const day of days) {
    const row = new Date(day.date).getUTCDay()
    phone.push(box((14+i*dx).toFixed(2),38+row*7,5,5,1,colors[day.contributionLevel],'none'))
  }
})
phone.push(dim(175,111,'Less'),dim(312,111,'More'))
Object.values(colors).forEach((c,i)=>phone.push(box(213+i*18,100,13,13,2,c,'#242c35')))
phone.push(box(1,139,358,73+rows*31),text(14,165,'Languages',16,600),
  dim(14,187,repos.length+' public repositories · excluding forks'))
list.forEach(({name,size,color},i)=>{
  const x = 14+i%2*174, y = 217+Math.floor(i/2)*31, share = size*100/bytes
  phone.push(`<circle cx="${x+5}" cy="${y-5}" r="5" fill="${color}" stroke="#ffffff" stroke-opacity=".16"/>`,
    text(x+15,y,name,name.length>13?11:14,600),dim(x+158,y,share<0.1?'<0.1%':share.toFixed(1)+'%','end'))
})
save('activity-mobile',360,214+rows*31,phone)
const small = [box(1,1,358,160)]
;['Repositories','Stars','Pull requests','Followers'].forEach((label,i)=>{
  const x=90+i%2*180, y=30+Math.floor(i/2)*77
  small.push(icons[i].replace('<svg ',`<svg x="${x-30}" y="${y-13}" `),
    text(x+5,y+7,numbers[i],20,600),dim(x,y+31,label,'middle'))
})
save('metrics-mobile',360,162,small)
