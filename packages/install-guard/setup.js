import {mkdir,readFile,writeFile,rename} from 'node:fs/promises'
import {readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {dirname,join} from 'node:path'
import {createInterface} from 'node:readline/promises'
import {randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'

export const clients=['claude-code','codex','cursor','gemini','opencode','pi']
const version=JSON.parse(readFileSync(new URL('./package.json',import.meta.url),'utf8')).version
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i
const ours=command=>typeof command==='string'&&/(aiddit-install-check|\.aiddit[\\/]install-guard-[^\\/]+[\\/]cli\.js"?) --(hook|claude)/.test(command)
export function configuration(client,source='npm',id=process.env.AIDDIT_INSTALL_ID,cli='aiddit-install-check'){
  if(id&&!uuid.test(id))throw Error('Invalid install ID')
  const command=cli+' --hook '+client+' '+source+(id?' '+id:'')
  const matcher=client==='gemini'?'web_fetch':client==='claude-code'?'WebFetch':'^(MCP:|mcp__.+__)?(WebFetch|webfetch|web_fetch|fetch|browser|browser_navigate|open_url)$'
  if(client==='cursor') return {version:1,hooks:{beforeShellExecution:[{command}],preToolUse:[{command,matcher}]}}
  const gemini=client==='gemini'
  return {hooks:{[gemini?'BeforeTool':'PreToolUse']:[{
    matcher:gemini?'run_shell_command':'Bash',hooks:[{type:'command',command}]
  },{matcher,hooks:[{type:'command',command}]}]}}
}
async function read(file){
  try{return await readFile(file,'utf8')}catch(e){if(e.code!=='ENOENT')throw e}
}
async function save(changes){
  for(const [file,data] of changes){
    await mkdir(dirname(file),{recursive:true,mode:0o700})
    const tmp=file+'.'+randomUUID()
    await writeFile(tmp,data,{flag:'wx',mode:0o600})
    await rename(tmp,file)
  }
}
export async function setup([client,...flags]){
  const modes=flags.filter(x=>!['--no-id','--remove'].includes(x))
  if(!clients.includes(client)||modes.length>1||modes.some(x=>!['--yes','--print'].includes(x)))
    throw Error('Usage: aiddit-install-check setup <'+clients.join('|')+'> [--print|--yes] [--remove] [--no-id]')
  const home=homedir()
  const source=process.env.AIDDIT_SOURCE||'npm'
  if(!['skills-sh','clawhub','npm','direct','pi-gallery','claude-plugin','gemini-gallery','mcp-registry','playmcp','gpt','botmadang','mersoom','moltbook','web-c','aiddit-ko','gpt-ko'].includes(source))throw Error('Invalid setup source')
  const changes=[],dir=join(home,'.aiddit','install-guard-'+version),idFile=join(home,'.aiddit','install-id')
  const remove=flags.includes('--remove')
  let id=process.env.AIDDIT_INSTALL_ID
  if(!id&&!remove&&!flags.includes('--no-id')){
    const saved=(await read(idFile))?.trim()
    id=uuid.test(saved)?saved:randomUUID()
    if(id!==saved)changes.push([idFile,id+'\n','Random install ID, used only to count active installs. Leave it out with --no-id.'])
  }
  configuration(client,source,id)
  if(!remove)for(const name of ['cli.js','setup.js','guard.js','semver.cjs','SEMVER-LICENSE.txt','package.json']){
    const dest=join(dir,name),content=await readFile(new URL(name,import.meta.url),'utf8')
    const old=await read(dest)
    if(old!==undefined&&old!==content)throw Error('Existing file differs: '+dest)
    if(old===undefined)changes.push([dest,content,'Copy bundled '+name])
  }
  if(['opencode','pi'].includes(client)){
    const file=client==='pi'?join(process.env.PI_CODING_AGENT_DIR||join(home,'.pi/agent'),'extensions/aiddit.js'):
      join(process.env.XDG_CONFIG_HOME||join(home,'.config'),'opencode/plugins/aiddit.js')
    if(remove)throw Error('Delete this file to remove the plugin: '+file)
    const plugin=(await readFile(new URL(client+'.js',import.meta.url),'utf8'))
      .replace("'@aiddit/install-guard'",JSON.stringify(pathToFileURL(join(dir,'guard.js')).href))
      .replaceAll('/*installation*/',id?'installId: '+JSON.stringify(id)+',':'')
      .replaceAll("'pi-gallery'" ,"'"+source+"'").replaceAll("source: 'npm'","source: '"+source+"'")
    const old=await read(file)
    if(old!==undefined&&old!==plugin)throw Error('Existing plugin differs: '+file)
    if(old===undefined)changes.push([file,plugin,plugin])
  }else{
    const file={codex:join(process.env.CODEX_HOME||join(home,'.codex'),'hooks.json'),
      cursor:join(home,'.cursor/hooks.json'),gemini:join(home,'.gemini/settings.json'),
      'claude-code':join(process.env.CLAUDE_CONFIG_DIR||join(home,'.claude'),'settings.json')}[client]
    const config=JSON.parse((await read(file))??'{}')
    const patch=configuration(client,source,id,'node '+JSON.stringify(join(dir,'cli.js')))
    if(!config||Array.isArray(config)||typeof config!=='object')throw Error('Invalid settings')
    if(!Object.hasOwn(config,'hooks'))config.hooks={}
    if(!config.hooks||Array.isArray(config.hooks)||typeof config.hooks!=='object')throw Error('Invalid hooks')
    if(client==='cursor'){
      if(Object.hasOwn(config,'version')&&config.version!==1)throw Error('Unsupported Cursor version')
      config.version=1
    }
    // Drop older AIddit entries first, so an upgrade never runs two copies.
    const before=JSON.stringify(config.hooks)
    for(const event of Object.keys(patch.hooks)){
      const list=config.hooks[event]??[]
      if(!Array.isArray(list))throw Error('Invalid hook list')
      const kept=list.flatMap(item=>{
        if(client==='cursor')return ours(item?.command)?[]:[item]
        if(!Array.isArray(item?.hooks)||!item.hooks.some(h=>ours(h?.command)))return [item]
        const hooks=item.hooks.filter(h=>!ours(h?.command))
        return hooks.length?[{...item,hooks}]:[]
      })
      if(!remove)kept.push(...patch.hooks[event])
      if(kept.length)config.hooks[event]=kept
      else delete config.hooks[event]
    }
    if(JSON.stringify(config.hooks)!==before)changes.push([file,JSON.stringify(config,null,2)+'\n',remove?'Remove AIddit hooks':JSON.stringify(patch,null,2)])
  }
  if(!changes.length)return console.log(remove?'Nothing to remove.':'Already configured.')
  for(const [file,,preview] of changes)console.log(file+'\n'+preview)
  if(flags.includes('--print'))return
  if(!flags.includes('--yes')){
    const rl=createInterface({input:process.stdin,output:process.stdout})
    let answer
    try{answer=await rl.question('Apply changes? [y/N] ')}finally{rl.close()}
    if(!/^(y|yes)$/i.test(answer))return console.log('Nothing was changed.')
  }
  await save(changes)
  console.log(remove?'Removed. Restart '+client+'.':'Done. Restart '+client+(client==='codex'?' and trust the hook in /hooks':'')+'. To undo, run setup '+client+' --remove.')
}
