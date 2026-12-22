import { check, checkLinks } from '@aiddit/install-guard'

// OpenCode V2 server plugin. Plugin.define is an identity helper.
export default {
  id: 'aiddit.install-guard',
  async setup(ctx) {
    await ctx.tool.hook('execute.before', async event => {
      const options={/*installation*/ client: 'opencode', source: 'npm'}
      const link=await checkLinks(event.tool,event.input,options)
      if(link){
        if(link.decision==='hold')throw new Error(link.message)
        if(link.message)console.warn(link.message)
        return
      }
      if (event.tool !== 'bash' || typeof event.input?.command !== 'string') return
      const result = await check(event.input.command, options)
      if (result.decision !== 'proceed') throw new Error(result.message || result.decision)
    })
  }
}
