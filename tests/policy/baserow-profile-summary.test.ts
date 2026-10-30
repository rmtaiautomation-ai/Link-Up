import {expect,test} from 'vitest';
import {summarizeCompanyText,buildCompanyProfile} from '@/lib/baserow/profile';
const about='Northstar Plumbing provides water heater installation and pipe repair services. We work with homeowners and commercial property managers. Our technicians serve customers throughout the Austin, Texas area. Our family business was established in 1998.';
test('extractive summary covers business, customers and area without navigation or fabricated claims',()=>{
 const text='Privacy policy. Accept all cookies. Subscribe to our newsletter. '+about+' '+('Click here for more information. '.repeat(80));
 const result=summarizeCompanyText('Northstar Plumbing',[{url:'https://example.com/about',text}]);expect(result).toBe(about);expect(result).not.toMatch(/cookie|subscribe|click here/i);expect(result).not.toContain('licensed');
});
test('summary selects later useful sentences rather than truncating long irrelevant openings',()=>{
 const preface=('This page presents general information without any business details. ').repeat(40);const result=summarizeCompanyText('Northstar Plumbing',[{url:null,text:preface+about}]);expect(result).toBe(about);expect(result.length).toBeLessThanOrEqual(1600);
});
test('insufficient source does not become an invented profile',()=>{
 expect(()=>summarizeCompanyText('Northstar',[{url:null,text:'Click here. Privacy policy. Contact us now. Subscribe today.'}])).toThrow();
});
test('summary is deterministic, has complete sentences and is drawn only from retained source pages',async()=>{
 const input={name:'Northstar Plumbing',rowId:54,preparedSummary:null,aboutText:null,website:'https://example.com'};
 const pages=[{url:'https://example.com',text:'Our team provides installation for homeowners in Central Texas. '.repeat(6)},{url:'https://example.com/about',text:about}];const a=await buildCompanyProfile(input,async()=>({pages})),b=await buildCompanyProfile(input,async()=>({pages}));expect(a).toEqual(b);expect(a.generatorVersion).toBe('source-summary-v2');expect(a.sourceUrl).toBe('https://example.com/about');expect(a.summary.endsWith('.')).toBe(true);
 for(const part of new Intl.Segmenter('en',{granularity:'sentence'}).segment(a.summary))expect(pages.some(p=>p.text.includes(part.segment.trim()))).toBe(true);
});
