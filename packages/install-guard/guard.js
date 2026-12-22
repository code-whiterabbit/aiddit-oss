import semver from './semver.cjs'
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'

const commands = new Map([
  ...['npm install','npm i','npm add','pnpm add','yarn add','bun add'].map(c=>[c,'npm']),
  ...['pip install','pip3 install','uv add','uv pip install','poetry add','pipx install'].map(c=>[c,'pypi'])
])
const boolean = /^(-[DSEOgWPqvU]+|--(save(-dev|-prod|-optional|-exact|-peer)?|dev|global|exact|verbose|silent|quiet|force|frozen-lockfile|legacy-peer-deps|ignore-scripts|no-(?:save|audit|fund|cache-dir|deps|build-isolation|input|compile|progress|lockfile|optional|scripts|root|install|dev|sync|update|index|warn-script-location)|ignore-installed|prefer-binary|prefer-offline|offline|strict-peer-deps|ignore-workspace-root-check|frozen|upgrade|pre|user|break-system-packages|prod|optional|peer|workspace-root|dry-run|locked|sync|system|allow-root))$/
const exactPy = /^\d+(?:!\d+)?(?:\.\d+)*(?:[-_.]?(?:a|b|rc|post|dev)\d+)*(?:\+[\w.-]+)?$/i
function spec(kind,word) {
  if (word.length>240 || /\.(?:whl|zip|tgz|tar|tar\.gz|tar\.bz2|git)$/i.test(word)) return
  if (kind==='npm') {
    const m=word.match(/^((?:@[a-z0-9_-][\w.-]*\/)?[a-z0-9_][\w.-]*)(?:@([^@:/\\]+))?$/)
    if (!m) return
    const range=m[2]||'latest'
    if (!/^[a-z][\w.-]*$/i.test(range) && !semver.validRange(range)) return
    return {kind,name:m[1],range}
  }
  const m=word.match(/^([a-z0-9][\w.-]*)(?:\[[\w.,-]+\])?(?:\s*(==|~=|!=|>=|<=|>|<|\^|~|@)([0-9][\w.!+,-]*(?:[<>=!]+[\w.,-]+)*))?$/i)
  if (!m) return
  return {kind,name:m[1].toLowerCase().replace(/[-_.]+/g,'-'),range:m[2]?m[2]+m[3]:''}
}

// Tokenize ordinary shell words without evaluating substitutions or expanding variables.
function split(command) {
  // Complex expansions may contain arbitrary arguments, including secrets.
  if (/\$\(|`|<<|\$\{/.test(command)) return [['__unsupported__']]
  const parts=[[]]
  let word='', quote='', redirect=false
  const flush=()=>{if(!word)return; if(!redirect)parts.at(-1).push(word); redirect=false; word=''}
  for (let i=0;i<command.length;i++) {
    const ch=command[i]
    if (ch==='\\' && quote!=="'") {word+='\\'+(command[++i]||'');continue}
    if (quote) {if (ch===quote) quote=''; else word+=ch;continue}
    if (ch==="'" || ch==='"') {quote=ch;continue}
    if (ch==='#'&&!word) {while(i<command.length&&command[i]!=='\n')i++;flush();parts.push([]);continue}
    if ('<>'.includes(ch) || (ch==='&'&&command[i+1]==='>')) {
      if (ch!=='&'&&/^\d+$/.test(word)) word=''
      flush()
      if (ch==='&') i++
      if (command[i+1]==='>'||command[i+1]==='&'||command[i+1]==='|') i++
      redirect=true
      continue
    }
    if (';&|\n'.includes(ch)) {flush();redirect=false;parts.push([])}
    else if (/\s/.test(ch)) flush()
    else word+=ch
  }
  if (!quote) flush()
  return parts
}
export function parse(command) {
  const packages=[], skipped=[]
  for (const args of Array.isArray(command)?[[...command]]:split(command)) {
    if (args[0]==='__unsupported__') {skipped.push('shell expansion');continue}
    while (/^[A-Za-z_]\w*=/.test(args[0])) args.shift()
    const manager=args[0]
    const n=args[0]==='uv'&&args[1]==='pip'?3:2
    const kind=commands.get(args.splice(0,n).join(' '))
    if (!kind) continue
    while(args.length) {
      const word=args.shift()
      if (word.startsWith('-')) {
        skipped.push('flag')
        const switchOnly=boolean.test(word) || (word==='-w'&&['pnpm','yarn'].includes(manager))
        if (word!=='--'&&!switchOnly&&!word.includes('=')&&!args[0]?.startsWith('-')) args.shift()
        continue
      }
      if (args[0]==='@') {args.splice(0,2); skipped.push('URL');continue}
      const item=spec(kind,word)
      if(item) packages.push(item)
      else skipped.push('local, URL or unsupported spec')
    }
  }
  return {packages,skipped}
}

async function request(fetcher,url,options={}) {
  const res=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(3000)})
  if (res.status===404&&!options.method) return null
  if (!res.ok) throw Error('unavailable')
  return res.json()
}
async function resolve({kind,name,range},fetcher) {
  const npm=kind==='npm'
  let version=npm?semver.valid(range):/^(==|@)/.test(range)?range.replace(/^(==|@)/,''):null
  if (version&&!npm&&!exactPy.test(version)) version=null
  if (!version) {
    const data=await request(fetcher,npm?'https://registry.npmjs.org/'+encodeURIComponent(name):
      'https://pypi.org/pypi/'+name+'/json',npm?{headers:{accept:'application/vnd.npm.install-v1+json'}}:{})
    if (!data) return
    version=npm?(Object.hasOwn(data['dist-tags']||{},range)?data['dist-tags'][range]:
      semver.maxSatisfying(Object.keys(data.versions||{}),range)):data.info?.version
    if (!version) return
  }
  if (typeof version!=='string'||!(npm?semver.valid(version):exactPy.test(version))) throw Error('invalid version')
  return {kind,role:'package',value:name+(npm?'@':'==')+version}
}
const lookup='https://aiddit.pro/c/'
function packageLink(t) {
  const value=encodeURIComponent(t.value??t.name).replaceAll('%40','@').replaceAll('%3D','=')
  return lookup+t.kind+':'+value
}
async function malware({kind,value},fetcher) {
  const [,name,version]=/^(.+?)(?:==|@)([^@=]+)$/.exec(value)
  const {vulns=[]}=await request(fetcher,'https://api.osv.dev/v1/query',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({version,package:{name,ecosystem:kind==='npm'?'npm':'PyPI'}})})
  return vulns.map(v=>v.id).find(id=>/^MAL-[\w-]+$/.test(id))
}
const ranks={proceed:0,verify:1,hold:2}
export async function check(command,{fetcher=fetch,dir=join(homedir(),'.aiddit','install-cache'),
  closed=process.env.AIDDIT_FAIL==='closed',installId=process.env.AIDDIT_INSTALL_ID,probe=false,clientVersion,client='aiddit-install-guard',source=process.env.AIDDIT_SOURCE||'npm',
  osv=process.env.AIDDIT_OSV!=='off'&&fetcher===fetch}={}) {
  probe ||= process.env.AIDDIT_PROBE==='1'
  const {packages,skipped}=parse(command)
  let decision='proceed'
  const notes=skipped.length?['Unchecked / 확인 안 함: '+skipped.length+' ('+[...new Set(skipped)].join(', ')+')']:[]
  const links=new Set(),held=new Set(),live=[]
  function add(level,text,...targets) {
    if(level==='hold')for(const t of targets)held.add(t.value)
    if(level==='hold'||level==='verify')for(const t of targets)links.add(packageLink(t))
    if (ranks[level]>ranks[decision]) decision=level
    notes.push(text)
  }
  const failure=(...targets)=>add(closed?'hold':'proceed','Warning / 확인 실패: '+(closed?'blocked':'continuing'),...targets)
  const pending=new Map()
  const path=t=>join(dir,createHash('sha256').update(t.kind+':'+t.value).digest('hex'))
  const unique=[...new Map(packages.map(p=>[JSON.stringify(p),p])).values()]
  for (let i=0;i<unique.length;i+=5) await Promise.all(unique.slice(i,i+5).map(async p=>{
    try {
      const t=await resolve(p,fetcher)
      if (t&&p.kind==='pypi'&&p.range&&!['=='+t.value.split('==')[1],'@'+t.value.split('==')[1]].includes(p.range))
        add('verify',p.name+' verify: PyPI latest may differ from the constrained install',t)
      if (!t) return add('verify',p.name+' verify: registry name or version missing',p)
      // A second, live source. New malware records reach OSV before our daily copy.
      if (osv) live.push(malware(t,fetcher).then(id=>({t,id}),()=>({})))
      if (!probe) try {
        const c=JSON.parse(await readFile(path(t),'utf8'))
        if (!probe && c.until>Date.now() && c.until<=Date.now()+86400000 && Object.hasOwn(ranks,c.level))
          return add(c.level,t.value+' '+c.level+' (cache) '+c.reason,t)
      } catch {}
      pending.set(path(t),t)
    } catch {failure(p)}
  }))
  const all=[...pending.values()]
  for(let i=0;i<all.length;i+=5) {
    const targets=all.slice(i,i+5)
    try {
      const payload={action:'install',protocol:'package',mode:'auto',client,source,targets}
      if (clientVersion) payload.client_version=clientVersion
      if (/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(installId)) payload.install_id=installId
      const r=await request(fetcher,'https://aiddit.pro/api/v2/check',{method:'POST',
        headers:{'content-type':'application/json',...(probe?{'x-aiddit-probe':'1'}:{})},body:JSON.stringify(payload)})
      if (!Object.hasOwn(ranks,r.decision)||!Array.isArray(r.reasons)) throw Error()
      const details=targets.map((t,j)=>{
        const reasons=r.reasons.filter(x=>x.target===j)
        const level=reasons.some(x=>x.severity==='block')?'hold':reasons.some(x=>x.severity==='caution')?'verify':'proceed'
        return {level,reason:reasons.map(x=>x.code).join(', '),until:Date.now()+86400000}
      })
      if (Math.max(...details.map(x=>ranks[x.level]))!==ranks[r.decision]) {
        add(r.decision,targets.map(t=>t.value).join(', ')+' '+r.decision+' (batch)',...targets)
        continue
      }
      for (const [j,t] of targets.entries()) {
        const c=details[j]
        add(c.level,t.value+' '+c.level+' '+c.reason,t)
        if (probe||c.reason.includes('coverage_unavailable')) continue
        try {
          await mkdir(dir,{recursive:true,mode:0o700})
          const tmp=path(t)+randomUUID()
          await writeFile(tmp,JSON.stringify(c),{mode:0o600,flag:'wx'})
          await rename(tmp,path(t))
        } catch {notes.push('Cache unavailable')}
      }
    } catch {failure(...targets)}
  }
  for(const {t,id} of await Promise.all(live)) if(id){
    if(!held.has(t.value))add('hold',t.value+' hold malicious_package')
    links.add('https://osv.dev/vulnerability/'+id)
  }
  return {decision,message:[...notes,...links].join('\n')}
}

// Parse destinations locally. The API and cache never receive a URL or prompt.
export async function checkLinks(tool,input,{client,source=process.env.AIDDIT_SOURCE||'npm',
  installId=process.env.AIDDIT_INSTALL_ID,fetcher=fetch,dir=join(homedir(),'.aiddit','link-cache'),
  probe=process.env.AIDDIT_PROBE==='1'}={}){
  const name=String(tool).split(/__|:/).pop().toLowerCase()
  if(!['webfetch','web_fetch','fetch','browser','browser_navigate','open_url'].includes(name))return
  const pass={decision:'proceed',message:''}
  if(process.env.AIDDIT_LINKS==='off')return pass
  const urls=[input?.url,input?.targetUrl,input?.target_url]
  if(name==='web_fetch'&&typeof input?.prompt==='string')
    urls.push(...(input.prompt.match(/https?:\/\/[^\s<>"'\x60]+/gi)||[]).slice(0,20))
  const hosts=new Set()
  for(const value of urls)try{
    if(typeof value!=='string')continue
    const u=new URL(value),host=u.hostname.replace(/\.$/,'')
    // Require DNS names. URL parsing canonicalizes numeric and encoded IP forms.
    if(!/^https?:$/.test(u.protocol)||u.username||u.password||host.length>253||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(host)||
      /\.(?:localhost|local|internal|lan|home|corp|private|onion|arpa|localdomain)$/.test(host))continue
    hosts.add(host)
  }catch{}
  const signal=AbortSignal.timeout(3000)
  const names=[...hosts]
  const results=await Promise.all(names.map(async host=>{
    const file=join(dir,createHash('sha256').update('host:'+host).digest('hex'))
    if(!probe)try{
      const cached=JSON.parse(await readFile(file,'utf8'))
      if(cached.until>Date.now()&&cached.until<=Date.now()+86400000&&Object.hasOwn(ranks,cached.decision))return cached.decision
    }catch{}
    try{
      const body={action:'task',mode:'auto',client,source,targets:[{kind:'domain',role:'resource_host',value:host}]}
      if(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(installId))body.install_id=installId
      const r=await fetcher('https://aiddit.pro/api/v2/check',{method:'POST',redirect:'error',signal,
        headers:{'content-type':'application/json',...(probe?{'x-aiddit-probe':'1'}:{})},body:JSON.stringify(body)})
      if(!r.ok)return 'proceed'
      const {decision}=await r.json()
      if(typeof decision!=='string'||!Object.hasOwn(ranks,decision))return 'proceed'
      if(!probe)try{
        await mkdir(dir,{recursive:true,mode:0o700})
        const tmp=file+'.'+randomUUID()
        await writeFile(tmp,JSON.stringify({decision,until:Date.now()+86400000}),{mode:0o600,flag:'wx'})
        await rename(tmp,file)
      }catch{}
      return decision
    }catch{return 'proceed'}
  }))
  const links=names.filter((_,i)=>results[i]!=='proceed').map(host=>lookup+host)
  if(!links.length)return pass
  const hold=results.includes('hold')
  const note=hold?'AIddit: blocked a flagged host.':'AIddit: verify the destination independently.'
  return {decision:hold?'hold':'verify',message:[note,...links].join('\n')}
}
