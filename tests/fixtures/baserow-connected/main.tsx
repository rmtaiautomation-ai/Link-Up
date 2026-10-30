import React,{useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import "../../../app/globals.css";
import {CompanyResearchPanel} from "@/components/clients/CompanyResearchPanel";
import {ReadAloudProvider} from "@/components/accessibility/ReadAloud";
import type {CompanyResearchView} from "@/lib/baserow/display";
function App(){
  const [view,setView]=useState<CompanyResearchView|null>(null),[error,setError]=useState(false);
  useEffect(()=>{const load=()=>{void fetch("/qa/view").then(r=>{if(!r.ok)throw Error("View failed");return r.json();}).then(setView).catch(()=>setError(true));};load();window.addEventListener("qa:refresh",load);return()=>window.removeEventListener("qa:refresh",load);},[]);
  return <ReadAloudProvider canReadAloud={false}><main className="max-w-4xl mx-auto px-4 py-8"><p className="text-sm text-muted mb-4">Isolated acceptance · real Baserow reads · temporary local SQL · fixture sign-in</p>
    {error?<p role="alert">Isolated view unavailable</p>:view?<><p data-testid="saved-revision" className="text-xs text-muted">Saved revision: {view.revision}</p><CompanyResearchPanel clientId={new URLSearchParams(location.search).get("client")??""} view={view}/></>:<p>Loading saved company…</p>}
  </main></ReadAloudProvider>;
}
createRoot(document.getElementById("root")!).render(<App/>);
