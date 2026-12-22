import { check, checkLinks } from '@aiddit/install-guard'

export default function installGuard(pi) {
  pi.on('tool_call', async (event, ctx) => {
    const options={ /*installation*/ client: 'pi', source: 'pi-gallery', clientVersion: 'pi' }
    const link=await checkLinks(event.toolName,event.input,options)
    if(link){
      if(link.decision==='hold')return {block:true,reason:link.message}
      if(link.message)ctx?.ui?.notify?ctx.ui.notify(link.message,'warning'):console.warn(link.message)
      return
    }
    if (event.toolName !== 'bash' || typeof event.input?.command !== 'string') return
    const { decision, message } = await check(event.input.command, options)
    if (decision === 'hold') return { block: true, reason: message }
    if (decision !== 'verify') return
    if (ctx.hasUI && typeof ctx.ui?.confirm === 'function') {
      if (!await ctx.ui.confirm('AIddit · Continue installation?', message)) {
        return { block: true, reason: message }
      }
    } else if (ctx.hasUI && typeof ctx.ui?.notify === 'function') {
      ctx.ui.notify(message, 'warning')
    } else {
      console.warn(message)
    }
  })
}
