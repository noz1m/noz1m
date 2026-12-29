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
if (!list.length) throw Error('Incomplete response')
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

const activity=[]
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
