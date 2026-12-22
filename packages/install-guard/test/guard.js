import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm,writeFile,readdir,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {check,parse} from '../guard.js'

for (const [kind,commands] of Object.entries({
  npm:['npm i','npm install','npm add','pnpm add','yarn add','bun add'],
  pypi:['pip install','pip3 install','uv add','uv pip install','poetry add','pipx install']
})) for (const cmd of commands) test(cmd,()=>{
  const line=kind==='npm'?' -D @scope/lib@^1 --registry https://registry.example other --save':
    ' -U "Foo_bar[cli]==1.0" -r private.txt other --user'
  const {packages,skipped}=parse(cmd+line+' ./local file:abc git+https://host/a.git https://host/a private.whl')
  assert.deepEqual(packages.map(p=>p.name),[kind==='npm'?'@scope/lib':'foo-bar','other'])
  assert.ok(packages.every(p=>p.kind===kind))
  assert.equal(skipped.length,8)
})
test('shell boundaries, direct references and opaque input',()=>{
  assert.deepEqual(parse('npm ci && cd /tmp && npm i a b && pip install "c @ https://host" d # secret').packages.map(p=>p.name),['a','b','d'])
  for(const cmd of ['npm ci','npm i $(cat secret.txt)','pip install foo @ git+ssh://host','npm i user/repo ../dir file:foo git@host:path','echo "npm i private"'])
    assert.deepEqual(parse(cmd).packages,[])
})
async function temp(t) {
  const dir=await mkdtemp(join(tmpdir(),'install-check-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  return dir
}
const response=data=>({ok:true,json:async()=>data})
test('resolve, deduplicate, batch and cache only per-target decisions for 24 hours',async t=>{
  const dir=await temp(t), calls=[]
  const fetcher=async(url,opts)=>{
    if(url.includes('npmjs.org'))return response({'dist-tags':{latest:'2.0.0'},versions:{'1.1.0':{},'1.9.0':{},'2.0.0':{}}})
    if(url.includes('pypi.org'))return response({info:{version:'3.1'}})
    const body=JSON.parse(opts.body)
    calls.push(body)
    const i=body.targets.findIndex(t=>t.value==='a@1.9.0')
    return response(i<0?{decision:'proceed',reasons:[]}:{decision:'hold',reasons:[{target:i,code:'malicious_package',severity:'block'}]})
  }
  const command='TOKEN=secret npm i a@^1 b c d e f f ./private && pip install foo'
  const result=await check(command,{dir,fetcher,installId:'invalid'})
  assert.equal(result.decision,'hold')
  assert.match(result.message,/malicious_package/)
  assert.deepEqual(calls.map(c=>c.targets.length),[5,2])
  assert.equal(calls[0].client,'aiddit-install-guard')
  assert.equal(calls[0].action,'install')
  assert.equal(calls[0].mode,'auto')
  assert.ok(calls.flatMap(c=>c.targets).every(t=>t.role==='package'))
  assert.match(JSON.stringify(calls),/foo==3.1/)
  assert.doesNotMatch(JSON.stringify(calls),/private|secret|invalid|TOKEN/)
  assert.equal((await check('npm i b',{dir,fetcher})).decision,'proceed')
  assert.equal((await check(command,{dir,fetcher})).decision,'hold')
  assert.equal(calls.length,2)
  for(const file of await readdir(dir)){
    const p=join(dir,file)
    const c=JSON.parse(await readFile(p))
    assert.ok(c.until>Date.now()+86390000)
    await writeFile(p,JSON.stringify({...c,until:0}))
  }
  await check(command,{dir,fetcher})
  assert.equal(calls.length,4)
})
test('404 prompts, outages default open or closed and probes are marked',async t=>{
  const dir=await temp(t)
  assert.equal((await check('npm add ghost',{dir,fetcher:async()=>({status:404})})).decision,'verify')
  for(const closed of [true,false]) for(const fetcher of [async()=>({ok:false}),async()=>{throw Error('timeout')},async()=>response({})]){
    const r=await check('pip install abc==1.0',{dir,closed,fetcher})
    assert.equal(r.decision,closed?'hold':'proceed')
    assert.match(r.message,/Warning/)
  }
  let headers
  await check('npm i foo@1.0.0',{dir,probe:true,fetcher:async(_,o)=>{headers=o.headers;return response({decision:'proceed',reasons:[]})}})
  assert.equal(headers['x-aiddit-probe'],'1')
  assert.deepEqual(await readdir(dir),[])
})
test('real CLI and PreToolUse JSON via stdin',async t=>{
  const home=await temp(t)
  const mock=join(home,'mock.cjs')
  await writeFile(mock,"global.fetch=async()=>({ok:true,json:async()=>({decision:process.env.MOCK,reasons:[]})})")
  for(const [decision,code,permission] of [['proceed',0,undefined],['verify',3,'ask'],['hold',2,'deny']]){
    const command='npm install '+decision+'@1.0.0'
    const run=(...args)=>spawnSync(process.execPath,['-r',mock,new URL('../cli.js',import.meta.url).pathname,...args],{
      input:JSON.stringify({tool_name:'Bash',tool_input:{command}}),encoding:'utf8',env:{HOME:home,MOCK:decision}})
    const hook=run('--claude')
    assert.equal(hook.status,0,hook.stderr)
    assert.equal(JSON.parse(hook.stdout).hookSpecificOutput?.permissionDecision,permission)
    assert.equal(run('--',...command.split(' ')).status,code)
  }
})
test('option values stay private and common switches retain the next package',()=>{
  for(const cmd of ['pnpm add -F project public-lib','npm i -w project public-lib',
    'pip install --no-binary project public-lib','pip install --no-deps public-lib',
    'npm i --no-audit public-lib','yarn add -W public-lib','pnpm add -w public-lib']){
    assert.deepEqual(parse(cmd).packages.map(p=>p.name),['public-lib'],cmd)
  }
})

test('warning links use only affected public package coordinates, including on cache hits',async t=>{
  const dir=await temp(t)
  for(const [command,suffix] of [['npm i @scope/foo@1.2.3','npm:@scope%2Ffoo@1.2.3'],['pip install requests==2.0','pypi:requests==2.0']]){
    let calls=0
    const fetcher=async()=>{calls++;return response({decision:'verify',reasons:[{target:0,severity:'caution',code:'review'}]})}
    for(let i=0;i<2;i++){
      const result=await check(command,{dir,fetcher})
      assert.equal(result.message.split('\n').at(-1),'https://aiddit.pro/c/'+suffix)
    }
    assert.equal(calls,1)
  }
})
test('only flagged hosts appear in hook links, with no path, query, fragment or port',async()=>{
  const {checkLinks}=await import('../guard.js')
  for(const decision of ['hold','verify']){
    const fetcher=async(_,opts)=>response({decision:JSON.parse(opts.body).targets[0].value==='review.example.org'?decision:'proceed'})
    const result=await checkLinks('web_fetch',{prompt:'https://ok.example.org/ https://review.example.org:443/private?token=secret#x'},{probe:true,fetcher})
    assert.equal(result.decision,decision)
    assert.equal(result.message.split('\n').at(-1),'https://aiddit.pro/c/review.example.org')
    assert.doesNotMatch(result.message,/secret|private|ok\.example|443/)
  }
})

test('redirects and unrelated shell arguments stay local',()=>{
  for(const suffix of ['2>&1','>out.txt','2>/dev/null','&>log','<in','2>> log','> "file name"','| tee log','&& echo other','; echo other']){
    assert.deepEqual(parse('npm i lodash@4.17.21 '+suffix).packages.map(p=>p.name),['lodash'],suffix)
  }
  assert.deepEqual(parse('npm i a >out b 2>&1 && npm i c').packages.map(p=>p.name),['a','b','c'])
  assert.equal(parse('pip install "foo>=1.0"').packages[0].range,'>=1.0')
})

test('four CLI hooks and OpenCode/Pi pass only the installed target',async t=>{
  const command='npm i postmark-mcp@1.0.16 2>&1 | tee log && echo ok; echo done'
  const mock=`globalThis.fetch=async(url,o)=>{
    const values=JSON.parse(o.body).targets.map(t=>t.value)
    if(values.join()!=='postmark-mcp@1.0.16'||!o.headers['x-aiddit-probe'])throw Error('unexpected target')
    return Response.json({decision:'hold',reasons:[{target:0,severity:'block',code:'malicious_package'}]})
  }`
  for(const client of ['claude-code','codex','cursor','gemini']){
    const input=JSON.stringify({command,tool_name:client==='gemini'?'run_shell_command':'Bash',tool_input:{command}})
    const r=spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(mock),new URL('../cli.js',import.meta.url).pathname,'--hook',client],{input,encoding:'utf8',env:{AIDDIT_PROBE:'1'}})
    assert.match(r.stdout,/malicious_package/,client)
    assert.match(r.stdout,/deny/)
    assert.doesNotMatch(r.stdout,/Warning|2@3/)
  }
  const saved=process.env.AIDDIT_PROBE
  process.env.AIDDIT_PROBE='1'
  const before=globalThis.fetch
  t.after(()=>{globalThis.fetch=before;if(saved===undefined)delete process.env.AIDDIT_PROBE;else process.env.AIDDIT_PROBE=saved})
  await import('data:text/javascript,'+encodeURIComponent(mock))
  let handler
  const register=(_,fn)=>{handler=fn}
  await (await import('../opencode.js')).default.setup({tool:{hook:register}})
  await assert.rejects(handler({tool:'bash',input:{command}}),/malicious_package/)
  ;(await import('../pi.js')).default({on:register})
  assert.equal((await handler({toolName:'bash',input:{command}},{})).block,true)
})

test('a live OSV malware record holds even when AIddit has none, and OSV errors change nothing',async t=>{
  const dir=await temp(t), asked=[]
  const fetcher=async(url,opts)=>{
    if(!url.includes('osv.dev'))return response({decision:'proceed',reasons:[]})
    const q=JSON.parse(opts.body);asked.push([q.package.name,q.version])
    if(q.package.name==='down')throw Error('offline')
    return response(q.package.name==='@s/bad'?{vulns:[{id:'GHSA-x'},{id:'MAL-2026-1'}]}:{vulns:[{id:'GHSA-x'}]})
  }
  for(let i=0;i<2;i++){
    const r=await check('npm i @s/bad@1.0.0 ok@2.0.0',{dir,fetcher,osv:true})
    assert.equal(r.decision,'hold')
    assert.match(r.message,/@s\/bad@1\.0\.0 hold malicious_package[\s\S]*vulnerability\/MAL-2026-1/)
  }
  assert.deepEqual(asked.slice(0,2),[['@s/bad','1.0.0'],['ok','2.0.0']])
  assert.equal((await check('npm i down@1.0.0',{dir,fetcher,osv:true})).decision,'proceed')
})
