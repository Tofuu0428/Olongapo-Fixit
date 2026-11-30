'use strict';
/* Quick check that the Gemini API key in .env works (text + image input).  Run:  npm run check-ai
   It never prints your key. */
const path=require('path');
const ENV_FILE=path.join(__dirname,'..','.env');
const envLoad=require('dotenv').config({path:ENV_FILE});
if(envLoad.error&&envLoad.error.code!=='ENOENT')throw envLoad.error;

const PLACEHOLDER=/(^replace[-_ ]?with)|(^your[-_ ])|(^paste[-_ ]?your)/i;
// 1x1 red PNG
const RED_PNG='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';

async function call(key,model,payload){
  const res=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{
    method:'POST',
    headers:{'x-goog-api-key':key,'Content-Type':'application/json'},
    body:JSON.stringify(payload),
    signal:AbortSignal.timeout(30000)
  });
  let body=null;try{body=await res.json()}catch(_){}
  return{status:res.status,body};
}

function explain(status,body,key){
  let msg=(body&&body.error&&body.error.message)||'';
  if(key)msg=String(msg).split(key).join('[redacted]');
  if(status===400&&/api key/i.test(msg))return'The API key is not valid. Create a replacement in Google AI Studio and update GEMINI_API_KEY.';
  if(status===400)return`Gemini rejected the request (HTTP 400): ${msg||'unknown request error'}`;
  if(status===401||status===403)return`The API key was rejected or the project lacks permission (HTTP ${status}).`;
  if(status===404)return`The model is unavailable to this project (HTTP 404). Check the configured model ID and Google AI Studio access.`;
  if(status===429)return'Quota or rate limit reached. Wait and retry, or check active limits in Google AI Studio.';
  if(status>=500)return`Google had a problem (HTTP ${status}). Try again in a bit.`;
  return`Gemini returned HTTP ${status}.`;
}

(async()=>{
  const hasEnv=!envLoad.error;
  const key=(process.env.GEMINI_API_KEY||'').trim();
  const chatModel=(process.env.GEMINI_MODEL||'').trim()||'gemini-3.5-flash-lite';
  const visionModel=(process.env.GEMINI_VISION_MODEL||chatModel).trim()||chatModel;
  console.log('Checking Gemini API for Ask FixIt chat and registration ID reading...');
  if(!hasEnv)console.log('! No .env file found in the project folder (copy .env.example to .env).');
  if(!key||PLACEHOLDER.test(key)){console.log('FAIL: GEMINI_API_KEY is missing or still a placeholder in .env.');process.exit(1)}
  console.log('  API key: configured (value hidden)');
  console.log(`  chat model: ${chatModel}`);
  console.log(`  ID vision model: ${visionModel}`);
  if(process.env.ID_AI_VISION==='0')console.log('  note: ID_AI_VISION=0, so the app will not use AI for IDs.');
  try{
      const t=await call(key,chatModel,{systemInstruction:{parts:[{text:'Reply briefly and accurately.'}]},contents:[{role:'user',parts:[{text:'Reply with the single word OK.'}]}],generationConfig:{maxOutputTokens:300}});
      if(t.status!==200){console.log('FAIL (chat model test):',explain(t.status,t.body,key));process.exit(1)}
      console.log('  chat model authentication/request: OK');
      const v=await call(key,visionModel,{contents:[{role:'user',parts:[{text:'What color is this image? Answer in one word.'},{inline_data:{mime_type:'image/png',data:RED_PNG}}]}],generationConfig:{maxOutputTokens:300}});
      if(v.status!==200){console.log('FAIL (ID vision model test):',explain(v.status,v.body,key));process.exit(1)}
      console.log('  ID vision image request: OK');
      console.log('\nPASS: Gemini chat and ID-photo image requests are accessible with this API key.');
  }catch(e){
      let message=e&&e.message||'Unknown network error';
      if(key)message=String(message).split(key).join('[redacted]');
      console.log('FAIL: could not reach Google ('+message+'). Check your internet connection or firewall.');
    process.exit(1);
  }
})();
