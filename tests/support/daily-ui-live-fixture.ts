import { readFileSync } from "node:fs";
import ts from "typescript";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";

/** Actual React room and SDK, served only by an opt-in loopback QA harness. */
export async function dailyUiLiveFixture() {
  const sources: Record<string, string> = {};
  for (const [id, file] of Object.entries({ react: "react/cjs/react.production.js", "react/jsx-runtime": "react/cjs/react-jsx-runtime.production.js",
    "react-dom": "react-dom/cjs/react-dom.production.js", "react-dom/client": "react-dom/cjs/react-dom-client.production.js", scheduler: "scheduler/cjs/scheduler.production.js" })) {
    sources[id] = readFileSync(`node_modules/${file}`, "utf8");
  }
  for (const file of ["components/Logo", "components/icons", "components/meetings/MeetingPresentation", "components/meetings/MeetingConnecting", "components/meetings/MeetingScreenShare", "components/meetings/DailyAudioRoom"]) {
    sources[`@/${file}`] = ts.transpileModule(readFileSync(`${file}.tsx`, "utf8"), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  }
  sources["@/lib/daily/preload"] = `exports.preloadDailyAudio=()=>{};exports.loadDailyAudio=async()=>({createDailyAudioCall:(failed)=>{const call=window.realDaily.createDailyAudioCall(()=>{window.qa.violations++;failed();});window.qa.call=call;for(const name of ['local-screen-share-started','local-screen-share-stopped','local-screen-share-canceled','nonfatal-error','error'])call.on(name,event=>window.qa.events.push({action:event.action,type:event.type??event.error?.type??null}));return call;}});`;
  const definitions = Object.entries(sources).map(([id, code]) => `${JSON.stringify(id)}:function(require,module,exports){\n${code}\n}`).join(",\n");
  const bundle = `(()=>{const modules={${definitions}},cache={};function load(id){if(!cache[id]){const m={exports:{}};cache[id]=m;modules[id](name=>load(name.startsWith('.')?id.slice(0,id.lastIndexOf('/')+1)+name.slice(2):name),m,m.exports);}return cache[id].exports;}window.fixtureRequire=load;})();`;
  const css = await postcss([tailwind({ base: process.cwd() })]).process(readFileSync("app/globals.css", "utf8"), { from: "app/globals.css" });
  const bootstrap = `
    import Daily from '/daily.js';import{createDailyAudioCall}from'/audio-client.js';window.realDaily={Daily,createDailyAudioCall};
    ${bundle}
    const React=fixtureRequire('react'),{createRoot}=fixtureRequire('react-dom/client'),{DailyAudioRoom}=fixtureRequire('@/components/meetings/DailyAudioRoom');
    window.qa={violations:0,events:[]};const actor=location.pathname==='/host'?'member':'guest';
    function Shell(){const[closed,setClosed]=React.useState(false),[left,setLeft]=React.useState(false);
      React.useEffect(()=>{let disposed=false;const timer=setInterval(()=>{fetch('/state').then(r=>r.json()).then(s=>{if(!disposed&&!s.available)setClosed(true);}).catch(()=>{});},500);return()=>{disposed=true;clearInterval(timer);};},[]);
      if(closed||left)return React.createElement('h1',null,closed?'Meeting unavailable':'You left the meeting');
      return React.createElement(DailyAudioRoom,{endpoint:'/conference/'+actor,autoJoin:true,onLeave:()=>{setLeft(true);return true;},
        controls:actor==='member'?{isHost:true,onEndMeeting:async()=>{const r=await fetch('/end',{method:'POST'});if(r.ok)setClosed(true);return r.ok;}}:undefined});}
    createRoot(document.getElementById('root')).render(React.createElement(Shell));
  `;
  return {
    html: `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>RH Screen QA Source</title><style>${css.css}\nhtml,body,#root{height:100%;margin:0;font-family:Arial,sans-serif}body{background:#090f1d;color:white}</style></head><body><div id="root"></div><script type="module">${bootstrap}</script></body></html>`,
    client: ts.transpileModule(readFileSync("lib/daily/audio-client.ts", "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText.replaceAll('"@daily-co/daily-js"', '"/daily.js"'),
    policy: ts.transpileModule(readFileSync("lib/daily/media-policy.ts", "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText,
  };
}
