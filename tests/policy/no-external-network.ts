// Opt-in local regression guard. Live read-only probes use a separate config.
import http from "node:http";
import https from "node:https";
import {syncBuiltinESMExports} from "node:module";
const blocked=()=>{throw new Error("External network is disabled for this local regression run.");};
globalThis.fetch=async()=>blocked();
http.request=blocked;http.get=blocked;https.request=blocked;https.get=blocked;
syncBuiltinESMExports();
