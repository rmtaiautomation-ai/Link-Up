import { EventEmitter } from "node:events";
import { beforeEach,expect,test,vi } from "vitest";
const mocks=vi.hoisted(()=>({request:vi.fn(),lookup:vi.fn()}));
vi.mock("node:https",()=>({request:mocks.request}));vi.mock("node:dns/promises",()=>({lookup:mocks.lookup}));
import { publicWebsiteTransport } from "@/lib/baserow/profile-web";
type RequestOptions={headers:Record<string,string>;agent:boolean;servername:string;rejectUnauthorized:boolean;family:number;lookup:(host:string,options:object,callback:(error:null,address:unknown,family?:number)=>void)=>void};
let options:RequestOptions,response:EventEmitter&{statusCode:number;headers:Record<string,string>;destroy:ReturnType<typeof vi.fn>},remote:string,chunks:Buffer[];
beforeEach(()=>{
  vi.clearAllMocks();remote="93.184.216.34";chunks=[Buffer.from("<html>Public company site</html>")];
  response=Object.assign(new EventEmitter(),{statusCode:200,headers:{"content-type":"text/html"},destroy:vi.fn()});
  mocks.request.mockImplementation((_url:URL,opts:RequestOptions,callback:(r:typeof response)=>void)=>{
    options=opts;const req=Object.assign(new EventEmitter(),{destroyed:false,destroy:vi.fn((error:Error)=>{req.destroyed=true;queueMicrotask(()=>req.emit("error",error));}),end:()=>queueMicrotask(()=>{
      const socket=Object.assign(new EventEmitter(),{remoteAddress:remote});req.emit("socket",socket);socket.emit("secureConnect");if(req.destroyed)return;
      callback(response);if(response.destroy.mock.calls.length)return;for(const chunk of chunks)response.emit("data",chunk);response.emit("end");
    })});return req;
  });
});
test("connection uses only a pinned address and retains hostname certificate validation",async()=>{
  const result=await publicWebsiteTransport.read(new URL("https://example.com/about"),{address:remote,family:4},AbortSignal.timeout(1000));expect(result.status).toBe(200);
  const callback=vi.fn();options.lookup("example.com",{},callback);expect(callback).toHaveBeenCalledWith(null,"93.184.216.34",4);
  options.lookup("example.com",{all:true},callback);expect(callback).toHaveBeenLastCalledWith(null,[{address:remote,family:4}]);
  expect(options).toMatchObject({agent:false,rejectUnauthorized:true,servername:"example.com",family:4});expect(mocks.lookup).not.toHaveBeenCalled();
  expect(Object.keys(options.headers).sort()).toEqual(["Accept","Accept-Encoding","User-Agent"]);expect(options.headers["Accept-Encoding"]).toBe("identity");
});
test("unexpected socket destination is rejected after TLS connection",async()=>{
  remote="127.0.0.1";await expect(publicWebsiteTransport.read(new URL("https://example.com"),{address:"93.184.216.34",family:4},AbortSignal.timeout(1000))).rejects.toHaveProperty("code","unsafe_destination");
});
test("oversized advertised and streaming responses are rejected",async()=>{
  response.headers["content-length"]="999999";await expect(publicWebsiteTransport.read(new URL("https://example.com"),{address:remote,family:4},AbortSignal.timeout(1000))).rejects.toHaveProperty("code","invalid_content");
  response.headers={"content-type":"text/html"};response.destroy.mockClear();chunks=[Buffer.alloc(524289)];
  await expect(publicWebsiteTransport.read(new URL("https://example.com"),{address:remote,family:4},AbortSignal.timeout(1000))).rejects.toHaveProperty("code","invalid_content");
});
test("redirect/error bodies are closed immediately and compressed bodies are not expanded",async()=>{
  response.statusCode=302;response.headers.location="/about";const result=await publicWebsiteTransport.read(new URL("https://example.com"),{address:remote,family:4},AbortSignal.timeout(1000));expect(result.body).toBe("");expect(response.destroy).toHaveBeenCalled();
  response.statusCode=200;response.headers["content-encoding"]="gzip";await expect(publicWebsiteTransport.read(new URL("https://example.com"),{address:remote,family:4},AbortSignal.timeout(1000))).rejects.toHaveProperty("code","invalid_content");
});
