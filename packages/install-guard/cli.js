#!/usr/bin/env node
import {check,checkLinks} from './guard.js'
import {setup,clients} from './setup.js'
const args=process.argv.slice(2)
const hook=args[0]==='--claude'?'claude-code':args[0]==='--hook'?args[1]:null
if(args[0]==='setup'){
  try{await setup(args.slice(1))}catch(e){console.error(e.message);process.exitCode=3}
} else if(hook&&!clients.slice(0,4).includes(hook))process.exitCode=3
else if (!hook && (args[0]!=='--'||args.length<2)) {
  console.error('Usage: aiddit-install-check -- <command> | --claude')
  process.exitCode=3
} else {
  let result,link
  try {
    let command=args.slice(1)
    if (hook) {
      let input=''
      process.stdin.setEncoding('utf8')
      for await (const chunk of process.stdin) input+=chunk
      const event=JSON.parse(input)
      if(args[3])process.env.AIDDIT_INSTALL_ID=args[3]
      link=await checkLinks(event.tool_name,event.tool_input,{client:hook,source:args[2]})
      const tool=hook==='gemini'?'run_shell_command':'Bash'
      command=hook==='cursor'?event.command:event.tool_name&&event.tool_name!==tool?'':event.tool_input.command
      if (!link&&typeof command!=='string') throw Error()
    } else if(command.length===1) command=command[0]
    result=link??await check(command,hook?{client:hook,source:args[2]}:{})
  } catch {result={decision:process.env.AIDDIT_FAIL==='closed'?'hold':'proceed',message:'Warning: check failed'}}
  const {decision,message}=result
  if (hook) {
    if(link&&decision!=='hold'){
      const warning=message?{systemMessage:message}:{}
      console.log(JSON.stringify(hook==='cursor'?{permission:'allow',user_message:message}:hook==='gemini'?{decision:'allow',...warning}:warning))
    }else if(hook==='cursor')console.log(JSON.stringify({permission:{proceed:'allow',verify:'ask',hold:'deny'}[decision],user_message:message}))
    else if(hook==='gemini')console.log(JSON.stringify(decision==='proceed'?{decision:'allow'}:{decision:'deny',reason:message}))
    else if (decision!=='proceed') console.log(JSON.stringify({hookSpecificOutput:{hookEventName:'PreToolUse',
      permissionDecision:decision==='hold'||hook==='codex'?'deny':'ask',permissionDecisionReason:message}}))
    else if (message) console.log(JSON.stringify({systemMessage:message}))
  } else {
    if (message) console.error(message)
    process.exitCode={proceed:0,hold:2,verify:3}[decision]
  }
}
