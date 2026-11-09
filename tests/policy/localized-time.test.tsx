// @vitest-environment jsdom
import React from 'react';
import {act} from '@testing-library/react';
import {renderToString} from 'react-dom/server';
import {hydrateRoot} from 'react-dom/client';
import {expect,test,vi} from 'vitest';
import {LocalizedTime} from '@/components/ui/LocalizedTime';

test('different server/browser time formatting cannot cause a timestamp hydration mismatch',async()=>{
 const value='2026-11-06T14:53:00.000Z';
 const formatter=vi.spyOn(Date.prototype,'toLocaleString').mockReturnValue('SERVER UTC TIME');
 const html=renderToString(<LocalizedTime value={value}/>);
 expect(html).toContain(value);expect(html).not.toContain('SERVER UTC TIME');
 formatter.mockReturnValue('BROWSER MANILA TIME');
 const div=document.createElement('div');div.innerHTML=html;document.body.append(div);const errors:unknown[]=[];
 let root:ReturnType<typeof hydrateRoot>|undefined;
 try{await act(async()=>{root=hydrateRoot(div,<LocalizedTime value={value}/>,{onRecoverableError:e=>errors.push(e)});});expect(errors).toEqual([]);expect(div.textContent).toBe('BROWSER MANILA TIME');expect(div.querySelector('time')?.dateTime).toBe(value);}
 finally{await act(async()=>root?.unmount());div.remove();formatter.mockRestore();}
});
