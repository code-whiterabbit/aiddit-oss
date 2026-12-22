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
  assert.match(run().stdout,/y\/N/)
  assert.deepEqual(readdirSync(home),[])
  const file=join(home,path)
  if(path.endsWith('json')){
    mkdirSync(dirname(file),{recursive:true})
    writeFileSync(file,JSON.stringify({other:'keep',hooks:{Other:[]}}))
  }
  const result=run('--yes')
  assert.equal(result.status,0,result.stderr)
  const data=readFileSync(file,'utf8')
  assert.match(data,/clawhub/)
  if(path.endsWith('json'))assert.deepEqual(JSON.parse(data).hooks.Other,[])
  assert.match(run('--yes').stdout,/Already configured/)
  assert.equal(readFileSync(file,'utf8'),data)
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
