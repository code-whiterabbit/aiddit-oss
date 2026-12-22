import {mkdir,readFile,writeFile,rename} from 'node:fs/promises'
import {homedir} from 'node:os'
import {dirname,join} from 'node:path'
import {createInterface} from 'node:readline/promises'
import {randomUUID} from 'node:crypto'
import {pathToFileURL} from 'node:url'

export const clients=['claude-code','codex','cursor','gemini','opencode','pi']
export function configuration(client,source='npm'){
  const id=process.env.AIDDIT_INSTALL_ID
  if(id&&!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id))throw Error('Invalid install ID')
  const command='aiddit-install-check --hook '+client+' '+source+(id?' '+id:'')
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
export async function setup([client,...flags]){
  if(!clients.includes(client)||flags.length>1||flags.some(x=>!['--yes','--print'].includes(x)))
    throw Error('Usage: aiddit-install-check setup <'+clients.join('|')+'> [--print|--yes]')
  const home=homedir()
  const source=process.env.AIDDIT_SOURCE||'npm'
  if(!['skills-sh','clawhub','npm','direct','pi-gallery','claude-plugin','gemini-gallery','mcp-registry','playmcp','gpt','botmadang','mersoom','moltbook','web-c','aiddit-ko','gpt-ko'].includes(source))throw Error('Invalid setup source')
  configuration(client,source)
  const changes=[]
  if(['opencode','pi'].includes(client)){
    const file=client==='pi'?join(process.env.PI_CODING_AGENT_DIR||join(home,'.pi/agent'),'extensions/aiddit.js'):
      join(process.env.XDG_CONFIG_HOME||join(home,'.config'),'opencode/plugins/aiddit.js')
    const dir=join(home,'.aiddit','install-guard-0.4.1')
    for(const name of ['guard.js','semver.cjs','SEMVER-LICENSE.txt','package.json']){
      const dest=join(dir,name),content=await readFile(new URL(name,import.meta.url),'utf8')
      const old=await read(dest)
      if(old!==undefined&&old!==content)throw Error('Existing file differs: '+dest)
      if(old===undefined)changes.push([dest,content,'Copy bundled '+name])
    }
    const plugin=(await readFile(new URL(client+'.js',import.meta.url),'utf8'))
      .replace("'@aiddit/install-guard'",JSON.stringify(pathToFileURL(join(dir,'guard.js')).href))
      .replaceAll('/*installation*/',process.env.AIDDIT_INSTALL_ID?'installId: '+JSON.stringify(process.env.AIDDIT_INSTALL_ID)+',':'')
      .replaceAll("'pi-gallery'" ,"'"+source+"'").replaceAll("source: 'npm'","source: '"+source+"'")
    const old=await read(file)
    if(old!==undefined&&old!==plugin)throw Error('Existing plugin differs: '+file)
    if(old===undefined)changes.push([file,plugin,plugin])
  }else{
    const file={codex:join(process.env.CODEX_HOME||join(home,'.codex'),'hooks.json'),
      cursor:join(home,'.cursor/hooks.json'),gemini:join(home,'.gemini/settings.json'),
      'claude-code':join(process.env.CLAUDE_CONFIG_DIR||join(home,'.claude'),'settings.json')}[client]
    const config=JSON.parse((await read(file))??'{}')
    const patch=configuration(client,source)
    let changed=false
    if(!config||Array.isArray(config)||typeof config!=='object')throw Error('Invalid settings')
    if(!Object.hasOwn(config,'hooks'))config.hooks={}
    if(!config.hooks||Array.isArray(config.hooks)||typeof config.hooks!=='object')throw Error('Invalid hooks')
    if(client==='cursor'){
      if(Object.hasOwn(config,'version')&&config.version!==1)throw Error('Unsupported Cursor version')
      config.version=1
    }
    for(const [event,entries] of Object.entries(patch.hooks))for(const entry of entries){
    const list=config.hooks[event]===undefined?(config.hooks[event]=[]):config.hooks[event]
    if(!Array.isArray(list))throw Error('Invalid hook list')
    const exists=list.some(item=>client==='cursor'
      ?item?.command===entry.command
      :item?.matcher===entry.matcher&&Array.isArray(item.hooks)&&item.hooks.some(h=>h?.command===entry.hooks[0].command))
    if(!exists){
      list.push(entry)
      changed=true
    }
    }
    if(changed)changes.push([file,JSON.stringify(config,null,2)+'\n',JSON.stringify(patch,null,2)])
  }
  if(!changes.length)return console.log('Already configured.')
  for(const [file,,preview] of changes)console.log(file+'\n'+preview)
  if(flags.includes('--print'))return
  if(!flags.includes('--yes')){
    const rl=createInterface({input:process.stdin,output:process.stdout})
    try{
      if(/^(y|yes)$/i.test(await rl.question('Apply changes? [y/N] ')))
        console.log('Run setup '+client+' --yes to write these files.')
    }finally{rl.close()}
    return
  }
  for(const [file,data] of changes){
    await mkdir(dirname(file),{recursive:true,mode:0o700})
    const tmp=file+'.'+randomUUID()
    await writeFile(tmp,data,{flag:'wx',mode:0o600})
    await rename(tmp,file)
  }
}
