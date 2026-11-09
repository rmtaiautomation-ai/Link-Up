// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,test,vi} from 'vitest';
import {cleanup,render,act} from '@testing-library/react';
const state=vi.hoisted(()=>({channels:new Map<string,any>(),removed:[] as string[]}));
vi.mock('@/lib/supabase/client',()=>({createClient:()=>({
 from:()=>{const q:any={};for(const name of ['select','in','gte','is','eq','order','limit'])q[name]=()=>q;q.maybeSingle=async()=>({data:null,error:null});return q;},
 channel:(name:string)=>{if(state.channels.has(name))return state.channels.get(name);let subscribed=false;const c={on:()=>{if(subscribed)throw Error('Cannot add callbacks after subscribe');return c;},subscribe:()=>{subscribed=true;return c;}};state.channels.set(name,c);return c;},
 removeChannel:async(c:unknown)=>{for(const[name,value]of state.channels)if(value===c){state.channels.delete(name);state.removed.push(name);}},
})}));
import {TeamMeetingNotice} from '@/components/meetings/TeamMeetingNotice';
afterEach(()=>{cleanup();state.channels.clear();state.removed=[];});
test('two mounted notices for the same conversation own independent realtime subscriptions',async()=>{
 const first=render(<TeamMeetingNotice otherUserId="qa-peer"/>);
 const second=render(<TeamMeetingNotice otherUserId="qa-peer"/>);
 await act(async()=>{});expect(state.channels.size).toBe(2);
 first.unmount();expect(state.channels.size).toBe(1);
 second.unmount();expect(state.channels.size).toBe(0);expect(state.removed.length).toBe(2);
});
