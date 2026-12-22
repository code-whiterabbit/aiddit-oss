import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
const cli=new URL('../cli.js',import.meta.url).pathname
for(const [client,path] of Object.entries({
  'claude-code':'.claude/settings.json',codex:'.codex/hooks.json',cursor:'.cursor/hooks.json',
  gemini:'.gemini/settings.json',opencode:'.config/opencode/plugins/aiddit.js',pi:'.pi/agent/extensions/aiddit.js'
}))test('setup '+client,t=>{
  const home=mkdtempSync(join(tmpdir(),'setup-'))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  const run=(...args)=>spawnSync(process.execPath,[cli,'setup',client,...args],{encoding:'utf8',input:'y\n',env:{HOME:home,AIDDIT_SOURCE:'clawhub'}})
  assert.match(run('--print').stdout,/clawhub/)
  assert.match(run('--print').stdout,/count active installs/)
  assert.doesNotMatch(run('--print','--no-id').stdout,/count active installs/)
  const no=spawnSync(process.execPath,[cli,'setup',client],{encoding:'utf8',input:'n\n',env:{HOME:home,AIDDIT_SOURCE:'clawhub'}})
  assert.match(no.stdout,/Nothing was changed/)
  assert.deepEqual(readdirSync(home),[])
  const file=join(home,path)
  if(path.endsWith('json')){
    mkdirSync(dirname(file),{recursive:true})
    writeFileSync(file,JSON.stringify({other:'keep',hooks:{Other:[]}}))
  }
  const result=run()
  assert.match(result.stdout,/y\/N[\s\S]*Done/)
  assert.equal(result.status,0,result.stderr)
  const data=readFileSync(file,'utf8')
  assert.match(data,/clawhub/)
  if(path.endsWith('json'))assert.deepEqual(JSON.parse(data).hooks.Other,[])
  assert.match(run('--yes').stdout,/Already configured/)
  assert.equal(readFileSync(file,'utf8'),data)
  const id=readFileSync(join(home,'.aiddit/install-id'),'utf8').trim()
  assert.ok(data.includes(id))
  if(path.endsWith('json')){
    const command=client==='cursor'?JSON.parse(data).hooks.beforeShellExecution[0].command:Object.values(JSON.parse(data).hooks).at(-1)[0].hooks[0].command
    const stub="global.fetch=async(_,o)=>{console.error(o.body);return Response.json({decision:'hold',reasons:['malicious_package']})}"
    const event=client==='cursor'?{command:'npm i example@1.0.0'}:{tool_name:client==='gemini'?'run_shell_command':'Bash',tool_input:{command:'npm i example@1.0.0'}}
    const hook=spawnSync('sh',['-c',command],{encoding:'utf8',input:JSON.stringify(event),env:{HOME:home,PATH:dirname(process.execPath)+':/usr/bin:/bin',NODE_OPTIONS:'--import=data:text/javascript,'+encodeURIComponent(stub)}})
    assert.match(hook.stdout,/"deny"/,hook.stderr)
    assert.ok(hook.stderr.includes(id))
    // An entry from 0.4 is replaced rather than duplicated, and removal keeps other settings.
    const old=JSON.parse(data)
    const key=client==='cursor'?'beforeShellExecution':client==='gemini'?'BeforeTool':'PreToolUse'
    const legacy='aiddit-install-check --hook '+client+' npm'
    old.hooks[key].push(client==='cursor'?{command:legacy}:{matcher:'Bash',hooks:[{type:'command',command:legacy},{type:'command',command:'mine'}]})
    writeFileSync(file,JSON.stringify(old))
    assert.equal(run('--yes').status,0)
    assert.doesNotMatch(readFileSync(file,'utf8'),/aiddit-install-check/)
    if(client!=='cursor')assert.match(readFileSync(file,'utf8'),/mine/)
    assert.equal(run('--remove','--yes').status,0)
    assert.doesNotMatch(readFileSync(file,'utf8'),/install-guard/)
    assert.equal(JSON.parse(readFileSync(file,'utf8')).other,'keep')
  }
  writeFileSync(file,'do not replace')
  assert.notEqual(run('--yes').status,0)
  assert.equal(readFileSync(file,'utf8'),'do not replace')
})
test('probe skips cached answers and leaves them unchanged',t=>{
  const home=mkdtempSync(join(tmpdir(),'probe-'))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  const mock="global.fetch=async(_,o)=>{console.error(JSON.stringify(o.headers));return Response.json({decision:'proceed',reasons:[]})}"
  const run=probe=>spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(mock),cli,'--','npm i example@1.0.0'],{encoding:'utf8',env:{HOME:home,AIDDIT_PROBE:probe}})
  assert.match(run('0').stderr,/content-type/)
  assert.match(run('1').stderr,/"x-aiddit-probe":"1"/)
  assert.match(run('0').stderr,/cache/)
})
